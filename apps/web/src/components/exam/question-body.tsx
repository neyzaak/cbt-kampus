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

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'Pilih satu jawaban',
  MULTIPLE_CHOICE: 'Pilih semua yang benar',
  TRUE_FALSE: 'Nilai pernyataan',
  ESSAY: 'Jawab dengan uraian',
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
    return <MatchingBody question={question} optionOrder={optionOrder} value={value} onAnswer={onAnswer} onFlag={onFlag} flagged={flagged} />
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
