/**
 * Proctor dashboard contracts — inferred straight from the server router
 * (type-only import: zero runtime cost, zero manual mirroring — that's
 * the tRPC promise). When the server payload changes, the compiler flags
 * every consumer here.
 */
import type { inferProcedureOutput } from '@trpc/server'
import type { AppRouter } from '@/server/api/root'

export type DashboardParticipant = inferProcedureOutput<
  AppRouter['proctor']['getDashboard']
>[number]

export type TimelineEvent = inferProcedureOutput<
  AppRouter['proctor']['getTimeline']
>[number]

/** The four PRD §8.3 states — derived server-side in getDashboard. */
export type ParticipantStatus = DashboardParticipant['status']
