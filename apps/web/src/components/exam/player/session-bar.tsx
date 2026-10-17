'use client'

/**
 * SessionBar — bar operasional kedua (sticky di bawah app bar):
 * konteks sesi (mata kuliah, NIM, nama) + pill SISA WAKTU besar +
 * aksi cepat Ragu-ragu dan Selesai Ujian.
 */
import { cn } from '@/lib/utils'

type SessionBarProps = {
  courseTitle: string
  sesiLabel?: string
  nim?: string
  studentName?: string
  remainingText: string
  flagged: boolean
  onFlag: () => void
  onSubmit: () => void
  disabled?: boolean
}

export function SessionBar({
  courseTitle,
  sesiLabel,
  nim,
  studentName,
  remainingText,
  flagged,
  onFlag,
  onSubmit,
  disabled = false,
}: SessionBarProps) {
  return (
    <section className="sticky top-16 z-30 w-full border-b border-border bg-surface-container-lowest shadow-sm backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-space-md px-gutter py-space-sm">
        {/* Konteks akademik */}
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-space-xs">
            <span className="truncate text-title-md text-on-surface">{courseTitle}</span>
            {sesiLabel && (
              <span className="rounded bg-surface-container-high px-space-xs py-0.5 text-label-sm uppercase tracking-wide text-on-surface">
                {sesiLabel}
              </span>
            )}
          </div>
          {(nim || studentName) && (
            <div className="flex items-center gap-space-xs text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">badge</span>
              {nim && (
                <span>
                  NIM: <strong className="font-semibold text-on-surface">{nim}</strong>
                </span>
              )}
              {nim && studentName && <span className="text-outline-variant">•</span>}
              {studentName && <span>{studentName}</span>}
            </div>
          )}
        </div>

        {/* Countdown besar */}
        <div
          className="flex items-center gap-space-sm rounded-xl bg-tertiary-fixed px-space-md py-1.5 text-on-tertiary-fixed shadow-sm"
          role="timer"
          aria-label={`Sisa waktu ujian ${remainingText}`}
        >
          <div className="flex size-7 items-center justify-center rounded-lg bg-tertiary-container text-on-tertiary-container">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">hourglass_top</span>
          </div>
          <div className="flex flex-col">
            <span className="text-label-sm font-semibold uppercase leading-none tracking-wider text-tertiary">
              Sisa Waktu
            </span>
            <span className="font-mono text-title-lg font-bold leading-tight tracking-wider text-tertiary">
              {remainingText}
            </span>
          </div>
          <span className="ml-1 size-2 animate-ping rounded-full bg-tertiary" aria-hidden="true" />
        </div>

        {/* Aksi cepat */}
        <div className="flex items-center gap-space-sm">
          <button
            type="button"
            onClick={onFlag}
            disabled={disabled}
            aria-pressed={flagged}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-space-md py-2 text-label-md transition-colors disabled:opacity-50',
              flagged
                ? 'bg-tertiary-fixed text-tertiary'
                : 'bg-surface-container-high text-on-surface hover:bg-surface-variant',
            )}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">flag</span>
            <span className="hidden sm:inline">Ragu-ragu</span>
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={disabled}
            className="flex items-center gap-1.5 rounded-lg bg-error px-space-md py-2 text-label-md text-white shadow-sm transition-colors hover:bg-on-error-container disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
            <span>Selesai Ujian</span>
          </button>
        </div>
      </div>
    </section>
  )
}
