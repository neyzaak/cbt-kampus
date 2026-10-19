import { z } from 'zod'

/**
 * Bentuk value jawaban per tipe soal — kontrak yang sama dengan player
 * (question-body.tsx) dan grading engine:
 *   SINGLE_CHOICE / TRUE_FALSE / MULTIPLE_CHOICE → string[] id opsi
 *   ESSAY          → teks
 *   MATCHING       → objek { idButirKiri: idButirKanan }
 *   ORDERING       → string[] id opsi (urutan penuh)
 *   FILL_BLANK     → string[] kata per cella
 * null = dilihat tapi belum dijawab. Batas panjang menutup jalur blob —
 * JSON buatan klien ngarah ke kolom Answer.value tidak lagi lewat.
 *
 * Client-safe (pure zod): dipakai examRouter (validasi saveAnswers) dan
 * bisa dicek via scripts/check-answer-shapes.ts. Tipe soal distring-kan
 * agar lib ini bebas Prisma (QuestionType di-import di tempat pakai).
 */
export const answerValueSchema: Record<string, z.ZodTypeAny> = {
  SINGLE_CHOICE: z.array(z.string().max(128)).max(64).nullable(),
  TRUE_FALSE: z.array(z.string().max(128)).max(64).nullable(),
  MULTIPLE_CHOICE: z.array(z.string().max(128)).max(64).nullable(),
  ESSAY: z.string().max(20_000).nullable(),
  MATCHING: z
    .record(z.string().max(128), z.string().max(128))
    .refine((r) => Object.keys(r).length <= 64, 'Terlalu banyak pasangan')
    .nullable(),
  ORDERING: z.array(z.string().max(128)).max(64).nullable(),
  FILL_BLANK: z.array(z.string().max(200)).max(64).nullable(),
}
