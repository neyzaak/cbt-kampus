'use client'

import type { ParticipantStatus } from './types'

/** PRD §8.3 labels. */
export const STATUS_LABELS: Record<ParticipantStatus, string> = {
  ACTIVE: 'Aktif',
  IDLE: 'Idle',
  DISCONNECTED: 'Terputus',
  SUBMITTED: 'Selesai',
}

const META: Record<ParticipantStatus, { emoji: string; className: string }> = {
  ACTIVE: { emoji: '🟢', className: 'text-foreground' },
  IDLE: { emoji: '🟡', className: 'font-medium text-amber-700 dark:text-amber-400' },
  DISCONNECTED: { emoji: '🔴', className: 'font-medium text-destructive' },
  SUBMITTED: { emoji: '⚫', className: 'text-muted-foreground' },
}

/**
 * Status chip — shape (emoji) + text carry the state, never color alone
 * (WCAG 2.1 AA, consistent with the exam player's save indicator).
 */
export function ParticipantStatusChip({ status }: { status: ParticipantStatus }) {
  const m = META[status]
  return (
    <span className={`flex items-center gap-1 whitespace-nowrap text-xs ${m.className}`}>
      <span aria-hidden="true">{m.emoji}</span>
      {STATUS_LABELS[status]}
    </span>
  )
}
