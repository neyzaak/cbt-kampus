/**
 * Grading UI contracts — inferred from the server router (type-only
 * import: zero runtime cost, no manual mirroring).
 */
import type { inferProcedureOutput } from '@trpc/server'
import type { AppRouter } from '@/server/api/root'

export type ResultsRow = inferProcedureOutput<AppRouter['grading']['getResults']>[number]
export type EssayQueueItem = inferProcedureOutput<AppRouter['grading']['getEssayQueue']>[number]
