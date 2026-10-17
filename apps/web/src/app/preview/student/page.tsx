'use client'

/**
 * PREVIEW — the full Exam Player with mock data (server optional).
 * Everything interactive works locally: timer ticks, navigator updates,
 * flag (Alt+F), navigation (Alt+←/→), prev/next. Mutations fail silently
 * (no backend session), so the save indicator correctly shows 🔴 offline —
 * the designed offline state, visible on purpose.
 */
import { useEffect, useMemo, useState } from 'react'
import { ExamPlayer, type QuestionSlotContext, type ExamPlayerBootstrap } from '@/components/exam/exam-player'

type MockQuestion = { stem: string; options: Array<{ id: string; text: string }> }

const QUESTIONS: Record<string, MockQuestion> = {
  q1: {
    stem: 'Berapa kompleksitas waktu pencarian biner (binary search) pada array terurut berukuran n?',
    options: [
      { id: 'a', text: 'O(1)' },
      { id: 'b', text: 'O(log n)' },
      { id: 'c', text: 'O(n)' },
      { id: 'd', text: 'O(n log n)' },
    ],
  },
  q2: {
    stem: 'Struktur data mana yang menerapkan prinsip LIFO (Last In, First Out)?',
    options: [
      { id: 'a', text: 'Queue (antrean)' },
      { id: 'b', text: 'Stack (tumpukan)' },
      { id: 'c', text: 'Linked list' },
      { id: 'd', text: 'Binary tree' },
    ],
  },
  q3: {
    stem: 'Berapa kompleksitas waktu KASUS TERBURUK bubble sort pada array berukuran n?',
    options: [
      { id: 'a', text: 'O(n)' },
      { id: 'b', text: 'O(n log n)' },
      { id: 'c', text: 'O(n²)' },
      { id: 'd', text: 'O(log n)' },
    ],
  },
  q4: {
    stem: 'Algoritma BFS (Breadth-First Search) paling alami memakai struktur data…',
    options: [
      { id: 'a', text: 'Stack' },
      { id: 'b', text: 'Queue' },
      { id: 'c', text: 'Priority queue' },
      { id: 'd', text: 'Hash map' },
    ],
  },
  q5: {
    stem: 'Rata-rata kompleksitas pencarian pada hash map yang terdistribusi baik adalah…',
    options: [
      { id: 'a', text: 'O(1)' },
      { id: 'b', text: 'O(log n)' },
      { id: 'c', text: 'O(n)' },
      { id: 'd', text: 'O(n²)' },
    ],
  },
  q6: {
    stem: 'Linked list mendukung akses acak ke elemen ke-i dengan kompleksitas O(1).',
    options: [
      { id: 'benar', text: 'Benar' },
      { id: 'salah', text: 'Salah' },
    ],
  },
  q7: {
    stem: 'Kompleksitas waktu kasus terburuk Quicksort adalah O(n log n).',
    options: [
      { id: 'benar', text: 'Benar' },
      { id: 'salah', text: 'Salah' },
    ],
  },
}

const BOOTSTRAP: Omit<ExamPlayerBootstrap, 'endsAt'> = {
  attemptId: 'preview-attempt-001',
  examTitle: 'UTS Algoritma & Struktur Data — PREVIEW (mock · offline)',
  config: { allowBackNav: true, requireFullscreen: false, fullscreenExitLimit: 3 },
  layout: {
    sections: [
      {
        sectionId: 'sec-a',
        title: 'Section A — Pilihan Ganda',
        questions: ['q1', 'q2', 'q3', 'q4', 'q5'].map((id) => ({ questionVersionId: id })),
      },
      {
        sectionId: 'sec-b',
        title: 'Section B — Benar / Salah',
        questions: ['q6', 'q7'].map((id) => ({ questionVersionId: id })),
      },
    ],
  },
}

export default function StudentPreview() {
  // Time-dependent UI: render the player only after mount so the countdown
  // is computed on the client (avoids SSR hydration mismatch).
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const bootstrap = useMemo<ExamPlayerBootstrap | null>(
    () => (mounted ? { ...BOOTSTRAP, endsAt: Date.now() + 42 * 60_000 } : null),
    [mounted],
  )

  const renderQuestion = (ctx: QuestionSlotContext) => {
    const q = QUESTIONS[ctx.questionVersionId]
    if (!q) return <p className="text-sm text-muted-foreground">Soal tidak ditemukan (preview).</p>
    const raw = ctx.answer?.value
    const selected = Array.isArray(raw) ? (raw as string[]) : []

    return (
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{q.stem}</p>
        <div className="space-y-2">
          {q.options.map((o, i) => {
            const active = selected.includes(o.id)
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => ctx.onAnswer([o.id])}
                aria-pressed={active}
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${
                  active ? 'border-primary bg-primary/10' : 'hover:bg-accent'
                }`}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-medium ${
                    active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                  aria-hidden="true"
                >
                  {String.fromCharCode(65 + i)}
                </span>
                {o.text}
              </button>
            )
          })}
        </div>
        <p className="text-[11px] text-muted-foreground">
          PREVIEW: jawaban hanya tersimpan di memori — indikator di top bar akan
          menunjukkan 🔴 offline karena server tidak tersedia.
        </p>
      </div>
    )
  }

  if (!bootstrap) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
        Menyiapkan preview…
      </div>
    )
  }

  return <ExamPlayer bootstrap={bootstrap} renderQuestion={renderQuestion} />
}
