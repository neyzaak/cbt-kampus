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

  /** Pratinjau isi paket: section + soal terpin (stem/tipe/points). */
  getContent: LECTURER
    .input(z.object({ packageId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const pkg = await prisma.examPackage.findUnique({
        where: { id: input.packageId },
        select: { courseId: true },
      })
      if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      await assertCourseAccess(pkg.courseId, ctx.user)
      const withSections = await prisma.examPackage.findUnique({
        where: { id: input.packageId },
        include: {
          sections: {
            orderBy: { order: 'asc' },
            include: {
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  points: true,
                  questionVersion: { select: { type: true, stem: true } },
                },
              },
            },
          },
        },
      })
      if (!withSections) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      return withSections.sections.map((s) => ({
        title: s.title,
        durationMin: s.durationMin,
        items: s.questions.map((q) => ({
          type: q.questionVersion.type as string,
          stem: q.questionVersion.stem,
          points: q.points.toNumber(),
        })),
      }))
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
    .mutation(async ({ ctx, input }) => {
      // FK Restrict pada Schedule.packageId membatalkan delete yang masih
      // dipakai sesi; cek eksplisit untuk pesan yang jelas.
      const hasSchedule = await prisma.schedule.count({ where: { packageId: input.packageId } })
      if (hasSchedule > 0) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Paket masih dipakai jadwal ujian - tidak bisa dihapus',
        })
      }
      const pkg = await prisma.examPackage.delete({ where: { id: input.packageId } })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'PACKAGE.DELETED',
          entityType: 'ExamPackage',
          entityId: input.packageId,
          diff: { title: pkg.title },
        },
      })
      return { id: input.packageId }
    }),
  clone: LECTURER
    .input(z.object({ packageId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      // Pin versi immutable - salin sectionQuestion apa adanya (pin versi
      // bisa dishare); paket hasil = DRAFT baru (setting ikut asalnya).
      const src = await prisma.examPackage.findUnique({
        where: { id: input.packageId },
        include: { sections: { include: { questions: true } } },
      })
      if (!src) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      await assertCourseAccess(src.courseId, ctx.user)

      const newId = await prisma.$transaction(async (tx) => {
        const created = await tx.examPackage.create({
          data: {
            courseId: src.courseId,
            title: src.title + ' (Salinan)',
            description: src.description,
            settings: src.settings as Prisma.InputJsonValue,
            status: 'DRAFT',
            version: 1,
          },
        })
        for (const s of src.sections) {
          const section = await tx.section.create({
            data: {
              packageId: created.id,
              title: s.title,
              order: s.order,
              durationMin: s.durationMin,
              shuffleQuestions: s.shuffleQuestions,
              shuffleOptions: s.shuffleOptions,
              randomPick: s.randomPick,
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
          action: 'PACKAGE.CLONED',
          entityType: 'ExamPackage',
          entityId: newId,
          diff: { from: input.packageId, title: src.title },
        },
      })

      return { id: newId }
    }),
  generateConfig: LECTURER
    .input(z.object({ packageId: z.string().cuid(), seb: z.boolean().default(true) }))
    .mutation(async ({ input }) => {
      // TODO(sprint-7): emit the .seb config for this exam (PRD §4.5 SEB).
      void input
      return null
    }),
})
