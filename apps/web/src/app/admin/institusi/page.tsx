import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { AppShell, type NavItem } from '@/components/layout/app-shell'
import { InstitusiPanel } from '@/components/admin/institusi-panel'

export const dynamic = 'force-dynamic'

const NAV: NavItem[] = [
  { href: '/admin', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/admin/institusi', label: 'Institusi', icon: 'domain' },
  { href: '/admin/audit', label: 'Audit Antrean', icon: 'monitor_heart' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

/**
 * /admin/institusi — data institusi (ADMIN/SUPER_ADMIN): CRUD mata kuliah
 * + taut pengampu via email + CRUD ruangan. Data ini dulu hanya hidup dari
 * seed; sekarang tervalidasi di UI dengan audit log penuh.
 */
export default async function InstitusiPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/institusi')
  if (!['ADMIN', 'SUPER_ADMIN'].includes(session.user.role)) redirect('/admin')

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Admin'}
      userTitle="Data Institusi"
      nav={NAV}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-space-lg">
        <div>
          <h1 className="text-headline-md text-on-surface">Mata Kuliah &amp; Ruangan</h1>
          <p className="text-body-sm text-on-surface-variant">
            Tambah mata kuliah (kode, nama, semester) dan tautkan pengampu via email, kelola
            ruangan ujian. Ruangan yang masih dipakai sesi aktif tidak boleh dihapus.
          </p>
        </div>
        <InstitusiPanel />
      </div>
    </AppShell>
  )
}
