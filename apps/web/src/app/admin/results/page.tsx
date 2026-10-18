import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { AppShell, type NavItem } from '@/components/layout/app-shell'
import {
  ResultsWorkspace,
  type SessionLite,
} from '@/components/lecturer/results-workspace'

export const dynamic = 'force-dynamic'

const NAV: NavItem[] = [
  { href: '/admin', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

/**
 * /admin/results — Hasil & Penilaian (PRD §4.7-4.8). Server component baca
 * sekali: sesi ujian milik mata kuliah yang diampu; dasbor + antrean esai
 * ditarik klien via tRPC per sesi terpilih.
 */
export default async function ResultsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/results')

  const sessionsRaw = await prisma.examSession.findMany({
    where: { package: { course: { lecturers: { some: { id: session.user.id } } } } },
    orderBy: { startedAt: 'desc' },
    select: {
      id: true,
      status: true,
      startedAt: true,
      package: { select: { title: true, course: { select: { code: true } } } },
      room: { select: { code: true } },
    },
    take: 50,
  })

  const sessions: SessionLite[] = sessionsRaw.map((s) => ({
    id: s.id,
    label: `${s.package.course.code} · ${s.package.title} · ${s.room.code}`,
    status: s.status,
  }))

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Dosen'}
      userTitle="Hasil & Penilaian"
      nav={NAV}
    >
      <ResultsWorkspace sessions={sessions} />
    </AppShell>
  )
}
