import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { AppShell } from '@/components/layout/app-shell'
import { navForRole } from '@/lib/nav'
import { BankWorkspace } from '@/components/lecturer/bank-workspace'
import { courseScope } from '@/server/course-scope'

/**
 * /admin/bank — Bank Soal (dipindah dari /admin setelah beranda dibuat;
 * dilindungi middleware RBAC /admin/*). Mata kuliah pertama: pengampu melihat
 * miliknya, ADMIN/SUPER_ADMIN melihat seluruh katalog (courseScope).
 */
export const dynamic = 'force-dynamic'

export default async function BankPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/bank')

  const course = await prisma.course.findFirst({
    where: courseScope(session.user),
    orderBy: { code: 'asc' },
  })

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Dosen'}
      userTitle={course ? `Pengampu ${course.code}` : 'Dosen'}
      nav={navForRole(session.user.role)}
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
