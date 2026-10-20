'use client'

/**
 * Dashboard Proktor (referensi: admin_layout_proctor_navigation) — header
 * live + countdown, 4 stat cards, toolbar filter/pencarian, grid kartu
 * peserta, panel integritas, dan modal pengumuman.
 *
 * Mode live (sessionId terisi): SSE /api/rt mendorong event → refetch sesuai
 * kejadian; polling 60 detik hanya fallback presence (IDLE/terputus).
 * Mode preview (tanpa sessionId): data statis dari props, tanpa jaringan.
 */
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'
import { ParticipantCard } from './participant-card'
import { timeAgo, labelEvent } from './time-ago'
import type { DashboardParticipant } from './types'

type Props = {
  courseTitle: string
  room: string
  /** Waktu berakhir sesi — sumber countdown badge. */
  endsAt?: Date
  /** Terisi = mode live (polling proctor.getDashboard tiap 5 detik). */
  sessionId?: string
  /** Data statis untuk mode preview. */
  initialParticipants?: DashboardParticipant[]
}

type Filter = 'semua' | 'aktif' | 'idle' | 'anomali'

function fmtClock(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const isAnomaly = (p: DashboardParticipant) => p.tabSwitches > 0 || p.fullscreenExits > 0

export function ProctorDashboard({ courseTitle, room, endsAt, sessionId, initialParticipants }: Props) {
  const live = api.proctor.getDashboard.useQuery(
    { sessionId: sessionId! },
    { enabled: !!sessionId, refetchInterval: 60_000 },
  )
  // Push: segala event publik rt.ts (SESSION_DIRTY, BROADCAST, TIME_EXTENDED,
  // LOCK/UNLOCK…) memicu refetch — kartu peserta berubah sesaat setelahnya.
  useEffect(() => {
    if (!sessionId) return
    const es = new EventSource(`/api/rt?sessionId=${encodeURIComponent(sessionId)}`)
    es.onmessage = () => void live.refetch()
    return () => es.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch stabil
  }, [sessionId])
  const broadcast = api.proctor.broadcast.useMutation()
  const warn = api.proctor.warn.useMutation()
  const ping = api.proctor.ping.useMutation()
  const lock = api.proctor.lockSession.useMutation({
    onSuccess: () => {
      setToast('Semua terminal dikunci')
      void live.refetch()
    },
    onError: (e) => setToast(e.message),
  })
  const unlock = api.proctor.unlockSession.useMutation({
    onSuccess: () => {
      setToast('Kunci dibuka — peserta dilanjutkan')
      void live.refetch()
    },
    onError: (e) => setToast(e.message),
  })

  const handleLock = () => {
    if (!sessionId) return
    const reason = prompt('Alasan kunci semua terminal (opsional):')
    if (reason === null) return
    lock.mutate({ sessionId, reason: reason.trim() || undefined })
  }

  const handleUnlock = () => {
    if (!sessionId) return
    if (!confirm('Buka kunci semua terminal? Peserta yang sempat dijeda akan dilanjutkan kembali.')) return
    unlock.mutate({ sessionId })
  }
  const forceSubmit = api.proctor.forceSubmit.useMutation({
    onSuccess: (d) => {
      setToast(d.alreadySubmitted ? 'Pengerjaan sudah tertutup sebelumnya.' : 'Pengerjaan didorong selesai — dinilai otomatis.')
      void live.refetch()
    },
    onError: (e) => setToast(`Gagal: ${e.message}`),
  })
  const disqualify = api.proctor.disqualify.useMutation({
    onSuccess: () => {
      setToast('Peserta didiskualifikasi — skor 0.')
      void live.refetch()
    },
    onError: (e) => setToast(`Gagal: ${e.message}`),
  })
  const extendTime = api.proctor.extendTime.useMutation({
    onSuccess: (d) => {
      setToast(`Waktu diperpanjang 5 menit — sekarang berakhir pukul ${new Date(d.endsAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}.`)
      void live.refetch()
    },
    onError: (e) => setToast(`Gagal: ${e.message}`),
  })
  const participants = sessionId ? (live.data ?? []) : (initialParticipants ?? [])

  const [filter, setFilter] = useState<Filter>('semua')
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  /** attemptId yang sedang "diintip" (modal Intip Layar). */
  const [peekId, setPeekId] = useState<string | null>(null)
  const peek = api.proctor.peek.useQuery(
    { attemptId: peekId! },
    { enabled: !!sessionId && !!peekId, refetchInterval: 5_000 },
  )
  // Linimasa peristiwa attempt (PRD §4.6 replay) — diskrit saja.
  const timeline = api.proctor.getTimeline.useQuery(
    { attemptId: peekId!, limit: 200 },
    { enabled: !!sessionId && !!peekId },
  )
  const [spin, setSpin] = useState(false)
  const [remain, setRemain] = useState(() =>
    endsAt ? Math.max(0, Math.round((endsAt.getTime() - Date.now()) / 1000)) : null,
  )

  useEffect(() => {
    if (!endsAt) return
    const id = setInterval(
      () => setRemain(Math.max(0, Math.round((endsAt.getTime() - Date.now()) / 1000))),
      1000,
    )
    return () => clearInterval(id)
  }, [endsAt])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(id)
  }, [toast])

  const stats = useMemo(
    () => ({
      total: participants.length,
      active: participants.filter((p) => p.status === 'ACTIVE').length,
      idle: participants.filter((p) => p.status === 'IDLE').length,
      anomalies: participants.filter(isAnomaly).length,
    }),
    [participants],
  )

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return participants.filter((p) => {
      const okFilter =
        filter === 'semua' ||
        (filter === 'aktif' && p.status === 'ACTIVE') ||
        (filter === 'idle' && p.status === 'IDLE') ||
        (filter === 'anomali' && isAnomaly(p))
      const okSearch = !q || p.studentName.toLowerCase().includes(q) || p.nim.includes(q)
      return okFilter && okSearch
    })
  }, [participants, filter, search])

  async function sendAnnounce() {
    if (!message.trim()) return
    setSending(true)
    try {
      if (sessionId) await broadcast.mutateAsync({ sessionId, message: message.trim() })
      else await new Promise((r) => setTimeout(r, 700)) // simulasi mode preview
      setShowModal(false)
      setMessage('')
      setToast(
        sessionId
          ? 'Pengumuman terkirim — tampil di terminal peserta yang sedang mengerjakan.'
          : 'Pengumuman terkirim. (Mode preview — tidak memanggil server.)',
      )
    } catch {
      setToast('Gagal mengirim pengumuman. Coba lagi.')
    } finally {
      setSending(false)
    }
  }

  function refresh() {
    setSpin(true)
    setTimeout(() => setSpin(false), 600)
    if (sessionId) void live.refetch()
  }

  const statCards = [
    {
      label: 'Total Peserta',
      value: stats.total,
      icon: 'group',
      iconCls: 'bg-primary-fixed text-action',
      labelCls: 'text-ink-soft',
      valueCls: 'text-ink',
      footIcon: 'check_circle',
      footCls: 'text-ink-soft',
      foot: 'Terdaftar dalam sesi ini',
      ping: false,
    },
    {
      label: 'Aktif Mengerjakan',
      value: stats.active,
      icon: 'how_to_reg',
      iconCls: 'bg-secondary-container text-on-secondary-container',
      labelCls: 'text-ink-soft',
      valueCls: 'text-pine',
      footIcon: null,
      footCls: 'text-pine',
      foot: 'Interaksi normal & realtime',
      ping: true,
    },
    {
      label: 'Idle / Tanpa Aktivitas',
      value: stats.idle,
      icon: 'hourglass_empty',
      iconCls: 'bg-tertiary-fixed text-tertiary',
      labelCls: 'text-ink-soft',
      valueCls: 'text-tertiary',
      footIcon: 'schedule',
      footCls: 'text-tertiary',
      foot: '> 2 menit tanpa jawaban',
      ping: false,
    },
    {
      label: 'Peringatan Anomali',
      value: stats.anomalies,
      icon: 'warning',
      iconCls: 'bg-error-container text-on-error-container',
      labelCls: 'text-error',
      valueCls: 'text-error',
      footIcon: 'hard_drive',
      footCls: 'font-medium text-error',
      // Dua baris pendek — kartu sempit (grid 4 kolom) membuat teks panjang melar ke 3 baris.
      foot: (
        <>
          Tab switch /
          <br />
          window blur
        </>
      ),
      ping: false,
    },
  ]

  const filters: Array<{ key: Filter; label: string; dot?: string }> = [
    { key: 'semua', label: `Semua (${participants.length})` },
    { key: 'aktif', label: 'Aktif', dot: 'bg-pine' },
    { key: 'idle', label: 'Idle', dot: 'bg-tertiary' },
    { key: 'anomali', label: 'Anomali', dot: 'bg-error' },
  ]

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-space-lg p-space-md lg:p-space-lg">
      {/* ── Header breadcrumb + kontrol live ─────────────────────────── */}
      <div className="flex flex-col justify-between gap-space-md rounded-xl bg-panel p-space-lg shadow-elev-1 lg:flex-row lg:items-center">
        <div className="space-y-space-xs">
          <div className="flex items-center gap-2 font-label-md text-label-md text-ink-soft">
            <span>Menu Akademik</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span>Dashboard</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="flex items-center gap-1.5 rounded-full bg-secondary-container px-2 py-0.5 font-label-sm text-label-sm text-on-secondary-container">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pine opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-pine" />
              </span>
              <span>{sessionId ? 'Live Monitoring Sesi Ujian' : 'Preview — Data Mock'}</span>
            </span>
          </div>
          <h1 className="mt-1 font-headline-lg text-headline-lg tracking-tight text-ink">
            Proctoring &amp; Pengawasan Peserta
          </h1>
          <p className="flex items-center gap-2 font-body-md text-body-md text-ink-soft">
            <span className="material-symbols-outlined text-[18px] text-action">computer</span>
            <span>
              Mata Kuliah:{' '}
              <strong className="font-semibold text-ink">{courseTitle}</strong> • {room}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-space-sm">
          {remain != null && (
            <div className="flex items-center gap-2 rounded-xl bg-tertiary-fixed px-space-md py-2.5 font-label-lg text-label-lg shadow-elev-1">
              <span
                className="material-symbols-outlined animate-spin text-[20px] text-tertiary"
                style={{ animationDuration: '9s' }}
              >
                timer
              </span>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase leading-none tracking-wider text-tertiary">
                  Sisa Waktu Ujian
                </span>
                <span className="text-[16px] font-bold tracking-tight text-tertiary-container">
                  {fmtClock(remain)}
                </span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 rounded-xl bg-primary-container px-space-md py-2.5 font-label-lg text-label-lg text-white shadow-elev-1 transition-all hover:bg-action"
          >
            <span className="material-symbols-outlined text-[20px]">campaign</span>
            <span>Kirim Pengumuman</span>
          </button>
          <button
            type="button"
            onClick={handleLock}
            disabled={lock.isPending}
            title="Kunci Semua Terminal (bekukan semua peserta yang aktif)"
            className="flex items-center justify-center rounded-xl bg-panel-soft p-2.5 text-ink transition-colors hover:bg-panel-raised disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[20px]">lock_clock</span>
          </button>
          <button
            type="button"
            onClick={handleUnlock}
            disabled={unlock.isPending}
            title="Buka Kunci Semua Terminal"
            className="flex items-center justify-center rounded-xl bg-panel-soft p-2.5 text-ink transition-colors hover:bg-panel-raised disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[20px]">lock_open</span>
          </button>
        </div>
      </div>

      {/* ── 4 stat cards ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((c) => (
          <div
            key={c.label}
            className="flex flex-col justify-between rounded-xl bg-panel p-space-md shadow-elev-1"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className={cn('font-label-md text-label-md', c.labelCls)}>{c.label}</span>
                <div className={cn('mt-1 text-[32px] font-bold leading-tight', c.valueCls)}>
                  {c.value}
                </div>
              </div>
              <div
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl',
                  c.iconCls,
                )}
              >
                <span className="material-symbols-outlined text-[22px]">{c.icon}</span>
              </div>
            </div>
            <div
              className={cn(
                'mt-space-sm flex items-center gap-1.5 border-t border-line pt-2 font-label-sm text-label-sm',
                c.footCls,
              )}
            >
              {c.ping ? (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pine opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-pine" />
                </span>
              ) : (
                c.footIcon && (
                  <span className="material-symbols-outlined text-[16px]">{c.footIcon}</span>
                )
              )}
              <span>{c.foot}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Toolbar: pencarian + filter + refresh ────────────────────── */}
      <div className="flex flex-col items-center justify-between gap-space-sm rounded-xl bg-panel p-space-sm shadow-elev-1 md:flex-row">
        <div className="flex w-full items-center rounded-lg bg-panel-dim px-space-md py-2 transition-all focus-within:bg-panel focus-within:shadow-elev-1 md:w-96">
          <span className="mr-2 text-[20px] text-ink-soft material-symbols-outlined">search</span>
          <input
            aria-label="Cari Mahasiswa atau NIM"
            className="w-full border-0 bg-transparent font-body-sm text-body-sm text-ink outline-none placeholder:text-outline-variant"
            placeholder="Cari Mahasiswa atau NIM..."
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              aria-label="Bersihkan pencarian"
              className="text-ink-soft hover:text-ink"
              onClick={() => setSearch('')}
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          )}
        </div>

        <div className="flex w-full items-center justify-between gap-space-sm md:w-auto md:justify-end">
          <div className="flex items-center gap-1 rounded-lg bg-panel-dim p-1">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={cn(
                  'flex items-center gap-1 rounded px-3 py-1.5 font-label-md text-label-md transition-all',
                  filter === f.key
                    ? 'bg-panel text-ink shadow-elev-1'
                    : 'text-ink-soft hover:text-ink',
                )}
              >
                {f.dot && <span className={cn('h-2 w-2 rounded-full', f.dot)} />}
                {f.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            title="Segarkan Data Monitor"
            onClick={refresh}
            className="flex items-center justify-center rounded-lg bg-panel-dim p-2 text-ink-soft transition-colors hover:bg-panel-soft hover:text-ink"
          >
            <span className={cn('material-symbols-outlined text-[20px]', spin && 'animate-spin')}>
              refresh
            </span>
          </button>
        </div>
      </div>

      {/* ── Grid peserta ─────────────────────────────────────────────── */}
      {participants.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-panel p-space-xl text-center shadow-elev-1">
          <span className="material-symbols-outlined text-[36px] text-outline-variant">
            group_add
          </span>
          <p className="font-title-md text-title-md text-ink">Belum ada peserta yang terhubung</p>
          <p className="font-body-sm text-body-sm text-ink-soft">
            Peserta akan muncul di sini setelah masuk ruang ujian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-4">
          {shown.map((p) => (
            <ParticipantCard
          key={p.attemptId}
          participant={p}
          onPeek={
            sessionId
              ? () => setPeekId(p.attemptId)
              : () => setToast('Mode preview - tidak memanggil server.')
          }
          onWarn={
            sessionId && (p.status === 'ACTIVE' || p.status === 'IDLE')
              ? () => {
                  const msg = window.prompt(
                    `Peringatan personal untuk ${p.studentName}:`,
                    'Tetap fokus pada lembar ujian.',
                  )
                  if (!msg || msg.trim().length < 2) return
                  warn.mutate(
                    { attemptId: p.attemptId, message: msg.trim() },
                    {
                      onSuccess: () => setToast(`Peringatan terkirim ke ${p.studentName}.`),
                      onError: (e) => setToast(`Gagal: ${e.message}`),
                    },
                  )
                }
              : () => setToast('Mode preview - tidak memanggil server.')
          }
          onPing={
            sessionId && (p.status === 'ACTIVE' || p.status === 'IDLE')
              ? () =>
                  ping.mutate(
                    { attemptId: p.attemptId },
                    {
                      onSuccess: () => setToast(`Ping terkirim ke ${p.studentName}.`),
                      onError: (e) => setToast(`Gagal: ${e.message}`),
                    },
                  )
              : () => setToast('Mode preview - tidak memanggil server.')
          }
          onLock={
            sessionId
              ? () => {
                  const reason = window.prompt(
                    `Dorong ${p.studentName} selesai? Tulis alasan (tercatat di audit):`,
                  )
                  if (!reason || reason.trim().length < 2) return
                  forceSubmit.mutate({ attemptId: p.attemptId, reason: reason.trim() })
                }
              : () => setToast('Mode preview - tidak memanggil server.')
          }
          onExtend={
            sessionId && (p.status === 'ACTIVE' || p.status === 'IDLE')
              ? () => extendTime.mutate({ attemptId: p.attemptId, minutes: 5 })
              : undefined
          }
          onDisqualify={
            sessionId && (p.status === 'ACTIVE' || p.status === 'IDLE')
              ? () => {
                  const reason = window.prompt(
                    `Diskualifikasi ${p.studentName}? Skor menjadi 0 dan tidak dapat dilanjutkan. Tulis alasan (tercatat di audit):`,
                  )
                  if (!reason || reason.trim().length < 2) return
                  disqualify.mutate({ attemptId: p.attemptId, reason: reason.trim() })
                }
              : undefined
          }
        />
          ))}
          {shown.length === 0 && (
            <p className="col-span-full py-space-lg text-center font-body-sm text-body-sm text-ink-soft">
              Tidak ada peserta yang cocok dengan filter/pencarian.
            </p>
          )}
        </div>
      )}

      {/* ── Panel integritas ─────────────────────────────────────────── */}
      <div className="flex flex-col items-center justify-between gap-space-md rounded-xl bg-panel p-space-lg shadow-elev-1 md:flex-row">
        <div className="flex items-center gap-space-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-action">
            <span className="material-symbols-outlined text-[28px]">security</span>
          </div>
          <div>
            <h3 className="font-title-md text-title-md text-ink">Proctoring Sandbox &amp; AI Integrity Engine</h3>
            <p className="font-body-sm text-body-sm text-ink-soft">
              Perekaman video terminal proctoring aktif dengan 30 fps frame snapshots. Deteksi
              pergerakan kursor dan deviasi window dikirimkan terenkripsi setiap 2 detik.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg bg-secondary-container px-3 py-1.5 font-label-sm text-label-sm font-semibold text-on-secondary-container">
            <span className="material-symbols-outlined text-[16px]">encrypted</span> SSL TLS 1.3
          </span>
          <span className="inline-flex items-center rounded-lg bg-panel-soft px-3 py-1.5 font-label-sm text-label-sm text-ink-soft">
            Node: CBT-SRV-JKT03
          </span>
        </div>
      </div>

      {/* ── Modal pengumuman ─────────────────────────────────────────── */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Broadcast Pengumuman Ujian"
          className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/50 p-space-md backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowModal(false)
          }}
        >
          <div className="w-full max-w-lg animate-in fade-in zoom-in-95 overflow-hidden rounded-xl bg-panel shadow-elev-3 duration-150">
            <div className="flex items-center justify-between p-space-lg">
              <div className="flex items-center gap-space-sm">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-white">
                  <span className="material-symbols-outlined text-[20px]">campaign</span>
                </div>
                <span className="font-title-md text-title-md text-ink">Broadcast Pengumuman Ujian</span>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                className="rounded-full p-1 text-ink-soft transition-colors hover:bg-panel-soft hover:text-ink"
                onClick={() => setShowModal(false)}
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="space-y-space-md px-space-lg pb-space-lg">
              <div>
                <label className="mb-1 block font-label-md text-label-md text-ink-soft">
                  Target Penerima
                </label>
                <div className="flex gap-2">
                  <span className="rounded-full bg-primary-fixed px-3 py-1 font-label-sm text-label-sm font-semibold text-action">
                    Semua Peserta ({stats.total})
                  </span>
                  <span className="cursor-pointer rounded-full bg-panel-soft px-3 py-1 font-label-sm text-label-sm text-ink-soft hover:bg-panel-raised">
                    Hanya Peringatan Anomali ({stats.anomalies})
                  </span>
                </div>
              </div>
              <div>
                <label
                  className="mb-1 block font-label-md text-label-md text-ink-soft"
                  htmlFor="announcementMsg"
                >
                  Pesan Proktor (Akan Muncul Dialog Popup Layar Penuh Peserta)
                </label>
                <textarea
                  id="announcementMsg"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Contoh: Harap perhatikan waktu tersisa 30 menit. Pastikan menekan tombol Simpan Jawaban."
                  className="w-full rounded-lg border-0 bg-panel-dim p-space-sm font-body-sm text-body-sm text-ink outline-none focus:ring-2 focus:ring-primary-container"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  <span className="material-symbols-outlined text-[16px] text-pine">info</span>
                  <span>Dialog memaksa konfirmasi baca peserta</span>
                </div>
                <div className="flex items-center gap-space-xs">
                  <button
                    type="button"
                    className="rounded-lg bg-panel-soft px-space-md py-2 font-label-md text-label-md text-ink transition-colors hover:bg-panel-raised"
                    onClick={() => setShowModal(false)}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={!message.trim() || sending}
                    onClick={sendAnnounce}
                    className="flex items-center gap-1 rounded-lg bg-primary-container px-space-md py-2 font-label-md text-label-sm text-white shadow-elev-1 transition-all hover:bg-action disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className={cn('material-symbols-outlined text-[18px]', sending && 'animate-spin')}>
                      {sending ? 'sync' : 'send'}
                    </span>
                    <span>Kirim Sekarang</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Intip Layar ────────────────────────────────────────── */}
      {sessionId && peekId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Intip Layar Peserta"
          className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/50 p-space-md backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPeekId(null)
          }}
        >
          <div className="flex max-h-dvh w-full max-w-2xl animate-in fade-in zoom-in-95 flex-col overflow-hidden rounded-xl bg-panel shadow-elev-3 duration-150">
            <div className="flex items-center justify-between border-b border-line p-space-md">
              <div className="flex min-w-0 items-center gap-space-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container text-white">
                  <span className="material-symbols-outlined text-[20px]">visibility</span>
                </div>
                <div className="min-w-0">
                  <span className="block truncate font-title-md text-title-md text-ink">
                    {peek.data?.studentName ?? '...'}
                  </span>
                  <span className="font-label-sm text-label-sm text-ink-soft">
                    NIM: {peek.data?.nim ?? '-'} · Tampilan akhir diperbarui tiap 5 detik
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                className="rounded-full p-1 text-ink-soft transition-colors hover:bg-panel-soft hover:text-ink"
                onClick={() => setPeekId(null)}
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-space-md overflow-y-auto p-space-lg">
              {peek.isLoading && (
                <p className="font-body-sm text-body-sm text-ink-soft">Memuat tampilan peserta...</p>
              )}
              {peek.isError && (
                <p className="font-body-sm text-body-sm text-error">
                  Gagal memuat: {String((peek.error as unknown as Error)?.message ?? peek.error)}
                </p>
              )}
              {peek.data && (
                <>
                  <div className="flex flex-wrap items-center gap-2 font-label-sm text-label-sm">
                    <span className="rounded-full bg-primary-fixed px-3 py-1 font-semibold text-action">
                      Posisi #{peek.data.position ?? '-'} / {peek.data.totalQuestions ?? '-'}
                    </span>
                    <span className="rounded-full bg-panel-soft px-3 py-1 text-ink-soft">
                      Terjawab: {peek.data.answeredCount}/{peek.data.totalQuestions ?? '-'}
                    </span>
                    <span className="rounded-full bg-panel-soft px-3 py-1 text-ink-soft">
                      Last seen: {peek.data.lastSeenAt ? timeAgo(peek.data.lastSeenAt) : '-'}
                    </span>
                    <span className="rounded-full bg-secondary-container px-3 py-1 font-semibold text-on-secondary-container">
                      {peek.data.status}
                    </span>
                  </div>
                  {peek.data.question ? (
                    <div className="flex flex-col gap-space-sm rounded-lg bg-panel-dim p-space-md">
                      <span className="font-label-md text-label-md font-semibold text-ink-soft">
                        Soal yang sedang dibuka
                      </span>
                      <p className="font-body-md text-body-md text-ink">
                        {peek.data.question.stem}
                      </p>
                      <ul className="flex flex-col gap-1 font-body-sm text-body-sm text-ink-soft">
                        {peek.data.question.options.slice(0, 8).map((o, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-outline-variant">·</span>
                            <span>{o.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="font-body-sm text-body-sm text-ink-soft">
                      Belum ada posisi soal tercatat (peserta belum membuka lembar atau sudah
                      selesai).
                    </p>
                  )}
                  {/* ── Linimasa peristiwa (replay timeline) ───────────────── */}
                  {timeline.data && (
                    <div className="flex flex-col gap-space-sm rounded-lg bg-panel-dim p-space-md">
                      <span className="font-label-md text-label-md font-semibold text-ink-soft">
                        Linimasa peristiwa
                      </span>
                      {(() => {
                        const discrete = timeline.data.filter((e) => e.type !== 'HEARTBEAT')
                        const beats = timeline.data.length - discrete.length
                        return (
                          <>
                            <span className="font-label-sm text-label-sm text-ink-soft">
                              {beats > 0 && `${beats} heartbeat · `}
                              {discrete.length === 0
                                ? 'belum ada peristiwa diskrit'
                                : `${discrete.length} peristiwa (terbaru dulu)`}
                            </span>
                            <ul className="flex flex-col gap-1 font-body-sm text-body-sm text-ink">
                              {discrete.slice(0, 30).map((e) => (
                                <li key={e.id} className="flex items-baseline justify-between gap-space-md">
                                  <span className="truncate">{labelEvent(e.type)}</span>
                                  <span className="shrink-0 text-label-sm text-ink-soft">
                                    {new Date(e.timestamp).toLocaleTimeString('id-ID')}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )
                      })()}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Toast stub ───────────────────────────────────────────────── */}
      {toast && (
        <div className="fixed bottom-space-lg right-space-lg z-50 max-w-sm rounded-xl bg-inverse-surface px-space-md py-3 font-body-sm text-body-sm text-inverse-on-surface shadow-elev-3">
          {toast}
        </div>
      )}
    </div>
  )
}
