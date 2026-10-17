'use client'

import { cn } from '@/lib/utils'
import type { PlayerSection } from './types'

type QuestionNavigatorProps = {
  sections: PlayerSection[]
  /** Currently active questionVersionId (drives the ring highlight). */
  currentQuestionId: string | null
  onSelect: (questionVersionId: string) => void
  disabled?: boolean
}

/**
 * QuestionNavigator — the numbered question grid (PRD §8.2).
 *
 * Cell states, precedence flagged > answered > default (current is an
 * additive ring on whichever state applies):
 *   unanswered  → bordered neutral
 *   answered    → primary fill (blue in the default theme)
 *   flagged     → amber-400 fill, amber-950 text (≈8:1 — AA-safe)
 *   current     → 2px ring + offset
 *
 * Plain <button> cells instead of shadcn <Button>: the state matrix is
 * data-driven, and overriding Button variants per-cell would fight its
 * variant styles. shadcn is used where its semantics fit (TopBar submit).
 *
 * Accessible: every cell carries a full spoken label (number + state) and
 * aria-current on the active question — the grid is usable without any
 * color perception (WCAG 2.1 AA, PRD §4.4).
 */
export function QuestionNavigator({
  sections,
  currentQuestionId,
  onSelect,
  disabled = false,
}: QuestionNavigatorProps) {
  let runningNumber = 0

  return (
    <nav aria-label="Navigasi soal" className="flex flex-col gap-4">
      {sections.map((section) => (
        <section key={section.id} aria-label={section.title}>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {section.title}
          </h3>
          <div className="grid grid-cols-8 gap-1.5 lg:grid-cols-4 lg:gap-2">
            {section.questions.map((q) => {
              const n = ++runningNumber
              const current = q.questionVersionId === currentQuestionId
              const label = `Soal ${n}: ${
                q.flagged ? 'ditandai untuk ditinjau' : q.answered ? 'sudah dijawab' : 'belum dijawab'
              }${current ? ', soal aktif' : ''}`

              return (
                <button
                  key={q.questionVersionId}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(q.questionVersionId)}
                  aria-current={current ? 'true' : undefined}
                  aria-label={label}
                  className={cn(
                    'h-9 w-9 rounded-md border text-xs font-medium transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    !q.flagged && !q.answered && 'border-input bg-background text-foreground hover:bg-accent',
                    q.answered && !q.flagged && 'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
                    q.flagged && 'border-amber-400 bg-amber-400 text-amber-950 hover:bg-amber-300',
                    current && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                >
                  {n}
                </button>
              )
            })}
          </div>
        </section>
      ))}

      {/* Legend — states are never color-only (PRD §8.2 status colors). */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm border border-input bg-background" />
          Belum dijawab
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-primary" />
          Dijawab
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
          Ditandai (Alt+F)
        </span>
      </div>
    </nav>
  )
}
