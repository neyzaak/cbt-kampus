import { z } from 'zod'

/**
 * PRD §4.2 package settings. The DB column is Json, so this schema IS the
 * type boundary — validated on every read (defense in depth).
 *
 * Client-safe (pure zod): shared by examRouter (reads at join), packageRouter
 * (writes at create) and the lecturer ExamPackageBuilder UI. Lives in lib/
 * — NOT in a router file — so importing it from client code can never drag
 * Prisma into the browser bundle.
 */
export const examSettingsSchema = z.object({
  showScore: z.boolean().default(false),
  allowReview: z.boolean().default(false),
  allowBackNav: z.boolean().default(true),
  requireFullscreen: z.boolean().default(true),
  sebLockdown: z.boolean().default(false),
  photoVerification: z.boolean().default(false),
  /** 0 = unlimited; force-submit after N fullscreen exits (PRD §4.5). */
  fullscreenExitLimit: z.number().int().min(0).default(3),
  ipWhitelist: z.array(z.string().min(1)).default([]),
  /** Lembar acuan (tab "Reference" di player) — teks datar, maks 5000. */
  referenceText: z.string().trim().max(5000).optional(),
})

export type ExamSettings = z.infer<typeof examSettingsSchema>

/** All-defaults baseline for new packages. */
export const DEFAULT_EXAM_SETTINGS: ExamSettings = examSettingsSchema.parse({})
