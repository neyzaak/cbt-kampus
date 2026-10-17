/**
 * Standalone BullMQ worker process (PRD §2 jobs box).
 *
 *   dev:  pnpm worker  →  tsx src/server/jobs/worker.ts
 *   prod: second container from the same image, same command
 *
 * The worker attaches to the QUEUE name; the job name (exam.completed) is
 * what dispatch routes on — one queue per concern keeps this processor
 * trivial (switch on job.name only if a second event joins this queue).
 *
 * Owns its own Redis connection (maxRetriesPerRequest: null, required by
 * BullMQ — never shared with the web app's cache client).
 */
import '../env' // must run first: loads apps/web/.env for standalone tsx runs
import { Worker } from 'bullmq'
import Redis from 'ioredis'
import { WEBHOOK_QUEUE } from './queue'
import { processSiakadWebhook } from './processors/webhook-siakad'

const connection = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
})

const worker = new Worker(WEBHOOK_QUEUE, processSiakadWebhook, {
  connection,
  concurrency: 5,
})

worker.on('completed', (job) =>
  console.log(`[worker] ${job.id} delivered (${job.name})`),
)
worker.on('failed', (job, err) =>
  console.error(
    `[worker] ${job?.id ?? '?'} FAILED after ${job?.attemptsMade ?? 0} attempt(s):`,
    err.message,
  ),
)
worker.on('error', (err) => console.error('[worker] error:', err.message))

/** Graceful shutdown — finish in-flight jobs, then quit (K8s SIGTERM). */
async function shutdown() {
  console.log('[worker] shutting down…')
  await worker.close()
  await connection.quit()
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())

console.log(`[worker] ${WEBHOOK_QUEUE} listening (concurrency 5)`)
