'use client'

import type { SaveStatus } from './types'

const STATUS: Record<SaveStatus, { emoji: string; label: string; className: string }> = {
  saved: { emoji: '🟢', label: 'Tersimpan', className: '' },
  saving: { emoji: '🟡', label: 'Menyimpan…', className: 'text-muted-foreground' },
  offline: { emoji: '🔴', label: 'Offline (antrean)', className: 'font-medium text-destructive' },
}

/**
 * SaveIndicator — auto-save state, PRD §8.2 copy verbatim:
 * "🟢 Tersimpan / 🟡 Menyimpan / 🔴 Offline (queue)".
 *
 * Not color-only: shape (emoji) + text carry the state, so color-blind and
 * screen-reader users get the same information (WCAG 2.1 AA, PRD §4.4).
 * `role="status"` + `aria-live="polite"` announces transitions once the
 * change settles (e.g. back online after a lab network blip).
 */
export function SaveIndicator({ status }: { status: SaveStatus }) {
  const s = STATUS[status]
  return (
    <span role="status" aria-live="polite" className={`flex items-center gap-1.5 text-xs ${s.className}`}>
      <span aria-hidden="true">{s.emoji}</span>
      {s.label}
    </span>
  )
}
