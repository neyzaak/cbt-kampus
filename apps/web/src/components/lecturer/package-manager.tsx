'use client'

/**
 * PackageManager — Paket Ujian dosen (PRD §4.2): daftar paket milik kursus,
 * buat paket baru (pin versi soal SEKARANG dari bank soal), dan buka sesi
 * ujian (jadwal terpublikasi + ExamSession ACTIVE sesi sesaat).
 *
 * Semua data masuk lewat props dari halaman server /admin/packages; aksi
 * via tRPC (package.create, schedule.create). Keadaan kosong dinyatakan
 * jujur — tidak ada angka dummy.
 */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'
import type { ExamSettings } from '@/lib/exam-settings'

export type CourseLite = { id: string; code: string; name: string }
export type QuestionLite = { id: string; currentVersionId: string | null; stem: string; type: string }
export type PackageLite = {
  id: string
  courseId: string
  title: string
  status: string
  sectionCount: number
  questionCount: number
  sessionId: string | null
  roomCode: string | null
}
export type RoomLite = { code: string; name: string }

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'PG',
  MULTIPLE_CHOICE: 'PG Majemuk',
  TRUE_FALSE: 'B/S',
  ESSAY: 'Esai',
  MATCHING: 'Menjodohkan',
  ORDERING: 'Mengurutkan',
  FILL_BLANK: 'Isian',
}

/** Stem punya marker *tebal* — tampilkan sebagai teks polos. */
function plain(stem: string) {
  return stem.replace(/\*\*/g, '').replace(/\*/g, ' ').slice(0, 140)
}

export function PackageManager({
  courses,
  packages,
  questionsByCourse,
  rooms,
}: {
  courses: CourseLite[]
  packages: PackageLite[]
  questionsByCourse: Record<string, QuestionLite[]>
  rooms: RoomLite[]
}) {
  const [tab, setTab] = useState<'buat' | 'sesi'>('buat')
  const courseId = courses[0]?.id ?? ''
  const [previewId, setPreviewId] = useState<string | null>(null)
  const preview = api.package.getContent.useQuery(
    { packageId: previewId ?? '' },
    { enabled: !!previewId },
  )

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-space-lg pb-space-xl">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div>
          <h1 className="text-headline-md text-on-surface">Paket Ujian</h1>
          <p className="text-body-sm text-on-surface-variant">
            Susun paket dari bank soal, lalu publikasikan sisinya — sesi terbuka
            langsung muncul di Ruang Ujian mahasiswa terdaftar.
          </p>
        </div>
        <div className="flex items-center rounded-xl bg-surface-container-low p-1 shadow-sm">
          {(
            [
              { id: 'buat' as const, label: 'Buat Paket' },
              { id: 'sesi' as const, label: 'Buka Sesi' },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'rounded-lg px-4 py-2 text-label-lg transition-colors',
                tab === t.id
                  ? 'bg-surface-container-lowest font-semibold text-action shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar paket */}
      <div className="flex flex-col gap-space-sm">
        {packages.length === 0 ? (
          <p className="rounded-xl bg-surface-container-lowest p-space-lg text-center text-body-sm text-on-surface-variant shadow-sm">
            Belum ada paket ujian pada mata kuliah ini.
          </p>
        ) : (
          packages.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-space-sm rounded-xl bg-surface-container-lowest p-space-md shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-label-lg text-on-surface">
                  {p.title}{' '}
                  <span className="rounded bg-surface-container px-1.5 py-0.5 text-label-sm text-on-surface-variant">
                    {p.status}
                  </span>
                </p>
                <p className="text-body-sm text-on-surface-variant">
                  {p.sectionCount} section · {p.questionCount} soal
                  {p.sessionId
                    ? ` · Sesi aktif di ${p.roomCode}`
                    : ' · belum ada sesi'}
                </p>
              </div>
              {!p.sessionId && (
                <button
                  type="button"
                  onClick={() => setTab('sesi')}
                  className="inline-flex items-center gap-1 rounded-lg bg-surface-container px-3 py-2 text-label-md text-action transition-colors hover:bg-surface-container-high"
                >
                  <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
                  Buka Sesi
                </button>
              )}
              <button
                type="button"
                title={`Pratinjau isi - ${p.title}`}
                aria-expanded={previewId === p.id}
                onClick={() => setPreviewId(previewId === p.id ? null : p.id)}
                className={cn(
                  'flex size-9 items-center justify-center rounded-lg transition-colors',
                  previewId === p.id
                    ? 'bg-action/10 text-action'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface',
                )}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {previewId === p.id ? 'expand_less' : 'expand_more'}
                </span>
              </button>
              {previewId === p.id && (
                <div className="w-full rounded-lg bg-surface-container px-space-md py-space-sm">
                  {preview.isPending ? (
                    <p className="text-label-sm text-on-surface-variant">Memuat isi…</p>
                  ) : preview.isError ? (
                    <p className="text-label-sm text-destructive">{preview.error.message}</p>
                  ) : (
                    preview.data!.map((s) => (
                      <div key={s.title + s.durationMin} className="py-1">
                        <p className="text-label-md font-semibold text-on-surface">
                          {s.title}
                          {s.durationMin != null && (
                            <span className="ml-1.5 font-normal text-on-surface-variant">
                              ({s.durationMin} mnt)
                            </span>
                          )}
                        </p>
                        <ul className="mt-0.5 flex flex-col gap-0.5">
                          {s.items.map((it, i) => (
                            <li key={i} className="text-body-sm text-on-surface-variant">
                              <span className="font-mono text-label-sm text-outline-variant">
                                {TYPE_LABEL[it.type] ?? it.type}
                              </span>{' '}
                              {plain(it.stem)}{' '}
                              <span className="font-mono text-label-sm">{it.points} poin</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  )}
                </div>
              )}
              {p.status === 'DRAFT' && (
                <PackageActions packageId={p.id} title={p.title} />
              )}
            </div>
          ))
        )}
      </div>

      {tab === 'buat' ? (
        <CreatePackage courses={courses} questionsByCourse={questionsByCourse} />
      ) : (
        <SessionForm packages={packages} rooms={rooms} />
      )}

      {courses.length === 0 && courseId !== '' && null}
    </div>
  )
}

function CreatePackage({
  courses,
  questionsByCourse,
}: {
  courses: CourseLite[]
  questionsByCourse: Record<string, QuestionLite[]>
}) {
  const router = useRouter()
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [password, setPassword] = useState('')
  const [allowBackNav, setAllowBackNav] = useState(true)
  const [requireFullscreen, setRequireFullscreen] = useState(true)
  const [showScore, setShowScore] = useState(false)
  const [allowReview, setAllowReview] = useState(false)
  const [referenceText, setReferenceText] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const create = api.package.create.useMutation({
    onSuccess: () => {
      setTitle('')
      setDescription('')
      setPassword('')
      setReferenceText('')
      setShowScore(false)
      setAllowReview(false)
      setPicked(new Set())
      router.refresh()
    },
  })

  if (courses.length === 0) {
    return (
      <p className="rounded-xl bg-surface-container-lowest p-space-lg text-center text-body-sm text-on-surface-variant shadow-sm">
        Anda belum menjadi pengampu mata kuliah mana pun.
      </p>
    )
  }

  const questions = questionsByCourse[courseId] ?? []

  function submit() {
    if (!courseId) return
    const settings: ExamSettings = {
      showScore,
      allowReview,
      allowBackNav,
      requireFullscreen,
      sebLockdown: false,
      photoVerification: false,
      fullscreenExitLimit: 3,
      ipWhitelist: [],
      ...(referenceText.trim() ? { referenceText: referenceText.trim() } : {}),
    }
    create.mutate({
      courseId,
      title: title.trim(),
      description: description.trim() || undefined,
      password: password.trim() || undefined,
      settings,
      sections: [
        {
          title: 'Section A',
          order: 0,
          durationMin: null,
          shuffleQuestions: false,
          shuffleOptions: false,
          randomPick: null,
          questions: [...picked].map((questionVersionId, i) => ({
            questionVersionId,
            order: i,
            points: 1,
          })),
        },
      ],
    })
  }

  return (
    <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
      <h2 className="text-title-md text-on-surface">Paket Baru</h2>
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Mata Kuliah</span>
          <select
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value)
              setPicked(new Set())
            }}
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Judul Paket</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="mis. UTS Reguler"
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-space-lg">
        <label className="flex items-center gap-2 text-body-sm text-on-surface">
          <input
            type="checkbox"
            checked={allowBackNav}
            onChange={(e) => setAllowBackNav(e.target.checked)}
            className="size-4 accent-[#0037b0]"
          />
          Boleh berpindah soal (back-nav)
        </label>
        <label className="flex items-center gap-2 text-body-sm text-on-surface">
          <input
            type="checkbox"
            checked={requireFullscreen}
            onChange={(e) => setRequireFullscreen(e.target.checked)}
            className="size-4 accent-[#0037b0]"
          />
          Wajib layar penuh
        </label>
        <label className="flex items-center gap-2 text-body-sm text-on-surface">
          <input
            type="checkbox"
            checked={showScore}
            onChange={(e) => setShowScore(e.target.checked)}
            className="size-4 accent-[#0037b0]"
          />
          Tampilkan skor (setelah dirilis)
        </label>
        <label className="flex items-center gap-2 text-label-md text-on-surface">
          <input
            type="checkbox"
            checked={allowReview}
            onChange={(e) => setAllowReview(e.target.checked)}
            className="size-4 accent-[#0037b0]"
          />
          Izinkan tab tinjau (Review)
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">
            Lembar acuan ujian (opsional — tampil di tab Reference)
          </span>
          <textarea
            rows={3}
            maxLength={5000}
            value={referenceText}
            onChange={(e) => setReferenceText(e.target.value)}
            placeholder="mis. Rumus kompleksitas: BST O(log n), array terurut O(log n)…"
            className="rounded-lg bg-surface-container-low px-3 py-2 text-body-md text-on-surface outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Kata sandi masuk (opsional)</span>
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="min. 4 karakter"
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          />
        </label>
      </div>

      {/* Pemilih soal — pin versi TERKINI dari bank soal (versi terkunci ��”). */}
      <div className="flex flex-col gap-1">
        <span className="text-label-md text-on-surface-variant">
          Bank soal kursus ini — {picked.size} soal diikat ke paket
        </span>
        {questions.length === 0 && (
          <p className="rounded-lg bg-surface-container-low p-space-sm text-body-sm text-on-surface-variant">
            Bank soal masih kosong — buat soal dahulu di tab Bank Soal.
          </p>
        )}
        <div className="max-h-64 overflow-y-auto rounded-lg bg-surface-container-low p-1">
          {questions.map((q) => {
            const qv = q.currentVersionId
            const on = qv ? picked.has(qv) : false
            return (
              <label
                key={q.id}
                className={cn(
                  'flex cursor-pointer items-start gap-2 rounded-md p-2 text-body-sm text-on-surface hover:bg-surface-container',
                  on && 'bg-primary-fixed/40',
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!qv}
                  onChange={() => {
                    if (!qv) return
                    const next = new Set(picked)
                    if (next.has(qv)) next.delete(qv)
                    else next.add(qv)
                    setPicked(next)
                  }}
                  className="mt-1 size-4 shrink-0 accent-[#0037b0]"
                />
                <span className="min-w-0">
                  <span className="truncate">{plain(q.stem)}</span>{' '}
                  <span className="rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                    {TYPE_LABEL[q.type] ?? q.type}
                  </span>
                  {!qv && (
                    <span className="ml-1 text-label-sm text-error"> (belum ada versi)</span>
                  )}
                </span>
              </label>
            )
          })}
        </div>
      </div>

      {create.isError && <p className="text-body-sm text-destructive">{create.error.message}</p>}
      {create.isSuccess && <p className="text-body-sm text-pine">Paket tersimpan — lanjut tab Buka Sesi.</p>}
      <button
        type="button"
        onClick={submit}
        disabled={create.isPending || !title.trim()}
        className="self-start rounded-lg bg-action px-space-lg py-2 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container disabled:opacity-60"
      >
        {create.isPending ? 'Menyimpan…' : 'Simpan Paket'}
      </button>
    </div>
  )
}

function SessionForm({
  packages,
  rooms,
}: {
  packages: PackageLite[]
  rooms: RoomLite[]
}) {
  const router = useRouter()
  const [packageId, setPackageId] = useState(packages[0]?.id ?? '')
  const [durationMin, setDurationMin] = useState(60)
  const [gracePeriodMin, setGracePeriodMin] = useState(5)
  const [repeatWeeks, setRepeatWeeks] = useState(0)
  const [roomCode, setRoomCode] = useState(rooms[0]?.code ?? 'LAB-1')
  const [roomName, setRoomName] = useState(rooms[0]?.name ?? 'Lab Komputer')
  const [note, setNote] = useState<string | null>(null)

  const mutate = api.schedule.create.useMutation({
    onSuccess: (d) => {
      setNote(`Sesi terbuka di ${d.roomCode}. Tautan langsung: /exam?session=${d.sessionId}`)
      router.refresh()
    },
  })

  if (packages.length === 0) {
    return (
      <p className="rounded-xl bg-surface-container-lowest p-space-lg text-center text-body-sm text-on-surface-variant shadow-sm">
        Buat paket dahulu — sesi ujian diambil dari sebuah paket.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
      <h2 className="text-title-md text-on-surface">Buka Sesi Ujian</h2>
      <p className="text-body-sm text-on-surface-variant">
        Window terbuka sekarang (durasi + batas TE). Penutupan sesi lewat sweep
        berjalan / pengawas (menyusul). Ruang yang tak ada dibuat otomatis dari
        kodenya.
      </p>
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Paket</span>
          <select
            value={packageId}
            onChange={(e) => setPackageId(e.target.value)}
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          >
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.questionCount} soal)
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Durasi / peserta (menit)</span>
          <input
            type="number"
            min={1}
            max={300}
            value={durationMin}
            onChange={(e) => setDurationMin(Number(e.target.value))}
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Batas TE / grace (min)</span>
          <input
            type="number"
            min={0}
            max={120}
            value={gracePeriodMin}
            onChange={(e) => setGracePeriodMin(Number(e.target.value))}
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-label-md text-on-surface-variant">Ulangi tiap minggu (0–11)</span>
          <input
            type="number"
            min={0}
            max={11}
            value={repeatWeeks}
            onChange={(e) => setRepeatWeeks(Math.max(0, Math.min(11, Number(e.target.value))))}
            title="1 = sekali saja; N = jadwal sama tiap minggu selama N minggu"
            className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
          />
        </label>
        <div className="flex gap-2">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-label-md text-on-surface-variant">Kode Ruang</span>
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-label-md text-on-surface-variant">Nama Ruang</span>
            <input
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="h-10 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface outline-none"
            />
          </label>
        </div>
      </div>
      {mutate.isError && <p className="text-body-sm text-destructive">{mutate.error.message}</p>}
      {note && <p className="text-body-sm text-pine">{note}</p>}
      <button
        type="button"
        onClick={() =>
          mutate.mutate({ packageId, durationMin, gracePeriodMin, roomCode, roomName, repeatWeeks })
        }
        disabled={mutate.isPending}
        className="self-start rounded-lg bg-action px-space-lg py-2 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container disabled:opacity-60"
      >
        {mutate.isPending ? 'Membuka…' : 'Publikasikan & Buka Sesi'}
      </button>
    </div>
  )
}

function PackageActions({ packageId, title }: { packageId: string; title: string }) {
  const router = useRouter()
  const clone = api.package.clone.useMutation({
    onSuccess: () => router.refresh(),
  })
  const del = api.package.delete.useMutation({
    onSuccess: () => router.refresh(),
  })
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        title={`Klon paket - ${title}`}
        disabled={clone.isPending}
        onClick={() => clone.mutate({ packageId })}
        className="flex size-9 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-[18px]">content_copy</span>
      </button>
      <button
        type="button"
        title={`Hapus paket DRAFT - ${title}`}
        disabled={del.isPending}
        onClick={() => {
          if (confirm(`Hapus paket "${title}"? Aksi permanen.`)) del.mutate({ packageId })
        }}
        className="flex size-9 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant transition-colors hover:bg-error-container hover:text-on-error-container disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-[18px]">delete</span>
      </button>
      {clone.isError && <span className="text-label-sm text-destructive">{clone.error.message}</span>}
      {del.isError && <span className="text-label-sm text-destructive">{del.error.message}</span>}
    </div>
  )
}
