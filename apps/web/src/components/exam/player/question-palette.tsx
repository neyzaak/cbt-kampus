'use client'

/**
 * QuestionPalette — drawer kanan (referensi): judul + counter terjawab,
 * progress bar, matriks nomor 5-kolom dengan 4 state (terjawab biru,
 * ragu-ragu amber + bendera sudut, belum dijawab abu, aktif ring),
 * legenda, tombol tinjau, dan kartu lembar acuan.
 */
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import type { PlayerSection } from '../types'

type QuestionPaletteProps = {
  sections: PlayerSection[]
  currentQuestionId: string | null
  onSelect: (questionVersionId: string) => void
  /** Judul kartu lembar acuan (opsional — disembunyikan bila kosong). */
  referenceTitle?: string
  referenceSubtitle?: string
  onReviewAll?: () => void
  disabled?: boolean
}

export function QuestionPalette({
  sections,
  currentQuestionId,
  onSelect,
  referenceTitle,
  referenceSubtitle,
  onReviewAll,
  disabled = false,
}: QuestionPaletteProps) {
  const flat = useMemo(
    () => sections.flatMap((s) => s.questions.map((q) => q.questionVersionId)),
    [sections],
  )
  const answered = sections.reduce(
    (n, s) => n + s.questions.filter((q) => q.answered).length,
    0,
  )
  const flagged = sections.reduce((n, s) => n + s.questions.filter((q) => q.flagged).length, 0)
  const unanswered = flat.length - answered
  const progress = flat.length === 0 ? 0 : Math.round((answered / flat.length) * 100)

  let running = 0

  return (
    <div className="flex flex-col gap-space-md">
      {/* Kartu navigator */}
      <div className="flex flex-col gap-space-md rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-title-md text-on-surface">Nomor Soal</span>
            <span className="text-label-sm text-on-surface-variant">
              Total {flat.length} Soal Evaluasi
            </span>
          </div>
          <div className="text-right">
            <span className="text-title-lg font-bold text-primary">{answered}</span>
            <span className="text-label-md text-on-surface-variant"> / {flat.length}</span>
            <span className="block text-label-sm font-medium text-secondary">Terjawab</span>
          </div>
        </div>

        <div
          className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
          role="progressbar"
          aria-valuenow={answered}
          aria-valuemin={0}
          aria-valuemax={flat.length}
        >
          <div className="h-full rounded-full bg-primary-container" style={{ width: `${progress}%` }} />
        </div>

        <div aria-label="Matriks Nomor Soal" role="grid" className="grid grid-cols-5 gap-1.5 pt-space-xs">
          {flat.map((id) => {
            const n = ++running
            const q = sections.flatMap((s) => s.questions).find((x) => x.questionVersionId === id)!
            const isCurrent = id === currentQuestionId
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(id)}
                aria-label={`Soal ${n}${q.answered ? ', terjawab' : ', belum dijawab'}${q.flagged ? ', ditandai ragu-ragu' : ''}${isCurrent ? ', sedang aktif' : ''}`}
                className={cn(
                  'relative flex h-10 w-full items-center justify-center rounded-lg text-label-md transition-all',
                  q.answered
                    ? 'bg-primary-container font-bold text-white shadow-xs'
                    : 'bg-surface-container-high font-medium text-on-surface hover:bg-surface-variant',
                  q.flagged && 'bg-tertiary font-bold text-white',
                  isCurrent && 'shadow-md ring-2 ring-primary-fixed-dim ring-offset-2',
                  disabled && 'pointer-events-none opacity-60',
                )}
              >
                {n}
                {q.flagged && (
                  <span
                    className="absolute -right-1 -top-1 flex size-3.5 items-center justify-center rounded-full bg-surface-container-lowest text-tertiary shadow"
                    aria-hidden="true"
                  >
                    <span
                      className="material-symbols-outlined text-[10px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      flag
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Legenda */}
        <div className="flex flex-col gap-2 border-t border-surface-container-high pt-space-xs text-label-sm text-on-surface-variant">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="size-3.5 rounded bg-primary-container" aria-hidden="true" />
              <span>Terjawab</span>
            </div>
            <span className="font-bold text-on-surface">{answered}</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="size-3.5 rounded bg-tertiary" aria-hidden="true" />
              <span>Ragu-ragu</span>
            </div>
            <span className="font-bold text-tertiary">{flagged}</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="size-3.5 rounded bg-surface-container-high" aria-hidden="true" />
              <span>Belum Dijawab</span>
            </div>
            <span className="font-bold text-on-surface-variant">{unanswered}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onReviewAll}
          disabled={disabled}
          className="mt-space-xs flex items-center justify-center gap-1.5 rounded-lg bg-surface-container py-2.5 text-label-md text-primary transition-colors hover:bg-surface-container-high disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">fact_check</span>
          Tinjau Semua Jawaban
        </button>
      </div>

      {/* Lembar acuan */}
      {referenceTitle && (
        <div className="flex items-center justify-between rounded-xl bg-surface-container-lowest p-space-md shadow-sm">
          <div className="flex items-center gap-space-sm">
            <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
              menu_book
            </span>
            <div className="flex flex-col">
              <span className="text-label-md font-semibold text-on-surface">{referenceTitle}</span>
              {referenceSubtitle && (
                <span className="text-label-sm text-on-surface-variant">{referenceSubtitle}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="rounded bg-surface-container px-space-sm py-1 text-label-sm text-on-surface transition-colors hover:bg-surface-variant"
          >
            Buka
          </button>
        </div>
      )}
    </div>
  )
}
