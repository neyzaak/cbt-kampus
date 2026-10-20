/**
 * examRouter — the participant-facing hot path (PRD §7).
 *
 * join + heartbeat are PRODUCTION logic; the rest are reviewed stubs
 * (sprints 2, 5, 9). Redis carries the hot state (attempt snapshot,
 * presence, content cache) so neither endpoint pays more than one Postgres
 * read per student per sitting on the happy path.
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { compare as bcryptCompare } from 'bcryptjs'
import ipaddr from 'ipaddr.js'
import { AttemptEventType, Prisma, QuestionType, prisma } from '@cbt/db'
import { keys, rateLimit, redis } from '@/server/redis'
import { roleProcedure, router } from '../trpc'
import { examSettingsSchema } from '@/lib/exam-settings'
import { answerValueSchema as answerValueSchemaByType } from '@/lib/answer-shapes'
import { loadPackageContent } from '@/server/package-content'
import { gradeAttempt } from '@/server/grading'
import { dispatchSiakadWebhook } from '@/server/jobs/queue'
import { publish } from '@/server/rt'

// ── Constants ─────────────────────────────────────────────────────────────

/** Presence TTL — no beat for 30s means the client is offline (PRD §4.5). */
const PRESENCE_TTL_SEC = 30
/** Offline tolerance before the timer pauses (PRD §4.5 auto-pause). */
const PAUSE_TOLERANCE_SEC = 30
/** Attempt hash outlives endsAt by a day so terminal sweeps still see it. */
const ATTEMPT_CACHE_MS = 24 * 60 * 60 * 1000

/** Question types whose options can be shuffled (PRD §4.2). */
const SHUFFLEABLE = new Set<QuestionType>([
  QuestionType.SINGLE_CHOICE,
  QuestionType.MULTIPLE_CHOICE,
  QuestionType.MATCHING,
  QuestionType.ORDERING,
])

// ── Zod schemas ──────────────────────────────────────────────────────────
// examSettingsSchema lives in @/lib/exam-settings (client-safe, shared with
// the lecturer UI); question/package wire schemas live in @/lib/question-schemas
// and @/lib/package-schemas for the same reason — client code must be able to
// import them without bundling Prisma.

const joinInput = z.object({
  sessionId: z.string().cuid(),
  password: z.string().min(1).max(128).optional(),
})

const heartbeatInput = z.object({
  attemptId: z.string().cuid(),
  event: z.object({
    type: z.nativeEnum(AttemptEventType),
    page: z.number().int().min(1).optional(),
    /** Client's own countdown view — informational only, never trusted. */
    remainingSec: z.number().int().min(0).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  }),
})

const heartbeatOutput = z.object({
  remainingSec: z.number().int(),
  /** Epoch ms — the client corrects its clock skew against this (PRD §4.4). */
  serverNow: z.number().int(),
})

const saveAnswersInput = z.object({
  attemptId: z.string().cuid(),
  /** Progres untuk kartu proktor ("Kemajuan Soal") — client kirim dari
   *  state memorinya, jadi hot path tidak perlu COUNT ke PG. */
  answeredCount: z.number().int().min(0).optional(),
  position: z.number().int().min(1).optional(),
  answers: z
    .array(
      z.object({
        questionVersionId: z.string().cuid(),
        /** Bentuk sebenarnya divalidasi per-tipe di mutation (butuh type soal
         *  dari DB) — lihat answerValueSchema di bawah. */
        value: z.unknown().nullable(),
        isFlagged: z.boolean().default(false),
        /** Optimistic-concurrency counter (schema header note 4). */
        version: z.number().int().min(1),
      }),
    )
    .max(200),
})

/** Bentuk value per tipe — kontrak di lib/answer-shapes (client-safe). */
const answerValueSchema = answerValueSchemaByType

// ── Layout types (frozen at join, replayed verbatim — schema note on
//    ExamAttempt.layout) ──────────────────────────────────────────────────

type LayoutQuestion = { questionVersionId: string; optionOrder?: string[] }
type Layout = {
  sections: Array<{ sectionId: string; title: string; questions: LayoutQuestion[] }>
}

// ── Deterministic randomization ──────────────────────────────────────────

/** FNV-1a 32-bit string hash → PRNG seed. */
function hashSeed(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Deterministic PRNG — same seed, same "random" order, forever. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fisher–Yates on a copy — the authored order is never mutated. */
function shuffled<T>(items: T[], rand: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// ── Content + snapshot helpers ───────────────────────────────────────────
// loadPackageContent lives in @/server/package-content (shared with the
// grading engine — no router-to-router imports).

/**
 * Authoring contract for options Json: [{ id, ... }, ...].
 */
function optionIds(options: unknown): string[] {
  return Array.isArray(options)
    ? options
        .map((o) => (o as { id?: unknown } | null)?.id)
        .filter((id): id is string => typeof id === 'string')
    : []
}

/**
 * Per-attempt randomization snapshot (PRD §4.2): pick-N from pool, shuffle
 * question order, shuffle choice order. Seeded by (sessionId, studentId)
 * so a crashed-and-retried join rebuilds the IDENTICAL layout —
 * idempotent by construction, never recomputed.
 */
function freezeLayout(
  sections: Awaited<ReturnType<typeof loadPackageContent>>,
  seed: string,
): Layout {
  const rand = mulberry32(hashSeed(seed))
  return {
    sections: sections.map((section) => {
      let pool = section.questions
      if (section.randomPick && section.randomPick < pool.length) {
        pool = shuffled(pool, rand).slice(0, section.randomPick)
      }
      const ordered = section.shuffleQuestions ? shuffled(pool, rand) : pool
      return {
        sectionId: section.id,
        title: section.title, // frozen too — later section renames never touch live attempts
        questions: ordered.map((sq) => {
          const entry: LayoutQuestion = { questionVersionId: sq.questionVersionId }
          if (
            section.shuffleOptions &&
            SHUFFLEABLE.has(sq.questionVersion.type)
          ) {
            const ids = optionIds(sq.questionVersion.options)
            if (ids.length > 0) entry.optionOrder = shuffled(ids, rand)
          }
          return entry
        }),
      }
    }),
  }
}

/**
 * Warms the content cache (PRD §5: question load <500ms p95) — with the
 * ANSWERKEY STRIPPED. SET NX: the first joiner pays the PG read; the other
 * 9,999 of the stampede are no-ops. The section-fetch reader lands in
 * Sprint 5.
 */
async function cachePackageContent(
  packageId: string,
  sections: Awaited<ReturnType<typeof loadPackageContent>>,
  expireAt: Date,
) {
  const payload = JSON.stringify(
    sections.map((s) => ({
      id: s.id,
      title: s.title,
      order: s.order,
      durationMin: s.durationMin,
      questions: s.questions.map((sq) => ({
        questionVersionId: sq.questionVersionId,
        type: sq.questionVersion.type,
        stem: sq.questionVersion.stem,
        media: sq.questionVersion.media,
        options: sq.questionVersion.options,
        points: sq.points,
      })),
    })),
  )
  const ttlSec = Math.max(60, Math.ceil((expireAt.getTime() - Date.now()) / 1000))
  await redis.set(keys.content(packageId), payload, 'EX', ttlSec, 'NX')
  return payload
}

type AttemptSnapshot = {
  id: string
  sessionId: string
  packageId: string
  studentId: string
  status: string
  endsAt: Date
}

/** Redis snapshot of an attempt — heartbeat + proctor reads hit this, not PG. */
async function writeAttemptCache(a: AttemptSnapshot) {
  const ttlSec = Math.max(
    60,
    Math.ceil((a.endsAt.getTime() + ATTEMPT_CACHE_MS - Date.now()) / 1000),
  )
  await redis.hset(keys.attempt(a.id), {
    sessionId: a.sessionId,
    packageId: a.packageId,
    studentId: a.studentId,
    status: a.status,
    endsAt: a.endsAt.toISOString(),
    tabSwitches: '0',
    fullscreenExits: '0',
    lastSeen: new Date().toISOString(),
    // Activity anchor for proctor idle detection (PRD §8.3: idle > 2min) —
    // refreshed by saveAnswers, distinct from presence (heartbeat lastSeen).
    lastAnswerAt: new Date().toISOString(),
    // "Kemajuan Soal" counters for the proctor dashboard — advanced by
    // saveAnswers (client sends its in-memory totals).
    answeredCount: '0',
  })
  await redis.expire(keys.attempt(a.id), ttlSec)
}

/**
 * Hot-path guard shared by heartbeat + saveAnswers: returns the attempt's
 * Redis snapshot, rebuilding it from PG on a cache miss (a Redis failover
 * mid-exam must never impact a live attempt — PRD §10), then enforces
 * ownership + lifecycle. Same error codes both callers used inline.
 */
async function requireAttemptSnapshot(
  attemptId: string,
  studentId: string,
): Promise<Record<string, string>> {
  let h = await redis.hgetall(keys.attempt(attemptId))
  if (!h || Object.keys(h).length === 0) {
    const attempt = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: { session: true },
    })
    if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
    if (attempt.studentId !== studentId) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Not your attempt' })
    }
    await writeAttemptCache({
      id: attempt.id,
      sessionId: attempt.sessionId,
      packageId: attempt.session.packageId,
      studentId: attempt.studentId,
      status: attempt.status,
      endsAt: attempt.endsAt,
    })
    h = await redis.hgetall(keys.attempt(attemptId))
  }
  if (h.studentId !== studentId) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Not your attempt' })
  }
  if (h.status !== 'ACTIVE' && h.status !== 'PAUSED') {
    throw new TRPCError({ code: 'CONFLICT', message: 'Attempt is closed' })
  }
  return h
}

/**
 * PRD §4.2 IP whitelist — package settings and room lists BOTH apply;
 * every non-empty list must match (strictest wins). Malformed rules deny,
 * never skip — this is a trust boundary.
 */
function ipAllowed(ip: string | null, whitelists: string[][]): boolean {
  if (whitelists.every((l) => l.length === 0)) return true
  if (!ip) return false
  let addr: ipaddr.IPv4 | ipaddr.IPv6
  try {
    addr = ipaddr.parse(ip)
  } catch {
    return false
  }
  return whitelists.every(
    (l) =>
      l.length === 0 ||
      l.some((cidr) => {
        try {
          return addr.match(ipaddr.parseCIDR(cidr))
        } catch {
          return false
        }
      }),
  )
}

// ── Router ────────────────────────────────────────────────────────────────

export const examRouter = router({
  /**
   * getSchedule — PRD §7: getSchedule(studentId).
   * Deviation: the student comes from ctx, never input — a client must not
   * be able to query anyone else's schedule.
   */
  getSchedule: roleProcedure(['STUDENT']).query(async ({ ctx }) => {
    // Sesi yang relevan: terpublikasi, mahasiswa terdaftar pada mata
    // kuliahnya. Riwayat ujian lewat = sprint hasil, bukan di sini.
    const now = new Date()
    const sessions = await prisma.examSession.findMany({
      where: {
        status: 'ACTIVE',
        schedule: { isPublished: true },
        package: { course: { students: { some: { id: ctx.user.id } } } },
      },
      include: {
        schedule: true,
        package: { include: { course: true } },
        room: true,
      },
      orderBy: { schedule: { startAt: 'asc' } },
    })

    // Attempt milik sendiri (join idempotence = 1 attempt per sesi).
    const attempts = await prisma.examAttempt.findMany({
      where: { studentId: ctx.user.id, sessionId: { in: sessions.map((s) => s.id) } },
      select: { sessionId: true, status: true, score: true },
    })
    const bySession = new Map(attempts.map((a) => [a.sessionId, a]))

    return sessions.map((s) => {
      const attempt = bySession.get(s.id)
      // Bocor-skor gate: skor hanya lewat bila hasil dirilis pengampu
      // DAN paket dikonfigurasi tampilkan skor.
      const released = s.resultsReleasedAt != null
      const showScore = released && examSettingsSchema.parse(s.package.settings).showScore
      return {        id: s.id,
        title: `${s.package.course.code} · ${s.package.title}`,
        room: s.room.name,
        startAt: s.schedule.startAt,
        windowUntil: s.schedule.endAt,
        durationMin: s.schedule.durationMin,
        /** Window join terbuka? join tetap menolak sebelum/lewat window. */
        isOpen: s.schedule.startAt <= now && now <= s.schedule.endAt,
        attemptStatus: attempt?.status ?? null,
        /** null = belum dirilis / dikonfigurasi sembunyi (jujur, bukan 0). */
        score: showScore ? (attempt?.score ?? null) : null,
        released,
      }
    })
  }),

  /**
   * getHistory — riwayat ujian mahasiswa (PRD A4.8): semua attempt yang
   * SUDAH selesai (SUBMITTED/GRADED/DISQUALIFIED). Skor tetap lewat gate
   * yang sama: rilis pengampu + settings.showScore (tidak pernah bocor).
   */
  getHistory: roleProcedure(['STUDENT']).query(async ({ ctx }) => {
    const attempts = await prisma.examAttempt.findMany({
      where: { studentId: ctx.user.id, status: { in: ['SUBMITTED', 'GRADED', 'DISQUALIFIED'] } },
      include: {
        session: {
          include: {
            package: { include: { course: { select: { code: true } } } },
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
      take: 100,
    })
    return attempts.map((a) => {
      const released = a.session.resultsReleasedAt != null
      const showScore = released && examSettingsSchema.parse(a.session.package.settings).showScore
      return {
        attemptId: a.id,
        sessionId: a.sessionId,
        title: `${a.session.package.course.code} · ${a.session.package.title}`,
        status: a.status,
        submittedAt: (a.submittedAt ?? a.startedAt).toISOString(),
        /** null = belum rilis/dikonfigurasi sembunyi (jujur, bukan 0). */
        score: showScore ? a.score : null,
        showScore,
      }
    })
  }),
  /**
   * join — PRD §7: join(sessionId, password?) → { attemptId, config }
   * The full production path (PRD §8.1):
   *   auth → window/IP/password gates → idempotent get-or-create attempt →
   *   freeze layout → warm caches → audit.
   */
  join: roleProcedure(['STUDENT'])
    .input(joinInput)
    .mutation(async ({ ctx, input }) => {
      // Retry-storm guard at the stampede point (PRD §10).
      if (!(await rateLimit('join', ctx.user.id, 10, 60))) {
        throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Too many join attempts' })
      }

      const session = await prisma.examSession.findUnique({
        where: { id: input.sessionId },
        include: { schedule: true, room: true, package: true },
      })
      if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Exam session not found' })
      if (session.status !== 'ACTIVE') {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Exam session is not active' })
      }

      const schedule = session.schedule
      const now = new Date()
      if (now < schedule.startAt) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Exam has not started yet' })
      }
      if (now > schedule.endAt) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Entry window is closed' })
      }

      // Enrollment gate — must be registered for the package's course.
      const enrolled = await prisma.course.findFirst({
        where: { id: session.package.courseId, students: { some: { id: ctx.user.id } } },
        select: { id: true },
      })
      if (!enrolled) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not enrolled in this course' })
      }

      const settings = examSettingsSchema.parse(session.package.settings)

      if (!ipAllowed(ctx.ip, [settings.ipWhitelist, session.room.ipWhitelist])) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Network is not allowed for this exam' })
      }

      // Entry password — compare ALWAYS runs (constant-time); a separate,
      // stricter limiter throttles guessing (trust boundary, never lazy).
      if (session.package.passwordHash) {
        if (!(await rateLimit('join-pass', ctx.user.id, 5, 300))) {
          throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Too many password attempts' })
        }
        const ok = await bcryptCompare(input.password ?? '', session.package.passwordHash)
        if (!ok) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid exam password' })
        }
      }

      // Idempotent get-or-create — reconnect/refresh MUST resume, never dup.
      let attempt = await prisma.examAttempt.findUnique({
        where: { sessionId_studentId: { sessionId: session.id, studentId: ctx.user.id } },
      })
      if (attempt && ['SUBMITTED', 'GRADED', 'DISQUALIFIED'].includes(attempt.status)) {
        throw new TRPCError({ code: 'CONFLICT', message: 'You have already submitted this exam' })
      }

      const contentUntil = new Date(
        schedule.endAt.getTime() +
          (schedule.durationMin + schedule.gracePeriodMin + 60) * 60_000,
      )

      if (!attempt) {
        // Loaded once: freezes the layout AND warms the content cache.
        const content = await loadPackageContent(session.packageId)
        const layout = freezeLayout(content, `${session.id}:${ctx.user.id}`)
        const endsAt = new Date(now.getTime() + schedule.durationMin * 60_000)
        try {
          attempt = await prisma.examAttempt.create({
            data: {
              sessionId: session.id,
              studentId: ctx.user.id,
              endsAt,
              ipAddress: ctx.ip,
              layout,
            },
          })
        } catch (e) {
          // Lost a double-click/retry race — unique(sessionId, studentId)
          // is the guard; fall through to the winner's row and resume it.
          if ((e as { code?: string })?.code !== 'P2002') throw e
          attempt = await prisma.examAttempt.findUniqueOrThrow({
            where: { sessionId_studentId: { sessionId: session.id, studentId: ctx.user.id } },
          })
        }
        await cachePackageContent(session.packageId, content, contentUntil)
        await prisma.auditLog.create({
          data: {
            userId: ctx.user.id,
            action: 'EXAM.JOIN',
            entityType: 'ExamSession',
            entityId: session.id,
            ip: ctx.ip,
          },
        })
      } else if (!(await redis.exists(keys.content(session.packageId)))) {
        // Resume path: re-warm only if Redis restarted/expired mid-window.
        const content = await loadPackageContent(session.packageId)
        await cachePackageContent(session.packageId, content, contentUntil)
      }

      // (Re)build the attempt hash if missing — Redis restart mid-exam must
      // not break the heartbeat hot path (PRD §10).
      if (!(await redis.exists(keys.attempt(attempt.id)))) {
        await writeAttemptCache({
          id: attempt.id,
          sessionId: session.id,
          packageId: session.packageId,
          studentId: ctx.user.id,
          status: attempt.status,
          endsAt: attempt.endsAt,
        })
      }

      // Join di tengah "Kunci Semua Terminal": bekukan attempt (baru atau
      // masih ACTIVE) — lockSession hanya membekukan yang ADA saat lock.
      // Taruh SETELAH rebuild hash agar patch tidak tertimpa.
      if (session.lockedAt && attempt.status === 'ACTIVE') {
        const frozen = Math.max(0, Math.round((attempt.endsAt.getTime() - now.getTime()) / 1000))
        attempt = await prisma.examAttempt.update({
          where: { id: attempt.id },
          data: { status: 'PAUSED' },
        })
        await redis.hset(keys.attempt(attempt.id), {
          status: 'PAUSED',
          pausedRemainingSec: String(frozen),
        })
      }

      // Kartu peserta di dasbor proktor langsung tahu ada yang masuk/aktif kembali.
      publish(session.id, { type: 'SESSION_DIRTY' })

      return {
        attemptId: attempt.id,
        status: attempt.status,
        endsAt: attempt.endsAt,
        /** Push = SSE /api/rt (keputusan arsitektur di header rute tersebut):
         *  auth by session cookie, tak perlu token WS terpisah. */
        wsToken: null as string | null,
        /** Pengumuman pengawas yang sudah di-emit, terbaru dulu (tahan
         *  reload: SSE tak memutar ulang pesan lampau). Sama penyimpanan
         *  dengan audit proktor.broadcast — tidak ada tabel tambahan. */
        announcements: (
          await prisma.auditLog.findMany({
            where: {
              action: 'PROCTOR.BROADCAST',
              entityType: 'ExamSession',
              entityId: session.id,
              createdAt: { gte: attempt.startedAt },
            },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: { diff: true, createdAt: true },
          })
        ).map((a) => ({
          text: String(((a.diff as { message?: unknown } | null) ?? {}).message ?? ''),
          at: a.createdAt.toISOString(),
        })),
        /** Identitas + layout beku — cukup untuk mem-bootstrap player. */
        examTitle: session.package.title,
        nim: ctx.user.nim,
        studentName: ctx.user.name,
        layout: (attempt.layout as Layout | null) ?? undefined,
        config: {
          showScore: settings.showScore && session.resultsReleasedAt != null,
          allowReview: settings.allowReview,
          allowBackNav: settings.allowBackNav,
          requireFullscreen: settings.requireFullscreen,
          fullscreenExitLimit: settings.fullscreenExitLimit,
          photoVerification: settings.photoVerification,
          /** Lembar acuan (tab Reference) - dibekukan ikut config saat join. */
          referenceText: settings.referenceText,
          sections: ((attempt.layout as Layout | null)?.sections ?? []).map((s) => ({
            id: s.sectionId,
            title: s.title,
            questionCount: s.questions.length,
          })),
        },
      }
    }),

  /**
   * submit — PRD §7: submit(attemptId) → { score, breakdown }.
   *
   * Idempotent: retries after a network blip return the stored result.
   * Close FIRST, then grade — a closed attempt stops accepting saves
   * (requireAttemptSnapshot gates on status), so answers can't change
   * mid-grading. If grading crashes after close, gradingRouter.gradeAttempt
   * re-runs the engine. Grace (AUTO_GRACE) and proctor (PROCTOR_FORCE)
   * variants reuse the same engine from the Sprint-5 sweep / Sprint-8 action.
   */
  submit: roleProcedure(['STUDENT'])
    .input(z.object({ attemptId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({ where: { id: input.attemptId } })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      if (attempt.studentId !== ctx.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not your attempt' })
      }
      if (attempt.status === 'SUBMITTED' || attempt.status === 'GRADED') {
        // Idempotent replay — a retry returns the stored result.
        return {
          score: attempt.score,
          breakdown:
            ((attempt.scoreBreakdown as { entries?: unknown[] } | null)?.entries ?? []) as unknown,
        }
      }
      if (attempt.status === 'DISQUALIFIED') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Attempt is disqualified' })
      }

      // Close first: saves and heartbeats gate on status (see above).
      await prisma.examAttempt.update({
        where: { id: input.attemptId },
        data: { status: 'SUBMITTED', submittedAt: new Date(), submittedVia: 'STUDENT' },
      })

      const { score, breakdown } = await gradeAttempt(input.attemptId)

      // Objective-only exams finalize here → notify SIAKAD (PRD §4.8).
      if (breakdown.every((e) => e.earned != null)) {
        void dispatchSiakadWebhook(input.attemptId)
      }

      // Flip the hot snapshot so stale clients stop heartbeating/saving.
      await redis.hset(keys.attempt(input.attemptId), { status: 'SUBMITTED' })
      await redis.del(keys.live(input.attemptId))

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'EXAM.SUBMITTED',
          entityType: 'ExamAttempt',
          entityId: input.attemptId,
          ip: ctx.ip,
          diff: { score },
        },
      })

      // Kartu peserta pindah status "Selesai" di dasbor tanpa menunggu poll.
      // Sesi bersumber dari join parameter — sessionId attempt.
      publish(attempt.sessionId, { type: 'SESSION_DIRTY' })

      return { score, breakdown }
    }),

  /**
   * heartbeat — PRD §7: heartbeat(attemptId, event) → void.
   * Deviation: returns { remainingSec, serverNow } so the client can drift-
   * correct its countdown against the authoritative clock (PRD §4.4).
   *
   * Hot path budget (10k concurrent): O(1) Redis ops only — NO Postgres on
   * the 5s-ping path. PG stores just the DISCRETE anti-cheat events
   * (schema header note 5). Reconnects self-service the pause/resume math
   * (PRD §10 "Lanjutkan saat reconnect"); the Sprint-5 sweep covers
   * students who never come back.
   */
  heartbeat: roleProcedure(['STUDENT'])
    .input(heartbeatInput)
    .output(heartbeatOutput)
    .mutation(async ({ ctx, input }) => {
      // A buggy/tampered client must not turn 12/min into 100/s.
      if (!(await rateLimit('hb', input.attemptId, 30, 60))) {
        throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Heartbeat rate exceeded' })
      }

      // Snapshot + ownership + lifecycle gate, shared with saveAnswers.
      // Rebuilds the hash from PG on a cache miss (Redis failover, §10).
      const h = await requireAttemptSnapshot(input.attemptId, ctx.user.id)

      const now = new Date()
      const patch: Record<string, string> = { lastSeen: now.toISOString() }
      if (input.event.page !== undefined) patch.page = String(input.event.page)
      if (input.event.type === AttemptEventType.TAB_SWITCH) {
        patch.tabSwitches = String(Number(h.tabSwitches ?? 0) + 1)
      }
      if (input.event.type === AttemptEventType.FULLSCREEN_EXIT) {
        patch.fullscreenExits = String(Number(h.fullscreenExits ?? 0) + 1)
      }

      // Reconnect handling — read h.lastSeen BEFORE patch overwrites it.
      let resumedFromPaused = false
      if (input.event.type === AttemptEventType.RECONNECT) {
        const wasPaused = h.status === 'PAUSED'
        const pausedSec = Number(h.pausedRemainingSec ?? 'NaN')
        const lastSeenMs = h.lastSeen ? new Date(h.lastSeen).getTime() : now.getTime()
        const endsMs = new Date(h.endsAt).getTime()
        let frozenRemaining: number
        if (wasPaused && Number.isFinite(pausedSec)) {
          // Resume from the time frozen at pause — the sweep set this.
          frozenRemaining = pausedSec
        } else {
          // ACTIVE but gone too long: pause lazily at lastSeen + tolerance
          // (refund absence beyond the tolerance window).
          const lostSec = Math.max(
            0,
            Math.round((now.getTime() - lastSeenMs) / 1000) - PAUSE_TOLERANCE_SEC,
          )
          frozenRemaining = Math.max(0, Math.round((endsMs - now.getTime()) / 1000) + lostSec)
        }

        if (frozenRemaining > 0) {
          const newEndsAt = new Date(now.getTime() + frozenRemaining * 1000)
          patch.status = 'ACTIVE'
          patch.endsAt = newEndsAt.toISOString()
          resumedFromPaused = wasPaused
          // Source of truth first; the cache pipeline below follows.
          await prisma.examAttempt.update({
            where: { id: input.attemptId },
            data: { status: 'ACTIVE', endsAt: newEndsAt },
          })
        } else if (h.status === 'ACTIVE') {
          // Returned with the clock already spent — freeze; the Sprint-5
          // grace sweep force-submits. Log the server-initiated pause.
          patch.status = 'PAUSED'
          patch.pausedRemainingSec = '0'
          await prisma.examAttempt.update({
            where: { id: input.attemptId },
            data: { status: 'PAUSED' },
          })
          await prisma.heartbeat.create({
            data: {
              attemptId: input.attemptId,
              eventType: AttemptEventType.PAUSED,
              metadata: { reason: 'auto-offline-expired' },
            },
          })
        }
      }

      // One round trip: snapshot patch + presence key refresh.
      const pipe = redis
        .multi()
        .hset(keys.attempt(input.attemptId), patch)
        .set(keys.live(input.attemptId), '1', 'EX', PRESENCE_TTL_SEC)
      if (resumedFromPaused) pipe.hdel(keys.attempt(input.attemptId), 'pausedRemainingSec')
      await pipe.exec()

      // Discrete events land in the PG timeline (proctor replay, Sprint 8).
      // The 5s HEARTBEAT ping never touches Postgres.
      if (input.event.type !== AttemptEventType.HEARTBEAT) {
        await prisma.heartbeat.create({
          data: {
            attemptId: input.attemptId,
            eventType: input.event.type,
            metadata: input.event.metadata as Prisma.InputJsonValue | undefined,
          },
        })
        // Peristiwa discrete mengubah isi kartu peserta → dasbor proktor refetch.
        publish(h.sessionId, { type: 'SESSION_DIRTY' })
      }

      const effectiveEndsMs = new Date(patch.endsAt ?? h.endsAt).getTime()
      const remainingSec = Math.max(0, Math.round((effectiveEndsMs - now.getTime()) / 1000))
      return { remainingSec, serverNow: now.getTime() }
    }),

  /**
   * saveAnswers — the auto-save sink (PRD §4.4): 10s cadence + on-blur +
   * offline queue on the client. Batched CAS upserts: a save with
   * version <= the stored one is a stale replay from an offline client
   * and is dropped — the offline-merge contract (schema header note 4).
   *
   * ponytail: direct batched PG upserts, no Redis write-buffer — add the
   * buffer + BullMQ flush worker only if Sprint-10 load tests show PG
   * write pressure at 10k concurrent. Client contract stays identical.
   */
  saveAnswers: roleProcedure(['STUDENT'])
    .input(saveAnswersInput)
    .mutation(async ({ ctx, input }) => {
      const h = await requireAttemptSnapshot(input.attemptId, ctx.user.id)
      // Terminal terkunci (Kunci Semua Terminal): tolak save agar tidak ada
      // peserta yang menyusup menulis saat semua dibekukan. Marker `locked`
      // ditulis lockSession — auto-pause offline TIDAK punya tanda ini.
      if (h.locked === '1') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Ujian dikunci pengawas' })
      }

      // Validasi bentuk value PER TIPE soal (trust boundary): type diambil
      // sekali per batch — indeks PK, murah; blob buatan klien ditolak di
      // sini sebelum menyentuh Answer.value.
      const types = await prisma.questionVersion.findMany({
        where: { id: { in: [...new Set(input.answers.map((a) => a.questionVersionId))] } },
        select: { id: true, type: true },
      })
      const typeByQv = new Map(types.map((t) => [t.id, t.type]))
      for (const a of input.answers) {
        const type = typeByQv.get(a.questionVersionId)
        if (!type) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Soal tidak dikenal',
          })
        }
        if (!answerValueSchema[type].safeParse(a.value).success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Bentuk jawaban salah untuk soal tipe ${type}`,
          })
        }
      }

      const stale: string[] = []
      await prisma.$transaction(async (tx) => {
        for (const a of input.answers) {
          const value = a.value ?? null
          const json = value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue)

          // CAS: only advance rows older than the incoming version.
          const updated = await tx.answer.updateMany({
            where: {
              attemptId: input.attemptId,
              questionVersionId: a.questionVersionId,
              version: { lt: a.version },
            },
            data: { value: json, isFlagged: a.isFlagged, version: a.version, savedAt: new Date() },
          })
          if (updated.count > 0) continue

          try {
            await tx.answer.create({
              data: {
                attemptId: input.attemptId,
                questionVersionId: a.questionVersionId,
                value: json,
                isFlagged: a.isFlagged,
                version: a.version,
              },
            })
          } catch (e) {
            // Row exists with version >= incoming — stale replay from an
            // offline client; dropping it IS the merge contract.
            if ((e as { code?: string }).code !== 'P2002') throw e
            stale.push(a.questionVersionId)
          }
        }
      })

      // Activity marker for proctor idle detection (PRD §8.3) — distinct
      // from lastSeen, which tracks presence (heartbeats). Progress fields
      // feed the dashboard's "Kemajuan Soal" card row.
      const progressPatch: Record<string, string> = {
        lastAnswerAt: new Date().toISOString(),
      }
      if (input.answeredCount !== undefined) progressPatch.answeredCount = String(input.answeredCount)
      if (input.position !== undefined) progressPatch.position = String(input.position)
      await redis.hset(keys.attempt(input.attemptId), progressPatch)

      return { savedAt: new Date().toISOString(), staleReplays: stale }
    }),

  /**
   * getAttempt — PRD §7: getAttempt(attemptId) → AttemptDetail.
   * Player rehydrate: layout + answers + per-section content.
   */
  getAttempt: roleProcedure(['STUDENT'])
    .input(z.object({ attemptId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({
        where: { id: input.attemptId },
        select: {
          id: true,
          status: true,
          studentId: true,
          session: {
            select: {
              packageId: true,
              schedule: { select: { endAt: true, durationMin: true, gracePeriodMin: true } },
            },
          },
        },
      })
      // Satu pesan untuk "tidak ada" dan "bukan milikmu" — tanpa oracle.
      if (!attempt || attempt.studentId !== ctx.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      }

      // Konten: cache Redis (answerKey sudah dilucuti saat di-cache); kalau
      // cache hilang (failover/expired), hangatkan ulang lewat jalur join.
      const packageId = attempt.session.packageId
      let slim = await redis.get(keys.content(packageId))
      if (!slim) {
        const sections = await loadPackageContent(packageId)
        const expireAt = new Date(
          attempt.session.schedule.endAt.getTime() +
            (attempt.session.schedule.durationMin +
              attempt.session.schedule.gracePeriodMin +
              60) *
              60_000,
        )
        slim = await cachePackageContent(packageId, sections, expireAt)
      }

      // Jawaban tersimpan (rehydrate). Unique [attemptId, questionVersionId]
      // membuat scan prefix ini tepat satu baris per soal.
      const rows = await prisma.answer.findMany({
        where: { attemptId: input.attemptId },
        select: {
          questionVersionId: true,
          value: true,
          isFlagged: true,
          version: true,
        },
      })

      return {
        attemptId: attempt.id,
        status: attempt.status,
        sections: JSON.parse(slim) as SlimSection[],
        answers: Object.fromEntries(
          rows.map((r) => [
            r.questionVersionId,
            { value: r.value, isFlagged: r.isFlagged, version: r.version },
          ]),
        ) as Record<string, { value: unknown; isFlagged: boolean; version: number }>,
      }
    }),
})

/** Bentuk konten yang di-cache untuk player (answerKey dilucuti). */
type SlimSection = {
  id: string
  title: string
  order: number
  durationMin: number | null
  questions: Array<{
    questionVersionId: string
    type: QuestionType
    stem: string
    media: unknown
    options: unknown
    points: unknown
  }>
}
