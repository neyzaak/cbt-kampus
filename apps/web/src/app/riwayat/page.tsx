import { AppShell } from '@/components/layout/app-shell'
import { RiwayatPanel } from '@/components/student/riwayat-panel'

export const dynamic = 'force-dynamic'

/**
 * /riwayat — halaman mahasiswa: riwayat ujian + bukti jawaban. Middleware
 * sudah membatasi ke STUDENT; widgetesk dibangun dari tRPC exam.getHistory.
 */
export default function RiwayatPage() {
  return (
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
  )
}
