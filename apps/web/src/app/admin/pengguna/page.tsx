import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { AppShell, type NavItem } from '@/components/layout/app-shell'
import { UsersPanel } from '@/components/admin/users-panel'

export const dynamic = 'force-dynamic'

const NAV: NavItem[] = [
  { href: '/admin', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/admin/pengguna', label: 'Pengguna', icon: 'group' },
  { href: '/admin/institusi', label: 'Institusi', icon: 'domain' },
  { href: '/admin/audit', label: 'Audit Antrean', icon: 'monitor_heart' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

/**
 * /admin/pengguna — manajemen pengguna (ADMIN/SUPER_ADMIN): pencarian,
 * buat akun, ubah peran, reset sandi, nonaktifkan (never delete).
 */
export default async function UsersPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/pengguna')
  if (!['ADMIN', 'SUPER_ADMIN'].includes(session.user.role)) redirect('/admin')

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Admin'}
      userTitle="Manajemen Pengguna"
      nav={NAV}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-space-md">
        <div>
          <h1 className="text-headline-md text-on-surface">Pengguna</h1>
          <p className="text-body-sm text-on-surface-variant">
            Buat akun, ubah peran, reset sandi, nonaktifkan. Tautan dosen/mahasiswa ke mata
            kuliah ada di halaman Institusi.
          </p>
        </div>
        <UsersPanel />
      </div>
    </AppShell>
  )
}
