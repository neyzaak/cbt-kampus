'use client'

/**
 * Kartu peserta (referensi: admin_layout_proctor_navigation) — status,
 * "Kemajuan Soal", dan aksi terminal (neka, extend, kunci, ping, warn).
 * Tanpa callback (mode preview) tombol aksi tampil sebagai stub.
 */
import { cn } from '@/lib/utils'
import { timeAgo } from './time-ago'
import type { DashboardParticipant } from './types'

type Props = {
  participant: DashboardParticipant
  onPeek?: () => void
  onWarn?: () => void
  onPing?: () => void
  onLock?: () => void
  /** Aksi hidup: perpanjang waktu attempt +5 menit (live mode saja). */
  onExtend?: () => void
  /** Aksi hidup: diskualifikasi (skor 0, tanpa dinilai mesin). */
  onDisqualify?: () => void
}

const STATUS_CHIP: Record<
  DashboardParticipant['status'],
  { label: string; cls: string; dot: string }
> = {
  ACTIVE: {
    label: 'Aktif',
    cls: 'bg-secondary-container text-on-secondary-container',
    dot: 'bg-pine',
  },
  IDLE: {
    label: 'Idle',
    cls: 'bg-tertiary-fixed text-on-tertiary-fixed',
    dot: 'bg-tertiary',
  },
  DISCONNECTED: { label: 'Terputus', cls: 'bg-error text-white', dot: 'bg-white' },
  SUBMITTED: { label: 'Selesai', cls: 'bg-primary-fixed text-action', dot: 'bg-action' },
}

function initials(name: string) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function ParticipantCard({
  participant: p,
  onPeek,
  onWarn,
  onPing,
  onLock,
  onExtend,
  onDisqualify,
}: Props) {
  const anomaly = p.tabSwitches > 0 || p.fullscreenExits > 0
  const pct = p.totalQuestions > 0 ? Math.round((p.answeredCount / p.totalQuestions) * 100) : 0
  const chip = anomaly
    ? { label: 'Anomali', cls: 'bg-error text-white', dot: 'bg-white' }
    : STATUS_CHIP[p.status]

  const barColor = anomaly
    ? 'bg-error'
    : p.status === 'IDLE'
      ? 'bg-tertiary'
      : pct >= 95
        ? 'bg-pine'
        : 'bg-primary-container'
  const valueColor = anomaly
    ? 'text-error'
    : p.status === 'IDLE'
      ? 'text-tertiary'
      : pct >= 95
        ? 'text-pine'
        : 'text-ink'

  // Severitas teks anomali mengikuti referensi: pindah tab >= 4 = "Fokus
  // hilang!", dibawah itu = "Peringatan aktif".
  const tabSwitches = p.tabSwitches
  const severity = tabSwitches >= 4 || p.fullscreenExits >= 2
  const anomalyText = p.tabSwitches > 0
    ? `Terdeteksi ${p.tabSwitches}x Pindah Tab - Anomali`
    : `Terdeteksi ${p.fullscreenExits}x Keluar Layar Penuh - Anomali`
  const anomalySub = severity ? 'Fokus hilang!' : 'Peringatan aktif'

  return (
    <div className="flex flex-col justify-between rounded-xl bg-panel p-space-md shadow-elev-1 transition-all hover:shadow-elev-2">
      <div>
        {anomaly && (
          <div className="mb-3 -mx-1 flex items-center gap-1.5 rounded-lg bg-error-container px-2.5 py-1.5 font-label-sm text-label-sm font-semibold text-on-error-container">
            <span className="material-symbols-outlined text-[16px] text-error">
              notification_important
            </span>
            <span className="truncate">{anomalyText}</span>
          </div>
        )}

        {/* Header kartu */}
        <div className="mb-3 flex items-start justify-between gap-space-sm">
          <div className="flex min-w-0 items-center gap-space-sm">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed font-label-lg text-label-lg font-bold text-action">
              {initials(p.studentName)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-title-md text-title-md leading-snug text-ink">
                {p.studentName}
              </h2>
              <span className="font-label-sm text-label-sm text-ink-soft">NIM: {p.nim}</span>
            </div>
          </div>
          <span
            className={cn(
              'flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-label-sm text-label-sm',
              chip.cls,
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', chip.dot)} /> {chip.label}
          </span>
        </div>

        {/* Kemajuan Soal */}
        <div className="mb-3 space-y-1.5 rounded-lg bg-panel-dim p-space-sm">
          <div className="flex items-center justify-between font-label-sm text-label-sm text-ink-soft">
            <span>Kemajuan Soal</span>
            <span className={cn('font-bold', valueColor)}>
              {p.answeredCount} / {p.totalQuestions} ({pct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-panel-hover">
            <div className={cn('h-full rounded-full', barColor)} style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between pt-1 text-[11px] text-ink-soft">
            <span className={cn('flex items-center gap-1 font-semibold', valueColor)}>
              <span className="material-symbols-outlined text-[14px]">
                {anomaly
                  ? 'priority_high'
                  : p.status === 'IDLE'
                    ? 'pause_circle'
                    : p.status === 'SUBMITTED'
                      ? 'task_alt'
                      : 'edit_note'}
              </span>
              {p.position != null ? `Posisi: #${p.position}` : 'Belum mulai'}
            </span>
            <span
              className={cn(
                'font-medium',
                anomaly
                  ? 'text-error'
                  : p.status === 'IDLE'
                    ? 'font-semibold text-tertiary'
                    : p.status === 'DISCONNECTED'
                      ? 'text-error'
                      : 'text-pine',
              )}
            >
              {anomaly
                ? anomalySub
                : p.status === 'DISCONNECTED'
                  ? 'Koneksi terputus'
                  : p.status === 'SUBMITTED'
                    ? 'Ujian selesai'
                    : timeAgo(p.lastAnswerAt)}
            </span>
          </div>
        </div>
      </div>

      {/* Aksi terminal */}
      <div className="flex items-center gap-1.5 pt-2">
        <button
          type="button"
          onClick={onPeek}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-panel-soft px-2 py-1.5 font-label-md text-label-md text-ink transition-colors hover:bg-panel-raised"
        >
          <span className="material-symbols-outlined text-[16px]">visibility</span>
          <span>Intip Layar</span>
        </button>
        {onExtend && (
          <button
            type="button"
            onClick={onExtend}
            title="Perpanjang 5 menit"
            aria-label={`Perpanjang waktu ujian 5 menit untuk ${p.studentName}`}
            className="flex items-center justify-center rounded-lg bg-panel-soft p-1.5 text-ink-soft transition-colors hover:bg-panel-raised hover:text-ink"
          >
            <span className="material-symbols-outlined text-[18px]">more_time</span>
          </button>
        )}
        {onDisqualify && (
          <button
            type="button"
            onClick={onDisqualify}
            title="Diskualifikasikan peserta (skor 0)"
            aria-label={`Diskualifikasikan ${p.studentName}`}
            className="flex items-center justify-center rounded-lg bg-panel-soft p-1.5 text-ink-soft transition-colors hover:bg-error hover:text-white"
          >
            <span className="material-symbols-outlined text-[18px]">gavel</span>
          </button>
        )}
        {anomaly ? (
          <button
            type="button"
            onClick={onLock}
            className="flex items-center justify-center gap-1 rounded-lg bg-error-container px-2.5 py-1.5 font-label-sm text-label-sm font-semibold text-on-error-container transition-colors hover:bg-error hover:text-white"
          >
            <span className="material-symbols-outlined text-[16px]">lock</span>
            <span>Kunci Ujian</span>
          </button>
        ) : p.status === 'IDLE' ? (
          <button
            type="button"
            onClick={onPing}
            className="flex items-center justify-center gap-1 rounded-lg bg-tertiary-fixed px-2.5 py-1.5 font-label-sm text-label-sm font-semibold text-on-tertiary-fixed transition-colors hover:bg-tertiary hover:text-on-tertiary"
          >
            <span className="material-symbols-outlined text-[16px]">touch_app</span>
            <span>Ping</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onWarn}
            title="Peringatkan Peserta"
            className="flex items-center justify-center rounded-lg bg-panel-soft p-1.5 text-ink-soft transition-colors hover:bg-panel-raised hover:text-ink"
          >
            <span className="material-symbols-outlined text-[18px]">chat</span>
          </button>
        )}
      </div>
    </div>
  )
}
