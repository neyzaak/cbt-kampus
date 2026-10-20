'use client'

/**
 * QuestionForm — editor satu soal (referensi: question_builder_form).
 *
 * Bentuk form memetakan 1:1 ke kontrak bank soal di @/lib/question-schemas
 * (questionDraftSchema) — validasi memakai schema yang SAMA dengan server,
 * jadi publikasi ke api.question.create/update tinggal satu panggilan.
 *
 * Mode preview (tanpa courseId): konten contoh terisi, aksi simpan hanya
 * memvalidasi (tidak ada keberhasilan palsu). Mode live: create/update nyata.
 */
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'

type MediaRef = { kind: 'IMAGE' | 'AUDIO' | 'VIDEO'; url: string; alt?: string }
import {
  BLOOM_LEVELS,
  questionDraftSchema,
  type BloomLevelValue,
} from '@/lib/question-schemas'
import { ImportDocxDialog } from './import-docx-dialog'

type FormType =
  | 'SINGLE_CHOICE'
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'ESSAY'
  | 'MATCHING'
  | 'ORDERING'
  | 'FILL_BLANK'
type Option = { id: string; text: string }
type Issue = { path: string; message: string }

type Props = {
  /** Ada courseId = mode live (menyimpan ke server). */
  courseId?: string
  /** Mengisi editor dengan soal yang sudah ada (mode versi baru). */
  questionId?: string
  courseName?: string
  /** Paksa tampilan contoh walau courseId ada (dipakai halaman preview). */
  demo?: boolean
}

const LETTERS = 'ABCDEFGHIJ'

const TYPE_OPTIONS: Array<{ value: FormType; label: string; icon: string }> = [
  { value: 'SINGLE_CHOICE', label: 'Pilihan Ganda (PG Tunggal)', icon: 'radio_button_checked' },
  { value: 'MULTIPLE_CHOICE', label: 'Pilihan Ganda Kompleks (Multi Jawaban)', icon: 'check_box' },
  { value: 'ESSAY', label: 'Uraian / Essay Terbuka', icon: 'notes' },
  { value: 'TRUE_FALSE', label: 'Pernyataan Benar / Salah', icon: 'rule' },
  { value: 'MATCHING', label: 'Menjodohkan (Matching Pair)', icon: 'compare_arrows' },
  { value: 'ORDERING', label: 'Mengurutkan (Ordering)', icon: 'sort' },
  { value: 'FILL_BLANK', label: 'Isian Singkat (Fill the Blank)', icon: 'edit_note' },
]

const BLOOM_LABEL: Record<BloomLevelValue, string> = {
  REMEMBER: 'C1 — Mengingat',
  UNDERSTAND: 'C2 — Memahami',
  APPLY: 'C3 — Menerapkan',
  ANALYZE: 'C4 — Menganalisis',
  EVALUATE: 'C5 — Mengevaluasi',
  CREATE: 'C6 — Menciptakan',
}

const TF_OPTIONS: Option[] = [
  { id: 'true', text: 'Benar' },
  { id: 'false', text: 'Salah' },
]

const DEMO_OPTIONS: Option[] = [
  { id: 'demo-opt-a', text: 'O(1) - Constant Time' },
  { id: 'demo-opt-b', text: 'O(log n) - Logarithmic Time' },
  { id: 'demo-opt-c', text: 'O(n) - Linear Time (Degenerate / Linked-list case)' },
  { id: 'demo-opt-d', text: 'O(n²) - Quadratic Time' },
]

const DEMO_STEM = `Diberikan sebuah struktur data Binary Search Tree (BST) yang tidak seimbang (unbalanced BST) di mana seluruh elemen dimasukkan dalam urutan terurut menaik (ascending order).

Berapakah kompleksitas waktu pencarian (searching) elemen dalam skenario terburuk (worst-case scenario)?`

const DEMO_EXPLANATION =
  'Ketika node dimasukkan secara terurut (ascending order), Binary Search Tree akan mengalami skewing (skewed tree) searah menyerupai linked list murni. Ketinggian pohon h menjadi sama dengan n, sehingga operasi pencarian elemen terburuk membutuhkan penelusuran n simpul dengan kompleksitas O(n).'

const TAG_DOTS = ['bg-action', 'bg-pine', 'bg-tertiary', 'bg-primary-container']

function newOption(): Option {
  return { id: crypto.randomUUID(), text: '' }
}

function emptyOptions(n: number): Option[] {
  return Array.from({ length: n }, newOption)
}

/** Minimal opsi per tipe (kontrak: SC ≥2, MC ≥3, TF tepat 2, Matching 2 pasang). */
const MIN_OPTIONS: Record<FormType, number> = {
  SINGLE_CHOICE: 2,
  MULTIPLE_CHOICE: 3,
  TRUE_FALSE: 2,
  ESSAY: 0,
  MATCHING: 4,
  ORDERING: 3,
  FILL_BLANK: 1,
}

const MAX_PAIRS = 8

type Pair = { id: string; left: string; rightId: string; right: string }

function newPair(): Pair {
  return { id: crypto.randomUUID(), left: '', rightId: crypto.randomUUID(), right: '' }
}

const MAX_OPTIONS = 10

export function QuestionForm({ courseId, questionId, courseName = 'IF202 - Struktur Data', demo }: Props) {
  const isDemo = demo ?? !courseId

  const [type, setType] = useState<FormType>('SINGLE_CHOICE')
  const [stem, setStem] = useState(isDemo ? DEMO_STEM : '')
  const [explanation, setExplanation] = useState(isDemo ? DEMO_EXPLANATION : '')
  const [rubric, setRubric] = useState('')
  const [tags, setTags] = useState<string[]>(
    isDemo ? ['Algoritma Dasar', 'BST & Tree', 'Kompleksitas Waktu', 'UTS 2024'] : [],
  )
  const [tagDraft, setTagDraft] = useState('')
  const [difficulty, setDifficulty] = useState(3)
  const [bloom, setBloom] = useState<BloomLevelValue | ''>('APPLY')
  const [options, setOptions] = useState<Option[]>(isDemo ? DEMO_OPTIONS : emptyOptions(4))
  const [correctIds, setCorrectIds] = useState<string[]>(isDemo ? ['demo-opt-c'] : [])
  const [pairs, setPairs] = useState<Pair[]>([])
  const [criteria, setCriteria] = useState<string[]>([])
  /** Media soal (PRD A4.1): diunggah ke MinIO via /api/media. */
  const [media, setMedia] = useState<MediaRef[]>([])
  const [uploading, setUploading] = useState(false)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [issues, setIssues] = useState<Issue[]>([])
  const [toast, setToast] = useState<string | null>(null)

  const create = api.question.create.useMutation()
  const update = api.question.update.useMutation()
  const saving = create.isPending || update.isPending

  // ── Mode edit: prafill dari versi saat ini (question.get) ────────────────
  const utils = api.useUtils()
  const loaded = api.question.get.useQuery(
    { questionId: questionId! },
    { enabled: !isDemo && !!questionId },
  )
  /** Inversi buildDraft() per tipe — versi tersimpan = draft yang sama. */
  function applyLoaded(d: NonNullable<typeof loaded.data>) {
    setType(d.type as FormType)
    setStem(d.stem)
    setExplanation(d.explanation ?? '')
    setTags(d.tags)
    setDifficulty(d.difficulty)
    setBloom((d.bloom ?? '') as BloomLevelValue | '')
    setMedia(d.media as MediaRef[])
    const key = (d.answerKeyJson ?? {}) as Record<string, unknown>
    const opts = (Array.isArray(d.optionsJson) ? d.optionsJson : []) as Array<{ id?: string; text?: string; side?: string }>
    if (d.type === 'ESSAY') {
      setRubric(String(key.rubric ?? ''))
      setCriteria([])
      setOptions([])
      setCorrectIds([])
      setPairs([])
    } else if (d.type === 'MATCHING') {
      const rights = opts.filter((o) => o.side === 'right')
      setPairs(
        opts
          .filter((o) => o.side === 'left')
          .map((o) => {
            const rightId = String((key.pairs as Record<string, string>)?.[o.id!] ?? '')
            return {
              id: o.id!,
              left: o.text ?? '',
              rightId,
              right: rights.find((r) => r.id === rightId)?.text ?? '',
            }
          }),
      )
      setOptions([])
      setCorrectIds([])
      setRubric('')
    } else if (d.type === 'ORDERING') {
      // Urutan simpan = kunci jawaban; tampilkan dalam urutan itu.
      const byId = new Map(opts.map((o) => [String(o.id), String(o.text ?? '')]))
      const ids = (key.orderIds as string[] | undefined) ?? opts.map((o) => String(o.id))
      setOptions(ids.map((id) => ({ id, text: byId.get(id) ?? '' })))
      setCorrectIds([])
    } else if (d.type === 'FILL_BLANK') {
      setOptions(((key.answers as string[] | undefined) ?? []).map((t) => ({ id: crypto.randomUUID(), text: t })))
      setCorrectIds([])
    } else {
      setOptions(opts.map((o) => ({ id: String(o.id), text: String(o.text ?? '') })))
      setCorrectIds(((key.optionIds as string[] | undefined) ?? []).map(String).filter(Boolean))
    }
    setIssues([])
  }
  const prefillKey = loaded.data ? `${loaded.data.id}:${loaded.data.version}` : null
  useEffect(() => {
    if (loaded.data) applyLoaded(loaded.data)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillKey])

  // ── Autosave draft WIP ke server (Sprint 4, QuestionDraft) ──────────────
  const draftSave = api.question.saveDraft.useMutation()
  const draftDelete = api.question.deleteDraft.useMutation()
  const draftWip = api.question.getDraft.useQuery(
    { courseId: courseId!, questionId },
    { enabled: !isDemo && !!courseId },
  )
  /** Kunci WIP terakhir yang tersimpan — mencegah save bolak-balik tiap render. */
  const lastSavedRef = useRef<string | null>(null)

  function buildWip(): Record<string, unknown> {
    return {
      type,
      stem,
      explanation,
      rubric,
      tags,
      difficulty,
      bloom,
      options,
      correctIds,
      pairs,
      criteria,
      media,
    }
  }

  /** Inversi buildWip — restore state form dari payload tersimpan. */
  function applyWip(w: Record<string, unknown>) {
    if (typeof w.type === 'string' && TYPE_OPTIONS.some((o) => o.value === w.type)) {
      setType(w.type as FormType)
    }
    if (typeof w.stem === 'string') setStem(w.stem)
    if (typeof w.explanation === 'string') setExplanation(w.explanation)
    if (typeof w.rubric === 'string') setRubric(w.rubric)
    if (Array.isArray(w.tags)) setTags(w.tags.map(String))
    if (typeof w.difficulty === 'number') {
      setDifficulty(Math.min(5, Math.max(1, Math.round(w.difficulty))))
    }
    if (typeof w.bloom === 'string') setBloom(w.bloom as BloomLevelValue | '')
    if (Array.isArray(w.options)) {
      setOptions(
        (w.options as Array<{ id?: unknown; text?: unknown }>)
          .filter((o) => o && typeof o.id === 'string')
          .map((o) => ({ id: String(o.id), text: String(o.text ?? '') })),
      )
    }
    if (Array.isArray(w.correctIds)) setCorrectIds(w.correctIds.map(String))
    if (Array.isArray(w.pairs)) {
      setPairs(
        (w.pairs as Array<Partial<Pair>>).map((p) => ({
          id: String(p.id ?? crypto.randomUUID()),
          left: String(p.left ?? ''),
          rightId: String(p.rightId ?? crypto.randomUUID()),
          right: String(p.right ?? ''),
        })),
      )
    }
    if (Array.isArray(w.criteria)) setCriteria(w.criteria.map(String))
    if (Array.isArray(w.media)) setMedia(w.media as MediaRef[])
    setIssues([])
  }

  // Restore WIP saat menyala ulang (crash/tab tertutup). Untuk soal yang
  // sudah ada, tunggu prefill versi selesai — draft menimpanya.
  const restoreKey = loaded.isLoading ? null : 'restore'
  useEffect(() => {
    const w = draftWip.data
    if (!restoreKey || !w) return
    applyWip(w)
    lastSavedRef.current = JSON.stringify(buildWip())
    setToast('Draft WIP dikembalikan dari server — belum dipublikasi.')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreKey, draftWip.dataUpdatedAt])

  // Debounced autosave: kirim tiap idle 2.5s bila WIP berubah.
  const wipKey = isDemo || !courseId ? '' : JSON.stringify(buildWip())
  useEffect(() => {
    if (!wipKey) return
    if (lastSavedRef.current === null) {
      lastSavedRef.current = wipKey // baseline mount — jangan save kartu kosong
      return
    }
    if (lastSavedRef.current === wipKey) return
    const id = setTimeout(() => {
      lastSavedRef.current = wipKey
      draftSave.mutate(
        { courseId: courseId!, questionId, payload: JSON.parse(wipKey) as Record<string, unknown> },
        {
          onSuccess: ({ savedAt }) => {
            setToast(`Draft WIP tersimpan ${new Date(savedAt).toLocaleTimeString('id-ID')}.`)
          },
        },
      )
    }, 2500)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wipKey])

  // ── Interaksi ────────────────────────────────────────────────────────────

  function changeType(next: FormType) {
    if (next === type) return
    if (next === 'MATCHING') {
      setOptions(emptyOptions(0))
      setCorrectIds([])
      setPairs([newPair(), newPair()])
    } else if (type === 'MATCHING') {
      setOptions(isDemo ? DEMO_OPTIONS : emptyOptions(4))
      setCorrectIds([])
      setPairs([])
    } else if (next === 'ORDERING' || next === 'FILL_BLANK') {
      setOptions(emptyOptions(next === 'ORDERING' ? 4 : 2))
      setCorrectIds([])
    } else if (type === 'ORDERING' || type === 'FILL_BLANK') {
      setOptions(isDemo ? DEMO_OPTIONS : emptyOptions(4))
      setCorrectIds([])
    } else if (next === 'TRUE_FALSE') {
      setOptions(TF_OPTIONS)
      setCorrectIds([TF_OPTIONS[0].id])
    } else if (type === 'TRUE_FALSE') {
      setOptions(isDemo ? DEMO_OPTIONS : emptyOptions(4))
      setCorrectIds([])
    }
    setType(next)
    setIssues([])
  }

  function toggleCorrect(id: string) {
    setIssues([])
    if (type === 'MULTIPLE_CHOICE') {
      setCorrectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    } else {
      setCorrectIds([id])
    }
  }

  function addOption(limit: number = MAX_OPTIONS) {
    if (options.length >= limit) return
    setOptions((prev) => [...prev, newOption()])
  }

  function setOptionText(id: string, text: string) {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, text } : o)))
    setIssues([])
  }

  function removeOption(id: string) {
    if (options.length <= MIN_OPTIONS[type]) return
    setOptions((prev) => prev.filter((o) => o.id !== id))
    setCorrectIds((prev) => prev.filter((x) => x !== id))
  }

  function moveOption(from: number, to: number) {
    if (from === to) return
    setOptions((prev) => {
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  function addTag(raw: string) {
    const tag = raw.trim()
    if (!tag) return
    setTagDraft('')
    if (tags.length >= 10 || tags.includes(tag)) return
    setTags((prev) => [...prev, tag])
  }

  // ── Simpan / publikasi ───────────────────────────────────────────────────

  async function uploadMedia(file: File) {
    if (media.length >= 10) {
      setIssues([{ path: 'media', message: 'Maksimal 10 berkas media per soal.' }])
      return
    }
    setUploading(true)
    setIssues([])
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch('/api/media', { method: 'POST', body })
      if (!res.ok) {
        setIssues([{ path: 'media', message: (await res.text()) || 'Gagal mengunggah.' }])
        return
      }
      const saved = (await res.json()) as { kind: MediaRef['kind']; url: string }
      setMedia((prev) => [...prev, saved])
      setToast('Media terunggah.')
    } finally {
      setUploading(false)
    }
  }

  function buildDraft() {
    const base = {
      stem: stem.trim(),
      explanation: explanation.trim() || undefined,
      difficulty,
      ...(bloom ? { bloom } : {}),
      tags,
      ...(media.length > 0 ? { media } : {}),
    }
    if (type === 'ESSAY') {
      // Kriteria "+ Kriteria Baru" digabung satu kriteria per baris.
      return {
        type,
        ...base,
        answerKey: { rubric: [rubric.trim(), ...criteria].filter(Boolean).join('\n') },
      }
    }
    if (type === 'MATCHING') {
      return {
        type,
        ...base,
        options: [
          ...pairs.map((p) => ({ id: p.id, text: p.left.trim(), side: 'left' as const })),
          ...pairs.map((p) => ({
            id: p.rightId,
            text: p.right.trim(),
            side: 'right' as const,
          })),
        ],
        answerKey: { pairs: Object.fromEntries(pairs.map((p) => [p.id, p.rightId])) },
      }
    }
    if (type === 'ORDERING') {
      // Urutan tampil (drag) = kunci jawaban.
      return {
        type,
        ...base,
        options: options.map((o) => ({ id: o.id, text: o.text.trim() })),
        answerKey: { orderIds: options.map((o) => o.id) },
      }
    }
    if (type === 'FILL_BLANK') {
      // Teks opsi = daftar jawaban per cella (___), urut.
      return {
        type,
        ...base,
        options: [],
        answerKey: { answers: options.map((o) => o.text.trim()) },
      }
    }
    return {
      type,
      ...base,
      options: options.map((o) => ({ id: o.id, text: o.text.trim() })),
      answerKey: { optionIds: correctIds },
    }
  }

  async function publish() {
    const parsed = questionDraftSchema.safeParse(buildDraft())
    if (!parsed.success) {
      setIssues(
        parsed.error.issues.slice(0, 4).map((i) => ({
          path: i.path.join('.') || 'form',
          message: i.message,
        })),
      )
      setToast(null)
      return
    }
    setIssues([])

    if (!courseId) {
      setToast('Validasi lolos ✓ — mode preview: publikasi nyata butuh courseId + database.')
      return
    }
    try {
      const saved = questionId
        ? await update.mutateAsync({ questionId, draft: parsed.data })
        : await create.mutateAsync({ courseId, draft: parsed.data })
      // Daftar bank soal (panel kiri) ikut segar — versi baru masuk.
      void utils.question.list.invalidate()
      // Versi menggantikan WIP — slot draft tidak perlu disimpan kembali.
      lastSavedRef.current = null
      draftDelete.mutate({ courseId, questionId })
      setToast(
        questionId ? `Versi baru tersimpan (v${saved.version}).` : `Soal tersimpan (v${saved.version}).`,
      )
    } catch (e) {
      setIssues([{ path: 'server', message: e instanceof Error ? e.message : 'Gagal menyimpan.' }])
    }
  }

  function saveDraft() {
    if (stem.trim().length < 3) {
      setIssues([{ path: 'stem', message: 'Deskripsi pertanyaan minimal 3 karakter.' }])
      return
    }
    setIssues([])
    if (isDemo || !courseId) {
      setToast('Mode preview: draft tidak disimpan ke server.')
      return
    }
    lastSavedRef.current = wipKey
    draftSave.mutate(
      { courseId, questionId, payload: JSON.parse(wipKey) as Record<string, unknown> },
      {
        onSuccess: ({ savedAt }) => {
          setToast(`Draft tersimpan ${new Date(savedAt).toLocaleTimeString('id-ID')}.`)
        },
      },
    )
  }

  const lockedOptions = type === 'TRUE_FALSE'
  const maxOptions = type === 'ORDERING' ? 12 : type === 'FILL_BLANK' ? 20 : MAX_OPTIONS
  const correctLabel = correctIds.length > 1 ? `${correctIds.length} kunci` : 'Kunci Jawaban'

  return (
    <div className="pb-space-xl">
      {/* ── Command bar: breadcrumb + judul + aksi cepat ─────────────────── */}
      <section className="w-full bg-surface-container-lowest px-space-md py-space-md shadow-elev-1 lg:px-space-xl">
        <div className="mx-auto flex max-w-5xl flex-col justify-between gap-space-md md:flex-row md:items-center">
          <div className="flex min-w-0 flex-col gap-1">
            <nav aria-label="Navigasi Jejak" className="flex flex-wrap items-center gap-space-xs text-label-md text-on-surface-variant">
              <Link href="/preview/lecturer" className="flex items-center gap-1 transition-colors hover:text-action">
                <span className="material-symbols-outlined text-[16px]">folder_open</span>
                <span>Bank Soal</span>
              </Link>
              <span className="text-label-sm text-outline-variant">/</span>
              <span>{courseName}</span>
              <span className="text-label-sm text-outline-variant">/</span>
              <span className="truncate font-semibold text-on-surface">
                {questionId ? 'Versi Baru' : 'Buat Soal Baru'}
              </span>
            </nav>
            <div className="mt-0.5 flex flex-wrap items-center gap-space-sm">
              <h1 className="text-headline-lg tracking-tight text-on-surface">Editor Pertanyaan</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-tertiary-fixed px-2.5 py-0.5 text-label-sm font-semibold text-on-tertiary-fixed">
                <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
                {isDemo ? 'Mode Preview' : 'Dalam Penyuntingan'}
              </span>
              <span className="hidden items-center gap-1 text-label-sm text-on-surface-variant sm:inline-flex">
                <span className="material-symbols-outlined text-[15px] text-pine">cloud_done</span>
                ID: SOAL-2024-BST-089
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-space-sm">
            {!isDemo && (
              <ImportDocxDialog courseId={courseId} />
            )}
            {!isDemo && (
              <a
                href="/template-impor-soal.docx"
                download
                title="Unduh template impor soal (.docx)"
                className="flex items-center gap-space-xs rounded-lg bg-surface-container-low px-space-md py-2 text-label-lg text-on-surface transition-all hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">description</span>
                <span className="hidden sm:inline">Template</span>
              </a>
            )}
            {!isDemo && (
              <a
                href={`/api/export/questions?courseId=${courseId}`}
                title="Unduh seluruh bank soal mata kuliah ini sebagai CSV"
                className="flex items-center gap-space-xs rounded-lg bg-surface-container-low px-space-md py-2 text-label-lg text-on-surface transition-all hover:bg-surface-container"
                download
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                <span className="hidden sm:inline">Ekspor CSV</span>
              </a>
            )}
            <Link
              href="/preview/student"
              title="Pratinjau tampilan mahasiswa"
              className="flex items-center gap-space-xs rounded-lg bg-surface-container-low px-space-md py-2 text-label-lg text-on-surface transition-all hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[18px]">visibility</span>
              <span className="hidden sm:inline">Pratinjau Siswa</span>
            </Link>
            {questionId && <QuestionVersionsButton questionId={questionId} />}
          </div>
        </div>
      </section>

      {/* ── Kanvas form ──────────────────────────────────────────────────── */}
      <section className="w-full px-space-md py-space-lg lg:px-space-xl lg:py-space-xl">
        <div className="mx-auto flex max-w-3xl flex-col gap-space-lg">
          <div className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-elev-3">
            {/* Aksen atas gaya form builder */}
            <div className="h-2 w-full bg-primary-container" />

            <div className="flex flex-col gap-space-lg p-space-lg lg:p-space-xl">
              {/* Tipe soal + bobot */}
              <div className="grid grid-cols-1 gap-space-md sm:grid-cols-12">
                <div className="flex flex-col gap-1.5 sm:col-span-8">
                  <label
                    htmlFor="question-type"
                    className="flex items-center justify-between text-label-md font-medium text-on-surface-variant"
                  >
                    <span>Tipe Bentuk Soal</span>
                    <span className="text-label-sm text-pine">Standard MD3 Assessment</span>
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-action">
                      <span className="material-symbols-outlined text-[20px]">radio_button_checked</span>
                    </div>
                    <select
                      id="question-type"
                      value={type}
                      onChange={(e) => changeType(e.target.value as FormType)}
                      className="w-full cursor-pointer appearance-none rounded-lg bg-surface-container-low py-2.5 pl-10 pr-10 text-title-md text-on-surface outline-none transition-all focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary-container"
                    >
                      {TYPE_OPTIONS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-on-surface-variant">
                      <span className="material-symbols-outlined text-[20px]">expand_more</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 sm:col-span-4">
                  <label htmlFor="question-points" className="text-label-md font-medium text-on-surface-variant">
                    Bobot Nilai (Poin)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="question-points"
                      type="number"
                      min={1}
                      max={100}
                      defaultValue={10}
                      className="w-full rounded-lg bg-surface-container-low py-2.5 pl-space-md pr-14 text-title-md text-on-surface outline-none transition-all focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary-container"
                    />
                    <span className="absolute right-3 select-none text-label-md font-medium text-on-surface-variant">
                      Poin
                    </span>
                  </div>
                  <span className="text-label-sm text-on-surface-variant">
                    Bobot final ditetapkan saat soal dipin ke paket ujian.
                  </span>
                </div>
              </div>

              {/* Narasi pertanyaan */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="question-body" className="flex items-center gap-1.5 text-label-lg font-semibold text-on-surface">
                    <span>Deskripsi &amp; Narasi Pertanyaan</span>
                    <span className="text-body-sm text-error">*</span>
                  </label>
                  <div className="hidden items-center gap-1 rounded-lg bg-surface-container-low px-2 py-1 sm:flex">
                    {[
                      { icon: 'format_bold', title: 'Bold' },
                      { icon: 'format_italic', title: 'Italic' },
                      { icon: 'code', title: 'Code snippet' },
                      { icon: 'functions', title: 'Insert Formula Math' },
                      { icon: 'image', title: 'Insert Image / Diagram' },
                    ].map((b) => (
                      <button
                        key={b.icon}
                        type="button"
                        title={`${b.title} (menyusul)`}
                        className="rounded p-1 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-[16px]">{b.icon}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="question-body"
                  rows={4}
                  value={stem}
                  onChange={(e) => {
                    setStem(e.target.value)
                    setIssues([])
                  }}
                  placeholder="Ketik teks pertanyaan atau stimulus permasalahan di sini..."
                  className={cn(
                    'w-full rounded-lg bg-surface-container-low p-space-md text-body-md leading-relaxed text-on-surface outline-none transition-all placeholder:text-outline-variant hover:bg-surface-container/70 focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary-container',
                    issues.some((i) => i.path === 'stem') && 'ring-2 ring-error',
                  )}
                />

                {/* Lampiran media (PRD A4.1) - unggah ke MinIO via /api/media */}
                <div className="flex flex-col gap-space-sm rounded-lg bg-surface-container p-space-md">
                  {media.map((m, i) => (
                    <div
                      key={m.url}
                      className="flex items-center justify-between gap-space-sm rounded-lg bg-surface-container-lowest p-space-sm"
                    >
                      <div className="flex min-w-0 items-center gap-space-sm">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-highest text-action">
                          <span className="material-symbols-outlined text-[20px]">
                            {m.kind === 'IMAGE' ? 'image' : m.kind === 'AUDIO' ? 'music_note' : 'movie'}
                          </span>
                        </div>
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate text-label-md font-medium text-on-surface">
                            {m.kind} #{i + 1}
                          </span>
                          <span className="truncate font-mono text-label-sm text-on-surface-variant">
                            {m.url}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        title="Hapus lampiran"
                        onClick={() => setMedia((prev) => prev.filter((x) => x.url !== m.url))}
                        className="rounded-md p-1 text-error transition-all hover:bg-error-container"
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-space-sm">
                    <span className="text-label-md text-on-surface-variant">
                      {media.length === 0
                        ? 'Belum ada lampiran media (gambar/audio, maks 10 x 5 MB)'
                        : `${media.length} lampiran terpasang`}
                    </span>
                    <label
                      className={cn(
                        'cursor-pointer rounded-md bg-surface-container-lowest px-2.5 py-1.5 text-label-sm text-action shadow-elev-1 transition-all hover:bg-surface-container-high',
                        uploading && 'pointer-events-none opacity-60',
                      )}
                    >
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,audio/mpeg,audio/mp4,audio/wav,audio/ogg,video/mp4"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          e.target.value = ''
                          if (f) void uploadMedia(f)
                        }}
                      />
                      {uploading ? 'Mengunggah...' : 'Tambah Media'}
                    </label>
                  </div>
                </div>
              </div>

              {/* Opsi jawaban */}
              {type === 'MATCHING' ? (
                <div className="flex flex-col gap-space-md pt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-title-lg text-on-surface">Pasangan Menjodohkan</h3>
                      <p className="text-body-sm text-on-surface-variant">
                        Butir kiri (perintah) dan jawabannya di kanan — minimal 2
                        pasang. Nilai akhir dinilai manusia di panel Penilaian.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPairs((prev) => [...prev, newPair()])}
                      disabled={pairs.length >= MAX_PAIRS}
                      className={cn(
                        'flex items-center gap-1 rounded-lg px-space-md py-1.5 text-label-md transition-all',
                        pairs.length >= MAX_PAIRS
                          ? 'cursor-not-allowed bg-surface-container-low text-outline-variant'
                          : 'bg-action/10 text-action shadow-elev-1 hover:bg-action/[0.15]',
                      )}
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                      <span>Tambah Baris</span>
                    </button>
                  </div>
                  {pairs.map((p, i) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center gap-space-sm rounded-xl bg-surface-container-low p-space-sm"
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-container-highest text-label-md font-semibold text-on-surface-variant">
                        {i + 1}
                      </span>
                      <input
                        value={p.left}
                        onChange={(e) =>
                          setPairs((prev) =>
                            prev.map((x) =>
                              x.id === p.id ? { ...x, left: e.target.value } : x,
                            ),
                          )
                        }
                        placeholder="Butir kiri (perintah)…"
                        className="h-10 min-w-40 flex-1 rounded-lg bg-surface-container-lowest px-3 text-body-md text-on-surface outline-none"
                      />
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-on-surface-variant"
                      >
                        arrow_forward
                      </span>
                      <input
                        value={p.right}
                        onChange={(e) =>
                          setPairs((prev) =>
                            prev.map((x) =>
                              x.id === p.id ? { ...x, right: e.target.value } : x,
                            ),
                          )
                        }
                        placeholder="Butir kanan (jawaban)…"
                        className="h-10 min-w-40 flex-1 rounded-lg bg-surface-container-lowest px-3 text-body-md text-on-surface outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Hapus pasangan"
                        onClick={() => setPairs((prev) => prev.filter((x) => x.id !== p.id))}
                        className="material-symbols-outlined p-1 text-on-surface-variant transition-colors hover:text-error"
                      >
                        delete_outline
                      </button>
                    </div>
                  ))}
                </div>
              ) : type !== 'ESSAY' && (
                <div className="flex flex-col gap-space-md pt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-title-lg text-on-surface">
                        {type === 'FILL_BLANK' ? 'Jawaban Cellas' : 'Pilihan Jawaban'}
                      </h3>
                      <p className="text-body-sm text-on-surface-variant">
                        {type === 'MULTIPLE_CHOICE'
                          ? 'Centang semua opsi yang benar (skor proporsional).'
                          : type === 'TRUE_FALSE'
                            ? 'Benar / Salah bersifat tetap — pilih satu kunci jawaban.'
                            : type === 'ORDERING'
                              ? 'Susun butir dengan geser (drag) — urutan tampil INI adalah kunci jawaban benar.'
                              : type === 'FILL_BLANK'
                                ? 'Satu jawaban per cella "___" di deskripsi soal, berurutan. Saat ini stem punya ' +
                                  (stem.split(/_{3,}/).length - 1) +
                                  ' cella.'
                                : 'Tandai radio button untuk menetapkan opsi yang menjadi kunci jawaban benar.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addOption(maxOptions)}
                      disabled={lockedOptions || options.length >= maxOptions}
                      className={cn(
                        'flex items-center gap-1 rounded-lg px-space-md py-1.5 text-label-md transition-all',
                        lockedOptions || options.length >= maxOptions
                          ? 'cursor-not-allowed bg-surface-container-low text-outline-variant'
                          : 'bg-action/10 text-action shadow-elev-1 hover:bg-action/[0.15]',
                      )}
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                      <span>{type === 'FILL_BLANK' ? 'Tambah Jawaban' : 'Tambah Opsi'}</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-space-sm">
                    {options.map((o, i) => {
                      const checked = correctIds.includes(o.id)
                      const hideCorrect = type === 'ORDERING' || type === 'FILL_BLANK'
                      return (
                        <div
                          key={o.id}
                          draggable={!lockedOptions}
                          onDragStart={() => setDragIndex(i)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (dragIndex !== null) moveOption(dragIndex, i)
                            setDragIndex(null)
                          }}
                          onDragEnd={() => setDragIndex(null)}
                          className={cn(
                            'group flex items-center gap-space-sm rounded-xl p-space-sm transition-all',
                            checked
                              ? 'bg-primary-fixed/30 shadow-elev-1'
                              : 'bg-surface-container-low hover:bg-surface-container',
                            dragIndex === i && 'opacity-50',
                          )}
                        >
                          <button
                            type="button"
                            disabled={lockedOptions}
                            title={lockedOptions ? 'Urutan tetap' : 'Geser untuk mengubah urutan'}
                            className={cn(
                              'cursor-grab rounded p-1 transition-colors active:cursor-grabbing',
                              lockedOptions
                                ? 'text-outline-variant'
                                : 'text-outline-variant hover:bg-surface-container-high group-hover:text-on-surface-variant',
                            )}
                          >
                            <span className="material-symbols-outlined text-[20px]">drag_indicator</span>
                          </button>

                          {!hideCorrect && (
                            <button
                              type="button"
                              onClick={() => toggleCorrect(o.id)}
                              aria-label={`Tandai opsi ${LETTERS[i]} sebagai kunci`}
                              className={cn(
                                'flex size-6 shrink-0 items-center justify-center transition-all',
                                type === 'MULTIPLE_CHOICE' ? 'rounded-md' : 'rounded-full',
                                checked
                                  ? 'bg-primary-container text-white shadow-elev-1'
                                  : 'bg-surface-container-lowest text-outline-variant shadow-inner',
                              )}
                            >
                              <span
                                className={cn(
                                  'material-symbols-outlined text-[14px]',
                                  !checked && type !== 'MULTIPLE_CHOICE' && 'opacity-0',
                                )}
                              >
                                check
                              </span>
                            </button>
                          )}
                          <div
                            className={cn(
                              'flex size-7 shrink-0 items-center justify-center rounded-lg text-label-md font-bold shadow-elev-1',
                              checked
                                ? 'bg-primary-container text-white'
                                : 'bg-surface-container-lowest text-on-surface-variant',
                            )}
                          >
                            {LETTERS[i]}
                          </div>

                          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                            <input
                              value={o.text}
                              onChange={(e) => setOptionText(o.id, e.target.value)}
                              placeholder="Ketik opsi jawaban..."
                              className={cn(
                                'w-full rounded-lg bg-surface-container-lowest px-space-md py-2 text-body-md text-on-surface shadow-elev-1 outline-none transition-all focus:ring-2 focus:ring-primary-container',
                                checked && 'font-medium',
                              )}
                            />
                            {checked && (
                              <span className="inline-flex shrink-0 items-center gap-1 self-start rounded-md bg-pine px-2.5 py-1 text-label-sm font-semibold text-white shadow-elev-1 sm:self-auto">
                                <span className="material-symbols-outlined text-[15px]">verified</span>
                                {correctLabel}
                              </span>
                            )}
                          </div>

                          {!lockedOptions && (
                            <button
                              type="button"
                              title={
                                options.length <= MIN_OPTIONS[type]
                                  ? `Minimal ${MIN_OPTIONS[type]} opsi`
                                  : 'Hapus opsi'
                              }
                              disabled={options.length <= MIN_OPTIONS[type]}
                              onClick={() => removeOption(o.id)}
                              className={cn(
                                'rounded-lg p-2 transition-all',
                                options.length <= MIN_OPTIONS[type]
                                  ? 'cursor-not-allowed text-outline-variant'
                                  : 'text-outline-variant hover:bg-surface-container-lowest hover:text-error',
                              )}
                            >
                              <span className="material-symbols-outlined text-[20px]">delete_outline</span>
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Ulasan solusi */}
              <div className="overflow-hidden rounded-xl bg-surface-container-low">
                <details className="group select-none" open>
                  <summary className="flex cursor-pointer list-none items-center justify-between p-space-md transition-colors hover:bg-surface-container">
                    <div className="flex items-center gap-space-sm text-label-lg text-on-surface">
                      <span className="material-symbols-outlined text-[20px] text-action">lightbulb</span>
                      <span>Ulasan Solusi &amp; Pembahasan Soal (Feedback Mahasiswa)</span>
                    </div>
                    <span className="material-symbols-outlined text-[20px] text-on-surface-variant transition-transform group-open:rotate-180">
                      expand_more
                    </span>
                  </summary>
                  <div className="flex flex-col gap-2 p-space-md pt-0">
                    <textarea
                      rows={2}
                      value={explanation}
                      onChange={(e) => setExplanation(e.target.value)}
                      placeholder="Tuliskan pembahasan yang akan muncul saat sesi evaluasi hasil ujian..."
                      className="w-full rounded-lg bg-surface-container-lowest p-space-md text-body-sm text-on-surface outline-none transition-all focus:ring-2 focus:ring-primary-container"
                    />
                    <span className="text-label-sm text-on-surface-variant">
                      Penjelasan ditampilkan ke mahasiswa hanya setelah hasil ujian resmi dipublikasikan.
                    </span>
                  </div>
                </details>
              </div>

              {/* Rubrik esai */}
              <div className="overflow-hidden rounded-xl bg-surface-container-low">
                <details className="group select-none" open={type === 'ESSAY'}>
                  <summary className="flex cursor-pointer list-none items-center justify-between p-space-md transition-colors hover:bg-surface-container">
                    <div className="flex items-center gap-space-sm text-label-lg text-on-surface">
                      <span className="material-symbols-outlined text-[20px] text-pine">checklist_rtl</span>
                      <span>Rubrik Evaluasi Esai &amp; Kata Kunci Auto-Grading {type === 'ESSAY' ? '' : '(Opsional)'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="hidden text-label-sm text-on-surface-variant sm:inline">
                        {type === 'ESSAY' ? 'Wajib untuk tipe uraian' : 'Nonaktif untuk pilihan ganda'}
                      </span>
                      <span className="material-symbols-outlined text-[20px] text-on-surface-variant transition-transform group-open:rotate-180">
                        expand_more
                      </span>
                    </div>
                  </summary>
                  <div className="flex flex-col gap-space-sm p-space-md pt-0">
                    <div className="flex flex-col gap-space-xs rounded-lg bg-surface-container-lowest p-space-md">
                      <span className="text-label-md font-semibold text-on-surface">
                        {type === 'ESSAY' ? 'Rubrik penilaian (wajib)' : 'Kriteria penilaian tambahan'}
                      </span>
                      <textarea
                        rows={3}
                        value={rubric}
                        onChange={(e) => {
                          setRubric(e.target.value)
                          setIssues([])
                        }}
                        disabled={type !== 'ESSAY'}
                        placeholder={
                          type === 'ESSAY'
                            ? 'Contoh: skor penuh bila menyebut skewing + kompleksitas O(n) dengan alasan yang tepat...'
                            : 'Aktif hanya untuk tipe Uraian / Essay.'
                        }
                        className={cn(
                          'w-full rounded-lg bg-surface-container-low p-space-sm text-body-sm text-on-surface outline-none transition-all focus:ring-2 focus:ring-primary-container',
                          type !== 'ESSAY' && 'cursor-not-allowed text-on-surface-variant',
                          issues.some((i) => i.path === 'answerKey') && 'ring-2 ring-error',
                        )}
                      />
                      <p className="text-body-sm text-on-surface-variant">
                        {type === 'ESSAY'
                          ? 'Rubrik dipakai penilai (dan AI grader) saat menilai jawaban uraian — lihat panel Penilaian Essay.'
                          : 'Jika soal diubah ke tipe Uraian, kriteria ini dipakai AI grader dengan toleransi semantik.'}
                      </p>
                      {/* "+ Kriteria Baru" (referensi) — kriteria digabung ke
                          rubrik saat publikasi, satu butir per baris. */}
                      {type === 'ESSAY' && (
                        <div className="flex flex-col gap-space-xs border-t border-outline-variant/30 pt-space-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-label-md font-semibold text-on-surface">
                              Kriteria Penilaian Tambahan
                            </span>
                            <button
                              type="button"
                              onClick={() => setCriteria((prev) => [...prev, ''])}
                              disabled={criteria.length >= 10}
                              className="text-label-sm font-medium text-action hover:underline disabled:text-outline-variant disabled:no-underline"
                            >
                              + Kriteria Baru
                            </button>
                          </div>
                          {criteria.map((c, i) => (
                            <div key={i} className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pine" aria-hidden="true" />
                              <input
                                value={c}
                                onChange={(e) =>
                                  setCriteria((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))
                                }
                                placeholder="Batang kriteria (kata kunci, syarat skor)…"
                                maxLength={200}
                                className="h-9 flex-1 rounded-lg bg-surface-container-low px-2.5 text-body-sm text-on-surface outline-none"
                              />
                              <button
                                type="button"
                                aria-label="Hapus kriteria"
                                onClick={() => setCriteria((prev) => prev.filter((_, j) => j !== i))}
                                className="material-symbols-outlined p-1 text-on-surface-variant transition-colors hover:text-error"
                              >
                                close
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </details>
              </div>

              {/* Metadata: kesulitan + bloom + tag */}
              <div className="grid grid-cols-1 gap-space-md pt-2 sm:grid-cols-12">
                <div className="flex flex-col gap-1.5 sm:col-span-4">
                  <span className="text-label-md font-medium text-on-surface-variant">Tingkat Kesulitan</span>
                  <div className="flex items-center gap-1 rounded-lg bg-surface-container-low p-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDifficulty(n)}
                        aria-pressed={difficulty === n}
                        className={cn(
                          'flex-1 rounded-md py-1.5 text-label-md transition-all',
                          difficulty === n
                            ? 'bg-primary-container text-white shadow-elev-1'
                            : 'text-on-surface-variant hover:bg-surface-container',
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-8">
                  <label htmlFor="question-bloom" className="text-label-md font-medium text-on-surface-variant">
                    Level Bloom (Taksonomi)
                  </label>
                  <div className="relative">
                    <select
                      id="question-bloom"
                      value={bloom}
                      onChange={(e) => setBloom(e.target.value as BloomLevelValue | '')}
                      className="w-full cursor-pointer appearance-none rounded-lg bg-surface-container-low px-3 py-2.5 pr-10 text-label-lg text-on-surface outline-none transition-all focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary-container"
                    >
                      <option value="">— Tidak ditentukan —</option>
                      {BLOOM_LEVELS.map((b) => (
                        <option key={b} value={b}>
                          {BLOOM_LABEL[b]}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-on-surface-variant">
                      <span className="material-symbols-outlined text-[20px]">expand_more</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Topik & tag */}
              <div className="flex flex-col gap-2">
                <label className="flex items-center justify-between text-label-md font-medium text-on-surface-variant">
                  <span>Topik Pembelajaran &amp; Tag Taksonomi</span>
                  <span className="text-label-sm">Membantu perakitan paket acak (shuffling)</span>
                </label>
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-container-low p-2.5">
                  {tags.map((t, i) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-3 py-1 text-label-sm text-on-surface shadow-elev-1"
                    >
                      <span className={cn('h-1.5 w-1.5 rounded-full', TAG_DOTS[i % TAG_DOTS.length])} />
                      <span>{t}</span>
                      <button
                        type="button"
                        aria-label={`Hapus tag ${t}`}
                        onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                        className="flex items-center text-outline-variant transition-colors hover:text-error"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1 px-2 py-0.5">
                    <span className="material-symbols-outlined text-[16px] text-outline-variant">add</span>
                    <input
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault()
                          addTag(tagDraft)
                        }
                      }}
                      onBlur={() => addTag(tagDraft)}
                      placeholder={tags.length >= 10 ? 'Maksimal 10 tag' : 'Tambah tag...'}
                      disabled={tags.length >= 10}
                      className="w-24 bg-transparent text-label-sm text-on-surface outline-none placeholder:text-outline-variant disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ── Footer aksi ──────────────────────────────────────────────── */}
            <div className="flex flex-col items-center justify-between gap-space-md bg-surface-container-low px-space-lg py-space-md lg:px-space-xl">
              <div className="flex w-full items-center gap-2 text-label-sm text-on-surface-variant">
                {isDemo ? (
                  <>
                    <span className="material-symbols-outlined text-[16px] text-tertiary">science</span>
                    <span>Mode preview — belum ada autosave server; publikasi butuh database.</span>
                  </>
                ) : (
                  <>
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pine opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-pine" />
                    </span>
                    <span>Perubahan tersimpan otomatis di cloud</span>
                  </>
                )}
              </div>
              <div className="flex w-full items-center justify-end gap-space-sm sm:w-auto">
                <button
                  type="button"
                  onClick={saveDraft}
                  className="rounded-lg bg-surface-container-lowest px-space-lg py-2.5 text-label-lg text-on-surface shadow-elev-1 transition-all hover:bg-surface-container-high"
                >
                  Simpan Draft
                </button>
                <button
                  type="button"
                  onClick={publish}
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg bg-primary-container px-space-lg py-2.5 text-label-lg text-white shadow-elev-3 transition-all hover:bg-action disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className={cn('material-symbols-outlined text-[18px]', saving && 'animate-spin')}>
                    {saving ? 'progress_activity' : 'send'}
                  </span>
                  <span>Publikasikan Soal</span>
                </button>
              </div>
            </div>
          </div>

          {/* Daftar masalah validasi */}
          {issues.length > 0 && (
            <div
              role="alert"
              className="flex flex-col gap-1 rounded-xl bg-error-container p-space-md text-on-error-container shadow-elev-1"
            >
              <span className="flex items-center gap-space-xs text-label-lg font-semibold">
                <span className="material-symbols-outlined text-[20px]">error</span>
                Periksa kembali sebelum publikasi
              </span>
              {issues.map((i) => (
                <span key={`${i.path}:${i.message}`} className="text-body-sm">
                  <strong className="font-semibold">{i.path}</strong>: {i.message}
                </span>
              ))}
            </div>
          )}

          {/* Widget panduan */}
          <div className="flex items-start gap-space-md rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1">
            <div className="shrink-0 rounded-lg bg-surface-container p-2 text-action">
              <span className="material-symbols-outlined text-[20px]">info</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-label-lg font-semibold text-on-surface">Standar Penyusunan Soal CBT</span>
              <p className="text-body-sm text-on-surface-variant">
                Pastikan stimulus soal memuat informasi yang cukup dan bebas dari bias penafsiran
                ganda. Soal yang sudah <strong className="font-semibold text-on-surface">Publik</strong>{' '}
                dapat langsung ditarik ke paket ujian aktif oleh tim koordinator pengawas.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-space-lg right-space-lg z-50 flex max-w-sm items-start gap-2 rounded-xl bg-inverse-surface px-space-md py-3 text-body-sm text-inverse-on-surface shadow-elev-3"
        >
          <span className="material-symbols-outlined text-[18px]">info</span>
          <span>{toast}</span>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setToast(null)}
            className="ml-auto text-inverse-on-surface/70 hover:text-inverse-on-surface"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}
    </div>
  )
}

/** Riwayat Versi (mode edit): daftar versi soal — data nyata per pin paket tetap. */
function QuestionVersionsButton({ questionId }: { questionId: string }) {
  const [open, setOpen] = useState(false)
  const versions = api.question.versions.useQuery({ questionId })

  return (
    <div className="relative">
      <button
        type="button"
        title="Riwayat Versi Soal"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg bg-surface-container-low p-2 text-on-surface-variant transition-all hover:bg-surface-container hover:text-on-surface"
      >
        <span className="material-symbols-outlined text-[20px]">history</span>
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 max-h-96 w-80 overflow-y-auto rounded-xl bg-surface-container-lowest p-space-md shadow-elev-3">
          <p className="mb-2 text-label-md font-semibold text-on-surface">Riwayat Versi</p>
          {versions.isPending && (
            <p className="text-body-sm text-on-surface-variant">Memuat…</p>
          )}
          {versions.data && versions.data.length > 0 && (
            <ul className="flex flex-col gap-2">
              {versions.data.map((v) => (
                <li
                  key={v.id}
                  className="rounded-lg bg-surface-container-low p-2.5 text-label-sm text-on-surface-variant"
                >
                  <span className="font-semibold text-on-surface">
                    v{v.version} - {v.type}
                  </span>{' '}
                  <span className="text-[11px]">
                    {new Date(v.createdAt).toLocaleString('id-ID')}
                  </span>
                  <p className="mt-1 line-clamp-2 text-on-surface">{v.stem}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}