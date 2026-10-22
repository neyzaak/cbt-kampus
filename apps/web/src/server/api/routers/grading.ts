/**
 * gradingRouter — PRD §7 grading contract, §4.7 features.
 *
 * LIVE: gradeAttempt (engine re-run), getEssayQueue (ANONYMOUS), gradeEssay,
 *       getResults (ResultDashboard rows).
 * LIVE: releaseResults (riil — gates the student results view).
 *
 * Anonymity (PRD §4.7): the essay queue exposes opaque ANSWER ids only —
 * no names, no NIMs — so graders can't bias. Identity appears only in
 * getResults, a deliberately different surface (course-scoped, audited).
 *
 * ponytail: scoreBreakdown is one JSON blob per attempt — two graders
 * scoring different essays of the SAME attempt concurrently can lose one
 * write (last-write-wins). Single-grader per attempt is the norm; if
 * multi-grader calibration (§4.7) reports lost updates, move essay grades
 * to their own rows keyed by answerId.
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { Prisma, prisma } from '@cbt/db'
import { assertCourseAccess } from '../guards'
import { examSettingsSchema } from '@/lib/exam-settings'
import { parseNotifPrefs } from '@/lib/notif-prefs'
import { sendMailBulk } from '@/server/mailer'
import type { SessionUser } from '../context'
import { roleProcedure, router } from '../trpc'
import {
  computeScore,
  gradeAttempt as runGrading,
  type BreakdownEntry,
} from '@/server/grading'
import { dispatchSiakadWebhook } from '@/server/jobs/queue'

const GRADER = roleProcedure(['LECTURER', 'ADMIN', 'SUPER_ADMIN'])

/** Resolve attempt → session → package course, enforce grader scope. */
async function requireCourseIdForAttempt(attemptId: string, user: SessionUser) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { session: { select: { packageId: true } } },
  })
  if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
  const pkg = await prisma.examPackage.findUnique({
    where: { id: attempt.session.packageId },
    select: { courseId: true },
  })
  if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
  await assertCourseAccess(pkg.courseId, user)
  return attempt
}

/**
 * Baris dashboard hasil + ekspor CSV — satu sumber untuk keduanya.
 * Atribut esai = jumlah entri persai dgn earned != null vs total.
 */
export async function resultsRows(sessionId: string, user: SessionUser) {
  const session = await prisma.examSession.findUnique({
    where: { id: sessionId },
    select: { packageId: true, resultsReleasedAt: true },
  })
  if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found' })
  const pkg = await prisma.examPackage.findUnique({
    where: { id: session.packageId },
    select: { courseId: true },
  })
  if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
  await assertCourseAccess(pkg.courseId, user)

  const attempts = await prisma.examAttempt.findMany({
    where: { sessionId },
    include: { student: { select: { name: true, nim: true } } },
    orderBy: { startedAt: 'asc' },
  })

  return {
    releasedAt: session.resultsReleasedAt?.toISOString() ?? null,
    rows: attempts.map((a) => {
      const entries = (a.scoreBreakdown as { entries?: BreakdownEntry[] } | null)?.entries ?? []
      const essays = entries.filter((e) => e.type === 'ESSAY')
      return {
        attemptId: a.id,
        nim: a.student.nim,
        name: a.student.name,
        status: a.status,
        score: a.score,
        essayGraded: essays.filter((e) => e.earned != null).length,
        essayTotal: essays.length,
        submittedAt: a.submittedAt?.toISOString() ?? null,
      }
    }),
  }
}

export const gradingRouter = router({
  /**
   * gradeAttempt — re-run the engine (regrade after a fix, or complete a
   * close that crashed mid-grade). Human grades survive (merge rule).
   */
  gradeAttempt: GRADER
    .input(z.object({ attemptId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      await requireCourseIdForAttempt(input.attemptId, ctx.user)
      const result = await runGrading(input.attemptId)
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'GRADE.RECOMPUTED',
          entityType: 'ExamAttempt',
          entityId: input.attemptId,
          diff: { score: result.score },
        },
      })

      // SIAKAD webhook (PRD §4.8): dispatch only when the score is FINAL —
      // nothing left for a human. Deduped per attempt (jobId); best-effort.
      if (result.breakdown.every((e) => e.earned != null)) {
        void dispatchSiakadWebhook(input.attemptId)
      }

      return result
    }),

  /**
   * getEssayQueue — anonymous essays awaiting a human (PRD §4.7):
   * rubric + essay text + possible points, keyed by opaque answer ids.
   */
  getEssayQueue: GRADER
    .input(z.object({ sessionId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      // Session → package course scope.
      const session = await prisma.examSession.findUnique({
        where: { id: input.sessionId },
        select: { packageId: true },
      })
      if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found' })
      const pkg = await prisma.examPackage.findUnique({
        where: { id: session.packageId },
        select: { courseId: true },
      })
      if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      await assertCourseAccess(pkg.courseId, ctx.user)

      const attempts = await prisma.examAttempt.findMany({
        where: { sessionId: input.sessionId, status: 'SUBMITTED' },
        select: {
          submittedAt: true,
          scoreBreakdown: true,
          answers: { include: { questionVersion: true } },
        },
      })

      const items: Array<{
        answerId: string
        stem: string
        rubric: string
        essayText: string
        points: number
        submittedAt: string | null
      }> = []

      for (const a of attempts) {
        const entries = (a.scoreBreakdown as { entries?: BreakdownEntry[] } | null)?.entries ?? []
        const answerByQv = new Map(a.answers.map((ans) => [ans.questionVersionId, ans]))
        for (const e of entries) {
          if (e.status !== 'ungraded') continue
          const answer = answerByQv.get(e.questionVersionId)
          if (!answer) continue // blank essays are auto-zeroed, never queued
          items.push({
            answerId: answer.id,
            stem: answer.questionVersion.stem,
            rubric:
              (answer.questionVersion.answerKey as { rubric?: string } | null)?.rubric ?? '',
            essayText: printableAnswer(
              e.type,
              answer.value,
              answer.questionVersion.options,
            ),
            points: e.points,
            submittedAt: a.submittedAt?.toISOString() ?? null,
          })
        }
      }
      return items
    }),

  /**
   * gradeEssay — score one anonymous essay (0..points), persist feedback,
   * recompute the composite, flip to GRADED when nothing is pending.
   */
  gradeEssay: GRADER
    .input(
      z.object({
        answerId: z.string().cuid(),
        points: z.number().min(0).max(999),
        feedback: z.string().max(5_000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const answer = await prisma.answer.findUnique({
        where: { id: input.answerId },
        include: { attempt: { include: { session: { select: { packageId: true } } } } },
      })
      if (!answer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Answer not found' })
      const pkg = await prisma.examPackage.findUnique({
        where: { id: answer.attempt.session.packageId },
        select: { courseId: true },
      })
      if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      await assertCourseAccess(pkg.courseId, ctx.user)

      const entries = (answer.attempt.scoreBreakdown as { entries?: BreakdownEntry[] } | null)
        ?.entries ?? []
      const entry = entries.find((e) => e.questionVersionId === answer.questionVersionId)
      if (!entry) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No breakdown entry for this answer' })
      }
      if (input.points > entry.points) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Nilai maksimal ${entry.points}`,
        })
      }

      entry.earned = input.points
      entry.status = 'graded'
      entry.feedback = input.feedback
      const score = computeScore(entries)
      const fullyGraded = entries.every((e) => e.earned != null)

      await prisma.examAttempt.update({
        where: { id: answer.attemptId },
        data: {
          score,
          scoreBreakdown: { entries } as unknown as Prisma.InputJsonValue,
          ...(fullyGraded ? { status: 'GRADED' } : {}),
        },
      })

      // Grade change = sensitive action (PRD §5).
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'GRADE.ESSAY',
          entityType: 'ExamAttempt',
          entityId: answer.attemptId,
          diff: { questionVersionId: answer.questionVersionId, points: input.points },
        },
      })

      // Last essay graded → score final → notify SIAKAD (PRD §4.8).
      if (fullyGraded) {
        void dispatchSiakadWebhook(answer.attemptId)
      }

      return { score }
    }),

  /**
   * getResults — ResultDashboard rows for one session (identity shown
   * here by design; this is the audited, course-scoped surface).
   */
  getResults: GRADER
    .input(z.object({ sessionId: z.string().cuid() }))
    .query(({ ctx, input }) => resultsRows(input.sessionId, ctx.user)),

  releaseResults: GRADER
    .input(z.object({ sessionId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const ses = await prisma.examSession.findUnique({
        where: { id: input.sessionId },
        select: { resultsReleasedAt: true, package: { select: { courseId: true } } },
      })
      if (!ses) throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found' })
      await assertCourseAccess(ses.package.courseId, ctx.user)
      if (!ses.resultsReleasedAt) {
        const now = new Date()
        await prisma.examSession.update({
          where: { id: input.sessionId },
          data: { resultsReleasedAt: now },
        })
        await prisma.auditLog.create({
          data: {
            userId: ctx.user.id,
            action: 'RESULTS.RELEASED',
            entityType: 'ExamSession',
            entityId: input.sessionId,
            diff: {},
          },
        })
        // Notifikasi ke tiap peserta yang mengikuti (badge bel header).
        const attempts = await prisma.examAttempt.findMany({
          where: { sessionId: input.sessionId, status: { not: 'ACTIVE' } },
          select: { studentId: true },
        })
        const pkg = await prisma.examPackage.findFirst({
          where: { sessions: { some: { id: input.sessionId } } },
          select: { title: true, course: { select: { code: true } } },
        })
        // Hormati preferensi: peserta yang mematikan "hasil rilis" tidak diganggu.
        const prefs = await prisma.user.findMany({
          where: { id: { in: attempts.map((a) => a.studentId) } },
          select: { id: true, email: true, notificationPrefs: true },
        })
        const muted = new Set(
          prefs.filter((u) => !parseNotifPrefs(u.notificationPrefs).resultRelease).map((u) => u.id),
        )
        const targets = attempts.filter((a) => !muted.has(a.studentId))
        if (targets.length > 0 && pkg) {
          await prisma.notification.createMany({
            data: targets.map((a) => ({
              userId: a.studentId,
              title: `Hasil rilis — ${pkg.course.code} · ${pkg.title}`,
              body: 'Skor ujianmu sudah dirilis pengampu.',
              href: '/riwayat',
            })),
          })
          // Salinan email (Mailpit dev) — email untuk peserta yang TIDAK
          // me-mute; mute preferensi berlaku untuk in-app & email sekaligus.
          const emailBy = new Map(prefs.map((u) => [u.id, u.email] as const))
          sendMailBulk(
            targets
              .map((a) => emailBy.get(a.studentId))
              .filter((e): e is string => !!e)
              .map((to) => ({
                to,
                subject: `Hasil rilis — ${pkg.course.code} · ${pkg.title}`,
                text: 'Skor ujianmu sudah dirilis pengampu. Cek di portal CBT Kampus: /riwayat',
              })),
          )
        }
      }
      return { released: true }
    }),

  /**
   * stats — statistik hasil sesi (#4): jumlah peserta selesai, rata-rata,
   * median, min/max, dan distribusi 5 lintang (0-39 … 90-100). Sumbernya
   * attempt selesai; belum-submit tidak dihitung.
   */
  stats: GRADER
    .input(z.object({ sessionId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const ses = await prisma.examSession.findUnique({
        where: { id: input.sessionId },
        select: { package: { select: { courseId: true } } },
      })
      if (!ses) throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found' })
      await assertCourseAccess(ses.package.courseId, ctx.user)

      const scores = (
        await prisma.examAttempt.findMany({
          where: {
            sessionId: input.sessionId,
            status: { in: ['SUBMITTED', 'GRADED', 'DISQUALIFIED'] },
            score: { not: null },
          },
          select: { score: true },
        })
      )
        .map((a) => a.score as number)
        .sort((a, b) => a - b)

      if (scores.length === 0) {
        return { count: 0, mean: null, median: null, min: null, max: null, buckets: [0, 0, 0, 0, 0] }
      }
      const sum = scores.reduce((n, s) => n + s, 0)
      const mid = Math.floor(scores.length / 2)
      const median = scores.length % 2 ? scores[mid] : (scores[mid - 1] + scores[mid]) / 2
      const idx = (s: number) => Math.min(4, Math.floor(s / 20)) // 0-39
      const buckets = [0, 0, 0, 0, 0]
      for (const s of scores) buckets[Math.min(4, Math.max(0, idx(s)))]++
      return {
        count: scores.length,
        mean: sum / scores.length,
        median,
        min: scores[0],
        max: scores[scores.length - 1],
        buckets,
      }
    }),

  /**
   * getMyResult - layar hasil mahasiswa SETELAH submit (join menolak
   * revisit). Skor + breakdown hanya bila hasil sudah dirilis pengampu;
   * sebelum rilis: released=false dan skor/breakdown = null (jujur).
   */
  getMyResult: roleProcedure(['STUDENT'])
    .input(z.object({ sessionId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const attempt = await prisma.examAttempt.findUnique({
        where: { sessionId_studentId: { sessionId: input.sessionId, studentId: ctx.user.id } },
        select: {
          status: true,
          score: true,
          scoreBreakdown: true,
          submittedAt: true,
        },
      })
      if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Attempt not found' })
      if (!['SUBMITTED', 'GRADED', 'DISQUALIFIED'].includes(attempt.status)) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Ujian belum selesai' })
      }
      const ses = await prisma.examSession.findUniqueOrThrow({
        where: { id: input.sessionId },
        select: {
          resultsReleasedAt: true,
          package: { select: { title: true, settings: true } },
        },
      })
      const settings = examSettingsSchema.parse(ses.package.settings)
      const show = ses.resultsReleasedAt != null && settings.showScore
      return {
        title: ses.package.title,
        status: attempt.status,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        released: show,
        showScore: settings.showScore,
        score: show ? attempt.score : null,
        breakdown: show ? attempt.scoreBreakdown : null,
      }
    }),
})

/**
 * printableAnswer - jawaban dalam bentuk terbaca untuk penilai manusia:
 * teks mentah untuk ESSAY; MATCHING dijabarkan "kiri to kanan" dengan teks
 * opsi (nilai tersimpan sebagai map id, teks opsi ada di QuestionVersion).
 */
function printableAnswer(type: string, value: unknown, options: unknown): string {
  if (typeof value === 'string') return value
  if (type === 'MATCHING' && Array.isArray(options) && value && typeof value === 'object') {
    const byId = new Map(
      options
        .map((o) => (o as { id?: unknown; text?: unknown } | null))
        .filter(
          (o): o is { id: string; text: string } =>
            typeof o?.id === 'string' && typeof o?.text === 'string',
        )
        .map((o) => [o.id, o.text] as const),
    )
    return Object.entries(value as Record<string, unknown>)
      .map(
        ([l, r]) =>
          `* ${byId.get(l) ?? l} -> ${typeof r === 'string' ? (byId.get(r) ?? r) : JSON.stringify(r)}`,
      )
      .join('\n')
  }
  if (type === 'ORDERING' && Array.isArray(value) && Array.isArray(options)) {
    const byId = new Map(
      options
        .map((o) => (o as { id?: unknown; text?: unknown } | null))
        .filter(
          (o): o is { id: string; text: string } =>
            typeof o?.id === 'string' && typeof o?.text === 'string',
        )
        .map((o) => [o.id, o.text] as const),
    )
    return value
      .map((id) => (typeof id === 'string' ? (byId.get(id) ?? id) : JSON.stringify(id)))
      .join(' → ')
  }
  if (type === 'FILL_BLANK' && Array.isArray(value)) {
    return value
      .map((w, i) => `${i + 1}: ${typeof w === 'string' ? w : JSON.stringify(w)}`)
      .join(' | ')
  }
  return value == null ? '' : JSON.stringify(value)
}
