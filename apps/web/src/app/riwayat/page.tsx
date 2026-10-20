import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { AppShell } from '@/components/layout/app-shell'
import { STUDENT_NAV } from '@/lib/nav'
import { RiwayatPanel } from '@/components/student/riwayat-panel'

export const dynamic = 'force-dynamic'

/**
 * /riwayat — halaman mahasiswa: riwayat ujian + bukti jawaban. Middleware
 * sudah membatasi ke STUDENT; widgetesk dibangun dari tRPC exam.getHistory.
 * Kerangka AppShell agar konsisten dengan tampilan utama web.
 */
export default async function RiwayatPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login')

  return (
    <AppShell
      role="STUDENT"
      userName={session.user.name ?? 'Peserta'}
      userTitle="Peserta Ujian"
      nav={STUDENT_NAV}
    >
      <div className="mx-auto w-full max-w-4xl px-space-md py-space-lg">
        <div className="flex flex-col gap-1.5 pb-space-md">
          <h1 className="text-headline-md text-on-surface">Riwayat Ujian</h1>
          <p className="text-body-sm text-on-surface-variant">
            Semua sesi yang sudah Anda kirim. Skor tampil hanya setelah pengampu merilis hasil
            dan paket Tampil-skor aktif. Bukti jawaban dapat diunduh per baris.
          </p>
        </div>
        <RiwayatPanel />
      </div>
    </AppShell>
  )
}
