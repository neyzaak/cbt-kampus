import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { AppShell } from '@/components/layout/app-shell'
import { navForRole } from '@/lib/nav'

/**
 * /admin — beranda dosen (PRD §4 dashboard, dilindungi middleware RBAC).
 * Satu putaran agregasi DB; kartu admin/dosen berbeda isinya tapi satu UI.
 * Bank Soal pindah ke /admin/bank.
 */
export const dynamic = 'force-dynamic'

type Card = { label: string; value: number; href?: string; hint?: string }

function StatCard({ card }: { card: Card }) {
  const body = (
    <>
      <span className="text-display-sm font-semibold tabular-nums text-on-surface">
        {card.value}
      </span>
      <span className="text-label-md text-on-surface-variant">{card.label}</span>
      {card.hint && <span className="text-label-sm text-outline-variant">{card.hint}</span>}
    </>
  )
  return card.href ? (
    <Link
      href={card.href}
      className="flex flex-col gap-1 rounded-2xl bg-surface-container-lowest p-space-lg shadow-elev-1 transition-colors hover:bg-surface-container"
    >
      {body}
    </Link>
  ) : (
    <div className="flex flex-col gap-1 rounded-2xl bg-surface-container-lowest p-space-lg shadow-elev-1">
      {body}
    </div>
  )
}

const QUICK_LINKS: Array<{ href: string; icon: string; label: string; desc: string }> = [
  { href: '/admin/bank', icon: 'edit_square', label: 'Bank Soal', desc: 'Buat & sunting butir soal' },
  { href: '/admin/packages', icon: 'inventory_2', label: 'Paket Ujian', desc: 'Susun paket & buka sesi' },
  { href: '/admin/results', icon: 'grading', label: 'Hasil & Penilaian', desc: 'Rilis nilai, korreksi esai' },
]
const ADMIN_QUICK_LINKS: Array<{ href: string; icon: string; label: string; desc: string }> = [
  { href: '/admin/institusi', icon: 'domain', label: 'Institusi', desc: 'Mata kuliah, pengampu, ruangan' },
  { href: '/admin/pengguna', icon: 'group', label: 'Pengguna', desc: 'Buat akun, ubah peran, reset sandi' },
  { href: '/admin/audit', icon: 'monitor_heart', label: 'Audit Antrean', desc: 'Webhook SIAKAD gagal + retry' },
]

export default async function AdminHomePage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/admin')
  const role = session.user.role
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN'

  let cards: Card[] = []
  let headline: string
  let courseRows: Array<{
    code: string
    name: string
    _count: { students: number; packages: number; questions: number }
  }> = []

  if (isAdmin) {
    const [users, courses, packages, attempts] = await Promise.all([
      prisma.user.count(),
      prisma.course.count(),
      prisma.examPackage.count(),
      prisma.examAttempt.count({ where: { status: 'SUBMITTED' } }),
    ])
    headline = 'Ringkasan sistem'
    cards = [
      { label: 'Pengguna terdaftar', value: users, href: '/admin/pengguna' },
      { label: 'Mata kuliah', value: courses, href: '/admin/institusi' },
      { label: 'Paket ujian', value: packages, href: '/admin/packages' },
      { label: 'Menunggu penilaian', value: attempts, href: '/admin/results' },
    ]
  } else {
    const courses = await prisma.course.findMany({
      where: { lecturers: { some: { id: session.user.id } } },
      select: {
        code: true,
        name: true,
        _count: { select: { students: true, packages: true, questions: true } },
      },
      orderBy: { code: 'asc' },
    })
    const pending = await prisma.examAttempt.count({
      where: {
        status: 'SUBMITTED',
        session: { package: { course: { lecturers: { some: { id: session.user.id } } } } },
      },
    })
    headline = courses.length > 0 ? 'Ringkasan mata kuliah diampu' : 'Ringkasan'
    courseRows = courses
    cards = [
      { label: 'Mata kuliah diampu', value: courses.length },
      { label: 'Total soal bank', value: courses.reduce((s, c) => s + c._count.questions, 0), href: '/admin/bank' },
      { label: 'Paket ujian', value: courses.reduce((s, c) => s + c._count.packages, 0), href: '/admin/packages' },
      { label: 'Esai menunggu korreksi', value: pending, href: '/admin/results', hint: 'sesi terkirim' },
    ]
  }

  return (
    <AppShell
      role={role}
      userName={session.user.name ?? 'Dosen'}
      userTitle={isAdmin ? 'Administrator' : 'Dosen Pengampu'}
      nav={navForRole(role)}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-space-lg">
        <div>
          <h1 className="text-headline-md text-on-surface">
            Selamat datang, {session.user.name ?? 'Dosen'}
          </h1>
          <p className="text-body-sm text-on-surface-variant">{headline}</p>
        </div>

        <div className="grid grid-cols-2 gap-space-md md:grid-cols-4">
          {cards.map((c) => (
            <StatCard key={c.label} card={c} />
          ))}
        </div>

        {!isAdmin && (
          <section>
            <h2 className="text-title-md text-on-surface">Mata kuliah diampu</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {courseRows.map((c) => (
                <li
                  key={c.code}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1"
                >
                  <div className="min-w-0">
                    <span className="block text-label-md font-semibold text-on-surface">
                      {c.code} — {c.name}
                    </span>
                    <span className="text-label-sm text-on-surface-variant">
                      {c._count.questions} soal · {c._count.packages} paket · {c._count.students}{' '}
                      mahasiswa
                    </span>
                  </div>
                  <Link
                    href="/admin/bank"
                    className="rounded-full bg-primary-container px-3 py-1.5 text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary-fixed"
                  >
                    Buka Bank Soal
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="text-title-md text-on-surface">Tindakan cepat</h2>
          <div className="mt-2 grid grid-cols-1 gap-space-md sm:grid-cols-3">
            {(isAdmin ? [...QUICK_LINKS, ...ADMIN_QUICK_LINKS] : QUICK_LINKS).map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="flex items-start gap-3 rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1 transition-colors hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[24px] text-action">{l.icon}</span>
                <span className="min-w-0">
                  <span className="block text-label-lg font-semibold text-on-surface">{l.label}</span>
                  <span className="text-label-sm text-on-surface-variant">{l.desc}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
