/**
 * userRouter — data akun milik sendiri (PRD profil). Seluruh peran.
 * Sunting terbatas pada kontak/kerja mandiri (phone, workplace, prodi,
 * name). NIDN/jabatan authoritatif dari PDDikti — tidak bisa disunting
 * dari sini sampai modul kampus tersambung.
 */
import { z } from 'zod'
import { Prisma, prisma } from '@cbt/db'
import { compare as bcryptCompare, hash as bcryptHash } from 'bcryptjs'
import { TRPCError } from '@trpc/server'
import { notifPrefsSchema } from '@/lib/notif-prefs'
import { rateLimit } from '@/server/redis'
import {
  decryptSecret,
  encryptSecret,
  newRecoveryCode,
  newTotpSecret,
  totpUrl,
  verifyTotpWithWindow,
} from '@/server/totp'
import { roleProcedure, router } from '../trpc'

const ANY = roleProcedure(['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN'])

/** string kosong/whitespace-only → null (hapus nilai). */
const text = z
  .string()
  .trim()
  .max(160)
  .transform((s) => (s.length === 0 ? null : s))

const totpCode = z.string().trim().regex(/^\d{6}$/, 'Kode harus 6 digit angka')

/** Budget percobaan TOTP di-pool dengan authorize() (login) — 5/5 menit. */
async function totpBudget(userId: string): Promise<boolean> {
  return rateLimit('totp', userId, 5, 300)
}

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

  /**
   * ── TOTP 2FA (opt-in) ────────────────────────────────────────────────
   * Mutasi bertingkat: start (simpan secret terenkripsi, belum aktif) →
   * enable (konfirmasi kode + terbitkan kode pemulihan) → disable /
   * regenRecovery (sandi + kode saat ini). Semua verifikasi kode memakai
   * budget rate `totp` yang sama dengan authorize().
   */
  totpStart: ANY.mutation(async ({ ctx }) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: ctx.user.id },
      select: { email: true, totpEnabledAt: true },
    })
    if (user.totpEnabledAt) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: '2FA sudah aktif. Nonaktifkan dulu untuk pendaftaran ulang.' })
    }
    const secret = newTotpSecret()
    // ponytail: Prisma.DbNull rusak di bundle Next (sentinel kehilangan
    // identitas kelas → ter-serialisasi {}); NULL ditulis lewat raw SQL.
    await prisma.$executeRaw`
      UPDATE "User" SET "totpSecret" = ${encryptSecret(secret)}, "totpLastStep" = NULL, "totpRecoveryCodes" = NULL
      WHERE id = ${ctx.user.id}
    `
    return { url: totpUrl(secret, user.email), secret }
  }),

  totpEnable: ANY.input(z.object({ code: totpCode })).mutation(async ({ ctx, input }) => {
    if (!(await totpBudget(ctx.user.id))) {
      throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Terlalu banyak percobaan. Coba beberapa menit lagi.' })
    }
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: ctx.user.id },
      select: { email: true, totpSecret: true, totpEnabledAt: true, totpLastStep: true },
    })
    if (!user.totpSecret || user.totpEnabledAt) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Mulai pendaftaran dulu lewat tombol Aktifkan.' })
    }
    const step = verifyTotpWithWindow(decryptSecret(user.totpSecret), user.email, input.code)
    if (step == null) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Kode salah. Ambil kode terbaru dari aplikasi otentikator.' })
    }
    if (user.totpLastStep != null && step <= user.totpLastStep) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Kode itu sudah terpakai — tunggu kode berikutnya.' })
    }
    const recoveryCodes = Array.from({ length: 10 }, () => newRecoveryCode())
    const hashed = await Promise.all(recoveryCodes.map((c) => bcryptHash(c, 10)))
    await prisma.user.update({
      where: { id: ctx.user.id },
      data: { totpEnabledAt: new Date(), totpLastStep: step, totpRecoveryCodes: hashed },
    })
    await prisma.auditLog.create({
      data: { userId: ctx.user.id, action: 'USER.TOTP_ENABLED', entityType: 'User', entityId: ctx.user.id, ip: ctx.ip },
    })
    // Plaintext persis sekali — dipakai sekali-kali ini saja.
    return { recoveryCodes }
  }),

  totpDisable: ANY.input(z.object({ code: totpCode })).mutation(async ({ ctx, input }) => {
    if (!(await totpBudget(ctx.user.id))) {
      throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Terlalu banyak percobaan. Coba beberapa menit lagi.' })
    }
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: ctx.user.id },
      select: { email: true, totpSecret: true, totpEnabledAt: true, totpLastStep: true },
    })
    if (!user.totpSecret || !user.totpEnabledAt) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: '2FA memang belum aktif.' })
    }
    const step = verifyTotpWithWindow(decryptSecret(user.totpSecret), user.email, input.code)
    if (step == null || (user.totpLastStep != null && step <= user.totpLastStep)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Kode salah. Ambil kode terbaru dari aplikasi otentikator.' })
    }
    // ponytail: Prisma.DbNull rusak di bundle Next (lihat totpStart) — raw SQL.
    await prisma.$executeRaw`
      UPDATE "User" SET "totpSecret" = NULL, "totpEnabledAt" = NULL, "totpLastStep" = NULL, "totpRecoveryCodes" = NULL
      WHERE id = ${ctx.user.id}
    `
    await prisma.auditLog.create({
      data: { userId: ctx.user.id, action: 'USER.TOTP_DISABLED', entityType: 'User', entityId: ctx.user.id, ip: ctx.ip },
    })
    return { ok: true }
  }),

  totpRegenRecovery: ANY.input(z.object({ code: totpCode })).mutation(async ({ ctx, input }) => {
    if (!(await totpBudget(ctx.user.id))) {
      throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Terlalu banyak percobaan. Coba beberapa menit lagi.' })
    }
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: ctx.user.id },
      select: { email: true, totpSecret: true, totpEnabledAt: true, totpLastStep: true },
    })
    if (!user.totpSecret || !user.totpEnabledAt) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Aktifkan 2FA dulu.' })
    }
    const step = verifyTotpWithWindow(decryptSecret(user.totpSecret), user.email, input.code)
    if (step == null || (user.totpLastStep != null && step <= user.totpLastStep)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Kode salah. Ambil kode terbaru dari aplikasi otentikator.' })
    }
    const recoveryCodes = Array.from({ length: 10 }, () => newRecoveryCode())
    const hashed = await Promise.all(recoveryCodes.map((c) => bcryptHash(c, 10)))
    await prisma.user.update({
      where: { id: ctx.user.id },
      data: { totpRecoveryCodes: hashed, totpLastStep: step },
    })
    return { recoveryCodes }
  }),
})
