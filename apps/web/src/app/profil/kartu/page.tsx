/**
 * /profil/kartu — kartu pengawas/pengajar siap cetak (PRD profil pengajar).
 * Komponen server baca sesi + DB sekali; kartu identik gaya profil UI dan
 * mencetak via window.print (tanpa pdf lib — cukup dev & real use).
 */
import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { PrintButton } from '@/components/profil/print-button'

export const dynamic = 'force-dynamic'

const AUTHORITY: Record<string, string> = {
  LECTURER: 'Dosen Pengampu Ujian',
  ADMIN: 'Administrator CBT',
  SUPER_ADMIN: 'Super Administrator',
  PROCTOR: 'Proktor Ruangan',
}

export default async function KartuPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/profil/kartu')
  const user = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!user) redirect('/login')

  const initials = (user.name ?? '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-surface-container p-space-lg">
      <div className="kartu-print w-[420px] overflow-hidden rounded-2xl bg-surface-container-lowest shadow-elev-3">
        <div className="flex items-center gap-3 bg-primary-container px-5 py-4 text-on-primary-container">
          <span className="material-symbols-outlined text-[26px]">school</span>
          <div>
            <p className="text-title-md font-semibold">CBT Kampus</p>
            <p className="text-label-sm">Universitas Digital Nusantara</p>
          </div>
        </div>
        <div className="flex items-start gap-4 p-5">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-title-lg font-semibold text-on-secondary-container">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-title-lg text-on-surface">{user.name}</p>
            <p className="text-label-md text-action">{AUTHORITY[user.role] ?? user.role}</p>
            <p className="mt-1 text-label-sm text-on-surface-variant">
              {user.role} · {user.nim ? 'NIM/NIP ' + user.nim : 'NIM/NIP —'}
            </p>
            <p className="text-label-sm text-on-surface-variant">{user.email}</p>
          </div>
        </div>
        <div className="border-t border-line px-5 py-3 text-label-sm text-on-surface-variant">
          Kartu resmi pengawasan CBT — berlaku bersama kartu kampus asli.
        </div>
      </div>
      <PrintButton />
    </div>
  )
}
