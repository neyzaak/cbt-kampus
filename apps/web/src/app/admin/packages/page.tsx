import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { examSettingsSchema } from '@/lib/exam-settings'
import { AppShell, type NavItem } from '@/components/layout/app-shell'
import {
  PackageManager,
  type CourseLite,
  type PackageLite,
  type QuestionLite,
} from '@/components/lecturer/package-manager'

export const dynamic = 'force-dynamic'

const NAV: NavItem[] = [
  { href: '/admin', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

/**
 * /admin/packages — Paket Ujian (PRD §4.2-4.3). Server component: satu kali
 * baca DB (courses + packages + active session + bank soal), lalu semua
 * interaksi lewat PackageManager (client) via tRPC. Tanpa UI: daftar jujur.
 */
export default async function PackagesPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin/packages')

  const courses = await prisma.course.findMany({
    where: { lecturers: { some: { id: session.user.id } } },
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true },
  })
  const courseIds = courses.map((c) => c.id)

  const [packagesRaw, questionsRaw, rooms] = await Promise.all([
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
      nav={NAV}
    >
      <PackageManager
        courses={courses}
        packages={packagesList}
        questionsByCourse={questionsByCourse}
        rooms={rooms}
      />
    </AppShell>
  )
}
