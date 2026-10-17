/**
 * Exam package authoring contracts (PRD §4.2) — shared client + server,
 * pure zod (client-safe).
 */
import { z } from 'zod'
import { examSettingsSchema } from './exam-settings'

/**
 * Section draft: title, per-section timer, randomization knobs, and the
 * pinned question versions (PRD §4.1 version lock — a section references
 * an EXACT version, so later edits never rewrite a published package).
 */
export const sectionDraftSchema = z.object({
  title: z.string().min(1).max(200),
  order: z.number().int().min(0),
  /** null = use the schedule's global timer (PRD §4.2 section vs global). */
  durationMin: z.number().int().min(1).max(600).nullish(),
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  /** Pick N from the authored pool. null = all. */
  randomPick: z.number().int().min(1).nullish(),
  questions: z
    .array(
      z.object({
        questionVersionId: z.string().cuid(),
        order: z.number().int().min(0),
        points: z.number().min(0).max(999).default(1),
      }),
    )
    .max(200)
    .default([]),
})

export const packageCreateInput = z.object({
  courseId: z.string().cuid(),
  title: z.string().min(1).max(200),
  description: z.string().max(5_000).optional(),
  /** Entry password — hashed (bcrypt) server-side into passwordHash; never
   *  stored inside the settings Json where it could leak via a read. */
  password: z.string().min(4).max(128).optional(),
  settings: examSettingsSchema.default({}),
  sections: z.array(sectionDraftSchema).min(1, 'Minimal satu section').max(10),
})

export type SectionDraft = z.infer<typeof sectionDraftSchema>
