/**
 * Question authoring contracts (PRD §4.1) — shared client + server.
 * PURE zod: no Prisma/server imports, safe for the browser bundle. The
 * server validates every write against these; the editor maps its form
 * shape into this contract on submit (see components/lecturer/
 * question-editor.tsx).
 */
import { z } from 'zod'

export const BLOOM_LEVELS = [
  'REMEMBER',
  'UNDERSTAND',
  'APPLY',
  'ANALYZE',
  'EVALUATE',
  'CREATE',
] as const
export type BloomLevelValue = (typeof BLOOM_LEVELS)[number]

/**
 * Choice option. Ids are client-generated (crypto.randomUUID()) — NEVER
 * array indices: indices shift when rows are deleted, and per-attempt
 * frozen layouts + answer keys reference these ids forever (§4.2 shuffle).
 */
export const optionSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1, 'Opsi tidak boleh kosong').max(2_000),
  /**
   * MATCHING only: which side of a pair this item sits on. Choice types
   * never set it — the field stays optional so existing drafts carry over.
   */
  side: z.enum(['left', 'right']).optional(),
})

const baseQuestionFields = {
  stem: z.string().trim().min(3).max(10_000),
  explanation: z.string().max(10_000).optional(),
  /** 1–5 (PRD §4.1 tagging). */
  difficulty: z.number().int().min(1).max(5),
  bloom: z.enum(BLOOM_LEVELS).optional(),
  tags: z.array(z.string().min(1).max(50)).max(10).default([]),
  /** Media refs (PRD A4.1): URL dari /api/media (bucket MinIO sendiri). */
  media: z
    .array(
      z.object({
        kind: z.enum(['IMAGE', 'AUDIO', 'VIDEO']),
        url: z.string().url(),
        alt: z.string().max(300).optional(),
      }),
    )
    .max(10)
    .optional(),}

/**
 * Wire contract: one branch per question type. ESSAY carries no options;
 * TRUE_FALSE is normalized as a fixed 2-option single choice.
 */
export const questionDraftSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('SINGLE_CHOICE'),
      ...baseQuestionFields,
      options: z.array(optionSchema).min(2).max(10),
      answerKey: z.object({ optionIds: z.array(z.string().min(1)).length(1) }),
    }),
    z.object({
      type: z.literal('MULTIPLE_CHOICE'),
      ...baseQuestionFields,
      options: z.array(optionSchema).min(3).max(10),
      /** Multiple correct answers → proportional partial credit (PRD §4.7). */
      answerKey: z.object({ optionIds: z.array(z.string().min(1)).min(1).max(10) }),
    }),
    z.object({
      type: z.literal('TRUE_FALSE'),
      ...baseQuestionFields,
      options: z.array(optionSchema).length(2),
      answerKey: z.object({ optionIds: z.array(z.string().min(1)).length(1) }),
    }),
    z.object({
      type: z.literal('ESSAY'),
      ...baseQuestionFields,
      /** Rubric-based grading contract (PRD §4.7). */
      answerKey: z.object({ rubric: z.string().trim().min(1).max(20_000) }),
    }),
    z.object({
      type: z.literal('MATCHING'),
      ...baseQuestionFields,
      /** Kiri (perintah) + kanan (jawaban), tiap sisi 2..8 butir. */
      options: z
        .array(optionSchema)
        .min(4)
        .max(16)
        .refine((opts) => opts.every((o) => o.side === 'left' || o.side === 'right'), {
          message: 'Butir menjodohkan wajib punya sisi left/right',
        }),
      /** Peta kanonik leftId → rightId; semua pasangan benar dinilai otomatis (proporsional). */
      answerKey: z.object({ pairs: z.record(z.string().min(1), z.string().min(1)) }),
    }),
    z.object({
      type: z.literal('ORDERING'),
      ...baseQuestionFields,
      /**
       * Butir yang dipaksa tertata; urutan pada penyusunan (index array)
       * ADALAH jawaban benar — kunci = orderIds, permutasi dari ids ini.
       * Auto-nilaian: penuh = poin penuh, partial = Kendall tau.
       */
      options: z.array(optionSchema).min(3).max(12),
      answerKey: z.object({ orderIds: z.array(z.string().min(1)) }),
    }),
    z.object({
      type: z.literal('FILL_BLANK'),
      ...baseQuestionFields,
      /**
       * Stem berisi cella `___` (3+ garis bawah); jawaban = satu kata/angka
       * per cella, urut. Tidak ada opsi. Auto-nilaian exact match (trim,
       * case-insensitive) — knob regex[] menyusul bila pengampu tuntut.
       */
      options: z.array(optionSchema).length(0),
      answerKey: z.object({ answers: z.array(z.string().trim().min(1).max(200)).min(1).max(20) }),
    }),
  ])
  .superRefine((draft, ctx) => {
    if (draft.type === 'MATCHING') {
      const lefts = draft.options.filter((o) => o.side === 'left')
      const rights = new Set(draft.options.filter((o) => o.side === 'right').map((o) => o.id))
      for (const l of lefts) {
        const r = draft.answerKey.pairs[l.id]
        if (!r || !rights.has(r)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['answerKey'],
            message: `Pasangan kiri tanpa jawaban kanan yang sah: ${l.text}`,
          })
        }
      }
      return
    }
    if (draft.type === 'ORDERING') {
      const ids = new Set(draft.options.map((o) => o.id))
      const same = draft.answerKey.orderIds.length === ids.size && draft.answerKey.orderIds.every((id) => ids.has(id))
      if (!same) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answerKey'],
          message: 'Kunci urutan wajib permutasi dari butir yang ada',
        })
      }
      return
    }
    if (draft.type === 'FILL_BLANK') {
      const blanks = draft.stem.split(/_{3,}/).length - 1
      if (blanks !== draft.answerKey.answers.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answerKey'],
          message: `Stem punya ${blanks} cella (___) tapi kunci berisi ${draft.answerKey.answers.length} jawaban`,
        })
      }
      return
    }
    if (draft.type === 'ESSAY') return
    const ids = new Set(draft.options.map((o) => o.id))
    for (const id of draft.answerKey.optionIds) {
      if (!ids.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['answerKey'],
          message: `Jawaban menunjuk opsi yang tidak ada: ${id}`,
        })
      }
    }
  })

export type QuestionDraft = z.infer<typeof questionDraftSchema>

export const questionCreateInput = z.object({
  courseId: z.string().cuid(),
  draft: questionDraftSchema,
})

export const questionUpdateInput = z.object({
  questionId: z.string().cuid(),
  /** Editing APPENDS a new immutable version — never mutates (PRD §4.1). */
  draft: questionDraftSchema,
})
