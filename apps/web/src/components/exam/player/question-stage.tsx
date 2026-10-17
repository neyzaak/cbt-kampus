'use client'

/**
 * QuestionStage — pane kiri player: kartu kontrol (nomor/bobot/A-/A/A+),
 * kartu isi soal (stem, media, prompt, opsi — lewat slot `content`),
 * navigasi bawah, dan banner integritas akademik.
 *
 * Sub-komponen ekspor (OptionRow, CodePanel) dipakai renderer tipe soal.
 */
import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type QuestionStageProps = {
  index: number
  total: number
  points?: number
  flagged: boolean
  onFlag: () => void
  onPrev: () => void
  onNext: () => void
  canPrev: boolean
  canNext: boolean
  disabled?: boolean
  /** Stem + media + prompt + daftar opsi. */
  children: ReactNode
}

const SIZE_CLASSES = ['text-body-sm', 'text-body-md', 'text-body-lg'] as const
const SIZE_LABELS = ['A-', 'A', 'A+'] as const

export function QuestionStage({
  index,
  total,
  points,
  flagged,
  onFlag,
  onPrev,
  onNext,
  canPrev,
  canNext,
  disabled = false,
  children,
}: QuestionStageProps) {
  const [size, setSize] = useState(1)

  return (
    <div className="flex flex-col gap-space-md">
      {/* Kartu kontrol */}
      <div className="flex flex-wrap items-center justify-between gap-space-md rounded-xl bg-surface-container-lowest p-space-md shadow-sm">
        <div className="flex items-center gap-space-sm">
          <span className="rounded-lg bg-primary px-space-md py-1 text-label-lg tracking-wide text-white shadow-sm">
            Soal No. {index + 1}
          </span>
          <span className="text-body-sm text-on-surface-variant">
            dari <strong className="text-on-surface">{total} Soal</strong>
          </span>
          {points != null && (
            <span className="rounded-full bg-secondary-fixed px-space-sm py-0.5 text-label-sm text-on-secondary-fixed">
              Bobot: {points} Poin
            </span>
          )}
        </div>
        <div className="flex items-center gap-space-sm">
          <div className="flex items-center rounded-lg bg-surface-container p-0.5" role="group" aria-label="Ukuran font soal">
            {SIZE_LABELS.map((label, i) => (
              <button
                key={label}
                type="button"
                title={`Ukuran font ${label}`}
                onClick={() => setSize(i)}
                aria-pressed={size === i}
                className={cn(
                  'flex h-7 w-8 items-center justify-center rounded transition-colors',
                  SIZE_LABELS[i] === 'A-' && 'text-label-sm',
                  SIZE_LABELS[i] === 'A' && 'text-label-md',
                  SIZE_LABELS[i] === 'A+' && 'text-label-lg',
                  size === i
                    ? 'bg-primary-container font-bold text-on-primary shadow-xs'
                    : 'bg-surface-container-high text-on-surface hover:bg-surface-variant',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            title="Bookmark Soal"
            className="rounded-lg bg-surface-container-high p-1.5 text-on-surface-variant transition-colors hover:bg-surface-variant"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">bookmark</span>
          </button>
        </div>
      </div>

      {/* Kartu isi soal */}
      <article
        className={cn(
          'flex flex-col gap-space-lg rounded-2xl bg-surface-container-lowest p-space-xl shadow-sm transition-all',
          disabled && 'opacity-60',
        )}
      >
        <div className={cn('flex flex-col gap-space-md leading-relaxed transition-all', SIZE_CLASSES[size])}>
          {children}
        </div>
      </article>

      {/* Navigasi bawah */}
      <nav
        aria-label="Navigasi Soal"
        className="flex flex-col items-center justify-between gap-space-md rounded-xl bg-surface-container-lowest p-space-md shadow-sm sm:flex-row"
      >
        <button
          type="button"
          onClick={onPrev}
          disabled={!canPrev || disabled}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-surface-container-high px-space-lg py-2.5 text-label-lg text-on-surface transition-colors hover:bg-surface-variant disabled:opacity-40 sm:w-auto"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          Soal Sebelumnya
        </button>
        <button
          type="button"
          onClick={onFlag}
          disabled={disabled}
          aria-pressed={flagged}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-lg px-space-lg py-2.5 text-label-lg transition-colors disabled:opacity-50 sm:w-auto',
            flagged
              ? 'bg-tertiary-fixed text-tertiary'
              : 'bg-surface-container text-on-surface hover:bg-tertiary-fixed',
          )}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">flag</span>
          Tandai Ragu-ragu
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!canNext || disabled}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-space-xl py-2.5 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container disabled:opacity-40 sm:w-auto"
        >
          Soal Berikutnya
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
        </button>
      </nav>

      <IntegrityBanner />
    </div>
  )
}

/** Banner integritas akademik — bagian bawah pane kiri. */
export function IntegrityBanner() {
  return (
    <div className="flex items-center gap-space-md rounded-xl bg-surface-container-high p-space-md text-on-surface-variant">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-container">
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">shield</span>
      </div>
      <div className="flex flex-col">
        <span className="text-label-md font-semibold text-on-surface">
          Integritas Akademik • Sesi Terpantau
        </span>
        <span className="text-body-sm">
          Pergantian tab, jendela, atau aktivitas mencurigakan tercatat otomatis dalam log
          proctoring ujian universitas.
        </span>
      </div>
    </div>
  )
}

/**
 * OptionRow — baris pilihan bergaya referensi: badge huruf lingkaran +
 * judul + deskripsi; terpilih = latar primary-fixed + border biru.
 */
export function OptionRow({
  letter,
  title,
  description,
  selected,
  onSelect,
  disabled = false,
}: {
  letter: string
  title: string
  description?: string
  selected: boolean
  onSelect: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex w-full items-start gap-space-md rounded-xl p-space-md text-left transition-all disabled:opacity-50',
        selected
          ? 'bg-primary-fixed text-on-primary-fixed shadow-sm'
          : 'bg-surface-container-lowest hover:bg-surface-container-low',
      )}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full text-label-md',
          selected
            ? 'bg-primary-container text-white shadow-sm'
            : 'bg-surface-container-high text-on-surface-variant',
        )}
        aria-hidden="true"
      >
        {letter}
      </span>
      <span className="flex flex-col">
        <span className="text-body-md font-medium leading-snug">{title}</span>
        {description && (
          <span
            className={cn(
              'text-label-sm',
              selected ? 'text-on-primary-container' : 'text-on-surface-variant',
            )}
          >
            {description}
          </span>
        )}
      </span>
    </button>
  )
}

/** CodePanel — spesimen kode monokrom (inverse surface) ala referensi. */
export function CodePanel({
  fileName,
  code,
  footer,
}: {
  fileName: string
  code: string
  footer?: string
}) {
  return (
    <div className="flex flex-col justify-between rounded-lg bg-inverse-surface p-space-md font-mono text-inverse-on-surface shadow-xs">
      <div className="flex items-center justify-between pb-2 text-outline-variant text-label-sm">
        <span>{fileName}</span>
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">code</span>
      </div>
      <pre className="overflow-x-auto py-1 text-body-sm leading-snug">
        <code>{code}</code>
      </pre>
      {footer && (
        <div className="flex items-center gap-1.5 pt-2 text-secondary-fixed text-label-sm">
          <span className="size-1.5 rounded-full bg-secondary" aria-hidden="true" />
          {footer}
        </div>
      )}
    </div>
  )
}
