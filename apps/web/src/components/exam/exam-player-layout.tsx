import type { ReactNode } from 'react'

type ExamPlayerLayoutProps = {
  /** Global sticky bar: timer + auto-save indicator + submit (PRD §8.2). */
  topBar: ReactNode
  /** QuestionNavigator (or any sidebar content). */
  navigator: ReactNode
  /** Question pane content — the active question card. */
  children: ReactNode
}

/**
 * ExamPlayerLayout — split-pane shell (PRD §8.2):
 *
 *   Desktop (lg+):  [ question pane | 320px navigator column ]
 *   Mobile:         [ question pane (scroll) ]
 *                   [ navigator strip (max-h-44, scroll) ]
 *
 * The two panes scroll INDEPENDENTLY — the question pane is its own scroll
 * container, so the navigator never moves while the student scrolls a long
 * stem. The top bar never scrolls at all (structural sticky: it's a flex
 * child above the scrolling row, not position:sticky).
 *
 * Rendered as a server-compatible component (no hooks/events) — the Sprint-5
 * player controller composes the client slots into it.
 *
 * ponytail: mobile navigator is a bottom strip, not a Sheet — upgrade to a
 * real bottom-sheet (shadcn Sheet) in Sprint 5 polish only if usability
 * testing demands it.
 */
export function ExamPlayerLayout({ topBar, navigator, children }: ExamPlayerLayoutProps) {
  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      {/* Skip link — keyboard users jump straight to the question. */}
      <a
        href="#exam-question-pane"
        className="sr-only z-50 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground focus:not-sr-only focus:absolute focus:left-2 focus:top-2"
      >
        Langsung ke soal
      </a>

      <header className="z-40 shrink-0 border-b">{topBar}</header>

      {/* col on mobile (navigator pinned at the bottom), row on lg (right column) */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main
          id="exam-question-pane"
          tabIndex={-1}
          className="min-h-0 flex-1 overflow-y-auto focus:outline-none"
        >
          {children}
        </main>

        <aside className="max-h-44 shrink-0 overflow-y-auto border-t bg-muted/40 p-3 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0 lg:bg-transparent lg:p-4">
          {navigator}
        </aside>
      </div>
    </div>
  )
}
