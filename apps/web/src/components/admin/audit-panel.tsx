'use client'

/**
 * AuditPanel �?" kesehatan antrean SIAKAD webhook (admin = ADMIN/SUPER_ADMIN).
 * Daftar 50 job gagal terbaru + tombol coba ulang manual (tRPC, diaudit).
 * Antrean dibaca dari proses web �?" worker tetap konsumennya.
 */
import { useState } from 'react'
import { api } from '@/api/trpc'

const COUNT_LABEL: Record<string, string> = {
  waiting: 'Menunggu',
  active: 'Jalan',
  completed: 'Sukses',
  failed: 'Gagal',
}

function time(iso: string | null) {
  return iso ? new Date(iso).toLocaleString('id-ID') : '?'
}

export function AuditPanel() {
  const failed = api.admin.listFailedWebhooks.useQuery()
  const retry = api.admin.retryWebhook.useMutation({
    onSuccess: () => failed.refetch(),
  })
  const [note, setNote] = useState('')

  if (failed.isPending) {
    return <p className="text-body-sm text-on-surface-variant">Memuat antrean gagal…</p>
  }
  if (failed.isError) {
    return <p className="text-body-sm text-destructive">{failed.error.message}</p>
  }

  const { jobs, counts } = failed.data

  return (
    <div className="flex flex-col gap-space-md">
      {/* Penghitung antrean */}
      <div className="grid grid-cols-2 gap-space-sm sm:grid-cols-4">
        {Object.entries(COUNT_LABEL).map(([key, label]) => (
          <div key={key} className="rounded-lg bg-surface-container-low p-3">
            <span className="text-headline-md font-bold text-on-surface">
              {counts[key as keyof typeof counts]}
            </span>
            <span className="mt-1 block text-label-sm text-on-surface-variant">{label}</span>
          </div>
        ))}
      </div>

      {retry.isError && (
        <p className="text-body-sm text-destructive" role="alert">
          {retry.error.message}
        </p>
      )}
      {note && <p className="text-body-sm text-pine">{note}</p>}

      {jobs.length === 0 ? (
        <p className="rounded-lg bg-surface-container-low p-space-md text-body-sm text-on-surface-variant">
          Tidak ada pengiriman SIAKAD yang gagal &mdash; antrean sehat.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {jobs.map((j) => (
            <div
              key={j.jobId}
              className="flex flex-wrap items-start justify-between gap-space-sm rounded-lg bg-surface-container-low p-space-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="font-mono text-label-md text-on-surface">{j.jobId}</p>
                <p className="text-label-sm text-on-surface-variant">
                  attempt {j.attemptId || '?'} • gagal {time(j.failedAt)} • percobaan ke-{j.attemptsMade}
                </p>
                <p className="mt-0.5 line-clamp-2 text-label-sm text-destructive">{j.reason}</p>
              </div>
              <button
                type="button"
                disabled={retry.isPending}
                onClick={() => {
                  setNote('')
                  retry.mutate({ jobId: j.jobId }, { onSuccess: () => setNote(`Job ${j.jobId} dikirim ulang.`) })
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-action/10 px-3 py-1.5 text-label-md text-action shadow-elev-1 transition-colors hover:bg-action/[0.15] disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">refresh</span>
                Coba Ulang
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
