/**
 * adminRouter — Admin CBT ops surface (PRD §3: monitoring, config, audit):
 * SIAKAD webhook delivery health (PRD §4.8) — failed jobs + manual retry.
 * Gated to ADMIN/SUPER_ADMIN.
 *
 * Reads the queue from the WEB process (Queue instances can inspect and
 * retry jobs producer-side); the standalone worker still owns consumption.
 */
import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { prisma } from '@cbt/db'
import { getWebhookQueue, WEBHOOK_QUEUE } from '@/server/jobs/queue'
import { roleProcedure, router } from '../trpc'

const ADMIN = roleProcedure(['ADMIN', 'SUPER_ADMIN'])

export const adminRouter = router({
  /**
   * listFailedWebhooks — the admin panel's data: recent failed jobs +
   * queue counters for context. Failures are retained 7 days
   * (removeOnFail policy in jobs/queue.ts).
   */
  listFailedWebhooks: ADMIN.query(async () => {
    const queue = getWebhookQueue()
    const [failed, counts] = await Promise.all([
      queue.getJobs(['failed'], 0, 49),
      queue.getJobCounts('waiting', 'active', 'completed', 'failed'),
    ])

    const jobs = [...failed]
      .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
      .map((j) => ({
        jobId: j.id ?? '',
        attemptId: (j.data as { attemptId?: string }).attemptId ?? '',
        reason: (j.failedReason ?? 'unknown').slice(0, 300),
        attemptsMade: j.attemptsMade,
        failedAt: j.finishedOn ? new Date(j.finishedOn).toISOString() : null,
      }))

    return { jobs, counts }
  }),

  /**
   * retryWebhook — manual retry from the panel. Sensitive action → audited.
   * retry() re-queues the job even after attempts were exhausted; if it
   * fails again it lands back in the failed list (no infinite auto-retry).
   */
  retryWebhook: ADMIN
    .input(z.object({ jobId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const queue = getWebhookQueue()
      const job = await queue.getJob(input.jobId)
      if (!job) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Job tidak ditemukan (mungkin sudah kedaluwarsa dari daftar gagal)',
        })
      }
      if ((await job.getState()) !== 'failed') {
        throw new TRPCError({ code: 'CONFLICT', message: 'Job tidak dalam keadaan gagal' })
      }
      await job.retry()

      await prisma.auditLog.create({
        data: {
          userId: ctx.user.id,
          action: 'JOB.RETRIED',
          entityType: 'Queue',
          entityId: WEBHOOK_QUEUE,
          diff: { jobId: input.jobId },
        },
      })

      return { ok: true }
    }),
})
