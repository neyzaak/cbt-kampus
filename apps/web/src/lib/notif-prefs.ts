/**
 * Preferensi notifikasi in-app (tab Profil — "Notifikasi & Preferensi
 * Sistem"). Hanya kejadian yang BENAR-BENAR mengirim notifikasi yang punya
 * saklar:  hasil ujian dirilis (peserta) & penugasan pengampu (dosen).
 * Tidak ada saklar untuk peristiwa yang tidak ada — tombol mati itu bohong.
 * Modul biasa (server-safe) — dipakai server component dan tRPC.
 */
import { z } from 'zod'
import type { Prisma } from '@cbt/db'

export type NotifPrefs = {
  /** Tab/profil: saya menerima notifikasi saat skor ujianku dirilis. */
  resultRelease: boolean
  /** Dosen/Admin: saya menerima notifikasi saat ditetapkan pengampu. */
  lecturerAssign: boolean
}

export const DEFAULT_NOTIF_PREFS: NotifPrefs = {
  resultRelease: true,
  lecturerAssign: true,
}

/** Masukan dari UI: kedua nilai wajib ada (toggle dengan nilai awal). */
export const notifPrefsSchema = z.object({
  resultRelease: z.boolean(),
  lecturerAssign: z.boolean(),
})

/** Nilai tersimpan JSON user → NotifPrefs; null/jatuh = default semua on. */
export function parseNotifPrefs(
  raw: Prisma.JsonValue | null,
): NotifPrefs {
  if (raw == null) return DEFAULT_NOTIF_PREFS
  const p = notifPrefsSchema.safeParse(raw)
  return p.success ? p.data : DEFAULT_NOTIF_PREFS
}
