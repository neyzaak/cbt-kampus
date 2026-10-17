'use client'

/**
 * WebhookJobsPanel — SIAKAD webhook delivery health (PRD §4.8).
 * Mounts in the Admin dashboard (e.g. /admin/webhooks): queue counters,
 * the failed-jobs table, and one-click manual retry.
 *
 * Retry semantics (see adminRouter.retryWebhook): the job re-runs even
 * after its 5 automatic attempts were exhausted; a fresh failure lands it
 * back in this list.
 */
import { useState } from 'react'
import { api } from '@/api/trpc'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function shortId(id: string): string {
  return id.length > 24 ? `…${id.slice(-8)}` : id
}

export function WebhookJobsPanel() {
  const utils = api.useUtils()
  const { data, isLoading } = api.admin.listFailedWebhooks.useQuery(undefined, {
    refetchInterval: 30_000,
    placeholderData: (prev) => prev,
  })
  const { mutateAsync: retryWebhook, isPending: retrying } = api.admin.retryWebhook.useMutation()
  const [error, setError] = useState<string | null>(null)

  const onRetry = async (jobId: string) => {
    setError(null)
    try {
      await retryWebhook({ jobId })
      await utils.admin.listFailedWebhooks.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencoba ulang job')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    )
  }

  const counts = data?.counts

  return (
    <div className="space-y-4">
      {/* Queue counters */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span role="status">
          ⏳ Menunggu {counts?.waiting ?? 0} · 🔄 Diproses {counts?.active ?? 0} · ✅ Terkirim{' '}
          {counts?.completed ?? 0} ·{' '}
          <span className={counts?.failed ? 'font-medium text-destructive' : ''}>
            ❌ Gagal {counts?.failed ?? 0}
          </span>
        </span>
        <span>· auto-refresh 30 dtk</span>
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {!data || data.jobs.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Tidak ada webhook SIAKAD yang gagal — semua nilai terkirim. ✓
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Attempt</TableHead>
                <TableHead>Alasan gagal</TableHead>
                <TableHead className="w-24 text-center">Percobaan</TableHead>
                <TableHead className="w-40">Waktu gagal</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.jobs.map((j) => (
                <TableRow key={j.jobId}>
                  <TableCell className="font-mono text-xs" title={j.attemptId}>
                    {shortId(j.attemptId)}
                  </TableCell>
                  <TableCell className="max-w-sm truncate" title={j.reason}>
                    {j.reason}
                  </TableCell>
                  <TableCell className="text-center tabular-nums">
                    <Badge variant="outline">{j.attemptsMade}/5</Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {j.failedAt ? new Date(j.failedAt).toLocaleString('id-ID') : '—'}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void onRetry(j.jobId)}
                      disabled={retrying}
                    >
                      Coba lagi
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
