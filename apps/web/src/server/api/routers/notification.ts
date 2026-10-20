/**
 * notificationRouter — notifikasi in-app (PRD bel header). Satu tabel
 * Notification per user; ditulis di titik peristiwa nyata (hasil dirilis,
 * taut pengampu). readAll = Tandai semua dibaca.
 */
import { z } from 'zod'
import { prisma } from '@cbt/db'
import { roleProcedure, router } from '../trpc'

const ANY = roleProcedure(['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN'])

export const notificationRouter = router({
  /** list — 20 terbaru milik sendiri + jumlah belum dibaca (badge). */
  list: ANY.query(async ({ ctx }) => {
    const [items, unread] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: ctx.user.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
    ])
    return { items, unread }
  }),

  /** readAll — tandai semua punyaku sudah dibaca. */
  readAll: ANY.mutation(async ({ ctx }) => {
    await prisma.notification.updateMany({
      where: { userId: ctx.user.id, readAt: null },
      data: { readAt: new Date() },
    })
    return { ok: true }
  }),

  /** markRead — tandai satu punyaku sudah dibaca. */
  markRead: ANY
    .input(z.object({ id: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      await prisma.notification.updateMany({
        where: { id: input.id, userId: ctx.user.id, readAt: null },
        data: { readAt: new Date() },
      })
      return { ok: true }
    }),

  /** delete — hapus satu notif milik sendiri. */
  delete: ANY.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    await prisma.notification.deleteMany({ where: { id: input.id, userId: ctx.user.id } })
    return { ok: true }
  }),
})
