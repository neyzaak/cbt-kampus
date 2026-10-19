/** Jarak waktu relatif Bahasa Indonesia, mis. "10 detik lalu". */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—'
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s} detik lalu`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} menit lalu`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h} jam lalu` : `${Math.floor(h / 24)} hari lalu`
}

/** Label peristiwa linimasa proktor (enum AttemptEventType). */
export function labelEvent(type: string): string {
  const LABEL: Record<string, string> = {
    HEARTBEAT: 'Heartbeat',
    TAB_SWITCH: 'Pindah tab',
    FULLSCREEN_EXIT: 'Keluar layar penuh',
    OFFLINE: 'Tidak tersambung',
    RECONNECT: 'Sambung ulang',
    PAUSED: 'Waktu dibekukan',
    RESUMED: 'Waktu dilanjutkan',
    WARNING_SHOWN: 'Peringatan ditampilkan',
    TIME_EXTENDED: 'Waktu diperpanjang',
    KICKED: 'Dikeluarkan dari ujian',
    FORCE_SUBMITTED: 'Dipaksa mengumpulkan',
  }
  return LABEL[type] ?? type
}
