import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { examSettingsSchema } from '@/lib/exam-settings'
import { AppShell } from '@/components/layout/app-shell'
import { navForRole } from '@/lib/nav'
import {
  PackageManager,
  type CourseLite,
  type PackageLite,
  type QuestionLite,
} from '@/components/lecturer/package-manager'
import { courseScope } from '@/server/course-scope'

export const dynamic = 'force-dynamic'

/**
 * /admin/packages — Paket Ujian (PRD §4.2-4.3). Server component: satu kali
 * baca DB (courses + packages + active session + bank soal), lalu semua
 * interaksi lewat PackageManager (client) via tRPC. Tanpa UI: daftar jujur.
 */
export default async function PackagesPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/packages')

  const courses = await prisma.course.findMany({
    where: courseScope(session.user),
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true },
  })
  const courseIds = courses.map((c) => c.id)

  const [packagesRaw, questionsRaw, rooms, proctors] = await Promise.all([
    prisma.examPackage.findMany({
      where: { courseId: { in: courseIds } },
      orderBy: { createdAt: 'desc' },
      include: {
        sections: { include: { _count: { select: { questions: true } } } },
        sessions: {
          where: { status: 'ACTIVE' },
          select: { id: true, room: { select: { code: true } } },
        },
      },
    }),
    prisma.question.findMany({
      where: { courseId: { in: courseIds } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, courseId: true, currentVersion: { select: { id: true, type: true, stem: true } } },
    }),
    prisma.room.findMany({ orderBy: { code: 'asc' }, select: { code: true, name: true } }),
    prisma.user.findMany({
      where: { role: 'PROCTOR', isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
  ])

  const packagesList: PackageLite[] = packagesRaw.map((p) => ({
    id: p.id,
    courseId: p.courseId,
    title: p.title,
    status: p.status,
    settings: examSettingsSchema.parse(p.settings),
    sectionCount: p.sections.length,
    questionCount: p.sections.reduce((n, s) => n + s._count.questions, 0),
    sessionId: p.sessions[0]?.id ?? null,
    roomCode: p.sessions[0]?.room.code ?? null,
  }))

  const questionsByCourse: Record<string, QuestionLite[]> = {}
  for (const q of questionsRaw) {
    ;(questionsByCourse[q.courseId] ??= []).push({
      id: q.id,
      currentVersionId: q.currentVersion?.id ?? null,
      stem: q.currentVersion?.stem ?? '(tanpa versi)',
      type: q.currentVersion?.type ?? '?',
    })
  }

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Dosen'}
      userTitle="Paket Ujian"
      nav={navForRole(session.user.role)}
    >
      <PackageManager
        courses={courses}
        packages={packagesList}
        questionsByCourse={questionsByCourse}
        rooms={rooms}
        proctors={proctors}
      />
    </AppShell>
  )
}
