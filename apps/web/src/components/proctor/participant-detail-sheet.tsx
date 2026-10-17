'use client'

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/api/trpc'
import { formatClock } from '@/lib/clock'
import { ParticipantStatusChip } from './participant-status'
import { timeAgo } from './time-ago'
import type { DashboardParticipant, TimelineEvent } from './types'

/** PRD §4.5/§4.6 event vocabulary for the replay view. */
const EVENT_META: Record<string, { emoji: string; label: string }> = {
  HEARTBEAT: { emoji: '💓', label: 'Detak' },
  TAB_SWITCH: { emoji: '⚠️', label: 'Pindah tab/aplikasi' },
  FULLSCREEN_EXIT: { emoji: '⚠️', label: 'Keluar mode layar penuh' },
  OFFLINE: { emoji: '🔴', label: 'Koneksi terputus' },
  RECONNECT: { emoji: '🔁', label: 'Tersambung kembali' },
  PAUSED: { emoji: '⏸️', label: 'Ujian dijeda otomatis' },
  RESUMED: { emoji: '▶️', label: 'Ujian dilanjutkan' },
  WARNING_SHOWN: { emoji: '❗', label: 'Peringaman ditampilkan' },
  TIME_EXTENDED: { emoji: '⏱️', label: 'Waktu diperpanjang' },
  KICKED: { emoji: '🚫', label: 'Dikeluarkan proktor' },
  FORCE_SUBMITTED: { emoji: '🛑', label: 'Dikirim paksa proktor' },
}

function EventRow({ e }: { e: TimelineEvent }) {
  const meta = EVENT_META[e.type] ?? { emoji: '•', label: e.type }
  const count = (e.metadata as { count?: number } | null)?.count
  return (
    <li className="flex items-start gap-2.5 border-b py-2 text-sm last:border-b-0">
      <span aria-hidden="true">{meta.emoji}</span>
      <div className="min-w-0 flex-1">
        <p>{meta.label}</p>
        <p className="text-xs text-muted-foreground">
          {new Date(e.timestamp).toLocaleTimeString('id-ID')} · {timeAgo(e.timestamp)}
        </p>
      </div>
      {typeof count === 'number' && (
        <Badge variant="outline" className="text-[11px]">
          ×{count}
        </Badge>
      )}
    </li>
  )
}

type ParticipantDetailSheetProps = {
  attemptId: string | null
  /** Live participant row — re-renders as each poll lands. */
  participant: DashboardParticipant | null
  onClose: () => void
}

/**
 * ParticipantDetailSheet — PRD §8.3 detail sidebar: identity, device info,
 * live counters, and the full proctoring event timeline (§4.6 replay).
 *
 * The participant prop comes from the dashboard's polled data, so the
 * header stays live; the timeline is its own query (no interval — it's a
 * historical log, refreshes when reopened).
 */
export function ParticipantDetailSheet({ attemptId, participant, onClose }: ParticipantDetailSheetProps) {
  const { data: events, isLoading } = api.proctor.getTimeline.useQuery(
    { attemptId: attemptId ?? '', limit: 100 },
    { enabled: Boolean(attemptId) },
  )
  const p = participant

  return (
    <Sheet open={Boolean(attemptId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4">
          <SheetTitle className="flex items-center gap-2">
            {p?.studentName ?? 'Detail peserta'}
            {p && <ParticipantStatusChip status={p.status} />}
          </SheetTitle>
          <SheetDescription className="font-mono">{p?.nim ?? '—'}</SheetDescription>
        </SheetHeader>

        {p && (
          <div className="space-y-1.5 border-b p-4 text-sm">
            <p>
              <span className="text-muted-foreground">Sisa waktu: </span>
              {p.remainingSec != null ? formatClock(p.remainingSec) : '—'}
            </p>
            <p>
              <span className="text-muted-foreground">Mulai: </span>
              {timeAgo(p.startedAt)}
            </p>
            <p>
              <span className="text-muted-foreground">Jawaban terakhir: </span>
              {timeAgo(p.lastAnswerAt)}
            </p>
            <p>
              <span className="text-muted-foreground">IP: </span>
              <span className="font-mono">{p.ipAddress ?? '—'}</span>
            </p>
            <p className="truncate">
              <span className="text-muted-foreground">Fingerprint: </span>
              <span className="font-mono text-xs">{p.deviceFingerprint ?? '—'}</span>
            </p>
            {(p.tabSwitches > 0 || p.fullscreenExits > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {p.tabSwitches > 0 && (
                  <Badge variant="destructive">Tab ×{p.tabSwitches}</Badge>
                )}
                {p.fullscreenExits > 0 && (
                  <Badge variant="destructive">Layar penuh ×{p.fullscreenExits}</Badge>
                )}
              </div>
            )}
          </div>
        )}

        <div className="p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Linimasa peristiwa
          </h3>
          {/* TODO(sprint-5): live answer preview joins here once the
              per-type question renderer exists (PRD §8.3 "jawaban"). */}
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : events && events.length > 0 ? (
            <ul>
              {events.map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Tidak ada peristiwa tercatat.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
