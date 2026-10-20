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
        /**
         * Pengulangan mingguan (PRD 4.3, fase 2): 0 = sekali; N = jadwal
         * sama tiap minggu selama N minggu (termasuk minggu pertama).
         * ponytail: ekspansi langsung saat create (tanpa parser RRULE) —
         * sesi mendatang lahir SCHEDULED dan diaktifkan sweep tepat waktu.
         */
        repeatWeeks: z.number().int().min(0).max(11).default(0),
        /** Pengawas yang ditugas — dasbor proktor menyaring proctorId-nya. */
        proctorId: z.string().cuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const pkg = await prisma.examPackage.findUnique({
        where: { id: input.packageId },
        select: { id: true, courseId: true, title: true },
      })
      if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' })
      await assertCourseAccess(pkg.courseId, ctx.user)

      let proctorId: string | null = null
      if (input.proctorId) {
        const proctor = await prisma.user.findUnique({
          where: { id: input.proctorId },
          select: { role: true, isActive: true },
        })
        if (!proctor || proctor.role !== 'PROCTOR' || !proctor.isActive) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Proktor tidak valid' })
        }
        proctorId = input.proctorId
      }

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

      const WEEK = 7 * 24 * 60 * 60_000
      const recurrenceRule =
        input.repeatWeeks > 1 ? `WEEKLY;COUNT=${input.repeatWeeks}` : null

      const { schedule, session } = await prisma.$transaction(async (tx) => {
        const first = await tx.schedule.create({
          data: {
            packageId: pkg.id,
            title: pkg.title,
            startAt,
            endAt,
            durationMin: input.durationMin,
            gracePeriodMin: input.gracePeriodMin,
            recurrenceRule,
            isPublished: true,
          },
        })
        const active = await tx.examSession.create({
          data: {
            scheduleId: first.id,
            packageId: pkg.id,
            roomId: room.id,
            proctorId,
            status: 'ACTIVE',
            startedAt: new Date(),
          },
        })
        // Minggu-minggu berikutnya: jadwal terpublikasi + sesi SCHEDULED
        // (sweep mengaktifkannya tepat saat window mulai).
        for (let i = 1; i < input.repeatWeeks; i++) {
          const s = await tx.schedule.create({
            data: {
              packageId: pkg.id,
              title: pkg.title,
              startAt: new Date(startAt.getTime() + i * WEEK),
              endAt: new Date(endAt.getTime() + i * WEEK),
              durationMin: input.durationMin,
              gracePeriodMin: input.gracePeriodMin,
              recurrenceRule,
              isPublished: true,
            },
          })
          await tx.examSession.create({
            data: {
              scheduleId: s.id,
              packageId: pkg.id,
              roomId: room.id,
              status: 'SCHEDULED',
            },
          })
        }
        return { schedule: first, session: active }
      })

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'SCHEDULE.CREATED',
          entityType: 'ExamSession',
          entityId: session.id,
          diff: { packageId: pkg.id, roomCode: input.roomCode, durationMin: input.durationMin, repeatWeeks: input.repeatWeeks },
        },
      })

      return { sessionId: session.id, scheduleId: schedule.id, roomCode: room.code }
    }),
})
