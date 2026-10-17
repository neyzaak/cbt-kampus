'use client'

import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { formatClock } from '@/lib/clock'
import { ParticipantStatusChip } from './participant-status'
import { timeAgo } from './time-ago'
import type { DashboardParticipant } from './types'

type ParticipantCardProps = {
  participant: DashboardParticipant
  /** Highlights the card whose detail sheet is open. */
  selected?: boolean
  onSelect: (attemptId: string) => void
}

/**
 * ParticipantCard — one cell of the proctor grid (PRD §4.6, §8.3):
 * name, NIM, status chip, last heartbeat, remaining time, cheat warnings
 * (tab switches / fullscreen exits), IP.
 *
 * The card is a native <button> (wrapped shadcn Card) so it's keyboard
 * reachable and announces "detail dialog" semantics via aria-haspopup.
 */
export function ParticipantCard({
  participant: p,
  selected = false,
  onSelect,
}: ParticipantCardProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={selected}
      onClick={() => onSelect(p.attemptId)}
      className="h-full w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card
        className={cn(
          'h-full gap-0 py-0 transition-colors hover:bg-accent/40',
          selected && 'ring-2 ring-ring',
          p.status === 'DISCONNECTED' && 'border-destructive/40',
          p.status === 'SUBMITTED' && 'opacity-60',
        )}
      >
        <CardHeader className="flex-row items-start justify-between gap-2 p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium leading-tight">{p.studentName}</p>
            <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
              {p.nim ?? '—'}
            </p>
          </div>
          <ParticipantStatusChip status={p.status} />
        </CardHeader>

        <CardContent className="space-y-2 p-3 pt-0">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {p.status === 'SUBMITTED'
                ? `Selesai ${timeAgo(p.submittedAt)}`
                : `Beat ${timeAgo(p.lastSeenAt)}`}
            </span>
            {p.remainingSec != null && (
              <span className="tabular-nums">{formatClock(p.remainingSec)}</span>
            )}
          </div>

          {(p.tabSwitches > 0 || p.fullscreenExits > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {p.tabSwitches > 0 && (
                <Badge variant="destructive" className="text-[11px]">
                  Tab ×{p.tabSwitches}
                </Badge>
              )}
              {p.fullscreenExits > 0 && (
                <Badge variant="destructive" className="text-[11px]">
                  Layar penuh ×{p.fullscreenExits}
                </Badge>
              )}
            </div>
          )}

          {p.ipAddress && (
            <p className="truncate font-mono text-[11px] text-muted-foreground">
              {p.ipAddress}
            </p>
          )}
        </CardContent>
      </Card>
    </button>
  )
}
