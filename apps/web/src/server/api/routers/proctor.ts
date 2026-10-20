/**
 * proctorRouter — real-time monitoring + interventions (PRD §7, §4.6, §8.3).
 *
 * LIVE NOW:
 *  - getDashboard: roster from PG ([sessionId,status] index) + presence and
 *    activity from Redis, derived into the four PRD §8.3 states in ONE
 *    pipeline round trip regardless of room size.
 *  - bypass/extendTime/forceSubmit/broadcast/warn/ping/lock+unlock — real.
 *  - getTimeline: Heartbeat rows for the detail sheet (replay view).
 *
 * SCOPE (PRD §3 "Ruang ujian yg diamanahkan"): every procedure passes
 * through requireProctorSession — a proctor only ever sees sessions
 * assigned to them; ADMIN/SUPER_ADMIN override.
 *
 * ponytail: the dashboard polls (5s). Proctors number in the tens, each
 * watching one room — polling is cheap. The Sprint-5 WS gateway can swap
 * the transport for a push without changing this contract.
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { AttemptEventType, prisma } from '@cbt/db'
import { keys, redis } from '@/server/redis'
import { publish } from '@/server/rt'
import { gradeAttempt } from '@/server/grading'
import { dispatchSiakadWebhook } from '@/server/jobs/queue'
import { roleProcedure, router } from '../trpc'
import type { SessionUser } from '../context'

const PROCTOR = roleProcedure(['PROCTOR', 'ADMIN', 'SUPER_ADMIN'])

/** PRD §8.3: idle = online, but no answer activity for > 2 minutes. */
const IDLE_MS = 2 * 60_000
type DashStatus = 'ACTIVE' | 'IDLE' | 'DISCONNECTED' | 'SUBMITTED'

/** Derivasi status + sisa detik - dipakai getDashboard & peek. */
function deriveStatus(
  a: { status: string; endsAt: Date },
  live: boolean,
  h: Record<string, string>,
  now: number,
): { status: DashStatus; remainingSec: number | null } {
  const terminal =
    a.status === 'SUBMITTED' || a.status === 'GRADED' || a.status === 'DISQUALIFIED'
  if (terminal) return { status: 'SUBMITTED', remainingSec: null }
  if (!live) return { status: 'DISCONNECTED', remainingSec: null }
  // Anchored at join (writeAttemptCache) and refreshed by every saveAnswers -
  // a fresh join is never "idle".
  const lastAnswerMs = h.lastAnswerAt ? new Date(h.lastAnswerAt).getTime() : 0
  const status: DashStatus =
    lastAnswerMs && now - lastAnswerMs > IDLE_MS ? 'IDLE' : 'ACTIVE'
  // Hash endsAt beats the PG row - extensions/pauses recompute it.
  const endsAtMs = h.endsAt ? new Date(h.endsAt).getTime() : a.endsAt.getTime()
  return { status, remainingSec: Math.max(0, Math.round((endsAtMs - now) / 1000)) }
}

/** qvId soal ke-pos (1-based) dari layout beku; null bila di luar rentang. */
function layoutQuestionAt(layout: unknown, pos: number): string | null {
  const sections = (layout as { sections?: Array<{ questions?: unknown[] }> } | null)?.sections
  if (!sections) return null
  const flat = sections.flatMap((s) => s.questions ?? [])
  return (flat[pos - 1] as { questionVersionId?: string } | undefined)?.questionVersionId ?? null
}

/** Scope guard — loads the session and enforces proctor assignment. */
async function requireProctorSession(sessionId: string, user: SessionUser) {
  const session = await prisma.examSession.findUnique({
    where: { id: sessionId },
    select: { id: true, proctorId: true, status: true, packageId: true },
  })
  if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Exam session not found' })

  const privileged = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
  if (!privileged && session.proctorId !== user.id) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Not your assigned session' })
  }
  return session
}

/** Jumlah soal dalam layout beku attempt (null bila belum freeze). */
function layoutQuestionTotal(layout: unknown): number | null {
  const sections = (layout as { sections?: Array<{ questions?: unknown[] }> } | null)?.sections
  if (!sections) return null
  return sections.reduce((n, s) => n + (s.questions?.length ?? 0), 0)
}

export const proctorRouter = router({
  /**
   * getDashboard — PRD §4.6 grid data.
   *
   * Status derivation (PRD §8.3 colors):
   *   SUBMITTED    ← PG status is terminal (SUBMITTED/GRADED/DISQUALIFIED)
   *   DISCONNECTED ← non-terminal attempt without a live presence key
   *                  (covers auto-paused/offline students)
   *   IDLE         ← live key present, but lastAnswerAt older than 2 min
   *   ACTIVE       ← live key present, recent activity
   *
   * The Redis reads (live key + snapshot hash per attempt) go out as ONE
   * pipeline — a 300-seat room is a single round trip.
   */
  getDashboard: PROCTOR
    .input(z.object({ sessionId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const session = await requireProctorSession(input.sessionId, ctx.user)

      const attempts = await prisma.examAttempt.findMany({
        where: { sessionId: input.sessionId },
        include: { student: { select: { name: true, nim: true } } },
        orderBy: { startedAt: 'asc' },
      })
      if (attempts.length === 0) return []

      // Total soal paket sebagai fallback — tiap attempt memakai layout
      // beku-nya sendiri (ikut randomPick), dihitung per attempt di bawah.
      const packageTotal = await prisma.sectionQuestion.count({
        where: { section: { packageId: session.packageId } },
      })

      const pipe = redis.multi()
      for (const a of attempts) {
        pipe.exists(keys.live(a.id))
        pipe.hgetall(keys.attempt(a.id))
      }
      const res = (await pipe.exec()) ?? []

      const now = Date.now()
      return attempts.map((a, i) => {
        const live = Number(res[i * 2]?.[1]) === 1
        const h = (res[i * 2 + 1]?.[1] ?? {}) as Record<string, string>

        const { status, remainingSec } = deriveStatus(a, live, h, now)

        return {
          attemptId: a.id,
          studentName: a.student.name,
          nim: a.student.nim ?? '—',
          status,
          remainingSec,
          answeredCount: Number(h.answeredCount ?? 0),
          totalQuestions: layoutQuestionTotal(a.layout) ?? packageTotal,
          position: h.position ? Number(h.position) : null,
          tabSwitches: Number(h.tabSwitches ?? 0),
          fullscreenExits: Number(h.fullscreenExits ?? 0),
          ipAddress: a.ipAddress,
          deviceFingerprint: a.deviceFingerprint,
          lastSeenAt: h.lastSeen ?? null,
          lastAnswerAt: h.lastAnswerAt ?? null,
          startedAt: a.startedAt.toISOString(),
          submittedAt: a.submittedAt?.toISOString() ?? null,
        }
      })
    }),

  /**
   * getTimeline — discrete proctoring events for one attempt, newest first
   * (PRD §4.6 replay). Served by the [attemptId, timestamp] index.
   */
  /**
   * peek - "Intip Layar" (PRD A4.6, tanpa video streaming): kondisi live
   * satu attempt dari cache Redis + layout beku, termasuk KONTEN soal yang
   * sedang dibuka peserta (stem + opsi + media, TANPA answerKey). Polling
   * 5 dtk dari modal dashboard - murah (1 query PG + 1 pipeline Redis).
   */
  peek: PROCTOR
    .input(z.object({ attemptId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: input.attemptId },
        include: { student: { select: { name: true, nim: true } } },
      })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)

      const res = (await redis
        .multi()
        .exists(keys.live(attempt.id))
        .hgetall(keys.attempt(attempt.id))
        .exec()) ?? []
      const live = Number(res[0]?.[1]) === 1
      const h = (res[1]?.[1] ?? {}) as Record<string, string>

      const now = Date.now()
      const { status, remainingSec } = deriveStatus(attempt, live, h, now)

      const position = Number(h.position ?? h.page) || null
      const totalQuestions = layoutQuestionTotal(attempt.layout)

      // Apa yang dilihat peserta sekarang: soal ke-result position dari
      // layout beku. Select tanpa answerKey/explanation - proktor tidak
      // lebih tahu dari mahasiswa itu sendiri.
      let question: {
        type: string
        stem: string
        options: Array<{ text: string }>
        media: unknown
      } | null = null
      if (position) {
        const qvId = layoutQuestionAt(attempt.layout, position)
        if (qvId) {
          const qv = await prisma.questionVersion.findUnique({
            where: { id: qvId },
            select: { type: true, stem: true, options: true, media: true },
          })
          if (qv) {
            question = {
              type: qv.type,
              stem: qv.stem,
              options: (Array.isArray(qv.options) ? qv.options : [])
                .map((o) => o as { text?: unknown })
                .filter((o) => typeof o.text === 'string')
                .map((o) => ({ text: o.text as string })),
              media: qv.media,
            }
          }
        }
      }

      return {
        studentName: attempt.student.name,
        nim: attempt.student.nim ?? '-',
        status,
        remainingSec,
        position,
        totalQuestions,
        answeredCount: Number(h.answeredCount ?? 0),
        lastSeenAt: h.lastSeen ?? null,
        question,
      }
    }),
  getTimeline: PROCTOR
    .input(
      z.object({
        attemptId: z.string().cuid(),
        limit: z.number().int().min(1).max(500).default(100),
      }),
    )
    .query(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: input.attemptId },
        select: { sessionId: true },
      })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)

      const events = await prisma.heartbeat.findMany({
        where: { attemptId: input.attemptId },
        orderBy: { timestamp: 'desc' },
        take: input.limit,
      })

      return events.map((e) => ({
        id: e.id,
        type: e.eventType,
        timestamp: e.timestamp.toISOString(),
        metadata: (e.metadata ?? null) as Record<string, unknown> | null,
      }))
    }),

  extendTime: PROCTOR
    .input(
      z.object({
        attemptId: z.string().cuid(),
        minutes: z.number().int().min(1).max(120),
        reason: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({ where: { id: input.attemptId } })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)
      if (attempt.status === 'SUBMITTED' || attempt.status === 'GRADED') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Attempt already closed' })
      }

      // endsAt = source of truth (header note 3); the Redis hash follows —
      // the hot path (heartbeat) reads the hash, PG stays authoritative.
      const endsAt = new Date(attempt.endsAt.getTime() + input.minutes * 60_000)
      await prisma.examAttempt.update({
        where: { id: input.attemptId },
        data: { endsAt, extensionMin: { increment: input.minutes } },
      })
      await prisma.heartbeat.create({
        data: {
          attemptId: attempt.id,
          eventType: AttemptEventType.TIME_EXTENDED,
          metadata: { minutes: input.minutes, reason: input.reason ?? null },
        },
      })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'EXAM.TIME_EXTENDED',
          entityType: 'ExamAttempt',
          entityId: attempt.id,
          ip: ctx.ip,
          diff: { minutes: input.minutes, reason: input.reason ?? null },
        },
      })
      // Hash refill unchanged elsewhere — status/lastSeen are kept as-is.
      await redis.hset(keys.attempt(attempt.id), { endsAt: endsAt.toISOString() })
      // Dorong langsung ke player yang terbuka (SSE) — tanpa menunggu beat.
      publish(attempt.sessionId, {
        type: 'TIME_EXTENDED',
        endsAt: endsAt.toISOString(),
        extensionMin: attempt.extensionMin + input.minutes,
      })
      return { endsAt: endsAt.toISOString(), extensionMin: attempt.extensionMin + input.minutes }
    }),

  /**
   * forceSubmit — PRD §8.3 terminal intervention, real. Same close-then-
   * grade path as exam.submit (shared engine), but owned by the proctor
   * and audited with the reason. Idempotent on already-closed attempts.
   */
  forceSubmit: PROCTOR
    .input(
      z.object({
        attemptId: z.string().cuid(),
        reason: z.string().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({ where: { id: input.attemptId } })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)

      if (attempt.status === 'SUBMITTED' || attempt.status === 'GRADED') {
        return { alreadySubmitted: true, score: attempt.score }
      }
      if (attempt.status === 'DISQUALIFIED') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Attempt is disqualified' })
      }

      // Close first: saves and heartbeats gate on status, then grade.
      await prisma.examAttempt.update({
        where: { id: input.attemptId },
        data: { status: 'SUBMITTED', submittedAt: new Date(), submittedVia: 'PROCTOR_FORCE' },
      })
      const { score, breakdown } = await gradeAttempt(input.attemptId)

      // Objective-only exams finalize here → notify SIAKAD (PRD §4.8).
      if (breakdown.every((e) => e.earned != null)) void dispatchSiakadWebhook(input.attemptId)

      // Flip the hot snapshot so the student's player closes on next beat.
      await redis.hset(keys.attempt(input.attemptId), { status: 'SUBMITTED' })
      await redis.del(keys.live(input.attemptId))

      publish(attempt.sessionId, { type: 'SESSION_DIRTY' })

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'EXAM.FORCE_SUBMITTED',
          entityType: 'ExamAttempt',
          entityId: input.attemptId,
          ip: ctx.ip,
          diff: { reason: input.reason, score },
        },
      })
      return { alreadySubmitted: false, score }
    }),

  /**
   * disqualify — pelanggaran fatal (PRD §4.6): pendapat pengawas final.
   * Attempt langsung DISQUALIFIED dengan skor 0 TANPA penilaian mesin —
   * gradeAttempt bisa menimpa status ke GRADED, dan butir tampil seolah
   * bagian dari hasil. Mirror jalur forceSubmit (tutup dulu, lalu geser).
   */
  disqualify: PROCTOR
    .input(
      z.object({
        attemptId: z.string().cuid(),
        reason: z.string().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({ where: { id: input.attemptId } })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)

      if (attempt.status === 'DISQUALIFIED') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Attempt sudah didiskualifikasi' })
      }
      if (attempt.status !== 'ACTIVE') {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Attempt sudah selesai — diskualifikasi tidak berlaku',
        })
      }

      // Tutup dulu (save/heartbeat gate di requireAttemptSnapshot), lalu nolkan.
      await prisma.examAttempt.update({
        where: { id: input.attemptId },
        data: {
          status: 'DISQUALIFIED',
          submittedAt: new Date(),
          submittedVia: 'PROCTOR_FORCE',
          score: 0,
        },
      })

      // Hot snapshot: peserta menemui "Attempt is closed" pada beat berikutnya.
      await redis.hset(keys.attempt(input.attemptId), { status: 'DISQUALIFIED' })
      await redis.del(keys.live(input.attemptId))

      publish(attempt.sessionId, { type: 'SESSION_DIRTY' })

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'EXAM.DISQUALIFIED',
          entityType: 'ExamAttempt',
          entityId: input.attemptId,
          ip: ctx.ip,
          diff: { reason: input.reason },
        },
      })
      return { score: 0 }
    }),

  broadcast: PROCTOR
    .input(
      z.object({
        sessionId: z.string().cuid(),
        message: z.string().min(1).max(1_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireProctorSession(input.sessionId, ctx.user)
      // SSE bus in-process (rt.ts) untuk yang TERBUKA; yang reload belakangan
      // menangkap riwayat via join (auditLog pilihan di bawah) — satu
      // penyimpanan, tanpa tabel baru. ponytail: pesan maks 5 terakhir
      // dalam window attempt, riwayat mengikuti kebijakan retensi audit 3y.
      publish(input.sessionId, { type: 'BROADCAST', text: input.message, at: new Date().toISOString() })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'PROCTOR.BROADCAST',
          entityType: 'ExamSession',
          entityId: input.sessionId,
          ip: ctx.ip,
          diff: { message: input.message },
        },
      })
      return { ok: true }
    }),

  /**
   * warn / ping — intervensi personal ke SATU peserta, lewat ruang
   * attempt (bus rt.ts). Terlihat di player sebagai toast personal.
   */
  warn: PROCTOR
    .input(
      z.object({
        attemptId: z.string().cuid(),
        message: z.string().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: input.attemptId },
        select: { sessionId: true, status: true },
      })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)
      if (attempt.status === 'SUBMITTED' || attempt.status === 'GRADED') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Attempt already closed' })
      }
      publish(`attempt:${input.attemptId}`, {
        type: 'WARN',
        text: input.message,
        at: new Date().toISOString(),
      })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'PROCTOR.WARN',
          entityType: 'ExamAttempt',
          entityId: input.attemptId,
          ip: ctx.ip,
          diff: { message: input.message },
        },
      })
      return { ok: true }
    }),

  ping: PROCTOR
    .input(z.object({ attemptId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: input.attemptId },
        select: { sessionId: true, status: true },
      })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      await requireProctorSession(attempt.sessionId, ctx.user)
      publish(`attempt:${input.attemptId}`, { type: 'PING', at: new Date().toISOString() })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'PROCTOR.PING',
          entityType: 'ExamAttempt',
          entityId: input.attemptId,
          ip: ctx.ip,
          diff: {},
        },
      })
      return { ok: true }
    }),

  /** lockSession — Kunci Semua Terminal: bekukan semua attempt ACTIVE sesi ini (PAUSED). */
  lockSession: PROCTOR
    .input(z.object({ sessionId: z.string().cuid(), reason: z.string().max(500).optional() }))
    .mutation(async ({ ctx, input }) => {
      const session = await requireProctorSession(input.sessionId, ctx.user)
      const now = new Date()
      await prisma.examSession.update({
        where: { id: session.id },
        data: { lockedAt: now, lockedReason: input.reason ?? null },
      })
      const actives = await prisma.examAttempt.findMany({
        where: { sessionId: session.id, status: 'ACTIVE', endsAt: { gt: now } },
        select: { id: true, endsAt: true },
      })
      for (const a of actives) {
        const remainingSec = Math.max(0, Math.round((a.endsAt.getTime() - now.getTime()) / 1000))
        await prisma.examAttempt.update({ where: { id: a.id }, data: { status: 'PAUSED' } })
        await prisma.heartbeat.create({
          data: {
            attemptId: a.id,
            eventType: AttemptEventType.PAUSED,
            metadata: { reason: 'proctor-lock', proctorReason: input.reason ?? null },
          },
        })
        await redis.hset(keys.attempt(a.id), {
          status: 'PAUSED',
          pausedRemainingSec: String(remainingSec),
          // Tanda lock — saveAnswers menolak save saat ini (fairness).
          locked: '1',
        })
      }
      publish(session.id, {
        type: 'SESSION_LOCKED',
        at: now.toISOString(),
        reason: input.reason ?? null,
      })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'PROCTOR.LOCK_SESSION',
          entityType: 'ExamSession',
          entityId: session.id,
          ip: ctx.ip,
          diff: { reason: input.reason ?? null, attempts: actives.length },
        },
      })
      return { locked: actives.length }
    }),

  /** unlockSession — Buka kunci: pulihkan attempt PAUSED ke ACTIVE (resume) dengan waktu beku. */
  unlockSession: PROCTOR
    .input(z.object({ sessionId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const session = await requireProctorSession(input.sessionId, ctx.user)
      const now = new Date()
      await prisma.examSession.update({
        where: { id: session.id },
        data: { lockedAt: null, lockedReason: null },
      })
      const paused = await prisma.examAttempt.findMany({
        where: { sessionId: session.id, status: 'PAUSED' },
        select: { id: true, endsAt: true },
      })
      for (const a of paused) {
        const h = await redis.hgetall(keys.attempt(a.id))
        // Hanya melepas yang dibekukan OLEH LOCK ini. Attempt auto-pause
        // offline (tanpa tanda) tetap menunggu RECONNECT pemiliknya.
        // ponytail: hash hilang (Redis restart) = degrade — resume semua,
        // fallback PG endsAt, pola sama dengan sweep.
        const hashHilang = !h || Object.keys(h).length === 0
        if (!hashHilang && h.locked !== '1') continue
        const pausedSec = Number(h.pausedRemainingSec ?? 'NaN')
        // Sisa beku dari hash; fallback (hash hilang — Redis restart):
        // bekukan pada sisa PG endsAt, pola sama dengan sweep.
        const frozen = Number.isFinite(pausedSec) && pausedSec > 0
          ? pausedSec
          : Math.max(0, Math.round((a.endsAt.getTime() - now.getTime()) / 1000))
        const newEndsAt = new Date(now.getTime() + frozen * 1000)
        await prisma.examAttempt.update({
          where: { id: a.id },
          data: { status: 'ACTIVE', endsAt: newEndsAt },
        })
        await redis
          .multi()
          .hset(keys.attempt(a.id), { status: 'ACTIVE', endsAt: newEndsAt.toISOString() })
          .hdel(keys.attempt(a.id), 'pausedRemainingSec')
          .hdel(keys.attempt(a.id), 'locked')
          .set(keys.live(a.id), '1', 'EX', 90)
          .exec()
        await prisma.heartbeat.create({
          data: {
            attemptId: a.id,
            eventType: AttemptEventType.RESUMED,
            metadata: { reason: 'proctor-unlock' },
          },
        })
        // Player harus tahu deadline BARU — reuse TIME_EXTENDED (event-nya
        // memang "endsAt bergeser"); ruang attempt:…, isinya per attempt.
        publish(`attempt:${a.id}`, {
          type: 'TIME_EXTENDED',
          endsAt: newEndsAt.toISOString(),
          extensionMin: Math.round(frozen / 60),
        })
      }
      publish(session.id, { type: 'SESSION_UNLOCKED', at: now.toISOString() })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'PROCTOR.UNLOCK_SESSION',
          entityType: 'ExamSession',
          entityId: session.id,
          ip: ctx.ip,
          diff: { attempts: paused.length },
        },
      })
      return { unlocked: paused.length }
    }),
})
