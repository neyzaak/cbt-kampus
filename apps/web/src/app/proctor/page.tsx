import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { AppShell } from '@/components/layout/app-shell'
import type { NavItem } from '@/lib/nav'
import { ProctorDashboard } from '@/components/proctor/proctor-dashboard'

/**
 * /proctor — beranda proktor (dilindungi middleware RBAC).
 *
 * Mengambil sesi ujian AKTIF milik proktor ini (ADMIN: semua sesi) lalu
 * merender dashboard live (polling proctor.getDashboard). Belum ada sesi
 * aktif → keadaan kosong yang jujur, bukan dashboard palsu.
 */
export const dynamic = 'force-dynamic'

const NAV: NavItem[] = [
  { href: '/proctor', label: 'Pengawasan Ujian', icon: 'shield_person' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

export default async function ProctorPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/proctor')

  const isAdmin = session.user.role === 'ADMIN' || session.user.role === 'SUPER_ADMIN'

  const active = await prisma.examSession.findFirst({
    where: { status: 'ACTIVE', ...(isAdmin ? {} : { proctorId: session.user.id }) },
    orderBy: { startedAt: 'desc' },
    include: { package: { include: { course: true } }, room: true },
  })

  return (
    <AppShell
      role={session.user.role}
      userName={session.user.name ?? 'Proktor'}
      userTitle="Pengawas Ruang CBT"
      nav={NAV}
    >
      {active ? (
        <ProctorDashboard
          courseTitle={`${active.package.course.name} — ${active.package.title}`}
          room={active.room.name}
          endsAt={active.endedAt ?? undefined}
          sessionId={active.id}
        />
      ) : (
        <div className="rounded-2xl bg-surface-container-lowest p-8 text-center shadow-elev-1">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant">
            event_busy
          </span>
          <h1 className="mt-2 text-title-lg text-on-surface">Belum ada sesi ujian aktif</h1>
          <p className="mx-auto mt-1 max-w-md text-body-md text-on-surface-variant">
            Dashboard pengawasan muncul otomatis begitu ada sesi berstatus{' '}
            <strong className="font-semibold text-on-surface">ACTIVE</strong> di ruang yang Anda
            awasi. Untuk demo dengan data, minta admin mengaktifkan sesi ujian.
          </p>
        </div>
      )}
    </AppShell>
  )
}
