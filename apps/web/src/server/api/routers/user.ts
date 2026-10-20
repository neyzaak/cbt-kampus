/**
 * userRouter — data akun milik sendiri (PRD profil). Seluruh peran.
 * Sunting terbatas pada kontak/kerja mandiri (phone, workplace, prodi,
 * name). NIDN/jabatan authoritatif dari PDDikti — tidak bisa disunting
 * dari sini sampai modul kampus tersambung.
 */
import { z } from 'zod'
import { Prisma, prisma } from '@cbt/db'
import { notifPrefsSchema } from '@/lib/notif-prefs'
import { roleProcedure, router } from '../trpc'

const ANY = roleProcedure(['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN'])

/** string kosong/whitespace-only → null (hapus nilai). */
const text = z
  .string()
  .trim()
  .max(160)
  .transform((s) => (s.length === 0 ? null : s))

export const userRouter = router({
  /** updateNotifPrefs — preferensi notifikasi in-app milik sendiri. */
  updateNotifPrefs: ANY.input(notifPrefsSchema).mutation(async ({ ctx, input }) => {
    await prisma.user.update({
      where: { id: ctx.user.id },
      data: { notificationPrefs: input },
    })
    return { ok: true }
  }),

  /** updateProfile — sunting biodata mandiri milik sendiri. */
  updateProfile: ANY.input(
    z.object({
      name: z.string().trim().min(3, 'Nama minimal 3 karakter').max(120).optional(),
      prodi: text.nullish(),
      phone: text.nullish(),
      workplace: text.nullish(),
    }),
  ).mutation(async ({ ctx, input }) => {
    const user = await prisma.user.update({
      where: { id: ctx.user.id },
      // undefined = tak disentuh; null (dari string kosong) = hapus nilai.
      data: {
        name: input.name,
        prodi: input.prodi,
        phone: input.phone,
        workplace: input.workplace,
      },
      select: { name: true, prodi: true, phone: true, workplace: true },
    })
    await prisma.auditLog.create({
      data: {
        userId: ctx.user.id,
        action: 'USER.PROFILE_UPDATED',
        entityType: 'User',
        entityId: ctx.user.id,
        ip: ctx.ip,
        diff: input as Prisma.InputJsonValue,
      },
    })
    return user
  }),
})
