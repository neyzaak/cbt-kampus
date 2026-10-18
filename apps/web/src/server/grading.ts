/**
 * Grading engine (PRD §4.7) — the money path. Every rule here is a grade
 * dispute waiting to happen, so the logic is explicit and crash-safe:
 * malformed answers score 0, never throw; broken answer keys are flagged
 * 'ungraded' for human review, never silently zero.
 *
 * What counts: the attempt's FROZEN layout (PRD §4.2) — randomPick means
 * the authored pool is NOT the question set. Points come from the
 * SectionQuestion pins (per-package weighting).
 *
 * Scoring rules:
 *   SINGLE_CHOICE / TRUE_FALSE  exact match → full points, else 0
 *   MULTIPLE_CHOICE             proportional: |correct ∩ selected| / |correct|
 *                               (ponytail: intersection ratio, no wrong-
 *                               selection penalty — penalty scoring is a
 *                               config knob if lecturers demand it)
 *   ESSAY (non-empty)           'ungraded' → graded by a human (gradeEssay)
 *   ESSAY (blank)               'unanswered', 0 — never queue a blank for a human
 *   MATCHING                    proporsional: pasangan benar / total
 *                               pasangan kunci
 *   ORDERING                    penuh = poin penuh; partial = Kendall tau
 *                               ((C(n,2)-D) / C(n,2))
 *   FILL_BLANK                  proporsional per cella (trim, case-
 *                               insensitive; tanpa regex dulu)
 *
 * Answer value convention (player, Sprint 5): choice types store string[]
 * of selected option ids; ESSAY stores the raw text.
 *
 * Merge rule on re-run: freshly-computed 'ungraded' entries never clobber
 * a human grade already stored for that question (gradingRouter.gradeAttempt
 * is safe to re-run).
 */
import { QuestionType, prisma, type Prisma } from '@cbt/db'
import { loadPackageContent } from './package-content'

export type GradeStatus =
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'unanswered'
  | 'ungraded'
  | 'graded'

export type BreakdownEntry = {
  questionVersionId: string
  sectionId: string
  type: QuestionType
  /** Possible points for this question in THIS package. */
  points: number
  /** null = awaiting human grading. */
  earned: number | null
  status: GradeStatus
  feedback?: string
}

type LayoutShape = {
  sections: Array<{
    sectionId: string
    questions: Array<{ questionVersionId: string }>
  }>
} | null

/** Defensive: never throw on malformed client input — score it 0. */
function normalizeSelected(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string')
  if (typeof value === 'string') return [value]
  return []
}

/** 0–100 composite, 2dp. Ungraded entries contribute 0 until a human grades. */
export function computeScore(breakdown: BreakdownEntry[]): number {
  const possible = breakdown.reduce((sum, e) => sum + e.points, 0)
  if (possible === 0) return 0
  const earned = breakdown.reduce((sum, e) => sum + (e.earned ?? 0), 0)
  return Math.round(((100 * earned) / possible) * 100) / 100
}

function gradeOne(
  type: QuestionType,
  value: unknown,
  answerKey: unknown,
  points: number,
  ref: { sectionId: string; questionVersionId: string },
): BreakdownEntry {
  const base = { questionVersionId: ref.questionVersionId, sectionId: ref.sectionId, type, points }

  if (type === QuestionType.ESSAY) {
    const text = typeof value === 'string' ? value.trim() : ''
    return text
      ? { ...base, earned: null, status: 'ungraded' } // human queue (PRD §4.7)
      : { ...base, earned: 0, status: 'unanswered' } // blank never hits a grader
  }

  if (type === QuestionType.MATCHING) {
    // Pairs kiri→kanan; proporsional: pasangan benar / total pasangan.
    const pairs = (answerKey as { pairs?: unknown } | null)?.pairs
    const keyMap =
      pairs && typeof pairs === 'object' && !Array.isArray(pairs)
        ? new Map(
            Object.entries(pairs as Record<string, unknown>).filter(
              (e): e is [string, string] => typeof e[1] === 'string',
            ),
          )
        : new Map<string, string>()
    // Kunci rusak → manusia, bukan nol senyap.
    if (keyMap.size === 0) return { ...base, earned: null, status: 'ungraded' }

    const given =
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.entries(value as Record<string, unknown>).filter(
            (e): e is [string, string] => typeof e[1] === 'string',
          )
        : []
    if (given.length === 0) return { ...base, earned: 0, status: 'unanswered' }

    const hits = given.filter(([l, r]) => keyMap.get(l) === r).length
    const ratio = hits / keyMap.size
    const earned = Math.round(points * ratio * 100) / 100
    return {
      ...base,
      earned,
      status: ratio >= 1 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect',
    }
  }

  if (type === QuestionType.ORDERING) {
    // Urutan penuh benar → poin penuh; selain itu Kendall tau: proporsional
    // terhadap pasangan terurut yang selaras (C(n,2) - diskordan) / C(n,2).
    const orderIds = (answerKey as { orderIds?: unknown } | null)?.orderIds
    const correct = Array.isArray(orderIds)
      ? orderIds.filter((k): k is string => typeof k === 'string')
      : []
    if (correct.length === 0) return { ...base, earned: null, status: 'ungraded' }

    const given = normalizeSelected(value)
    if (given.length === 0) return { ...base, earned: 0, status: 'unanswered' }
    if (given.length !== correct.length) return { ...base, earned: 0, status: 'incorrect' }
    if (given.every((id, i) => id === correct[i]))
      return { ...base, earned: points, status: 'correct' }

    const pos = new Map(correct.map((id, i) => [id, i]))
    // Jawaban rusak (id ganda/asing) → 0, bukan NaN.
    if (given.some((id) => !pos.has(id))) return { ...base, earned: 0, status: 'incorrect' }

    const n = correct.length
    let discordant = 0
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (pos.get(given[i])! > pos.get(given[j])!) discordant++
      }
    }
    const maxPairs = (n * (n - 1)) / 2
    const ratio = (maxPairs - discordant) / maxPairs
    const earned = Math.round(points * ratio * 100) / 100
    return { ...base, earned, status: ratio > 0 ? 'partial' : 'incorrect' }
  }

  if (type === QuestionType.FILL_BLANK) {
    // Satu kata per cella, bandingkan trim + case-insensitive.
    // ponytail: exact match saja, tanpa alternates/regex — jadi knob
    // answerKey (mis. regex[]) kalau pengampu menuntut variasi jawaban.
    const answers = (answerKey as { answers?: unknown } | null)?.answers
    const correct = Array.isArray(answers)
      ? answers.filter((k): k is string => typeof k === 'string')
      : []
    if (correct.length === 0) return { ...base, earned: null, status: 'ungraded' }

    const given = Array.isArray(value) ? value : []
    const words = given.map((w) => (typeof w === 'string' ? w.trim().toLowerCase() : ''))
    if (words.every((w) => w === '')) return { ...base, earned: 0, status: 'unanswered' }

    const hits = correct.filter((c, i) => words[i] === c.trim().toLowerCase()).length
    const ratio = hits / correct.length
    const earned = Math.round(points * ratio * 100) / 100
    return {
      ...base,
      earned,
      status: ratio >= 1 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect',
    }
  }

  if (value == null) return { ...base, earned: 0, status: 'unanswered' }

  const key = (answerKey as { optionIds?: unknown } | null)?.optionIds
  const correct = Array.isArray(key)
    ? key.filter((k): k is string => typeof k === 'string')
    : []
  // Broken answer key → human review, never a silent 0.
  if (correct.length === 0) return { ...base, earned: null, status: 'ungraded' }

  const selected = normalizeSelected(value)
  if (selected.length === 0) return { ...base, earned: 0, status: 'unanswered' }

  if (type === QuestionType.SINGLE_CHOICE || type === QuestionType.TRUE_FALSE) {
    const ok = selected.length === 1 && selected[0] === correct[0]
    return { ...base, earned: ok ? points : 0, status: ok ? 'correct' : 'incorrect' }
  }

  // MULTIPLE_CHOICE — proportional partial credit (PRD §4.7).
  const correctSet = new Set(correct)
  const hits = selected.filter((s) => correctSet.has(s)).length
  const ratio = Math.min(1, hits / correct.length)
  const earned = Math.round(points * ratio * 100) / 100
  return {
    ...base,
    earned,
    status: ratio >= 1 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect',
  }
}

/**
 * Grades (or re-grades) one attempt: builds the per-question breakdown,
 * computes the composite score, persists both, and flips the attempt to
 * GRADED when nothing is left for a human.
 */
export async function gradeAttempt(attemptId: string): Promise<{
  score: number
  breakdown: BreakdownEntry[]
}> {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { session: { select: { packageId: true } } },
  })
  if (!attempt) throw new Error(`Attempt not found: ${attemptId}`)

  const sections = await loadPackageContent(attempt.session.packageId)
  const answers = await prisma.answer.findMany({ where: { attemptId } })
  const answerByQv = new Map(answers.map((a) => [a.questionVersionId, a]))

  // The frozen layout decides which questions count (randomPick), not the
  // full authored pool. Null layout (pre-layout rows) falls back to all pins.
  const layout = attempt.layout as LayoutShape
  const pairs = layout
    ? layout.sections.flatMap((s) =>
        s.questions.map((q) => ({ sectionId: s.sectionId, questionVersionId: q.questionVersionId })),
      )
    : sections.flatMap((s) =>
        s.questions.map((q) => ({ sectionId: s.id, questionVersionId: q.questionVersionId })),
      )

  // Merge rule: keep human grades across re-runs.
  const prior = (attempt.scoreBreakdown as { entries?: BreakdownEntry[] } | null)?.entries ?? []
  const priorByQv = new Map(prior.map((e) => [e.questionVersionId, e]))

  const breakdown: BreakdownEntry[] = []
  for (const p of pairs) {
    const section = sections.find((s) => s.id === p.sectionId)
    const sq = section?.questions.find((q) => q.questionVersionId === p.questionVersionId)
    if (!sq) continue // layout pin no longer in the package — skip defensively

    const entry = gradeOne(
      sq.questionVersion.type,
      answerByQv.get(p.questionVersionId)?.value ?? null,
      sq.questionVersion.answerKey,
      Number(sq.points),
      p,
    )
    const prev = priorByQv.get(p.questionVersionId)
    if (entry.status === 'ungraded' && prev?.earned != null) {
      breakdown.push({ ...entry, earned: prev.earned, status: 'graded', feedback: prev.feedback })
    } else {
      breakdown.push(entry)
    }
  }

  const score = computeScore(breakdown)
  const fullyGraded = breakdown.every((e) => e.earned != null)

  await prisma.examAttempt.update({
    where: { id: attemptId },
    data: {
      score,
      scoreBreakdown: { entries: breakdown } as unknown as Prisma.InputJsonValue,
      // Pure-objective exams are GRADED the moment they submit.
      ...(fullyGraded ? { status: 'GRADED' } : {}),
    },
  })

  return { score, breakdown }
}
