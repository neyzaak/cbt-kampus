/**
 * BullMQ queue — SIAKAD webhook delivery (PRD §2 jobs box, §4.8).
 *
 * Producer side (web app): getWebhookQueue() + dispatchSiakadWebhook().
 * Consumer side: the standalone worker process (server/jobs/worker.ts).
 *
 * Connection: BullMQ REQUIRES maxRetriesPerRequest: null and therefore its
 * own connection — never shared with the app cache client (different
 * failure modes; a blocked queue must not stall presence reads).
 *
 * Delivery semantics: at-least-once. jobId dedupes per attempt, so re-runs
 * and double-submits never spam SIAKAD; SIAKAD must tolerate duplicates.
 */
import { Queue } from 'bullmq'
import Redis from 'ioredis'

export const WEBHOOK_QUEUE = 'webhook-queue'
export const SIAKAD_EVENT = 'exam.completed'

/** Job payload — deliberately tiny; the worker re-reads everything. */
export type SiakadJobData = { attemptId: string }

/** Reuse across Next.js dev hot-reloads (one producer connection per proc). */
const globalForQueue = globalThis as unknown as { webhookQueue?: Queue; queueWarned?: boolean }

export function getWebhookQueue(): Queue {
  if (!globalForQueue.webhookQueue) {
    const connection = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      maxRetriesPerRequest: null, // BullMQ requirement
    })
    // Sama seperti redis.ts: cegah spam "Unhandled error event" saat Redis mati.
    connection.on('error', (err) => {
      if (!globalForQueue.queueWarned) {
        globalForQueue.queueWarned = true
        console.warn(`[queue] redis tidak terjangkau (${err.message || 'koneksi ditolak — Redis tidak jalan?'}) — delivery webhook ditunda.`)
      }
    })
    connection.on('ready', () => {
      globalForQueue.queueWarned = false
    })
    globalForQueue.webhookQueue = new Queue(WEBHOOK_QUEUE, {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: { age: 24 * 3600, count: 1000 },
        /** Failures KEPT for the admin panel + manual retry (PRD §4.8 ops).
         *  ponytail: 7-day window — failures older than that are re-derivable
         *  by re-running gradeAttempt; raise the age if audits demand. */
        removeOnFail: { age: 7 * 24 * 3600, count: 5000 },
      },
    })
  }
  return globalForQueue.webhookQueue
}

/**
 * Dispatch the exam.completed webhook (PRD §4.8).
 *
 * Fire-and-forget BY DESIGN: grading is the source of truth, delivery is
 * best-effort — a Redis outage must never fail a grade. Errors are logged
 * and surface in the admin panel instead.
 *
 * jobId = `siakad-<attemptId>` dedupes per attempt (BullMQ forbids ':' in
 * custom ids):
 *  - double-submits / re-runs within the retention window: no-op,
 *  - a failed job keeps its id, so re-dispatch after failure is ignored —
 *    the admin panel's manual retry is the recovery path (by design),
 *  - after a successful job ages out (24h) a later re-grade re-fires —
 *    at-least-once, SIAKAD tolerates duplicates.
 */
export async function dispatchSiakadWebhook(attemptId: string): Promise<void> {
  try {
    await getWebhookQueue().add(SIAKAD_EVENT, { attemptId }, { jobId: `siakad-${attemptId}` })
  } catch (err) {
    console.error('[siakad] enqueue failed — grade saved, webhook undelivered:', err)
  }
}
