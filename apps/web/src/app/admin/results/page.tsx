import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { AppShell } from '@/components/layout/app-shell'
import { navForRole } from '@/lib/nav'
import {
  ResultsWorkspace,
  type SessionLite,
} from '@/components/lecturer/results-workspace'
import { courseScope } from '@/server/course-scope'

export const dynamic = 'force-dynamic'

/**
 * /admin/results — Hasil & Penilaian (PRD §4.7-4.8). Server component baca
 * sekali: sesi ujian dalam cakupan courseScope (dosen = yang diampu, admin =
 * seluruh); dasbor + antrean esai ditarik klien via tRPC per sesi terpilih.
 */
export default async function ResultsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/results')

  const sessionsRaw = await prisma.examSession.findMany({
    where: { package: { course: courseScope(session.user) } },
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
      nav={navForRole(session.user.role)}
    >
      <ResultsWorkspace sessions={sessions} />
    </AppShell>
  )
}
