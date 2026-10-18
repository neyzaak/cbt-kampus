import type { Metadata } from 'next'
import { prisma } from '@cbt/db'
import { redis } from '@/server/redis'
import { LoginPortal, type StackStatus } from '@/components/auth/login-portal'

export const metadata: Metadata = {
  title: 'Masuk — CBT Kampus',
}

/**
 * Halaman masuk — portal penuh (referensi: login_portal).
 *
 * Server-side probe: status strip menampilkan hasil cek DB + Redis NYATA
 * (bukan angka dummy seperti reference), dengan batas waktu 1,5 detik agar
 * halaman login tidak pernah gantung saat infra mati. Sisanya (banner
 * pengumuman, sparkline, kartu lab, helpdesk) salinan salinan statis
 * reference — konten staging, bukan klaim sistem.
 */
async function probe(p: Promise<unknown>): Promise<{ ok: boolean; ms: number }> {
  const t0 = Date.now()
  try {
    await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1_500))])
    return { ok: true, ms: Date.now() - t0 }
  } catch {
    return { ok: false, ms: 0 }
  }
}

export default async function LoginPage() {
  const [db, queue] = await Promise.all([probe(prisma.$queryRaw`SELECT 1`), probe(redis.ping())])
  const status: StackStatus = { db, queue, checkedAt: new Date() }

  return <LoginPortal status={status} />
}
