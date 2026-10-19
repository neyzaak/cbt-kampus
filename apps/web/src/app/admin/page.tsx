import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { AppShell, type NavItem } from '@/components/layout/app-shell'
import { BankWorkspace } from '@/components/lecturer/bank-workspace'

/**
 * /admin — beranda dosen (dilindungi middleware RBAC).
 *
 * Untuk sekarang isinya langsung Bank Soal: editor pertanyaan yang sudah
 * tersambung ke api.question.create untuk mata kuliah pertama dosen ini.
 * (Beranda statistik + daftar bank soal menyusul; halaman ini sengaja
 * hanya memakai alur yang benar-benar sudah jalan.)
 */
export const dynamic = 'force-dynamic'

const NAV: NavItem[] = [
  { href: '/admin', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

export default async function AdminPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin')

  const course = await prisma.course.findFirst({
    where: { lecturers: { some: { id: session.user.id } } },
    orderBy: { code: 'asc' },
  })

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Dosen'}
      userTitle={course ? `Pengampu ${course.code}` : 'Dosen'}
      nav={NAV}
    >
      {course ? (
        <BankWorkspace
          courseId={course.id}
          courseName={`${course.code} - ${course.name}`}
        />
      ) : (
        <div className="rounded-2xl bg-surface-container-lowest p-8 text-center shadow-elev-1">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant">
            school
          </span>
          <h1 className="mt-2 text-title-lg text-on-surface">Belum ada mata kuliah</h1>
          <p className="mx-auto mt-1 max-w-md text-body-md text-on-surface-variant">
            Akun ini belum ditugaskan sebagai pengampu mata kuliah mana pun, jadi bank soal belum
            bisa dibuka. Admin dapat menautkan mata kuliah ke akun Anda.
          </p>
        </div>
      )}
    </AppShell>
  )
}
