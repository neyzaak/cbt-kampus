'use client'

/**
 * EssayGradingUI — anonymous rubric grading (PRD §4.7): the student's essay
 * and the question + rubric side-by-side, score + feedback input, save
 * advances the queue. Graders see opaque answer ids only — never names or
 * NIMs (the server strips identity from the queue on purpose).
 */
import { useEffect, useState } from 'react'
import { api } from '@/api/trpc'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import type { EssayQueueItem } from './types'

type EssayGradingUIProps = {
  sessionId: string
}

export function EssayGradingUI({ sessionId }: EssayGradingUIProps) {
  const utils = api.useUtils()
  const { data: queue, isLoading } = api.grading.getEssayQueue.useQuery({ sessionId })
  const { mutateAsync: gradeEssay, isPending: saving } = api.grading.gradeEssay.useMutation()

  const [index, setIndex] = useState(0)
  const [points, setPoints] = useState('')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState<string | null>(null)

  /** Queue shrinks as items are graded — clamp the cursor, reset the form. */
  const item: EssayQueueItem | null =
    queue && queue.length > 0 ? queue[Math.min(index, queue.length - 1)] : null

  useEffect(() => {
    // New item in the slot → fresh form (answerId changes when we move too).
    setPoints('')
    setFeedback('')
    setError(null)
  }, [item?.answerId])

  const save = async () => {
    if (!item) return
    const p = Number(points)
    if (!Number.isFinite(p) || p < 0 || p > item.points) {
      setError(`Masukkan nilai 0–${item.points}`)
      return
    }
    setError(null)
    try {
      await gradeEssay({ answerId: item.answerId, points: p, feedback: feedback || undefined })
      await utils.grading.getEssayQueue.invalidate({ sessionId })
      await utils.grading.getResults.invalidate()
      // Stay at the same index — the next ungraded essay shifts into this slot.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan nilai')
    }
  }

  if (isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    )
  }

  if (!item) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        Semua essay pada sesi ini sudah dinilai.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {/* Queue position + manual navigation (skip without grading) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          <span className="font-medium text-foreground">Jawaban {Math.min(index + 1, queue!.length)}</span>{' '}
          dari {queue!.length} menunggu penilaian
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={index <= 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            ← Lewati
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={index >= queue!.length - 1}
            onClick={() => setIndex((i) => Math.min(queue!.length - 1, i + 1))}
          >
            Lewati →
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* Left: the question + the anonymous answer */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Soal & Jawaban Mahasiswa (anonim)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Soal
              </h3>
              <p className="whitespace-pre-wrap text-sm">{item.stem}</p>
            </div>
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Jawaban
              </h3>
              <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm leading-relaxed">
                {item.essayText || <span className="text-muted-foreground">—</span>}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Right: rubric + score + feedback */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Rubrik & Penilaian</CardTitle>
            <span className="text-xs text-muted-foreground">Skala 0–{item.points} poin</span>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Rubrik / Contoh Jawaban
              </h3>
              <p className="whitespace-pre-wrap rounded-md border border-dashed p-3 text-sm leading-relaxed">
                {item.rubric || <span className="text-muted-foreground">Rubrik tidak diisi</span>}
              </p>
            </div>
            <div>
              <label htmlFor="essay-points" className="mb-1 block text-sm font-medium">
                Nilai
              </label>
              <Input
                id="essay-points"
                type="number"
                min={0}
                max={item.points}
                step="0.5"
                placeholder={`0 – ${item.points}`}
                value={points}
                onChange={(e) => setPoints(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="essay-feedback" className="mb-1 block text-sm font-medium">
                Umpan balik (opsional)
              </label>
              <Textarea
                id="essay-feedback"
                rows={3}
                placeholder="Catatan untuk mahasiswa…"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </div>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <Button onClick={() => void save()} disabled={saving} className="w-full">
              {saving ? 'Menyimpan…' : 'Simpan nilai'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
