/**
 * DOCX/text → question drafts (PRD §4.1 import, rasa DOCX).
 * Parsing murni di browser — server hanya menerima draft terstruktur
 * dan memvalidasi ulang (trust boundary).
 *
 * KONVENSI FORMAT (ditampilkan juga di dialog impor):
 *
 *   1. Pertanyaan soal pertama?
 *      a. opsi pertama
 *      b. opsi kedua          ← atau  *b. opsi  (bintang = kunci jawaban)
 *      Jawaban: b             ← atau: Jawaban: a, c  (jawaban ganda)
 *      Kesulitan: 3           ← opsional (1–5, default 3)
 *      Tag: kalkulus, turunan ← opsional (pisahkan dengan koma)
 *      Bloom: apply           ← opsional
 *
 *   Soal essay: nomor + teks soal + "Jawaban: <rubrik>".
 *   Soal benar/salah: opsi "a. Benar / b. Salah" (atau cukup
 *   "Jawaban: Benar" tanpa opsi sama sekali).
 *
 * CATATAN PENTING: penomoran harus DIKETIK MANUAL (1. 2. 3.) —
 * auto-numbering Word tidak tersimpan sebagai teks dan tidak terbaca.
 */
import type { ZodError } from 'zod'
import { questionDraftSchema, BLOOM_LEVELS, type BloomLevelValue, type QuestionDraft } from './question-schemas'

const RE_QUESTION = /^\s*(\d{1,3})[.)]\s*(.+)$/
const RE_OPTION = /^\s*(\*)?\s*([a-hA-H])[.)]\s*(.+)$/
const RE_ANSWER = /^\s*(?:jawaban|kunci|answer)\s*[:.]?\s*(.*)$/i
const RE_DIFFICULTY = /^\s*(?:kesulitan|tingkat|difficulty)\s*[:.]?\s*([1-5])\s*$/i
const RE_TAGS = /^\s*(?:tags?|topik)\s*[:.]?\s*(.*)$/i
const RE_BLOOM = /^\s*bloom\s*[:.]?\s*(.+)$/i

const TF_OPTIONS: Array<{ id: string; text: string }> = [
  { id: 'benar', text: 'Benar' },
  { id: 'salah', text: 'Salah' },
]

export type ParsedQuestion = {
  /** Draft valid siap dikirim — null bila ada error. */
  draft: QuestionDraft | null
  /** Pesan error ramah (bahasa Indonesia) bila draft tidak valid. */
  error: string | null
  /** Teks soal untuk ditampilkan di tabel pratinjau. */
  stemPreview: string
}

type Candidate = {
  stem: string[]
  options: Array<{ id: string; text: string; starred: boolean }>
  answerRaw: string | null
  difficulty: number
  tags: string[]
  bloom?: BloomLevelValue
}

function parseTagList(text: string): string[] {
  return [...new Set(text.split(/[,;]/).map((t) => t.trim()).filter(Boolean))].slice(0, 10)
}

const YES_RE = /benar|betul|true|ya/
const NO_RE = /salah|false|tidak/

function isTrueFalsePair(options: Candidate['options']): boolean {
  if (options.length !== 2) return false
  const t = options.map((o) => o.text.trim().toLowerCase())
  return (
    (YES_RE.test(t[0]) && NO_RE.test(t[1])) || (YES_RE.test(t[1]) && NO_RE.test(t[0]))
  )
}

const canonicalTfId = (text: string): 'benar' | 'salah' =>
  YES_RE.test(text.trim().toLowerCase()) ? 'benar' : 'salah'

function zodMessages(error: ZodError): string {
  return error.issues.map((i) => i.message).join('; ').slice(0, 200)
}

export function parseQuestionsFromText(text: string): ParsedQuestion[] {
  const lines = text.split(/\r?\n/)
  const candidates: Candidate[] = []
  let cur: Candidate | null = null

  for (const line of lines) {
    const t = line.trim()
    if (!t) continue

    const q = t.match(RE_QUESTION)
    if (q) {
      if (cur) candidates.push(cur)
      cur = { stem: [q[2]], options: [], answerRaw: null, difficulty: 3, tags: [] }
      continue
    }
    if (!cur) continue // teks pembuka sebelum soal pertama — abaikan

    const opt = t.match(RE_OPTION)
    if (opt) {
      cur.options.push({ id: opt[2].toLowerCase(), text: opt[3], starred: opt[1] === '*' })
      continue
    }

    const dif = t.match(RE_DIFFICULTY)
    if (dif) {
      cur.difficulty = Number(dif[1])
      continue
    }

    const tg = t.match(RE_TAGS)
    if (tg) {
      cur.tags = parseTagList(tg[1])
      continue
    }

    const bl = t.match(RE_BLOOM)
    if (bl) {
      const norm = BLOOM_LEVELS.find(
        (b) => b.toLowerCase() === bl[1].trim().toLowerCase(),
      )
      if (norm) cur.bloom = norm
      continue
    }

    const ans = t.match(RE_ANSWER)
    if (ans) {
      cur.answerRaw = ans[1].trim()
      continue
    }

    // Baris lanjutan: rubrik multi-baris, soal panjang, atau opsi yang wrap.
    if (cur.answerRaw !== null) cur.answerRaw += ' ' + t
    else if (cur.options.length === 0) cur.stem.push(t)
    else cur.options[cur.options.length - 1].text += ' ' + t
  }
  if (cur) candidates.push(cur)

  return candidates.map(toParsed)
}

function toParsed(c: Candidate): ParsedQuestion {
  const stem = c.stem.join(' ').trim()
  const stemPreview = stem.slice(0, 120)
  if (!stem) return { draft: null, error: 'Teks soal kosong', stemPreview: '(kosong)' }

  const answerText = (c.answerRaw ?? '').trim()

  // Kunci: tanda * pada opsi + huruf dari baris Jawaban.
  const letters = [
    ...new Set([
      ...c.options.filter((o) => o.starred).map((o) => o.id),
      ...(answerText.match(/\b[a-hA-H]\b/g) ?? []).map((l) => l.toLowerCase()),
    ]),
  ].filter((id) => c.options.some((o) => o.id === id))

  const common = {
    stem,
    explanation: undefined,
    difficulty: c.difficulty,
    bloom: c.bloom,
    tags: c.tags,
  }

  let draft: QuestionDraft
  if (c.options.length === 2 && isTrueFalsePair(c.options)) {
    let correctId = ''
    if (letters.length === 1) {
      const chosen = c.options.find((o) => o.id === letters[0])
      correctId = chosen ? canonicalTfId(chosen.text) : ''
    } else if (YES_RE.test(answerText) && !NO_RE.test(answerText)) {
      correctId = 'benar'
    } else if (NO_RE.test(answerText) && !YES_RE.test(answerText)) {
      correctId = 'salah'
    }
    draft = { type: 'TRUE_FALSE', ...common, options: TF_OPTIONS, answerKey: { optionIds: correctId ? [correctId] : [] } }
  } else if (c.options.length >= 2) {
    if (letters.length === 0) {
      return {
        draft: null,
        error: 'Kunci jawaban belum ditandai — gunakan baris "Jawaban: b" atau tanda * pada opsi',
        stemPreview,
      }
    }
    if (letters.length === 1) {
      draft = {
        type: 'SINGLE_CHOICE',
        ...common,
        options: c.options.map((o) => ({ id: o.id, text: o.text.trim() })),
        answerKey: { optionIds: letters },
      }
    } else if (c.options.length < 3) {
      return {
        draft: null,
        error: 'Jawaban ganda butuh minimal 3 opsi',
        stemPreview,
      }
    } else {
      draft = {
        type: 'MULTIPLE_CHOICE',
        ...common,
        options: c.options.map((o) => ({ id: o.id, text: o.text.trim() })),
        answerKey: { optionIds: letters },
      }
    }
  } else {
    // Tanpa opsi → essay; rubrik dari baris Jawaban.
    if (letters.length > 0) {
      return { draft: null, error: 'Ada kunci jawaban huruf, tetapi tidak ada opsi', stemPreview }
    }
    draft = {
      type: 'ESSAY',
      ...common,
      answerKey: { rubric: answerText || '(Rubrik belum diisi — lengkapi setelah impor)' },
    }
  }

  // Gerbang validasi terakhir — skema wire yang sama dengan server.
  const res = questionDraftSchema.safeParse(draft)
  return res.success
    ? { draft: res.data, error: null, stemPreview }
    : { draft: null, error: zodMessages(res.error), stemPreview }
}
