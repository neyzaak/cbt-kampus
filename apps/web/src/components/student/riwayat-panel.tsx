'use client'

/**
 * RiwayatPanel — riwayat ujian mahasiswa (PRD A4.8): semua attempt selesai;
 * skor tampil hanya bila hasil dirilis pengampu + settings.showScore
 * (kalau tidak → "Belum dirilis", jujur, bukan 0). Tiap baris bisa
 * diunduh sebagai bukti jawaban CSV.
 */
import { api } from '@/api/trpc'

const STATUS: Record<string, { label: string; cls: string }> = {
  SUBMITTED: { label: 'Teririm', cls: 'bg-secondary-container text-on-secondary-container' },
  GRADED: { label: 'Dinilai', cls: 'bg-secondary-container text-on-secondary-container' },
  DISQUALIFIED: { label: 'Didiskualifikasi', cls: 'bg-error-container text-on-error-container' },
}

export function RiwayatPanel() {
  const list = api.exam.getHistory.useQuery()

  if (list.isPending) {
    return <p className="text-body-md text-on-surface-variant">Memuat riwayat…</p>
  }
  if (list.isError) {
    return <p className="text-body-md text-error" role="alert">{list.error.message}</p>
  }
  if (list.data.length === 0) {
    return (
      <p className="rounded-xl bg-surface-container-lowest p-space-lg text-center text-body-md text-on-surface-variant shadow-elev-1">
        Belum ada riwayat — ujian yang sudah dikirim akan muncul di sini.
      </p>
    )
  }

  return (
    <ul className="flex flex-col gap-2">
      {list.data.map((h) => {
        const st = STATUS[h.status] ?? { label: h.status, cls: 'bg-surface-container text-on-surface-variant' }
        return (
          <li
            key={h.attemptId}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1"
          >
            <div className="min-w-0">
              <p className="text-title-md text-on-surface">{h.title}</p>
              <p className="text-label-sm text-on-surface-variant">
                Dikirim {new Date(h.submittedAt).toLocaleString('id-ID')}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-label-sm text-on-surface-variant">Skor:</span>
              {h.score != null ? (
                <span className="text-title-md font-semibold text-pine">{h.score.toFixed(1)}</span>
              ) : (
                <span className="text-label-md text-on-surface-variant">Belum dirilis</span>
              )}
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-label-sm font-semibold ${st.cls}`}>
                {st.label}
              </span>
              <a
                href={`/api/export/attempts/${h.attemptId}`}
                download
                title="Unduh bukti jawaban (CSV)"
                className="flex items-center gap-1 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-label-md text-action shadow-elev-1 transition-colors hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                Bukti CSV
              </a>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
