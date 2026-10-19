'use client'

/**
 * PlayerHeader — app bar atas (referensi: exam_player_ui, bar pertama):
 * logo + chip mata kuliah + tab Exam/Reference/Review + timer pill +
 * indikator auto-save + identitas + tombol Submit.
 */
import { cn } from '@/lib/utils'
import type { SaveStatus } from '../types'

const SAVE_LABEL: Record<SaveStatus, string> = {
  saved: 'Tersimpan',
  saving: 'Menyimpan…',
  offline: 'Offline',
}
const SAVE_DOT: Record<SaveStatus, string> = {
  saved: 'bg-secondary',
  saving: 'bg-tertiary animate-pulse',
  offline: 'bg-error',
}

export type PlayerTab = 'exam' | 'reference' | 'review'

type PlayerHeaderProps = {
  courseCode?: string
  courseTitle: string
  activeTab: PlayerTab
  onTabChange: (tab: PlayerTab) => void
  timerText: string
  saveStatus: SaveStatus
  userName: string
  userId?: string
  onSubmit: () => void
  submitDisabled?: boolean
  /** Tab Reference hanya bila pengampu mengisi lembar acuan. */
  showReference: boolean
  /** Tab Review dinonaktifkan pengampu (PRD 4.2). */
  showReview: boolean
}

const TABS: Array<{ id: PlayerTab; label: string }> = [
  { id: 'exam', label: 'Exam' },
  { id: 'reference', label: 'Reference' },
  { id: 'review', label: 'Review' },
]

export function PlayerHeader({
  courseCode,
  courseTitle,
  activeTab,
  onTabChange,
  timerText,
  saveStatus,
  userName,
  userId,
  onSubmit,
  submitDisabled = false,
  showReference,
  showReview,
}: PlayerHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-panel shadow-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-gutter">
        <div
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container"
        >
          <span className="material-symbols-outlined text-[20px]">school</span>
        </div>
        <div className="hidden shrink-0 flex-col leading-tight sm:flex">
          <span className="text-label-lg font-bold text-ink">CBT Kampus</span>
          <span className="text-[10px] text-ink-soft">Assessment Suite</span>
        </div>

        <div className="mx-1 hidden h-8 w-px bg-outline-variant sm:block" aria-hidden="true" />

        <div className="hidden min-w-0 items-center gap-2 md:flex">
          {courseCode && (
            <span className="shrink-0 rounded bg-primary-fixed px-2 py-0.5 text-label-md font-semibold text-on-primary-fixed-variant">
              {courseCode}
            </span>
          )}
          <span className="truncate text-label-lg text-ink">{courseTitle}</span>
        </div>

        <nav className="ml-2 hidden h-full items-center gap-1 md:flex" aria-label="Mode tampilan ujian">
          {TABS.filter((t) => t.id === 'exam' || (t.id === 'reference' ? showReference : showReview)).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              aria-current={activeTab === t.id ? 'page' : undefined}
              className={cn(
                'relative h-full px-3 text-label-lg transition-colors',
                activeTab === t.id
                  ? 'font-semibold text-action after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-action'
                  : 'text-ink-soft hover:text-ink',
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex-1" />

        <div
          className="hidden items-center gap-2 rounded-xl bg-tertiary-fixed px-3 py-1.5 text-on-tertiary-fixed shadow-sm sm:flex"
          role="timer"
          aria-label={`Sisa waktu ${timerText}`}
        >
          <span className="material-symbols-outlined text-[18px] text-tertiary" aria-hidden="true">
            timer
          </span>
          <span className="font-mono text-label-lg font-bold tracking-wider text-tertiary">{timerText}</span>
        </div>

        <span
          role="status"
          aria-live="polite"
          className="hidden items-center gap-1.5 rounded-full bg-panel-raised px-2.5 py-1 text-label-md text-ink lg:flex"
        >
          <span className={cn('size-2 rounded-full', SAVE_DOT[saveStatus])} aria-hidden="true" />
          {SAVE_LABEL[saveStatus]}
        </span>

        <div className="hidden text-right leading-tight sm:block">
          <p className="text-label-lg font-semibold text-ink">{userName}</p>
          {userId && <p className="text-[10px] text-ink-soft">ID: {userId}</p>}
        </div>
        <div
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action text-white"
        >
          <span className="material-symbols-outlined text-[20px]">person</span>
        </div>

        <SubmitButton onSubmit={onSubmit} disabled={submitDisabled} />
      </div>
    </header>
  )
}

function SubmitButton({ onSubmit, disabled }: { onSubmit: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onSubmit}
      disabled={disabled}
      className="flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 text-label-lg text-white shadow-sm transition-colors hover:bg-primary disabled:opacity-50"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        check_circle
      </span>
      Submit
    </button>
  )
}
