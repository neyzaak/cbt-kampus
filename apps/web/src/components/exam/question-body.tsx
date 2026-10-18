'use client'

/**
 * QuestionBody — renderer konten soal nyata untuk ExamPlayer (sprint konten
 * soal). Konvensi nilai jawaban (server/grading.ts):
 *   • semua tipe pilihan → string[] berisi id opsi terpilih;
 *   • ESSAY → string teks mentah.
 * Urutan opsi mengikuti optionOrder beku dari layout attempt (PRD §4.2),
 * bukan urutan penyusunan. Media (IMAGE/AUDIO) belum dirender — menunggu
 * penyimpanan objek MinIO aktif di dev.
 */
import { cn } from '@/lib/utils'

export type SlimQuestion = {
  questionVersionId: string
  type: string
  stem: string
  options: unknown
  points: unknown
  media?: unknown
}

type MediaRef = { kind: 'IMAGE' | 'AUDIO' | 'VIDEO'; url: string; alt?: string }

function mediaOf(q: SlimQuestion): MediaRef[] {
  return Array.isArray(q.media)
    ? (q.media as Partial<MediaRef>[]).filter(
        (m): m is MediaRef =>
          (m?.kind === 'IMAGE' || m?.kind === 'AUDIO' || m?.kind === 'VIDEO') &&
          typeof m?.url === 'string' &&
          m.url.length > 0,
      )
    : []
}

/** Media di bawah stem — semua tipe soal (PRD A4.1). */
function MediaBlock({ q }: { q: SlimQuestion }) {
  const media = mediaOf(q)
  if (media.length === 0) return null
  return (
    <div className="flex flex-col gap-space-sm">
      {media.map((m, i) =>
        m.kind === 'IMAGE' ? (
          // eslint-disable-next-line @next/next/no-img-element -- objek MinIO eksternal, tanpa optimasi Next.
          <img
            key={i}
            src={m.url}
            alt={m.alt ?? 'Gambar soal'}
            className="max-h-72 rounded-xl bg-surface-container-low object-contain"
          />
        ) : (
          <audio key={i} controls src={m.url} className="w-full max-w-md" />
        ),
      )}
    </div>
  )
}

type ChoiceOption = { id: string; text: string }

function optionsOf(q: SlimQuestion): ChoiceOption[] {
  return Array.isArray(q.options)
    ? (q.options as Partial<ChoiceOption>[]).filter(
        (o): o is ChoiceOption => typeof o?.id === 'string' && typeof o?.text === 'string',
      )
    : []
}

function ordered(q: SlimQuestion, order?: string[]): ChoiceOption[] {
  const list = optionsOf(q)
  if (!order || order.length === 0) return list
  // Opsi yang hilang dari order (dibuat setelah join) tetap tampil di akhir.
  const byId = new Map(list.map((o) => [o.id, o]))
  const shown = order.map((id) => byId.get(id)).filter((o): o is ChoiceOption => !!o)
  const rest = list.filter((o) => !order.includes(o.id))
  return [...shown, ...rest]
}

/**
 * MATCHING — butir kiri tercantum; tiap baris kiri punya dropdown kanan.
 * Nilai = Record<leftId, rightId>. Urutan kolom kanan mengikuti optionOrder
 * beku (PRD §4.2) supaya satu attempt punya satu tampilan konsisten.
 */
function MatchingBody({
  question,
  optionOrder,
  value,
  onAnswer,
  onFlag,
  flagged,
}: {
  question: SlimQuestion
  optionOrder?: string[]
  value: unknown
  flagged: boolean
  onAnswer: (value: unknown) => void
  onFlag: (flagged: boolean) => void
}) {
  const map = (value ?? {}) as Record<string, string>
  const list = optionsOf(question)
  const lefts = list.filter((o) => !('side' in o) || o.side !== 'right')
  const rightsRaw = list.filter((o) => 'side' in o && o.side === 'right')
  // Kanan ikut order beku; kiri dipertahankan urutan penyusunan.
  const rightById = new Map(rightsRaw.map((o) => [o.id, o]))
  const rights = [
    ...(optionOrder ?? [])
      .map((id) => rightById.get(id))
      .filter((o): o is ChoiceOption => !!o),
    ...rightsRaw.filter((o) => !(optionOrder ?? []).includes(o.id)),
  ]

  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex items-start justify-between gap-space-md">
        <div className="flex flex-col gap-space-xs">
          <p className="text-body-md leading-relaxed">{question.stem}</p>
          <span className="text-label-sm text-on-surface-variant">
            Menjodohkan — pasangkan tiap butir di kiri dengan jawaban kanan
          </span>
        </div>
        <button
          type="button"
          onClick={() => onFlag(!flagged)}
          aria-pressed={flagged}
          title={flagged ? 'Hapus tanda tinjau' : 'Tandai untuk ditinjau'}
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-label-sm transition-colors',
            flagged
              ? 'bg-primary-fixed font-semibold text-action'
              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container',
          )}
        >
          {flagged ? 'Ditandai' : 'Tandai'}
        </button>
      </div>

      <div className="flex flex-col gap-space-xs">
        {lefts.map((l) => (
          <div
            key={l.id}
            className="flex flex-wrap items-center justify-between gap-space-sm rounded-xl bg-surface-container-low p-space-sm"
          >
            <span className="min-w-0 flex-1 text-body-md text-on-surface">{l.text}</span>
            <select
              value={map[l.id] ?? ''}
              onChange={(e) => {
                if (!e.target.value) delete map[l.id]
                else map[l.id] = e.target.value
                onAnswer({ ...map })
              }}
              className="h-9 max-w-56 rounded-lg bg-surface-container-lowest px-2 text-body-sm text-on-surface outline-none"
            >
              <option value="">— pilih —</option>
              {rights.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.text}
                </option>
              ))}
            </select>
          </div>
        ))}
        {lefts.length === 0 && (
          <p className="text-body-sm text-error">
            Soal menjodohkan belum memiliki butir — hubungi pengawas.
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * ORDERING — barisan butir bisa digeser (panah atas/bawah, andal tanpa
 * drag). Nilai = urutan id saat ini; sunartisanlib awal = optionOrder beku
 * (attempt), jadi mahasiswa belum mulai "sudah benar".
 */
function OrderingBody({
  question,
  optionOrder,
  value,
  onAnswer,
  onFlag,
  flagged,
}: {
  question: SlimQuestion
  optionOrder?: string[]
  value: unknown
  flagged: boolean
  onAnswer: (value: unknown) => void
  onFlag: (flagged: boolean) => void
}) {
  const list = optionsOf(question)
  const initial =
    Array.isArray(value) && value.length === list.length
      ? (value as string[])
      : (optionOrder ?? []).filter((id) => list.some((o) => o.id === id)).length === list.length
        ? optionOrder!
        : list.map((o) => o.id)
  const byId = new Map(list.map((o) => [o.id, o]))
  const current = initial.map((id) => byId.get(id)).filter((o): o is ChoiceOption => !!o)

  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= current.length) return
    const next = [...current]
    const [moved] = next.splice(i, 1)
    next.splice(j, 0, moved)
    onAnswer(next.map((o) => o.id))
  }

  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex items-start justify-between gap-space-md">
        <div className="flex flex-col gap-space-xs">
          <p className="text-body-md leading-relaxed">{question.stem}</p>
          <span className="text-label-sm text-on-surface-variant">
            Susun butir dalam urutan yang benar
          </span>
        </div>
        <button
          type="button"
          onClick={() => onFlag(!flagged)}
          aria-pressed={flagged}
          title={flagged ? 'Hapus tanda tinjau' : 'Tandai untuk ditinjau'}
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-label-sm transition-colors',
            flagged
              ? 'bg-primary-fixed font-semibold text-action'
              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container',
          )}
        >
          {flagged ? 'Ditandai' : 'Tandai'}
        </button>
      </div>
      <div className="flex flex-col gap-space-xs">
        {current.map((o, i) => (
          <div
            key={o.id}
            className="flex items-center gap-space-sm rounded-xl bg-surface-container-low p-space-sm"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-container-highest text-label-md font-semibold text-on-surface-variant">
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 text-body-md text-on-surface">{o.text}</span>
            <div className="flex shrink-0 flex-col gap-0.5">
              <button
                type="button"
                aria-label="Naikkan butir"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="material-symbols-outlined text-[18px] text-on-surface-variant transition-colors hover:text-on-surface disabled:opacity-30"
              >
                keyboard_arrow_up
              </button>
              <button
                type="button"
                aria-label="Turunkan butir"
                disabled={i === current.length - 1}
                onClick={() => move(i, 1)}
                className="material-symbols-outlined text-[18px] text-on-surface-variant transition-colors hover:text-on-surface disabled:opacity-30"
              >
                keyboard_arrow_down
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * FILL_BLANK — stem berisi cella `___` (3+ garis bawah); tiap cella jadi
 * input teks. Nilai = array kata urut sepanjang cella.
 */
function FillBlankBody({
  question,
  value,
  onAnswer,
  onFlag,
  flagged,
}: {
  question: SlimQuestion
  value: unknown
  flagged: boolean
  onAnswer: (value: unknown) => void
  onFlag: (flagged: boolean) => void
}) {
  // Kontrak: 3+ garis bawah = satu cella (___ atau lebih).
  const parts = question.stem.split(/_{3,}/)
  const words = (Array.isArray(value) ? value : [])
    .map((w) => (typeof w === 'string' ? w : ''))
    // Pad hingga jumlah cella (bagian kosong) supaya index selalu pas.
    .fill('', (Array.isArray(value) ? value : []).length, parts.length - 1) as string[]
  while (words.length < parts.length - 1) words.push('')

  function setWord(i: number, word: string) {
    const next = [...words]
    next[i] = word.trim()
    while (next.length < parts.length - 1) next.push('')
    if (parts.length - 1 === 0) {
      onAnswer(next)
      return
    }
    onAnswer(next)
  }

  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex items-start justify-between gap-space-md">
        <div className="flex flex-col gap-space-xs">
          <p className="text-body-md leading-relaxed">Isi bagian kosong pada pernyataan berikut</p>
          <span className="text-label-sm text-on-surface-variant">
            {parts.length - 1} bagian kosong
          </span>
        </div>
        <button
          type="button"
          onClick={() => onFlag(!flagged)}
          aria-pressed={flagged}
          title={flagged ? 'Hapus tanda tinjau' : 'Tandai untuk ditinjau'}
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-label-sm transition-colors',
            flagged
              ? 'bg-primary-fixed font-semibold text-action'
              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container',
          )}
        >
          {flagged ? 'Ditandai' : 'Tandai'}
        </button>
      </div>
      <div className="rounded-xl bg-surface-container-low p-space-md">
        <p className="text-body-md leading-loose text-on-surface">
          {parts.map((part, i) => (
            <span key={i}>
              {part}
              {i < parts.length - 1 && (
                <input
                  value={words[i] ?? ''}
                  onChange={(e) => setWord(i, e.target.value)}
                  aria-label={`Bagian kosong ${i + 1}`}
                  className="mx-1.5 inline-block w-28 rounded-lg border-b-2 border-primary-container bg-surface-container-lowest px-2 text-body-md text-on-surface outline-none"
                />
              )}
            </span>
          ))}
        </p>
      </div>
    </div>
  )
}

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'Pilih satu jawaban',
  MULTIPLE_CHOICE: 'Pilih semua yang benar',
  TRUE_FALSE: 'Nilai pernyataan',
  ESSAY: 'Jawab dengan uraian',
  ORDERING: 'Susun urutan',
  FILL_BLANK: 'Isi bagian kosong',
}
export function QuestionBody({
  question,
  optionOrder,
  value,
  flagged,
  onAnswer,
  onFlag,
}: {
  question: SlimQuestion
  optionOrder?: string[]
  value: unknown
  flagged: boolean
  onAnswer: (value: unknown) => void
  onFlag: (flagged: boolean) => void
}) {
  const selected = Array.isArray(value)
    ? (value as string[])
    : typeof value === 'string'
      ? [value] // penyangga: nilai lama string diperlakukan sebagai satu pilihan
      : []

  if (question.type === 'MATCHING') {
    return (
      <div className="flex flex-col gap-space-md">
        <MediaBlock q={question} />
        <MatchingBody question={question} optionOrder={optionOrder} value={value} onAnswer={onAnswer} onFlag={onFlag} flagged={flagged} />
      </div>
    )
  }
  if (question.type === 'ORDERING') {
    return (
      <div className="flex flex-col gap-space-md">
        <MediaBlock q={question} />
        <OrderingBody question={question} optionOrder={optionOrder} value={value} onAnswer={onAnswer} onFlag={onFlag} flagged={flagged} />
      </div>
    )
  }
  if (question.type === 'FILL_BLANK') {
    return (
      <div className="flex flex-col gap-space-md">
        <MediaBlock q={question} />
        <FillBlankBody question={question} value={value} onAnswer={onAnswer} onFlag={onFlag} flagged={flagged} />
      </div>
    )
  }
  const opts = ordered(question, optionOrder)

  function select(id: string) {
    if (question.type === 'MULTIPLE_CHOICE') {
      const next = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]
      onAnswer(next)
    } else {
      onAnswer([id])
    }
  }

  return (
    <div className="flex flex-col gap-space-md">
      <MediaBlock q={question} />
      <div className="flex items-start justify-between gap-space-md">
        <div className="flex flex-col gap-space-xs">
          <p className="text-body-md leading-relaxed">
            {question.stem.split(/(\*[^*]+\*)/).map((part, i) =>
              part.startsWith('*') && part.endsWith('*') ? (
                <strong key={i}>{part.slice(1, -1)}</strong>
              ) : (
                part
              ),
            )}
          </p>
          <span className="text-label-sm text-on-surface-variant">
            {TYPE_LABEL[question.type] ?? ''}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onFlag(!flagged)}
          aria-pressed={flagged}
          title={flagged ? 'Hapus tanda tinjau' : 'Tandai untuk ditinjau'}
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-label-sm transition-colors',
            flagged
              ? 'bg-primary-fixed font-semibold text-action'
              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container',
          )}
        >
          <span
            className="material-symbols-outlined text-[18px]"
            aria-hidden="true"
          >
            {flagged ? 'flag' : 'flag'}
          </span>
          {flagged ? 'Ditandai' : 'Tandai'}
        </button>
      </div>

      {question.type === 'ESSAY' ? (
        <textarea
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onAnswer(e.target.value)}
          placeholder="Tulis jawaban Anda di sini…"
          rows={9}
          className="w-full resize-y rounded-xl bg-surface-container-lowest p-space-md text-body-md text-on-surface shadow-sm outline-none ring-1 ring-outline-variant/40 focus:bg-surface-container-low"
        />
      ) : (
        <div className="flex flex-col gap-space-xs" role="radiogroup">
          {opts.map((o) => {
            const on = selected.includes(o.id)
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => select(o.id)}
                aria-pressed={on}
                className={cn(
                  'flex items-center gap-space-sm rounded-xl p-space-md text-left transition-colors',
                  on
                    ? 'bg-primary-fixed text-on-primary-fixed-variant shadow-sm'
                    : 'bg-surface-container-low text-on-surface hover:bg-surface-container',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center',
                    question.type === 'MULTIPLE_CHOICE'
                      ? 'rounded-sm'
                      : 'rounded-full',
                    on
                      ? 'bg-action text-white'
                      : 'bg-surface-container-highest text-on-surface-variant',
                  )}
                >
                  {on && (
                    <span className="material-symbols-outlined text-[14px]">
                      {question.type === 'MULTIPLE_CHOICE' ? 'check' : 'check'}
                    </span>
                  )}
                </span>
                <span className="text-body-md">{o.text}</span>
              </button>
            )
          })}
          {opts.length === 0 && (
            <p className="text-body-sm text-error">
              Soal ini belum memiliki opsi — hubungi pengawas.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
