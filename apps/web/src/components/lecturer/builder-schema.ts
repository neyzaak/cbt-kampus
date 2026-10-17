/**
 * Builder-local form schema — extends the shared section draft with a
 * display-only `label` (stem preview) per pinned question, stripped at
 * submit. Section `order` is also omitted (assigned from array index).
 * The server validates the real wire contract (lib/package-schemas)
 * again — this shape exists purely for react-hook-form ergonomics.
 */
import { z } from 'zod'
import { examSettingsSchema } from '@/lib/exam-settings'
import { sectionDraftSchema } from '@/lib/package-schemas'

const builderQuestionSchema = z.object({
  questionVersionId: z.string().cuid(),
  order: z.number().int().min(0),
  points: z.number().min(0).max(999),
  /** Display-only (stem preview) — never submitted. */
  label: z.string().default(''),
})

export const builderSectionSchema = sectionDraftSchema
  .omit({ questions: true, order: true })
  .extend({ questions: z.array(builderQuestionSchema).default([]) })

export const builderSchema = z.object({
  title: z.string().min(1, 'Judul paket wajib diisi').max(200),
  description: z.string().max(5_000).default(''),
  settings: examSettingsSchema,
  sections: z
    .array(builderSectionSchema)
    .min(1, 'Paket minimal memiliki satu section')
    .max(10),
})

export type BuilderValues = z.infer<typeof builderSchema>
