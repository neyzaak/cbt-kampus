'use client'

/**
 * ExamPackageBuilder — PRD §4.2.
 *
 * Left column: package meta + section cards (SectionEditor: per-section
 * timer, shuffle questions/options, pick-N, pinned questions with points).
 * Right column (sticky): the package-level configuration panel (showScore,
 * review, back-nav, fullscreen + exit limit).
 *
 * Randomization and duration live ON SECTIONS — that's where PRD §4.2
 * puts them; the package panel only carries exam-wide behavior.
 *
 * Submit maps the form (incl. display-only labels) to the shared wire
 * contract (lib/package-schemas) — one transaction server-side, so a
 * partial package can never exist.
 */
import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { api } from '@/api/trpc'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DEFAULT_EXAM_SETTINGS } from '@/lib/exam-settings'
import { builderSchema, type BuilderValues } from './builder-schema'
import { QuestionPicker, type PickedQuestion } from './question-picker'
import { SectionEditor } from './section-editor'

type ExamPackageBuilderProps = {
  courseId: string
  onCreated?: (packageId: string) => void
}

export function ExamPackageBuilder({ courseId, onCreated }: ExamPackageBuilderProps) {
  const { mutateAsync: createPackage } = api.package.create.useMutation()
  const [submitError, setSubmitError] = useState<string | null>(null)
  /** Which section the picker is assigning into. */
  const [pickingIndex, setPickingIndex] = useState<number | null>(null)

  const form = useForm<BuilderValues>({
    resolver: zodResolver(builderSchema),
    defaultValues: {
      title: '',
      description: '',
      settings: DEFAULT_EXAM_SETTINGS,
      sections: [
        {
          title: 'Section A',
          durationMin: null,
          shuffleQuestions: false,
          shuffleOptions: false,
          randomPick: null,
          questions: [],
        },
      ],
    },
  })

  const sectionArray = useFieldArray({ control: form.control, name: 'sections' })

  /** Picker → one section. Dedup by version id; order = append index. */
  const assignToSection = (sectionIndex: number, items: PickedQuestion[]) => {
    const current = form.getValues(`sections.${sectionIndex}.questions`) ?? []
    const existing = new Set(current.map((q) => q.questionVersionId))
    const additions = items
      .filter((i) => !existing.has(i.questionVersionId))
      .map((item, k) => ({
        questionVersionId: item.questionVersionId,
        order: current.length + k,
        points: 1,
        label: item.label,
      }))
    form.setValue(`sections.${sectionIndex}.questions`, [...current, ...additions], {
      shouldDirty: true,
    })
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitError(null)
    try {
      const { id } = await createPackage({
        courseId,
        title: values.title,
        description: values.description || undefined,
        settings: values.settings,
        sections: values.sections.map((s, i) => ({
          title: s.title,
          order: i,
          durationMin: s.durationMin ?? null,
          shuffleQuestions: s.shuffleQuestions,
          shuffleOptions: s.shuffleOptions,
          randomPick: s.randomPick ?? null,
          questions: s.questions.map((q, qi) => ({
            questionVersionId: q.questionVersionId,
            order: qi,
            points: q.points,
          })),
        })),
      })
      onCreated?.(id)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan paket')
    }
  })

  const picking = pickingIndex

  return (
    <Form {...form}>
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="grid items-start gap-6 lg:grid-cols-[1fr_320px]"
      >
        <div className="min-w-0 space-y-4">
          {/* Package meta */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base">Informasi Paket</CardTitle>
              <span className="text-xs text-muted-foreground">Disimpan sebagai DRAFT</span>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Judul paket</FormLabel>
                    <FormControl>
                      <Input placeholder="UTS Algoritma — Reguler" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deskripsi (opsional)</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="Petunjuk ujian untuk mahasiswa…" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Sections */}
          {sectionArray.fields.map((f, i) => (
            <SectionEditor
              key={f.id}
              control={form.control}
              index={i}
              canRemove={sectionArray.fields.length > 1}
              onRemove={() => sectionArray.remove(i)}
              onAddQuestions={() => setPickingIndex(i)}
            />
          ))}

          <Button
            type="button"
            variant="outline"
            disabled={sectionArray.fields.length >= 10}
            onClick={() =>
              sectionArray.append({
                title: `Section ${String.fromCharCode(65 + sectionArray.fields.length)}`,
                durationMin: null,
                shuffleQuestions: false,
                shuffleOptions: false,
                randomPick: null,
                questions: [],
              })
            }
          >
            + Tambah section
          </Button>

          <div className="flex items-center justify-end gap-3">
            {submitError && (
              <p className="text-sm text-destructive" role="alert">
                {submitError}
              </p>
            )}
            <Button type="submit" disabled={form.formState.isSubmitting}>
              Simpan paket (DRAFT)
            </Button>
          </div>
        </div>

        {/* ── Configuration panel (package-level, PRD §4.2 config) ─────── */}
        <Card className="sticky top-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Konfigurasi Ujian</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField
              control={form.control}
              name="settings.showScore"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <FormLabel className="text-sm font-normal">
                    Tampilkan nilai setelah submit
                  </FormLabel>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="settings.allowReview"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <FormLabel className="text-sm font-normal">
                    Izinkan melihat kembali jawaban
                  </FormLabel>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="settings.allowBackNav"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <FormLabel className="text-sm font-normal">
                    Izinkan kembali ke soal sebelumnya
                  </FormLabel>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="settings.requireFullscreen"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <FormLabel className="text-sm font-normal">Wajib mode layar penuh</FormLabel>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="settings.fullscreenExitLimit"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Batas keluar layar penuh</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      value={field.value}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                    />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    0 = tak terbatas; N× keluar = ujian dikirim otomatis (PRD §4.5)
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Question bank picker — assigns into the section that opened it */}
        <QuestionPicker
          courseId={courseId}
          open={picking !== null}
          excludeIds={
            picking != null
              ? (form.getValues(`sections.${picking}.questions`) ?? []).map(
                  (q) => q.questionVersionId,
                )
              : []
          }
          onClose={() => setPickingIndex(null)}
          onAssign={(items) => {
            if (picking != null) assignToSection(picking, items)
          }}
        />
      </form>
    </Form>
  )
}
