/**
 * packageRouter — paket ujian management (PRD §4.2, §7).
 * LECTURER/ADMIN gated + assertCourseAccess on every write.
 *
 * LIVE NOW: create — package + sections + version pins in ONE transaction
 * (partial packages can never exist).
 * STUBS (Sprint 4): list, update, delete, clone; generateConfig (Sprint 7).
 *
 * Wire contracts live in @/lib/package-schemas (client-safe, shared with
 * the ExamPackageBuilder form).
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { hash as bcryptHash } from 'bcryptjs'
import { Prisma, prisma } from '@cbt/db'
import { packageCreateInput } from '@/lib/package-schemas'
import { assertCourseAccess } from '../guards'
import { roleProcedure, router } from '../trpc'

const LECTURER = roleProcedure(['LECTURER', 'ADMIN', 'SUPER_ADMIN'])

export const packageRouter = router({
  list: LECTURER
    .input(z.object({ courseId: z.string().cuid() }))
    .query(async ({ input }) => {
      // TODO(sprint-4): packages with section/question counts + status filter.
      void input
      return [] as unknown[]
    }),

  /**
   * create — PRD §4.2: sections with per-section config (timer, shuffle
   * questions/options, pick-N) + EXACT question-version pins.
   *
   * Pin validation (trust boundary): every pinned version must exist AND
   * belong to the same course — blocks cross-course data leaks via
   * crafted ids. The unique(sectionId, questionVersionId) index backs
   * dedup at the DB level.
   */
  create: LECTURER.input(packageCreateInput).mutation(async ({ ctx, input }) => {
    await assertCourseAccess(input.courseId, ctx.user)

    const packageId = await prisma.$transaction(async (tx) => {
      const versionIds = [
        ...new Set(input.sections.flatMap((s) => s.questions.map((q) => q.questionVersionId))),
      ]
      if (versionIds.length > 0) {
        const found = await tx.questionVersion.findMany({
          where: { id: { in: versionIds }, question: { courseId: input.courseId } },
          select: { id: true },
        })
        if (found.length !== versionIds.length) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Some questions do not exist in this course',
          })
        }
      }

      const created = await tx.examPackage.create({
        data: {
          courseId: input.courseId,
          title: input.title,
          description: input.description,
          passwordHash: input.password ? await bcryptHash(input.password, 11) : null,
          settings: input.settings as Prisma.InputJsonValue,
          status: 'DRAFT',
          version: 1,
        },
      })

      for (const [i, s] of input.sections.entries()) {
        const section = await tx.section.create({
          data: {
            packageId: created.id,
            title: s.title,
            order: s.order ?? i,
            durationMin: s.durationMin ?? null,
            shuffleQuestions: s.shuffleQuestions,
            shuffleOptions: s.shuffleOptions,
            randomPick: s.randomPick ?? null,
          },
        })
        if (s.questions.length > 0) {
          await tx.sectionQuestion.createMany({
            data: s.questions.map((q) => ({
              sectionId: section.id,
              questionVersionId: q.questionVersionId,
              order: q.order,
              points: q.points,
            })),
          })
        }
      }

      return created.id
    })

    await prisma.auditLog.create({
      data: {
        userId: ctx.user.id,
        action: 'PACKAGE.CREATED',
        entityType: 'ExamPackage',
        entityId: packageId,
        diff: { title: input.title, sections: input.sections.length },
      },
    })

    return { id: packageId }
  }),

  update: LECTURER
    .input(packageCreateInput.partial().extend({ packageId: z.string().cuid() }))
    .mutation(async ({ input }) => {
      // TODO(sprint-4): bump package.version on republish; PUBLISHED
      // packages may only change settings, never pinned sections.
      void input
      return null
    }),

  delete: LECTURER
    .input(z.object({ packageId: z.string().cuid() }))
    .mutation(async ({ input }) => {
      // TODO(sprint-4): only DRAFT packages deletable (FK Restrict backs it
      // once schedules exist); audit PACKAGE.DELETED.
      void input
      return null
    }),

  clone: LECTURER
    .input(z.object({ packageId: z.string().cuid() }))
    .mutation(async ({ input }) => {
      // TODO(sprint-4): deep-copy sections + version pins as a new DRAFT
      // package (versions are immutable — sharing pins is safe).
      void input
      return null
    }),

  generateConfig: LECTURER
    .input(z.object({ packageId: z.string().cuid(), seb: z.boolean().default(true) }))
    .mutation(async ({ input }) => {
      // TODO(sprint-7): emit the .seb config for this exam (PRD §4.5 SEB).
      void input
      return null
    }),
})
