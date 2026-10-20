/**
 * Bus real-time in-process (PRD A4.8 terowongan: broadcast proctor ->
 * mahasiswa + event waktu). Satu web instance dev = Map cukup.
 * ponytail: in-memory, tidak persist, subscriber yang mati tidak tahu
 * pesan lampau — kalau web di-scale multi-replica, ganti ke Redis pub/sub
 * (publish/subscribe via ioredis) tanpa mengubah konsumen.
 */
export type RtEvent =
  | { type: 'BROADCAST'; text: string; at: string }
  | { type: 'TIME_EXTENDED'; endsAt: string; extensionMin: number }
  /** Dasbor proktor saat data kartu berubah (join/submit/aksi pengawas) —
   *  subscriber menggantikan polling refetch dengan refetch sesuai kejadian. */
  | { type: 'SESSION_DIRTY' }
  /** Per-satu-peserta (ruang attempt:…). */
  | { type: 'WARN'; text: string; at: string }
  | { type: 'PING'; at: string }
  /** Kunci/buka kunci seluruh terminal sesi (PRD §4.6). */
  | { type: 'SESSION_LOCKED'; at: string; reason?: string | null }
  | { type: 'SESSION_UNLOCKED'; at: string }

type Listener = (event: RtEvent) => void

const rooms = new Map<string, Set<Listener>>()

/** Proktor mengumumkan / mengubah waktu — semua SSE mahasiswa sesi ini. */
export function publish(sessionId: string, event: RtEvent) {
  for (const fn of rooms.get(sessionId) ?? []) {
    try {
      fn(event)
    } catch {
      // Subscriber mati di tengah jalan — biarkan stream sendiri yang
      // membersihkan diri; satu listener bocor tak boleh menggagalkan yang lain.
    }
  }
}

/** Daftar ke ruang sesi; balikan = fungsi batal langganan (idempoten). */
export function subscribe(sessionId: string, fn: Listener): () => void {
  let set = rooms.get(sessionId)
  if (!set) {
    set = new Set()
    rooms.set(sessionId, set)
  }
  set.add(fn)
  return () => {
    const cur = rooms.get(sessionId)
    if (!cur) return
    cur.delete(fn)
    if (cur.size === 0) rooms.delete(sessionId)
  }
}
