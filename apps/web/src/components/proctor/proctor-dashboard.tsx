'use client'

import { useMemo, useState } from 'react'
import { api } from '@/api/trpc'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { ParticipantCard } from './participant-card'
import { ParticipantDetailSheet } from './participant-detail-sheet'
import { STATUS_LABELS } from './participant-status'
import { timeAgo } from './time-ago'
import type { ParticipantStatus } from './types'

/**
 * ProctorDashboard — PRD §4.6 / §8.3.
 *
 * Live data via tRPC polling:
 *   proctor.getDashboard every 5s (react-query refetchInterval). Proctors
 *   number in the tens and each watches one room, so polling is cheap;
 *   `placeholderData` keeps the previous grid mounted while refetching so
 *   cards never flash empty between ticks.
 *
 *   ponytail: when the Sprint-5 WS gateway ships, transport becomes a push
 *   without touching this component's contract — the query already returns
 *   the full grid state.
 */
const POLL_INTERVAL_MS = 5_000

const FILTERS = ['ALL', 'ACTIVE', 'IDLE', 'DISCONNECTED', 'SUBMITTED'] as const
type Filter = (typeof FILTERS)[number]

type ProctorDashboardProps = {
  sessionId: string
  title?: string
}

export function ProctorDashboard({ sessionId, title }: ProctorDashboardProps) {
  const { data: participants, isLoading, dataUpdatedAt } = api.proctor.getDashboard.useQuery(
    { sessionId },
    { refetchInterval: POLL_INTERVAL_MS, placeholderData: (prev) => prev },
  )

  const [filter, setFilter] = useState<Filter>('ALL')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const counts = useMemo(() => {
    const c: Record<ParticipantStatus, number> = { ACTIVE: 0, IDLE: 0, DISCONNECTED: 0, SUBMITTED: 0 }
    for (const p of participants ?? []) c[p.status] += 1
    return c
  }, [participants])

  const visible = useMemo(
    () =>
      filter === 'ALL'
        ? participants ?? []
        : (participants ?? []).filter((p) => p.status === filter),
    [participants, filter],
  )

  /** Searched across the FULL roster — a filtered-out card's sheet stays alive. */
  const selected = useMemo(
    () => participants?.find((p) => p.attemptId === selectedId) ?? null,
    [participants, selectedId],
  )

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 12 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Summary + freshness (PRD §4.6 grid view header) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {title && <span className="mr-2 font-medium text-foreground">{title}</span>}
          🟢 {counts.ACTIVE} · 🟡 {counts.IDLE} · 🔴 {counts.DISCONNECTED} · ⚫ {counts.SUBMITTED}
        </p>
        <span className="text-xs text-muted-foreground" role="status">
          auto-refresh 5 dtk · diperbarui {timeAgo(dataUpdatedAt || null)}
        </span>
      </div>

      {/* Status filter chips (PRD §4.6 "Filter: by status") */}
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
              filter === f
                ? 'border-primary bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent',
            )}
          >
            {f === 'ALL' ? 'Semua' : STATUS_LABELS[f]}
          </button>
        ))}
      </div>

      {/* Grid — 6 columns on desktop, stack on mobile (PRD §8.3) */}
      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Belum ada peserta {filter !== 'ALL' ? 'dengan status ini ' : ''}bergabung.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {visible.map((p) => (
            <ParticipantCard
              key={p.attemptId}
              participant={p}
              selected={p.attemptId === selectedId}
              onSelect={setSelectedId}
            />
          ))}
        </div>
      )}

      <ParticipantDetailSheet
        attemptId={selectedId}
        participant={selected}
        onClose={() => setSelectedId(null)}
      />
    </div>
  )
}
