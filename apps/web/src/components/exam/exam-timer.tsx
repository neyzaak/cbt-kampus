'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { formatClock } from '@/lib/clock'

type Tier = 'calm' | 'notice' | 'warning' | 'critical'

/** PRD §4.4: server-synced warnings at 15 / 5 / 1 minutes. */
function tierFor(remainingSec: number): Tier {
  if (remainingSec < 60) return 'critical'
  if (remainingSec < 300) return 'warning'
  if (remainingSec < 900) return 'notice'
  return 'calm'
}

const TIER_CLASS: Record<Tier, string> = {
  calm: 'text-muted-foreground',
  // amber-700 / orange-700 keep ≥4.5:1 on light backgrounds (WCAG AA)
  notice: 'font-semibold text-amber-700 dark:text-amber-400',
  warning: 'font-semibold text-orange-700 dark:text-orange-400',
  critical: 'font-bold text-destructive motion-safe:animate-pulse',
}

const TIER_ANNOUNCEMENT: Record<Tier, string> = {
  calm: '',
  notice: 'Sisa waktu ujian 15 menit.',
  warning: 'Sisa waktu ujian 5 menit.',
  critical: 'Sisa waktu ujian 1 menit.',
}

/**
 * ExamTimer — persistent countdown readout for the TopBar.
 *
 * Pure display: the ticking (with server-skew correction) lives in
 * useCountdown; this component only renders + escalates urgency tiers and
 * announces tier crossings ONCE to screen readers (not every second —
 * that would be noise). The full modal warnings at 15/5/1 are the Sprint-5
 * controller's job; this is the always-visible baseline.
 */
export function ExamTimer({ remainingSec }: { remainingSec: number }) {
  const tier = tierFor(remainingSec)

  const prevTierRef = useRef<Tier>('calm')
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    if (tier !== prevTierRef.current) {
      prevTierRef.current = tier
      setAnnouncement(TIER_ANNOUNCEMENT[tier])
    }
  }, [tier])

  return (
    <div
      role="timer"
      aria-label={`Sisa waktu: ${formatClock(remainingSec)}`}
      className={cn(
        'flex items-center rounded-md border px-2.5 py-1 text-sm tabular-nums',
        TIER_CLASS[tier],
      )}
    >
      <span aria-hidden="true">{formatClock(remainingSec)}</span>
      {/* Tier crossing announcements — sr-only, polite. */}
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  )
}
