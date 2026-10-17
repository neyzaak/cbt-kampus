'use client'

import { Button } from '@/components/ui/button'
import { SaveIndicator } from './save-indicator'
import { ExamTimer } from './exam-timer'

type TopBarProps = {
  examTitle: string
  /** Remaining seconds — from useCountdown (server-skew corrected). */
  remainingSec: number
  saveStatus: 'saved' | 'saving' | 'offline'
  onSubmit: () => void
  submitting?: boolean
}

/**
 * TopBar — the persistent global header (PRD §8.2): exam title, auto-save
 * indicator, server-synced timer, submit. Stays visible because the
 * ExamPlayerLayout gives it a non-scrolling flex row above the panes.
 */
export function TopBar({
  examTitle,
  remainingSec,
  saveStatus,
  onSubmit,
  submitting = false,
}: TopBarProps) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
      <h1
        className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base"
        title={examTitle}
      >
        {examTitle}
      </h1>

      <SaveIndicator status={saveStatus} />
      <ExamTimer remainingSec={remainingSec} />

      <Button
        size="sm"
        onClick={onSubmit}
        disabled={submitting}
        title="Kirim jawaban (Alt+S)"
      >
        {submitting ? 'Mengirim…' : 'Kirim'}
      </Button>
    </div>
  )
}
