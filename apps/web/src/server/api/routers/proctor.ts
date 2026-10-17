/**
 * proctorRouter — real-time monitoring + interventions (PRD §7, §4.6, §8.3).
 *
 * LIVE NOW:
 *  - getDashboard: roster from PG ([sessionId,status] index) + presence and
 *    activity from Redis, derived into the four PRD §8.3 states in ONE
 *    pipeline round trip regardless of room size.
 *  - getTimeline: Heartbeat rows for the detail sheet (replay view).
 *
 * STUBS (Sprint 8 actions): extendTime, forceSubmit, broadcast.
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
import { prisma } from '@cbt/db'
import { keys, redis } from '@/server/redis'
import { roleProcedure, router } from '../trpc'
import type { SessionUser } from '../context'

const PROCTOR = roleProcedure(['PROCTOR', 'ADMIN', 'SUPER_ADMIN'])

/** PRD §8.3: idle = online, but no answer activity for > 2 minutes. */
const IDLE_MS = 2 * 60_000

/** Scope guard — loads the session and enforces proctor assignment. */
async function requireProctorSession(sessionId: string, user: SessionUser) {
  const session = await prisma.examSession.findUnique({
    where: { id: sessionId },
    select: { id: true, proctorId: true, status: true },
  })
  if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Exam session not found' })

  const privileged = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
  if (!privileged && session.proctorId !== user.id) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Not your assigned session' })
  }
  return session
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
      await requireProctorSession(input.sessionId, ctx.user)

      const attempts = await prisma.examAttempt.findMany({
        where: { sessionId: input.sessionId },
        include: { student: { select: { name: true, nim: true } } },
        orderBy: { startedAt: 'asc' },
      })
      if (attempts.length === 0) return []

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

        const terminal =
          a.status === 'SUBMITTED' || a.status === 'GRADED' || a.status === 'DISQUALIFIED'
        let status: 'ACTIVE' | 'IDLE' | 'DISCONNECTED' | 'SUBMITTED'
        if (terminal) {
          status = 'SUBMITTED'
        } else if (!live) {
          status = 'DISCONNECTED'
        } else {
          // Anchored at join (writeAttemptCache) and refreshed by every
          // saveAnswers — a fresh join is never "idle".
          const lastAnswerMs = h.lastAnswerAt ? new Date(h.lastAnswerAt).getTime() : 0
          status = lastAnswerMs && now - lastAnswerMs > IDLE_MS ? 'IDLE' : 'ACTIVE'
        }

        // Hash endsAt beats the PG row — extensions/pauses recompute it.
        const endsAtMs = h.endsAt ? new Date(h.endsAt).getTime() : a.endsAt.getTime()
        const remainingSec =
          status === 'ACTIVE' || status === 'IDLE'
            ? Math.max(0, Math.round((endsAtMs - now) / 1000))
            : null

        return {
          attemptId: a.id,
          studentName: a.student.name,
          nim: a.student.nim,
          status,
          remainingSec,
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
    .mutation(async ({ input }) => {
      // TODO(sprint-8): endsAt += minutes on the attempt row (source of
      // truth) AND the Redis hash (hot path); audit + TIME_EXTENDED event.
      void input
      return null
    }),

  forceSubmit: PROCTOR
    .input(
      z.object({
        attemptId: z.string().cuid(),
        reason: z.string().min(1).max(500),
      }),
    )
    .mutation(async ({ input }) => {
      // TODO(sprint-8): submit with submittedVia PROCTOR_FORCE, auto-grade
      // the objective part, close the student's player, audit + event.
      void input
      return null
    }),

  broadcast: PROCTOR
    .input(
      z.object({
        sessionId: z.string().cuid(),
        message: z.string().min(1).max(1_000),
      }),
    )
    .mutation(async ({ input }) => {
      // TODO(sprint-8): publish on the session's WS room (gateway,
      // Sprint 5) + persist for late joiners.
      void input
      return null
    }),
})
