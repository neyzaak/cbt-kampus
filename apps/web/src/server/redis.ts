/**
 * Redis access layer — client singleton, the central key schema, and the
 * shared rate limiter. Everything Redis in the app goes through this file
 * so key names and failure modes stay auditable in one place (PRD §5).
 */
import Redis from 'ioredis'

/** Reuse across Next.js dev hot-reloads (one client per process in prod). */
const globalForRedis = globalThis as unknown as { redis?: Redis; redisWarned?: boolean }

/**
 * App-cache client: presence, attempt snapshots, rate limits, content cache.
 *
 * Sprint 5's BullMQ worker uses its OWN connection (requires
 * maxRetriesPerRequest: null) — queue and cache failure modes differ, and
 * mixing them means one blocked queue can stall presence reads.
 *
 * `enableOfflineQueue: false` makes joins/heartbeats fail fast when Redis is
 * unreachable instead of silently queueing — callers can fall back to PG.
 */
export const redis =
  globalForRedis.redis ??
  new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    retryStrategy: (times) => Math.min(times * 2_000, 30_000),
  })

/**
 * Tanpa listener `error`, tiap retry koneksi melempar "Unhandled error event"
 * dan membanjiri console dev. Log sekali per status down; senyap lagi saat
 * koneksi pulih. Perilaku aplikasi tidak berubah (tetap fail-fast/fallback).
 */
redis.on('error', (err) => {
  if (!globalForRedis.redisWarned) {
    globalForRedis.redisWarned = true
    console.warn(`[redis] tidak terjangkau (${err.message || 'koneksi ditolak — Redis tidak jalan?'}) — fitur terkait fail-fast/fallback. Jalankan Redis di REDIS_URL bila perlu.`)
  }
})
redis.on('ready', () => {
  globalForRedis.redisWarned = false
})

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis

/** Central key schema — every Redis key in the system is named here. */
export const keys = {
  /** Per-attempt snapshot hash — the hot state for join/heartbeat (H*ALL). */
  attempt: (attemptId: string) => `attempt:${attemptId}`,
  /** TTL key — its existence means "client is online" (30s presence). */
  live: (attemptId: string) => `live:${attemptId}`,
  /** Exam content (questions, answerKey STRIPPED) — p95 <500ms target (PRD §5). */
  content: (packageId: string) => `content:${packageId}`,
  rate: (name: string, id: string) => `rate:${name}:${id}`,
} as const

/**
 * Fixed-window rate limiter; returns true when the call is allowed.
 *
 * INCR creates, EXPIRE NX sets the window TTL exactly once (atomic MULTI).
 * Fails CLOSED on Redis errors — a limiter that fails open is decoration.
 *
 * ponytail: fixed window, not sliding/GCRA — fine for "100/min/user" style
 * limits; revisit only if abuse shows boundary bursting in the metrics.
 */
export async function rateLimit(
  name: string,
  id: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const k = keys.rate(name, id)
  const res = await redis.multi().incr(k).expire(k, windowSec, 'NX').exec()
  const count = Number(res?.[0]?.[1] ?? Number.MAX_SAFE_INTEGER)
  return count <= limit
}
