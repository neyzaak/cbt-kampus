'use client'

/**
 * PREVIEW Fase 2 — Exam Player dengan data mock, mengikuti referensi
 * exam_player_ui (stem kaya + panel media + blok kode + opsi A–E).
 * Timer, navigator, flag, shortcut, dan auto-save berjalan sungguhan;
 * mutasi gagal senyap (tanpa sesi) → indikator menunjukkan 🔴 offline.
 */
import { useEffect, useMemo, useState } from 'react'
import { CodePanel, OptionRow } from '@/components/exam/player/question-stage'
import {
  ExamPlayer,
  type ExamPlayerBootstrap,
  type QuestionSlotContext,
} from '@/components/exam/exam-player'

type MockOption = { id: string; title: string; description?: string }
type MockQuestion = {
  section: 'a' | 'b'
  stem: string
  code?: { fileName: string; body: string; footer: string }
  prompt: string
  options: MockOption[]
}

const QUESTIONS: Record<string, MockQuestion> = {
  q1: {
    section: 'a',
    stem: 'Diberikan sebuah struktur data Binary Search Tree (BST) yang tidak seimbang (unbalanced) di mana seluruh elemen dimasukkan dalam urutan menaik (ascending order).',
    code: {
      fileName: 'bst_search_complexity.cpp',
      body: `int search(Node* root, int key) {
    // Skewed tree: setiap node hanya punya
    // satu anak kanan.
    while (root != nullptr && root->key != key)
        root = root->right;
    return root ? root->key : -1;
}`,
      footer: 'Skema: Linked-list murni',
    },
    prompt: 'Berapakah kompleksitas waktu pencarian (searching) elemen dalam skenario terburuk (worst-case scenario)?',
    options: [
      { id: 'a', title: 'O(1) — Constant Time', description: 'Akses langsung ke elemen tanpa iterasi' },
      { id: 'b', title: 'O(log n) — Logarithmic Time', description: 'Berlaku untuk BST yang seimbang (balanced)' },
      { id: 'c', title: 'O(n) — Linear Time (Degenerate / Linked-list case)', description: 'Seluruh n simpul harus ditelusuri berurutan' },
      { id: 'd', title: 'O(n²) — Quadratic Time', description: 'Tidak relevan untuk operasi pencarian tunggal' },
    ],
  },
  q2: {
    section: 'a',
    stem: 'Struktur data mana yang menerapkan prinsip LIFO (Last In, First Out) pada operasi tambah dan ambil elemen?',
    prompt: 'Pilih satu jawaban yang paling tepat.',
    options: [
      { id: 'a', title: 'Queue (antrean)', description: 'Bekerja dengan prinsip FIFO' },
      { id: 'b', title: 'Stack (tumpukan)', description: 'Push dan pop terjadi di satu ujung yang sama' },
      { id: 'c', title: 'Linked list', description: 'Struktur linear dengan pointer antar-simpul' },
      { id: 'd', title: 'Binary tree', description: 'Struktur hierarki dua anak per simpul' },
    ],
  },
  q3: {
    section: 'a',
    stem: 'Berapa kompleksitas waktu kasus terburuk bubble sort pada array berukuran n?',
    prompt: 'Pertimbangkan kondisi array terbalik (reverse-sorted).',
    options: [
      { id: 'a', title: 'O(n)', description: 'Hanya jika array sudah terurut' },
      { id: 'b', title: 'O(n log n)', description: 'Kelas kompleksitas merge sort' },
      { id: 'c', title: 'O(n²)', description: 'Perbandingan berpasangan dilakukan penuh' },
      { id: 'd', title: 'O(log n)', description: 'Bukan kelas algoritma pengurutan' },
    ],
  },
  q4: {
    section: 'a',
    stem: 'Algoritma BFS (Breadth-First Search) paling alami memakai struktur data…',
    prompt: 'Pilih satu jawaban.',
    options: [
      { id: 'a', title: 'Stack', description: 'Digunakan oleh DFS, bukan BFS' },
      { id: 'b', title: 'Queue', description: 'Kunjungan per level (level-order)' },
      { id: 'c', title: 'Priority queue', description: 'Digunakan oleh Dijkstra / A*' },
      { id: 'd', title: 'Hash map', description: 'Hanya untuk pelacak simpul terkunjungi' },
    ],
  },
  q5: {
    section: 'a',
    stem: 'Rata-rata kompleksitas pencarian pada hash map yang terdistribusi baik adalah…',
    prompt: 'Asumsikan fungsi hash berkualitas dan beban tabel terjaga.',
    options: [
      { id: 'a', title: 'O(1)', description: 'Akses konstanta rata-rata (amortized)' },
      { id: 'b', title: 'O(log n)', description: 'Kelas pencarian pohon seimbang' },
      { id: 'c', title: 'O(n)', description: 'Terjadi pada kolisi ekstrem (worst case)' },
      { id: 'd', title: 'O(n²)', description: 'Bukan kelas operasi hash' },
    ],
  },
  q6: {
    section: 'b',
    stem: 'Linked list mendukung akses acak ke elemen ke-i dengan kompleksitas O(1).',
    prompt: 'Nilai pernyataan di atas.',
    options: [
      { id: 'benar', title: 'Benar' },
      { id: 'salah', title: 'Salah', description: 'Akses ke-i harus menelusuri simpul satu per satu (O(n))' },
    ],
  },
  q7: {
    section: 'b',
    stem: 'Kompleksitas waktu kasus terburuk Quicksort adalah O(n log n).',
    prompt: 'Nilai pernyataan di atas.',
    options: [
      { id: 'benar', title: 'Benar' },
      { id: 'salah', title: 'Salah', description: 'Worst case Quicksort adalah O(n²) pada pivot buruk' },
    ],
  },
}

const BOOTSTRAP: Omit<ExamPlayerBootstrap, 'endsAt'> = {
  attemptId: 'preview-attempt-001',
  examTitle: 'UTS Algoritma & Struktur Data',
  courseCode: 'CS301',
  sesiLabel: 'SESI-02',
  nim: '2108561042',
  studentName: 'Budi Pratama (Kelas A)',
  config: { allowBackNav: true, requireFullscreen: false, fullscreenExitLimit: 3 },
  layout: {
    sections: [
      {
        sectionId: 'sec-a',
        title: 'Section A — Pilihan Ganda',
        questions: ['q1', 'q2', 'q3', 'q4', 'q5'].map((id) => ({ questionVersionId: id, points: 2.5 })),
      },
      {
        sectionId: 'sec-b',
        title: 'Section B — Benar / Salah',
        questions: ['q6', 'q7'].map((id) => ({ questionVersionId: id, points: 2 })),
      },
    ],
  },
}

export default function StudentPreview() {
  // Time-dependent UI: render player hanya setelah mount (hindari
  // hydration mismatch pada hitungan detik).
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const bootstrap = useMemo<ExamPlayerBootstrap | null>(
    () => (mounted ? { ...BOOTSTRAP, endsAt: Date.now() + 84 * 60_000 } : null),
    [mounted],
  )

  const renderQuestion = (ctx: QuestionSlotContext) => {
    const q = QUESTIONS[ctx.questionVersionId]
    if (!q) return <p className="text-body-md text-on-surface-variant">Soal tidak ditemukan (preview).</p>
    const raw = ctx.answer?.value
    const selected = Array.isArray(raw) ? (raw as string[]) : []

    return (
      <div className="flex flex-col gap-space-md">
        <p className="text-body-md leading-relaxed">
          {q.stem.split(/(\*[^*]+\*)/).map((part, i) =>
            part.startsWith('*') && part.endsWith('*') ? (
              <strong key={i}>{part.slice(1, -1)}</strong>
            ) : (
              <span key={i}>{part}</span>
            ),
          )}
        </p>
        {q.code && (
          <div className="grid grid-cols-1 gap-space-md rounded-xl bg-surface-container-low p-space-md md:grid-cols-2">
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg bg-surface-container-lowest p-space-md shadow-elev-1">
              <span className="text-label-sm uppercase tracking-wider text-on-surface-variant">
                Visualisasi Struktur Data
              </span>
              <span className="material-symbols-outlined text-[48px] text-primary-container" aria-hidden="true">
                account_tree
              </span>
              <span className="text-label-sm text-on-surface-variant">Diagram ilustratif (mock)</span>
            </div>
            <CodePanel fileName={q.code.fileName} code={q.code.body} footer={q.code.footer} />
          </div>
        )}
        <p className="text-title-md text-on-surface">{q.prompt}</p>
        <div role="radiogroup" aria-label="Pilihan Jawaban" className="flex flex-col gap-space-sm">
          {q.options.map((o, i) => (
            <OptionRow
              key={o.id}
              letter={String.fromCharCode(65 + i)}
              title={o.title}
              description={o.description}
              selected={selected.includes(o.id)}
              onSelect={() => ctx.onAnswer([o.id])}
            />
          ))}
        </div>
        <p className="text-[11px] text-on-surface-variant">
          PREVIEW: jawaban hanya tersimpan di memori — indikator di app bar akan
          menunjukkan 🔴 offline karena server tidak tersedia.
        </p>
      </div>
    )
  }

  if (!bootstrap) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-body-md text-on-surface-variant">
        Menyiapkan preview…
      </div>
    )
  }

  return (
    <ExamPlayer
      bootstrap={bootstrap}
      renderQuestion={renderQuestion}
      // Kartu lembar acuan persis reference (Tabel Kompleksitas CS301).
      referenceTitle="Tabel Kompleksitas"
      referenceSubtitle="Lembar Acuan Teori CS301"
    />
  )
}
