'use client'

/**
 * ResultsWorkspace — Hasil & Penilaian dosen (PRD §4.7-4.8).
 *
 * Pilih sesi → dua panel:
 *  • Dasbor hasil (grading.getResults): baris per peserta — status, skor,
 *    progres esai.
 *  • Antrean esai (grading.getEssayQueue + gradeEssay): butir esai anonim
 *    yang menunggu manusia; skoring 0..points + umpan balik, recompute
 *    komposit terjadi di server.
 *
 * `releaseResults` masih stub di router (sprint-9b) — jadi tidak ada tombol
 * rilis palsu di sini; tombolnya lahir bareng implementasinya.
 */
import { useState } from 'react'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'

export type SessionLite = {
  id: string
  label: string
  status: string
}

type ResultRow = {
  attemptId: string
  nim: string | null
  name: string | null
  status: string
  score: number | null
  essayGraded: number
  essayTotal: number
  submittedAt: string | null
}

type EssayItem = {
  answerId: string
  stem: string
  rubric: string
  essayText: string
  points: number
  submittedAt: string | null
}

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Aktif',
  PAUSED: 'Dijeda',
  SUBMITTED: 'Selesai',
  GRADED: 'Dinilai',
  DISQUALIFIED: 'Didiskualifikasi',
  SCHEDULED: 'Terjadwal',
  ENDED: 'Berakhir',
}

function plain(stem: string) {
  return stem.replace(/\*\*/g, '').replace(/\*/g, ' ')
}

export function ResultsWorkspace({ sessions }: { sessions: SessionLite[] }) {
  const [sessionId, setSessionId] = useState(sessions[0]?.id ?? '')

  const results = api.grading.getResults.useQuery(
    { sessionId },
    { enabled: !!sessionId },
  )
  const queue = api.grading.getEssayQueue.useQuery({ sessionId }, { enabled: !!sessionId })
  const stats = api.grading.stats.useQuery({ sessionId }, { enabled: !!sessionId })
  const release = api.grading.releaseResults.useMutation()
  const grade = api.grading.gradeEssay.useMutation({
    onSuccess: () => {
      void results.refetch()
      void queue.refetch()
    },
  })

  if (sessions.length === 0) {
    return (
      <p className="mx-auto w-full max-w-4xl rounded-xl bg-surface-container-lowest p-space-lg text-center text-body-sm text-on-surface-variant shadow-sm">
        Belum ada sesi ujian pada mata kuliah Anda — buka sesi dari tab Paket
        Ujian, hasilnya muncul di sini setelah peserta men-submit.
      </p>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-space-lg pb-space-xl">
      <div>
        <h1 className="text-headline-md text-on-surface">Hasil &amp; Penilaian</h1>
        <p className="text-body-sm text-on-surface-variant">
          Dasbor per peserta dan penilaian esai anonim — esai kosong dinilai 0
          otomatis dan tidak masuk antrean.
        </p>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-label-md text-on-surface-variant">Sesi ujian</span>
        <select
          value={sessionId}
          onChange={(e) => setSessionId(e.target.value)}
          className="h-10 max-w-md rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label} ({STATUS_LABEL[s.status] ?? s.status})
            </option>
          ))}
        </select>
      </label>

      {/* Rilis + Ekspor: aksi sesi */}
      {sessionId && results.data && results.data.rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-space-md">
          <a
            href={`/api/results/export?sessionId=${encodeURIComponent(sessionId)}`}
            className="inline-flex items-center gap-1 rounded-lg px-space-md py-2 text-label-md bg-action/10 text-action shadow-elev-1 transition-colors hover:bg-action/[0.15]"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            Ekspor CSV
          </a>
          {results.data.releasedAt ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-space-md py-2 text-label-md text-pine">
              <span className="material-symbols-outlined text-[18px]">done_all</span>
              Skor dirilis ke mahasiswa
              {new Date(results.data.releasedAt).toLocaleString('id-ID')}
            </span>
          ) : (
            <button
              type="button"
              disabled={release.isPending}
              onClick={() =>
                release.mutate(
                  { sessionId },
                  {
                    onSuccess: () => results.refetch(),
                  },
                )
              }
              className="inline-flex items-center gap-1 rounded-lg px-space-md py-2 text-label-md bg-action text-white shadow-elev-1 transition-colors hover:bg-primary-container disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">campaign</span>
              {release.isPending ? 'Merilis…' : 'Rilis Skor ke Mahasiswa'}
            </button>
          )}
          {release.isError && (
            <span className="text-label-sm text-destructive" role="alert">
              {release.error.message}
            </span>
          )}
        </div>
      )}

      {/* Statistik */}
      {sessionId && stats.data && stats.data.count > 0 && (
        <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1">
          <h2 className="text-title-md text-on-surface">Statistik</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            {stats.data.count} peserta selesai · rata-rata {stats.data.mean?.toFixed(1)} · median{' '}
            {stats.data.median?.toFixed(1)} · rentang {stats.data.min?.toFixed(0)}–{stats.data.max?.toFixed(0)}
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {stats.data.buckets.map((n, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-label-sm text-on-surface-variant">
                  {[ '0-39', '40-59', '60-79', '80-89', '90-100' ][i]}
                </span>
                <div className="h-4 min-w-0 flex-1 overflow-hidden rounded bg-surface-container">
                  <div
                    className="h-full rounded bg-primary-container"
                    style={{ width: `${(n / stats.data!.count) * 100}%` }}
                  />
                </div>
                <span className="w-6 shrink-0 text-right text-label-sm text-on-surface">{n}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dasbor hasil */}
      <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1">
        <h2 className="text-title-md text-on-surface">Dasbor Hasil</h2>
        {results.isPending && (
          <p className="mt-2 text-body-sm text-on-surface-variant">Memuat hasil…</p>
        )}
        {results.isError && (
          <p className="mt-2 text-body-sm text-destructive" role="alert">
            {results.error.message}
          </p>
        )}
        {results.data && results.data.rows.length === 0 && (
          <p className="mt-2 text-body-sm text-on-surface-variant">
            Belum ada peserta yang masuk sesi ini.
          </p>
        )}
        {results.data && results.data.rows.length > 0 && (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-body-sm">
              <thead>
                <tr className="border-b border-outline-variant/40 text-label-sm text-on-surface-variant">
                  <th className="py-2 pr-3 font-medium">NIM</th>
                  <th className="py-2 pr-3 font-medium">Nama</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Skor</th>
                  <th className="py-2 pr-3 font-medium">Esai</th>
                  <th className="py-2 font-medium">Submit</th>
                </tr>
              </thead>
              <tbody>
                {results.data.rows.map((r: ResultRow) => (
                  <tr key={r.attemptId} className="border-b border-outline-variant/20">
                    <td className="py-2 pr-3 font-mono text-[12px]">{r.nim ?? '—'}</td>
                    <td className="py-2 pr-3">{r.name ?? '—'}</td>
                    <td className="py-2 pr-3">{STATUS_LABEL[r.status] ?? r.status}</td>
                    <td className="py-2 pr-3 font-semibold text-on-surface">
                      {r.score != null ? r.score.toFixed(0) : '—'}
                    </td>
                    <td className="py-2 pr-3">
                      {r.essayTotal === 0 ? (
                        <span className="text-on-surface-variant">tidak ada</span>
                      ) : r.essayGraded === r.essayTotal ? (
                        <span className="text-pine">{r.essayGraded}/{r.essayTotal}</span>
                      ) : (
                        <span className="text-tertiary font-semibold">
                          {r.essayGraded}/{r.essayTotal}
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-on-surface-variant">
                      {r.submittedAt
                        ? new Date(r.submittedAt).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'belum'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Antrean esai */}
      <div className="rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1">
        <h2 className="text-title-md text-on-surface">Antrean Esai</h2>
        {queue.isPending && (
          <p className="mt-2 text-body-sm text-on-surface-variant">Memuat antrean…</p>
        )}
        {queue.isError && (
          <p className="mt-2 text-body-sm text-destructive" role="alert">
            {queue.error.message}
          </p>
        )}
        {queue.data && queue.data.length === 0 && (
          <p className="mt-2 text-body-sm text-on-surface-variant">
            Tidak ada esai yang menunggu penilaian pada sesi ini.
          </p>
        )}
        <div className="mt-2 flex flex-col gap-space-md">
          {queue.data?.map((item: EssayItem) => (
            <EssayCard key={item.answerId} item={item} onSubmit={grade.mutate} pending={grade.isPending} />
          ))}
        </div>
        {grade.isError && (
          <p className="mt-2 text-body-sm text-destructive" role="alert">
            {grade.error.message}
          </p>
        )}
        {grade.isSuccess && grade.data && (
          <p className="mt-2 text-body-sm text-pine">
            Skor tersimpan — skor komposit peserta: {grade.data.score.toFixed(0)}.
          </p>
        )}
      </div>
    </div>
  )
}

function EssayCard({
  item,
  onSubmit,
  pending,
}: {
  item: EssayItem
  onSubmit: (input: { answerId: string; points: number; feedback?: string }) => void
  pending: boolean
}) {
  const [value, setValue] = useState(item.points)
  const [feedback, setFeedback] = useState('')

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-space-md">
      <p className="text-label-md font-semibold text-on-surface">{plain(item.stem)}</p>
      {item.rubric ? (
        <p className="rounded bg-surface-container px-2 py-1 text-body-sm text-on-surface-variant">
          Rubrik: {item.rubric}
        </p>
      ) : null}
      <p className="whitespace-pre-wrap text-body-md text-on-surface">
        {item.essayText || <span className="text-on-surface-variant">jawaban kosong</span>}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-label-sm text-on-surface-variant">Nilai ( maks. {item.points} )</span>
          <input
            type="number"
            min={0}
            max={item.points}
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            className="h-9 w-24 rounded-lg bg-surface-container-lowest px-2 text-body-md text-on-surface outline-none"
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-label-sm text-on-surface-variant">Umpan balik (opsional)</span>
          <input
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            maxLength={5000}
            className={cn('h-9 rounded-lg bg-surface-container-lowest px-2 text-body-md text-on-surface outline-none')}
          />
        </label>
        <button
          type="button"
          onClick={() =>
            onSubmit({
              answerId: item.answerId,
              points: Math.min(Math.max(value, 0), item.points),
              feedback: feedback.trim() || undefined,
            })
          }
          disabled={pending}
          className="h-9 rounded-lg bg-action px-4 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container disabled:opacity-60"
        >
          Simpan Nilai
        </button>
      </div>
    </div>
  )
}
