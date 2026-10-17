/** Compact relative time: "baru saja", "42 dtk lalu", "5 mnt lalu", "2 jam lalu". */
export function timeAgo(at: string | number | null | undefined): string {
  if (at == null || at === '') return '—'
  const ms = typeof at === 'number' ? at : new Date(at).getTime()
  if (!Number.isFinite(ms)) return '—'
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (s < 5) return 'baru saja'
  if (s < 60) return `${s} dtk lalu`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} mnt lalu`
  return `${Math.floor(m / 60)} jam lalu`
}
