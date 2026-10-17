'use client'

/**
 * QuestionImportDialog — impor soal massal dari .docx (PRD §4.1).
 *
 * Alur: pilih file → mammoth (di-browser, lazy-loaded) mengekstrak teks →
 * parser lib/docx-import → TABEL PRATINJAU dengan validasi per soal →
 * pilih soal yang mau diimpor → question.import (transaksi satu-atau-semua).
 * File tidak pernah diunggah — parsing 100% di browser.
 */
import { useState } from 'react'
import { api } from '@/api/trpc'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { parseQuestionsFromText, type ParsedQuestion } from '@/lib/docx-import'
import type { QuestionDraft } from '@/lib/question-schemas'

const TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: 'PG',
  MULTIPLE_CHOICE: 'PG Kompleks',
  TRUE_FALSE: 'B/S',
  ESSAY: 'Essay',
}

const FORMAT_EXAMPLE = `1. Ibu kota Indonesia adalah?
   a. Bandung
   b. Jakarta
   Jawaban: b
   Kesulitan: 1
   Tag: geografi, dasar

2. Pilih semua bilangan prima!
   a. 2
   b. 4
   c. 5
   Jawaban: a, c

3. Pernyataan berikut benar.
   Jawaban: Benar

4. Jelaskan hukum Kirchhoff!
   Jawaban: Rubrik: menyebutkan KVL dan KCL beserta contoh.`

type QuestionImportDialogProps = {
  courseId: string
  onImported?: (count: number) => void
}

export function QuestionImportDialog({ courseId, onImported }: QuestionImportDialogProps) {
  const utils = api.useUtils()
  const { mutateAsync: importQuestions, isPending } = api.question.import.useMutation()

  const [open, setOpen] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [items, setItems] = useState<ParsedQuestion[] | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const readyCount = items?.filter((i) => i.draft).length ?? 0
  const problemCount = items ? items.length - readyCount : 0

  const onFile = async (file: File) => {
    setError(null)
    setDone(null)
    setParsing(true)
    setFileName(file.name)
    try {
      const arrayBuffer = await file.arrayBuffer()
      const mammoth = await import('mammoth') // lazy: hanya dimuat saat dipakai
      const { value: text } = await mammoth.extractRawText({ arrayBuffer })
      const parsed = parseQuestionsFromText(text)
      setItems(parsed)
      setSelected(new Set(parsed.map((p, i) => (p.draft ? i : -1)).filter((i) => i >= 0)))
      if (parsed.length === 0) {
        setError('Tidak ada soal terdeteksi. Pastikan penomoran diketik manual (1. 2. 3.), bukan auto-numbering Word.')
      }
    } catch (e) {
      setError('Gagal membaca file: ' + (e instanceof Error ? e.message : 'format tidak dikenali'))
    } finally {
      setParsing(false)
    }
  }

  const toggle = (i: number, checked: boolean) => {
    // Hanya soal valid bisa dipilih.
    if (checked && !items?.[i].draft) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(i)
      else next.delete(i)
      return next
    })
  }

  const doImport = async () => {
    if (!items) return
    const drafts = [...selected]
      .sort((a, b) => a - b)
      .map((i) => items[i].draft)
      .filter((d): d is QuestionDraft => d !== null)
    if (drafts.length === 0) return
    setError(null)
    try {
      const res = await importQuestions({ courseId, drafts })
      setDone(`${res.created} soal berhasil diimpor ke bank soal.`)
      await utils.question.list.invalidate()
      onImported?.(res.created)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impor gagal')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">+ Impor dari DOCX</Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Impor Soal dari DOCX</DialogTitle>
          <p className="text-xs text-muted-foreground">
            Parsing di browser — file tidak diunggah ke mana pun. Penomoran
            harus manual (bukan auto-numbering Word).
          </p>
        </DialogHeader>

        {/* Pemilihan file + contoh format */}
        {!items && (
          <>
            <pre className="max-h-56 overflow-auto rounded-lg border bg-muted/40 p-3 text-[11px] leading-relaxed">
              {FORMAT_EXAMPLE}
            </pre>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-8 text-center text-sm hover:bg-accent/40">
              <span className="text-2xl" aria-hidden="true">📄</span>
              {parsing ? <span className="text-muted-foreground">Membaca file…</span> : <span>Pilih file .docx</span>}
              <input
                type="file"
                accept=".docx"
                className="sr-only"
                aria-label="Pilih file DOCX"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void onFile(f)
                  e.target.value = '' // boleh memilih file yang sama lagi
                }}
              />
            </label>
          </>
        )}

        {/* Pratinjau hasil parsing */}
        {items && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {fileName} — {items.length} soal terdeteksi ·{' '}
                <span className="font-medium text-foreground">{readyCount} siap</span>
                {problemCount > 0 && (
                  <>
                    {' '}· <span className="font-medium text-destructive">{problemCount} bermasalah</span>
                  </>
                )}
              </span>
              <label className="cursor-pointer underline">
                Ganti file
                <input
                  type="file"
                  accept=".docx"
                  className="sr-only"
                  aria-label="Ganti file DOCX"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) {
                      setItems(null)
                      void onFile(f)
                    }
                    e.target.value = ''
                  }}
                />
              </label>
            </div>

            <div className="max-h-[45vh] overflow-y-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead className="w-6">#</TableHead>
                    <TableHead className="w-24">Tipe</TableHead>
                    <TableHead>Soal</TableHead>
                    <TableHead className="w-2/5">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((p, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <Checkbox
                          aria-label={`Pilih soal ${i + 1}`}
                          checked={selected.has(i)}
                          disabled={!p.draft}
                          onCheckedChange={(c) => toggle(i, c === true)}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                      <TableCell>
                        {p.draft && <Badge variant="outline">{TYPE_LABELS[p.draft.type]}</Badge>}
                      </TableCell>
                      <TableCell className="max-w-xs truncate" title={p.stemPreview}>
                        {p.stemPreview}
                      </TableCell>
                      <TableCell className="text-xs">
                        {p.draft ? (
                          <span className="text-foreground">✓ siap diimpor</span>
                        ) : (
                          <span className="text-destructive" title={p.error ?? ''}>
                            ✗ {p.error}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {(error || done) && (
          <p className={`text-sm ${done ? 'text-foreground' : 'text-destructive'}`} role="alert">
            {done ?? error}
          </p>
        )}

        <DialogFooter className="sm:justify-between">
          <span className="text-xs text-muted-foreground">{selected.size} soal dipilih</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {done ? 'Selesai' : 'Batal'}
            </Button>
            {!done && (
              <Button onClick={() => void doImport()} disabled={isPending || selected.size === 0}>
                {isPending ? 'Mengimpor…' : `Impor ${selected.size} soal`}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
