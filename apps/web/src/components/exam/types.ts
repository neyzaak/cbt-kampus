/**
 * Shared prop contracts for the Exam Player UI (PRD §4.4, §8.2).
 *
 * These components are PRESENTATIONAL: the Sprint-5 player controller
 * (join → layout → autosave → heartbeat loop) owns the state and feeds it
 * down. Keeping the contracts here avoids circular imports between
 * components.
 */

/** Auto-save pipeline status, as surfaced in the TopBar (PRD §8.2). */
export type SaveStatus = 'saved' | 'saving' | 'offline'

/** Per-question state shown in the navigator grid. */
export type PlayerQuestionState = {
  /** Pinned question version the attempt answers against (schema §4.1). */
  questionVersionId: string
  answered: boolean
  flagged: boolean
}

/** Section grouping for the navigator (PRD §4.2 section-based packages). */
export type PlayerSection = {
  id: string
  title: string
  questions: PlayerQuestionState[]
}
