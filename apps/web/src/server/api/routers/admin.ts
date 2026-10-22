/**
 * adminRouter — Admin CBT ops surface (PRD §3: monitoring, config, audit):
 * SIAKAD webhook delivery health (PRD §4.8) — failed jobs + manual retry.
 * Gated to ADMIN/SUPER_ADMIN.
 *
 * Reads the queue from the WEB process (Queue instances can inspect and
 * retry jobs producer-side); the standalone worker still owns consumption.
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { hash } from 'bcryptjs'
import { prisma } from '@cbt/db'
import { getWebhookQueue, WEBHOOK_QUEUE } from '@/server/jobs/queue'
import { parseNotifPrefs } from '@/lib/notif-prefs'
import { sendMail } from '@/server/mailer'
import { roleProcedure, router } from '../trpc'

const ADMIN = roleProcedure(['ADMIN', 'SUPER_ADMIN'])

export const adminRouter = router({
  /**
   * listFailedWebhooks — the admin panel's data: recent failed jobs +
   * queue counters for context. Failures are retained 7 days
   * (removeOnFail policy in jobs/queue.ts).
   */
  listFailedWebhooks: ADMIN.query(async () => {
    const queue = getWebhookQueue()
    const [failed, counts] = await Promise.all([
      queue.getJobs(['failed'], 0, 49),
      queue.getJobCounts('waiting', 'active', 'completed', 'failed'),
    ])

    const jobs = [...failed]
      .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
      .map((j) => ({
        jobId: j.id ?? '',
        attemptId: (j.data as { attemptId?: string }).attemptId ?? '',
        reason: (j.failedReason ?? 'unknown').slice(0, 300),
        attemptsMade: j.attemptsMade,
        failedAt: j.finishedOn ? new Date(j.finishedOn).toISOString() : null,
      }))

    return { jobs, counts }
  }),

  /**
   * retryWebhook — manual retry from the panel. Sensitive action → audited.
   * retry() re-queues the job even after attempts were exhausted; if it
   * fails again it lands back in the failed list (no infinite auto-retry).
   */
  retryWebhook: ADMIN
    .input(z.object({ jobId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const queue = getWebhookQueue()
      const job = await queue.getJob(input.jobId)
      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Job tidak ditemukan (mungkin sudah kedaluwarsa dari daftar gagal)',
        })
      }
      if ((await job.getState()) !== 'failed') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Job tidak dalam keadaan gagal' })
      }
      await job.retry()

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'JOB.RETRIED',
          entityType: 'Queue',
          entityId: WEBHOOK_QUEUE,
          diff: { jobId: input.jobId },
        },
      })

      return { ok: true }
    }),

  // ── Institusi: mata kuliah + ruangan (ADMIN/SUPER_ADMIN) ────────────────

  /** courses.list — semua matkul + pengampu + jumlah peserta/paket. */
  listCourses: ADMIN.query(() =>
    prisma.course.findMany({
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        semester: true,
        lecturers: { select: { id: true, name: true, email: true } },
        _count: { select: { students: true, packages: true } },
      },
    }),
  ),

  /** courses.create — kode unik + semester (1-8). */
  createCourse: ADMIN
    .input(
      z.object({
        code: z.string().trim().min(1).max(20),
        name: z.string().trim().min(1).max(200),
        semester: z.number().int().min(1).max(8).default(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const c = await prisma.course.create({ data: input })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'COURSE.CREATED',
          entityType: 'Course',
          entityId: c.id,
          diff: input,
        },
      })
      return { id: c.id }
    }),

  /** courses.update — kode/nama. */
  updateCourse: ADMIN
    .input(
      z.object({
        id: z.string().cuid(),
        code: z.string().trim().min(1).max(20).optional(),
        name: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...patch } = input
      const c = await prisma.course.update({ where: { id }, data: patch })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'COURSE.UPDATED',
          entityType: 'Course',
          entityId: id,
          diff: patch,
        },
      })
      return { id: c.id }
    }),

  /** courses.setLecturer — tautkan lepas pengampu via email. */
  setLecturer: ADMIN
    .input(z.object({ courseId: z.string().cuid(), email: z.string().trim().email(), remove: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const u = await prisma.user.findUnique({ where: { email: input.email } })
      if (!u) throw new TRPCError({ code: 'NOT_FOUND', message: 'Pengguna dgn email itu tidak ada' })
      const data = input.remove
        ? { lecturers: { disconnect: { id: u.id } } }
        : { lecturers: { connect: { id: u.id } } }
      await prisma.course.update({ where: { id: input.courseId }, data })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: input.remove ? 'COURSE.LECTURER_REMOVED' : 'COURSE.LECTURER_ASSIGNED',
          entityType: 'Course',
          entityId: input.courseId,
          diff: { email: input.email },
        },
      })
      // Notifikasi ke dosen yang baru ditautkan — hormati preferensinya.
      if (!input.remove && parseNotifPrefs(u.notificationPrefs).lecturerAssign) {
        const c = await prisma.course.findUnique({
          where: { id: input.courseId },
          select: { code: true, name: true },
        })
        if (c) {
          await prisma.notification.create({
            data: {
              userId: u.id,
              title: `Pengampu ${c.code} — ${c.name}`,
              body: 'Anda ditetapkan sebagai pengampu mata kuliah ini.',
              href: '/admin',
            },
          })
        }
      }
      return { ok: true }
    }),

  /** courses.setStudent — daftar/lepas mahasiswa dari matkul via email. */
  setStudent: ADMIN
    .input(
      z.object({
        courseId: z.string().cuid(),
        email: z.string().trim().email(),
        remove: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const u = await prisma.user.findUnique({ where: { email: input.email } })
      if (!u) throw new TRPCError({ code: 'NOT_FOUND', message: 'Pengguna dgn email itu tidak ada' })
      await prisma.course.update({
        where: { id: input.courseId },
        data: input.remove
          ? { students: { disconnect: { id: u.id } } }
          : { students: { connect: { id: u.id } } },
      })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: input.remove ? 'ENROLLMENT.REMOVED' : 'ENROLLMENT.ADDED',
          entityType: 'Course',
          entityId: input.courseId,
          diff: { email: input.email },
        },
      })
      return { ok: true }
    }),

  // ── Manajemen pengguna (ADMIN/SUPER_ADMIN, PRD A3) ───────────────────────

  /** users.list — pencarian q (nama/email/nim) + filter peran, 50 per halaman. */
  listUsers: ADMIN
    .input(
      z.object({
        q: z.string().trim().max(120).optional(),
        role: z.enum(['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN']).optional(),
      }),
    )
    .query(({ input }) =>
      prisma.user.findMany({
        where: {
          AND: [
            input.role ? { role: input.role } : {},
            input.q
              ? {
                  OR: [
                    { name: { contains: input.q } },
                    { email: { contains: input.q } },
                    { nim: { contains: input.q } },
                  ],
                }
              : {},
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          nim: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          // tombol "Reset 2FA" hanya untuk yang mengaktifkan 2FA.
          totpEnabledAt: true,
          createdAt: true,
          _count: { select: { taughtCourses: true, enrolledCourses: true, attempts: true } },
        },
      }),
    ),

  /** users.create — akun baru dgn password dev (bcrypt, sama dgn seed). */
  createUser: ADMIN
    .input(
      z.object({
        name: z.string().trim().min(1).max(120),
        email: z.string().trim().email(),
        nim: z.string().trim().max(32).optional(),
        role: z.enum(['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN']),
        password: z.string().min(8).max(72),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { password, ...rest } = input
      try {
        const u = await prisma.user.create({
          data: { ...rest, passwordHash: await hash(password, 11) },
        })
        await prisma.auditLog.create({
          data: {
            userId: ctx.user.id,
            action: 'USER.CREATED',
            entityType: 'User',
            entityId: u.id,
            diff: { email: input.email, role: input.role },
          },
        })
        return { id: u.id }
      } catch (e) {
        // Hanya konflik unik yang valid untuk pesan ini; solver error lain
        // boleh bocor (P2002 = unique constraint violation Prisma).
        if ((e as { code?: string }).code !== 'P2002') throw e
        throw new TRPCError({ code: 'CONFLICT', message: 'Email/NIM sudah terdaftar' })
      }
    }),

  /** users.update — peran & status aktif (deactivate, never delete). */
  updateUser: ADMIN
    .input(
      z.object({
        id: z.string().cuid(),
        name: z.string().trim().min(1).max(120).optional(),
        role: z.enum(['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN']).optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.id === ctx.user.id && input.isActive === false) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Tidak bisa menonaktifkan akun sendiri' })
      }
      const { id, ...patch } = input
      const u = await prisma.user.update({ where: { id }, data: patch })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'USER.UPDATED',
          entityType: 'User',
          entityId: id,
          diff: patch,
        },
      })
      return u
    }),

  /** users.resetPassword — sensitive → audited. */
  resetPassword: ADMIN
    .input(z.object({ id: z.string().cuid(), password: z.string().min(8).max(72) }))
    .mutation(async ({ ctx, input }) => {
      const hashPwd = await hash(input.password, 11)
      await prisma.user.update({
        where: { id: input.id },
        data: { passwordHash: hashPwd },
      })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'USER.PASSWORD_RESET',
          entityType: 'User',
          entityId: input.id,
          diff: {},
        },
      })
      return { ok: true }
    }),

  /** users.resetTotp — escrow: ponsel/kunci otentikator hilang, admin memaksa lepas 2FA target. */
  resetTotp: ADMIN
    .input(z.object({ id: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const target = await prisma.user.findUniqueOrThrow({
        where: { id: input.id },
        select: { email: true },
      })
      // ponytail: sentinel Prisma.DbNull rusak di bundle Next (lihat user.ts totpStart).
      await prisma.$executeRaw`
        UPDATE "User" SET "totpSecret" = NULL, "totpEnabledAt" = NULL, "totpLastStep" = NULL, "totpRecoveryCodes" = NULL
        WHERE id = ${input.id}
      `
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'USER.TOTP_ADMIN_RESET',
          entityType: 'User',
          entityId: input.id,
          diff: {},
        },
      })
      // Target berhak tahu akunnya berubah — keamanan, bukan preferensi
      // yang bisa di-mute (prefs hanya menutup rilis hasil/penugasan).
      await prisma.notification.create({
        data: {
          userId: input.id,
          title: '2FA dinonaktifkan oleh admin',
          body: 'Otentikasi dua faktor akunmu dilepas pengelola. Aktifkan kembali dari Profil — tab Keamanan & 2FA.',
          href: '/profil',
        },
      })
      // Salinan email (Mailpit dev) — pemberitahuan keamanan, tidak bisa
      // di-mute; sama seperti notifikasi in-app di atas.
      sendMail({
        to: target.email,
        subject: '2FA dinonaktifkan oleh admin',
        text: 'Otentikasi dua faktor akunmu dilepas pengelola. Aktifkan kembali dari Profil — tab Keamanan & 2FA.',
      })
      return { ok: true }
    }),

  listRooms: ADMIN.query(() =>
    prisma.room.findMany({
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        capacity: true,
        _count: { select: { sessions: true } },
      },
    }),
  ),

  createRoom: ADMIN
    .input(
      z.object({
        code: z.string().trim().min(1).max(32),
        name: z.string().trim().min(1).max(120),
        capacity: z.number().int().min(1).max(99_999).default(40),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const r = await prisma.room.create({ data: input })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'ROOM.CREATED',
          entityType: 'Room',
          entityId: r.id,
          diff: input,
        },
      })
      return { id: r.id }
    }),

  updateRoom: ADMIN
    .input(
      z.object({
        id: z.string().cuid(),
        code: z.string().trim().min(1).max(32).optional(),
        name: z.string().trim().min(1).max(120).optional(),
        capacity: z.number().int().min(1).max(99_999).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...patch } = input
      const r = await prisma.room.update({ where: { id }, data: patch })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'ROOM.UPDATED',
          entityType: 'Room',
          entityId: id,
          diff: patch,
        },
      })
      return { id: r.id }
    }),

  /** update — lepas room; kerja lama masih menautkan (sessions >0 → tolak). */
  deleteRoom: ADMIN
    .input(z.object({ id: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const room = await prisma.room.findUnique({
        where: { id: input.id },
        select: { code: true, sessions: true },
      })
      if (!room) throw new TRPCError({ code: 'NOT_FOUND', message: 'Room tidak ditemukan' })
      // Sesuai FK Restrict: sedang dipakai sesi → dibatalkan (murni leave old work alone).
      if (room.sessions.length > 0) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Room masih dipakai ' + room.sessions.length + ' sesi — lepas dulu (FK Restrict juga menahan di DB).',
        })
      }
      await prisma.room.delete({ where: { id: input.id } })
      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'ROOM.DELETED',
          entityType: 'Room',
          entityId: input.id,
          diff: { code: room.code },
        },
      })
      return { ok: true }
    }),
})
