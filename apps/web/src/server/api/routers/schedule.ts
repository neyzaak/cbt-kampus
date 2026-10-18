/**
 * scheduleRouter — publikasi jadwal + pembukaan sesi ujian (PRD §4.3).
 *
 * LIVE NOW: create — satu Room (upsert by code, infrastruktur fisik yang
 * di-share), satu Schedule TERPUBLIKASI, dan satu ExamSession ACTIVE.
 * Bergabung mengikuti window schedule.startAt/endAt; status ACTIVE agar
 * peserta bisa masuk langsung. Mengakhiri sesi = rutinitas sweep/menyapu
 * proktor (Sprint 5), bukan bagian dari pembuatan.
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { prisma } from '@cbt/db'
import { assertCourseAccess } from '../guards'
import { roleProcedure, router } from '../trpc'

const LECTURER = roleProcedure(['LECTURER', 'ADMIN', 'SUPER_ADMIN'])

export const scheduleRouter = router({
  create: LECTURER
    .input(
      z.object({
        packageId: z.string().cuid(),
        /** Default: window langsung terbuka (mulai 1 menit yang lalu). */
        startAt: z.coerce.date().optional(),
        durationMin: z.number().int().min(1).max(300).default(60),
        gracePeriodMin: z.number().int().min(0).max(120).default(5),
        roomCode: z.string().trim().min(1).max(32),
        roomName: z.string().trim().min(1).max(120).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const pkg = await prisma.examPackage.findUnique({
        where: { id: input.packageId },
        select: { id: true, courseId: true, title: true },
      })
      if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      await assertCourseAccess(pkg.courseId, ctx.user)

      const startAt = input.startAt ?? new Date(Date.now() - 60_000)
      // Window masuk = bar durasi + grace; setelah itu join ditolak (join).
      const endAt = new Date(startAt.getTime() + (input.durationMin + input.gracePeriodMin) * 60_000)

      const room = await prisma.room.upsert({
        where: { code: input.roomCode },
        update: {},
        create: {
          code: input.roomCode,
          name: input.roomName ?? `Ruangan ${input.roomCode}`,
          capacity: 40,
        },
      })

      const schedule = await prisma.schedule.create({
        data: {
          packageId: pkg.id,
          title: pkg.title,
          startAt,
          endAt,
          durationMin: input.durationMin,
          gracePeriodMin: input.gracePeriodMin,
          isPublished: true,
        },
      })
      const session = await prisma.examSession.create({
        data: {
          scheduleId: schedule.id,
          packageId: pkg.id,
          roomId: room.id,
          status: 'ACTIVE',
          startedAt: new Date(),
        },
      })

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'SCHEDULE.CREATED',
          entityType: 'ExamSession',
          entityId: session.id,
          diff: { packageId: pkg.id, roomCode: input.roomCode, durationMin: input.durationMin },
        },
      })

      return { sessionId: session.id, scheduleId: schedule.id, roomCode: room.code }
    }),
})
