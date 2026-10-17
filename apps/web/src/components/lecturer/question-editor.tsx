'use client'

/**
 * QuestionEditor — authoring form for the question bank (PRD §4.1).
 *
 * The form shape is deliberately FLAT (options + correctIds + rubric in
 * one object): react-hook-form's useFieldArray types fight the wire union.
 * The flat shape validates with its own zod schema; on submit it maps to
 * the shared wire contract (lib/question-schemas) which the server
 * validates again — ergonomic form, boundary validation.
 *
 * Types supported: SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE (fixed
 * options), ESSAY (rubric).
 * TODO(sprint-3b): media upload (PRD §4.1) + MATCHING/ORDERING/FILL_BLANK.
 *
 * Editing never mutates: saving an existing question APPENDS a new
 * immutable version and moves the current-version pointer (PRD §4.1).
 */
import { useMemo, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '@/api/trpc'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { BLOOM_LEVELS, type QuestionDraft } from '@/lib/question-schemas'

// ── Editor schema (flat; maps to the wire union at submit) ───────────────

const EDITOR_TYPES = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'ESSAY'] as const
/** 'NONE' sentinel — Radix Select forbids empty-string item values. */
const BLOOM_SELECT = [...BLOOM_LEVELS, 'NONE'] as const

const TF_OPTIONS = [
  { id: 'benar', text: 'Benar' },
  { id: 'salah', text: 'Salah' },
]

const editorSchema = z
  .object({
    type: z.enum(EDITOR_TYPES),
    stem: z.string().trim().min(3, 'Soal minimal 3 karakter').max(10_000),
    explanation: z.string().max(10_000).default(''),
    difficulty: z.coerce.number().int().min(1).max(5),
    bloom: z.enum(BLOOM_SELECT),
    /** Comma-separated; parsed at submit. */
    tagsText: z.string().max(300).default(''),
    options: z
      .array(
        z.object({
          id: z.string(),
          text: z.string().trim().min(1, 'Opsi wajib diisi').max(2_000),
        }),
      )
      .default([]),
    correctIds: z.array(z.string()).default([]),
    rubric: z.string().default(''),
  })
  .superRefine((v, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })

    if (v.type === 'ESSAY') {
      if (v.rubric.trim().length < 1) fail('rubric', 'Rubrik/contoh jawaban wajib diisi')
      return
    }
    if (v.type === 'TRUE_FALSE') {
      if (v.correctIds.length !== 1) fail('correctIds', 'Pilih jawaban yang benar')
      return
    }
    if (v.options.length < 2) fail('options', 'Minimal 2 opsi jawaban')
    if (v.type === 'SINGLE_CHOICE' && v.correctIds.length !== 1) {
      fail('correctIds', 'Pilih tepat satu jawaban benar')
    }
    if (v.type === 'MULTIPLE_CHOICE' && v.correctIds.length < 1) {
      fail('correctIds', 'Pilih minimal satu jawaban benar')
    }
    const ids = new Set(v.options.map((o) => o.id))
    if (v.correctIds.some((id) => !ids.has(id))) {
      fail('correctIds', 'Jawaban menunjuk opsi yang sudah dihapus')
    }
  })

type EditorValues = z.infer<typeof editorSchema>

// ── Mapping: flat form ⇄ wire draft ──────────────────────────────────────

function parseTags(text: string): string[] {
  return [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 10)
}

/** Flat form values → wire draft (server re-validates this contract). */
function toDraft(v: EditorValues): QuestionDraft {
  const common = {
    stem: v.stem,
    explanation: v.explanation || undefined,
    difficulty: v.difficulty,
    bloom: v.bloom === 'NONE' ? undefined : v.bloom,
    tags: parseTags(v.tagsText),
  }
  switch (v.type) {
    case 'ESSAY':
      return { type: 'ESSAY', ...common, answerKey: { rubric: v.rubric } }
    case 'TRUE_FALSE':
      return {
        type: 'TRUE_FALSE',
        ...common,
        options: v.options.length === 2 ? v.options : TF_OPTIONS,
        answerKey: { optionIds: v.correctIds.slice(0, 1) },
      }
    case 'SINGLE_CHOICE':
      return {
        type: 'SINGLE_CHOICE',
        ...common,
        options: v.options,
        answerKey: { optionIds: v.correctIds.slice(0, 1) },
      }
    case 'MULTIPLE_CHOICE':
      return {
        type: 'MULTIPLE_CHOICE',
        ...common,
        options: v.options,
        answerKey: { optionIds: v.correctIds },
      }
  }
}

/** Loaded question (wire draft) → flat form values. */
function fromDraft(d: QuestionDraft): EditorValues {
  const base = {
    stem: d.stem,
    explanation: d.explanation ?? '',
    difficulty: d.difficulty,
    bloom: (d.bloom ?? 'NONE') as EditorValues['bloom'],
    tagsText: d.tags.join(', '),
    options: d.type === 'ESSAY' ? [] : d.options.map((o) => ({ id: o.id, text: o.text })),
    correctIds: d.type === 'ESSAY' ? [] : d.answerKey.optionIds,
    rubric: '',
  }
  return d.type === 'ESSAY'
    ? { type: 'ESSAY' as const, ...base, rubric: d.answerKey.rubric }
    : { type: d.type, ...base }
}

// ── Component ────────────────────────────────────────────────────────────

type QuestionEditorProps = {
  courseId: string
  /** Edit mode: current question + its latest draft. Omit to create. */
  question?: { id: string; draft: QuestionDraft }
  onSaved?: (result: { id: string; version: number }) => void
  onCancel?: () => void
}

const TYPE_LABELS: Record<EditorValues['type'], string> = {
  SINGLE_CHOICE: 'Pilihan Ganda',
  MULTIPLE_CHOICE: 'PG Kompleks (jawaban ganda)',
  TRUE_FALSE: 'Benar / Salah',
  ESSAY: 'Essay',
}

export function QuestionEditor({ courseId, question, onSaved, onCancel }: QuestionEditorProps) {
  const { mutateAsync: createQuestion } = api.question.create.useMutation()
  const { mutateAsync: updateQuestion } = api.question.update.useMutation()
  const [submitError, setSubmitError] = useState<string | null>(null)

  const defaultValues = useMemo<EditorValues>(
    () =>
      question
        ? fromDraft(question.draft)
        : {
            type: 'SINGLE_CHOICE',
            stem: '',
            explanation: '',
            difficulty: 3,
            bloom: 'NONE',
            tagsText: '',
            options: [
              { id: crypto.randomUUID(), text: '' },
              { id: crypto.randomUUID(), text: '' },
            ],
            correctIds: [],
            rubric: '',
          },
    [question],
  )

  const form = useForm<EditorValues>({
    resolver: zodResolver(editorSchema),
    defaultValues,
  })
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'options' })
  const type = form.watch('type')
  const correctIds = form.watch('correctIds')

  /** Normalize the answer shape when the question type switches. */
  const onTypeChange = (next: EditorValues['type']) => {
    form.setValue('type', next)
    if (next === 'TRUE_FALSE') {
      form.setValue('options', TF_OPTIONS.map((o) => ({ ...o })))
      form.setValue('correctIds', ['benar'])
    } else if (next === 'SINGLE_CHOICE') {
      form.setValue('correctIds', correctIds.slice(0, 1))
    }
    // MULTIPLE_CHOICE keeps current selections; ESSAY ignores them.
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitError(null)
    const draft = toDraft(values)
    try {
      const result = question
        ? await updateQuestion({ questionId: question.id, draft })
        : await createQuestion({ courseId, draft })
      form.reset(values) // saved shape becomes the new baseline
      onSaved?.(result)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan soal')
    }
  })

  return (
    <Form {...form}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {/* Tipe & klasifikasi */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Tipe & Klasifikasi</CardTitle>
            {question && (
              <span className="text-xs text-muted-foreground">
                Menyimpan = membuat versi baru (riwayat tak berubah)
              </span>
            )}
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipe soal</FormLabel>
                  <Select value={field.value} onValueChange={(v) => onTypeChange(v as EditorValues['type'])}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {EDITOR_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="difficulty"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kesulitan (1–5)</FormLabel>
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {[1, 2, 3, 4, 5].map((d) => (
                        <SelectItem key={d} value={String(d)}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="bloom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Taksonomi Bloom</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {BLOOM_SELECT.map((b) => (
                        <SelectItem key={b} value={b}>
                          {b === 'NONE' ? '— Tidak diisi —' : b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Stem */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Soal</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="stem"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Pertanyaan</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={5}
                      placeholder="Tulis soal di sini… (LaTeX/Markdown: Sprint 3b)"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="explanation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pembahasan (opsional)</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="Ditampilkan saat review (PRD §4.2)" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tagsText"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tag (pisahkan dengan koma)</FormLabel>
                    <FormControl>
                      <Input placeholder="turunan, kalkulus, mudah" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </CardContent>
        </Card>

        {/* Answer key: options (choice types) or rubric (essay) */}
        {type !== 'ESSAY' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base">
                {type === 'TRUE_FALSE' ? 'Jawaban' : 'Opsi Jawaban'}
              </CardTitle>
              {type === 'MULTIPLE_CHOICE' && (
                <span className="text-xs text-muted-foreground">Centang semua jawaban benar</span>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {type === 'TRUE_FALSE' ? (
                <div className="space-y-2">
                  {fields.map((f, i) => (
                    <label key={f.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="tf-correct"
                        aria-label={`Jawaban benar: ${form.watch(`options.${i}.text`)}`}
                        checked={correctIds[0] === f.id}
                        onChange={() => form.setValue('correctIds', [f.id], { shouldValidate: true })}
                        className="size-4 accent-primary"
                      />
                      {form.watch(`options.${i}.text`)}
                    </label>
                  ))}
                </div>
              ) : (
                <>
                  {fields.map((f, i) => (
                    <div key={f.id} className="flex items-start gap-2">
                      {type === 'SINGLE_CHOICE' ? (
                        <input
                          type="radio"
                          name="correct-option"
                          aria-label="Tandai sebagai jawaban benar"
                          checked={correctIds[0] === f.id}
                          onChange={() => form.setValue('correctIds', [f.id], { shouldValidate: true })}
                          className="mt-2 size-4 accent-primary"
                        />
                      ) : (
                        <Checkbox
                          aria-label="Tandai sebagai jawaban benar"
                          checked={correctIds.includes(f.id)}
                          onCheckedChange={(c) =>
                            form.setValue(
                              'correctIds',
                              c === true
                                ? [...correctIds, f.id]
                                : correctIds.filter((id) => id !== f.id),
                              { shouldValidate: true },
                            )
                          }
                          className="mt-2"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <Input
                          placeholder={`Opsi ${String.fromCharCode(65 + i)}`}
                          aria-label={`Opsi ${String.fromCharCode(65 + i)}`}
                          {...form.register(`options.${i}.text`)}
                        />
                        {form.formState.errors.options?.[i]?.text && (
                          <p className="mt-1 text-xs text-destructive" role="alert">
                            {form.formState.errors.options[i]?.text?.message}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label="Hapus opsi"
                        onClick={() => {
                          remove(i)
                          form.setValue('correctIds', correctIds.filter((c) => c !== f.id))
                        }}
                      >
                        ✕
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={fields.length >= 10}
                    onClick={() => append({ id: crypto.randomUUID(), text: '' })}
                  >
                    + Tambah opsi
                  </Button>
                  <p className="text-xs text-destructive" role="alert">
                    {form.formState.errors.options?.message ??
                      form.formState.errors.options?.root?.message ??
                      form.formState.errors.correctIds?.message}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {type === 'ESSAY' && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base">Rubrik / Contoh Jawaban</CardTitle>
            </CardHeader>
            <CardContent>
              <FormField
                control={form.control}
                name="rubric"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Textarea
                        rows={6}
                        placeholder="Kriteria penilaian atau contoh jawaban — dipakai grader (PRD §4.7)"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {submitError && (
            <p className="text-sm text-destructive" role="alert">
              {submitError}
            </p>
          )}
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Batal
            </Button>
          )}
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {question ? 'Simpan sebagai versi baru' : 'Simpan soal'}
          </Button>
        </div>
      </form>
    </Form>
  )
}
