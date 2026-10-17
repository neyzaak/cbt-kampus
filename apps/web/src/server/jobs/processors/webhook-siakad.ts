/**
 * SIAKAD webhook processor — the exam.completed event (PRD §4.8).
 *
 * Takes an attemptId, re-reads the FINAL score from the DB (never trusts
 * stale payload data), builds the SIAKAD contract, and POSTs it signed.
 *
 * Failure semantics:
 *  - non-2xx / network error   → throw → BullMQ retries (5×, exp backoff)
 *  - not finalized / missing   → UnrecoverableError → no retries (sending
 *    a provisional score to SIAKAD would be worse than not sending)
 *  - SIAKAD_WEBHOOK_URL unset  → simulated delivery (dev mode, the PRD
 *    contract without a SIAKAD partner)
 */
import { createHmac } from 'node:crypto'
import { UnrecoverableError, type Job } from 'bullmq'
import { prisma } from '@cbt/db'
import type { SiakadJobData } from '../queue'

const WEBHOOK_TIMEOUT_MS = 10_000

export async function processSiakadWebhook(job: Job<SiakadJobData>): Promise<void> {
  const { attemptId } = job.data

  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      student: { select: { nim: true, name: true } },
      session: {
        include: {
          package: { select: { title: true, course: { select: { code: true } } } },
        },
      },
    },
  })
  if (!attempt) throw new UnrecoverableError(`Attempt ${attemptId} not found`)

  // Not final yet (a human is still grading) — never deliver a provisional
  // score to SIAKAD.
  if (attempt.status !== 'GRADED' || attempt.score == null) {
    throw new UnrecoverableError(
      `Attempt ${attemptId} not finalized (status ${attempt.status})`,
    )
  }

  const payload = {
    event: 'exam.completed',
    attemptId: attempt.id,
    nim: attempt.student.nim,
    studentName: attempt.student.name,
    courseCode: attempt.session.package.course.code,
    examTitle: attempt.session.package.title,
    score: attempt.score,
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    gradedAt: new Date().toISOString(),
  }

  const url = process.env.SIAKAD_WEBHOOK_URL
  if (!url) {
    console.log('[siakad] simulated exam.completed →', JSON.stringify(payload))
    return
  }

  const body = JSON.stringify(payload)
  const secret = process.env.SIAKAD_WEBHOOK_SECRET
  // HMAC-SHA256 over the exact bytes — SIAKAD verifies before trusting.
  // Unsigned when no secret configured (dev); SIAKAD side must reject it.
  const signature = secret
    ? createHmac('sha256', secret).update(body).digest('hex')
    : ''

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-cbt-signature': signature,
    },
    body,
    signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  })

  if (!res.ok) {
    throw new Error(`SIAKAD responded ${res.status}: ${(await res.text()).slice(0, 200)}`)
  }
}
