'use client'

/**
 * SubmitModal — konfirmasi akhir ujian (referensi): ikon peringatan,
 * ringkasan hitungan (Terjawab / Ragu-ragu / Kosong), aksi kembali/kumpulkan.
 */
import { Button } from '@/components/ui/button'

type SubmitModalProps = {
  open: boolean
  examTitle: string
  answered: number
  flagged: number
  blank: number
  onCancel: () => void
  onConfirm: () => void
  submitting?: boolean
}

export function SubmitModal({
  open,
  examTitle,
  answered,
  flagged,
  blank,
  onCancel,
  onConfirm,
  submitting = false,
}: SubmitModalProps) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-gutter backdrop-blur-sm"
    >
      <div className="flex w-full max-w-lg flex-col gap-space-md rounded-2xl bg-panel p-space-xl shadow-xl">
        <div className="flex items-center gap-space-md">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-error-container text-error">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">warning</span>
          </div>
          <div className="flex flex-col">
            <h2 id="submit-modal-title" className="text-title-lg font-bold leading-tight text-ink">
              Konfirmasi Selesai Ujian
            </h2>
            <span className="text-label-sm text-ink-soft">Sesi Ujian {examTitle}</span>
          </div>
        </div>

        <div className="flex flex-col gap-space-xs rounded-xl bg-panel-dim p-space-md text-body-sm text-ink">
          <p className="leading-relaxed">
            Apakah Anda yakin ingin menyelesaikan dan mengirimkan seluruh berkas
            lembar jawaban ujian ini sekarang?
          </p>
          <div className="mt-space-sm grid grid-cols-3 gap-space-sm text-center">
            <div className="rounded-lg bg-panel p-space-xs shadow-elev-1">
              <span className="block text-title-md font-bold text-action">{answered}</span>
              <span className="text-label-sm text-ink-soft">Terjawab</span>
            </div>
            <div className="rounded-lg bg-panel p-space-xs shadow-elev-1">
              <span className="block text-title-md font-bold text-tertiary">{flagged}</span>
              <span className="text-label-sm text-ink-soft">Ragu-ragu</span>
            </div>
            <div className="rounded-lg bg-panel p-space-xs shadow-elev-1">
              <span className="block text-title-md font-bold text-error">{blank}</span>
              <span className="text-label-sm text-ink-soft">Kosong</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-space-sm pt-space-xs">
          <Button variant="outline" onClick={onCancel} disabled={submitting}>
            Kembali ke Soal
          </Button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="rounded-lg bg-error px-space-xl py-2.5 text-label-md font-semibold text-white shadow-sm transition-colors hover:bg-on-error-container disabled:opacity-50"
          >
            {submitting ? 'Mengirim…' : 'Ya, Kumpulkan Jawaban'}
          </button>
        </div>
      </div>
    </div>
  )
}
