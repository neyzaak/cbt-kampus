'use client'

/**
 * SectionEditor — one section of the ExamPackageBuilder (PRD §4.2):
 * per-section timer, randomization toggles (shuffle questions/options,
 * pick-N), and the pinned question list with points.
 *
 * Assignment is a simple list + picker dialog — reorder = remove/re-add.
 * ponytail: drag-and-drop is 2 days of library plumbing for a job the
 * remove/re-add flow already does; add dnd only if lecturers complain.
 */
import type { ChangeEvent } from 'react'
import { useFieldArray, type Control } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { BuilderValues } from './builder-schema'

type SectionEditorProps = {
  control: Control<BuilderValues>
  index: number
  onAddQuestions: () => void
  onRemove: () => void
  canRemove: boolean
}

/** number input ⇄ nullable number ('' → null). */
function nullableNumberProps(field: {
  value: number | null | undefined
  onChange: (v: number | null) => void
}) {
  return {
    type: 'number' as const,
    min: 1,
    value: field.value ?? '',
    onChange: (e: ChangeEvent<HTMLInputElement>) =>
      field.onChange(e.target.value === '' ? null : Number(e.target.value)),
  }
}

export function SectionEditor({
  control,
  index,
  onAddQuestions,
  onRemove,
  canRemove,
}: SectionEditorProps) {
  const { fields, remove } = useFieldArray({
    control,
    name: `sections.${index}.questions`,
  })

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base">
          Section {String.fromCharCode(65 + index)}
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {fields.length} soal
          </span>
        </CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label="Hapus section"
        >
          Hapus section
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            control={control}
            name={`sections.${index}.title`}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Judul section</FormLabel>
                <FormControl>
                  <Input placeholder="Pilihan Ganda" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name={`sections.${index}.durationMin`}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Durasi (menit)</FormLabel>
                <FormControl>
                  <Input placeholder="kosong = timer global" {...nullableNumberProps(field)} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name={`sections.${index}.randomPick`}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Ambil N soal</FormLabel>
                <FormControl>
                  <Input placeholder="kosong = semua" {...nullableNumberProps(field)} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Randomization (PRD §4.2) — frozen per attempt at join time */}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            control={control}
            name={`sections.${index}.shuffleQuestions`}
            render={({ field }) => (
              <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                <div className="space-y-0">
                  <FormLabel className="text-sm">Acak urutan soal</FormLabel>
                  <p className="text-xs text-muted-foreground">Dihitung sekali saat peserta masuk</p>
                </div>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name={`sections.${index}.shuffleOptions`}
            render={({ field }) => (
              <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                <div className="space-y-0">
                  <FormLabel className="text-sm">Acak urutan opsi</FormLabel>
                  <p className="text-xs text-muted-foreground">Hanya soal pilihan ganda</p>
                </div>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        {/* Pinned questions (PRD §4.1 version lock) */}
        {fields.length === 0 ? (
          <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
            Belum ada soal di section ini.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {fields.map((f, i) => (
              <li key={f.id} className="flex items-center gap-2 rounded-md border p-2">
                <span className="w-5 text-center text-xs text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm" title={f.label}>
                  {f.label || f.questionVersionId}
                </span>
                <FormField
                  control={control}
                  name={`sections.${index}.questions.${i}.points`}
                  render={({ field: pointsField }) => (
                    <FormItem className="flex items-center gap-1">
                      <FormLabel className="text-xs text-muted-foreground">Poin</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          className="h-8 w-16"
                          value={pointsField.value}
                          onChange={(e) => pointsField.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(i)}
                  aria-label="Keluarkan soal dari section"
                >
                  ✕
                </Button>
              </li>
            ))}
          </ul>
        )}

        <Button type="button" variant="outline" size="sm" onClick={onAddQuestions}>
          + Pilih soal dari bank
        </Button>
      </CardContent>
    </Card>
  )
}
