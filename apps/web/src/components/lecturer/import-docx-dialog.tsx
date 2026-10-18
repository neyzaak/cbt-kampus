'use client'

/**
 * Import DOCX — impor massal soal dari file .docx (tanpa AI).
 * Parsing bersifat deterministik berdasarkan konvensi di lib/docx-import.ts.
 * Ekstraksi teks dilakukan di browser (mammoth → text), lalu diparsing menjadi
 * draft yang tervalidasi ulang sebelum dikirim ke server (trust boundary).
 */

import { useRef, useState } from 'react'
import * as mammoth from 'mammoth'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { parseQuestionsFromText, type ParsedQuestion } from '@/lib/docx-import'

type Props = {
  courseId?: string
  /** Dipanggil setelah impor berhasil. */
  onImported?: (count: number) => void
}

type State = 'idle' | 'parsing' | 'parsed'

export function ImportDocxDialog({ courseId, onImported }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<State>('idle')
  const [isImporting, setIsImporting] = useState(false)
  const [fileName, setFileName] = useState('')
  const [items, setItems] = useState<ParsedQuestion[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const importQuestions = api.question.import.useMutation()

  const validCount = items.filter((i, idx) => i.draft && selected.includes(idx)).length
  const totalValid = items.filter((i) => i.draft).length
  const totalInvalid = items.length - totalValid

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setState('parsing')
    setError(null)
    setItems([])
    setSelected([])
    try {
      const arrayBuffer = await file.arrayBuffer()
      const result = await mammoth.extractRawText({ arrayBuffer })
      const text = result.value || ''
      if (text.trim().length === 0) {
        setError('File DOCX tidak mengandung teks yang terbaca (coba simpan ulang sebagai DOCX, bukan PDF).')
        setState('idle')
        return
      }
      const parsed = parseQuestionsFromText(text)
      setItems(parsed)
      const sel = parsed
        .map((p, idx) => (p.draft ? idx : -1))
        .filter((i) => i >= 0)
      setSelected(sel as number[])
      setState('parsed')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file DOCX.')
      setState('idle')
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function toggleAll() {
    if (selected.length === totalValid && totalValid > 0) {
      setSelected([])
      return
    }
    setSelected(items.map((p, idx) => (p.draft ? idx : -1)).filter((i) => i >= 0) as number[])
  }

  function toggleOne(idx: number) {
    setSelected((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (!v) {
          setState('idle')
          setIsImporting(false)
          setItems([])
          setSelected([])
          setError(null)
          setToast(null)
          setFileName('')
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          title="Impor soal dari file .docx"
          className="flex items-center gap-space-xs rounded-lg bg-surface-container-low px-space-md py-2 text-label-lg text-on-surface transition-all hover:bg-surface-container"
        >
          <span className="material-symbols-outlined text-[18px]">upload_file</span>
          <span className="hidden sm:inline">Impor DOCX</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] w-full max-w-4xl overflow-hidden p-0 sm:rounded-2xl">
        <DialogHeader className="border-b border-outline-variant/10 bg-surface-container-lowest px-space-lg py-space-md">
          <DialogTitle className="text-title-lg">Impor Soal Massal (.docx)</DialogTitle>
          <DialogDescription className="text-body-sm text-on-surface-variant">
            Parsing deterministik (tanpa AI). Server tetap memvalidasi ulang semua draft sebelum disimpan.
          </DialogDescription>
        </DialogHeader>

        <div className="flex max-h-[70vh] flex-col gap-space-lg overflow-auto px-space-lg py-space-lg">
          {state === 'idle' && (
            <div className="flex flex-col items-center justify-center gap-space-md rounded-xl border-2 border-dashed border-outline-variant/20 bg-surface-container p-space-xl text-center shadow-elev-1">
              <span className="material-symbols-outlined text-[40px] text-action">cloud_upload</span>
              <div className="flex flex-col gap-1">
                <p className="text-title-md text-on-surface">Seret &amp; jatuhkan file .docx di sini</p>
                <p className="text-body-sm text-on-surface-variant">
                  atau klik untuk memilih file
                </p>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex items-center gap-2 rounded-lg bg-primary-container px-space-lg py-2.5 text-label-lg text-white shadow-elev-2 transition-all hover:bg-action"
              >
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                Pilih File DOCX
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleFile}
                hidden
              />
              <a
                href="/template-impor-soal.docx"
                download
                className="flex items-center gap-space-xs rounded-lg bg-surface-container-lowest px-space-md py-2 text-label-lg text-action shadow-elev-1 transition-all hover:bg-surface-container-high"
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                Unduh Template Soal (.docx)
              </a>
              <div className="flex flex-col gap-0.5 text-label-sm text-on-surface-variant">
                <p>Format: <code className="rounded bg-surface-container-lowest px-1 py-0.5">1. Pertanyaan...</code>, <code className="rounded bg-surface-container-lowest px-1 py-0.5">a. Opsi A</code>, <code className="rounded bg-surface-container-lowest px-1 py-0.5">*b. Kunci</code>, <code className="rounded bg-surface-container-lowest px-1 py-0.5">Jawaban: b</code></p>
                <p>Opsional: <code className="rounded bg-surface-container-lowest px-1 py-0.5">Kesulitan: 3</code>, <code className="rounded bg-surface-container-lowest px-1 py-0.5">Tag: a,b</code>, <code className="rounded bg-surface-container-lowest px-1 py-0.5">Bloom: apply</code>. Essay: tanpa opsi + <code className="rounded bg-surface-container-lowest px-1 py-0.5">Jawaban: &lt;rubrik&gt;</code></p>
              </div>
              {error && (
                <div className="w-full max-w-2xl rounded-lg bg-error-container px-space-md py-space-sm text-left text-on-error-container shadow-elev-1">
                  {error}
                </div>
              )}
            </div>
          )}

          {state === 'parsing' && (
            <div className="flex flex-col items-center justify-center gap-space-md rounded-xl bg-surface-container p-space-xl text-center shadow-elev-1">
              <span className="material-symbols-outlined animate-spin text-[40px] text-action">progress_activity</span>
              <p className="text-title-md text-on-surface">Membaca &amp; mem-parsing {fileName}...</p>
              <p className="text-body-sm text-on-surface-variant">
                Ekstraksi teks via mammoth (browser), parsing deterministik.
              </p>
            </div>
          )}

          {state === 'parsed' && (
            <div className="flex flex-col gap-space-md">
              <div className="flex flex-wrap items-center justify-between gap-space-sm rounded-lg bg-surface-container px-space-md py-space-sm shadow-elev-1">
                <div className="flex flex-wrap items-center gap-space-sm text-label-md text-on-surface-variant">
                  <span className="font-medium text-on-surface">{items.length} soal terdeteksi</span>
                  <span>•</span>
                  <span className="text-pine">{totalValid} valid</span>
                  {totalInvalid > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-error">{totalInvalid} tidak valid (akan dilewati)</span>
                    </>
                  )}
                  <span>•</span>
                  <span>{validCount} dipilih untuk diimpor</span>
                </div>
                <div className="flex items-center gap-space-sm">
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="rounded-md bg-surface-container-lowest px-2.5 py-1 text-label-sm text-on-surface shadow-elev-1 transition-all hover:bg-surface-container-high"
                  >
                    {selected.length === totalValid && totalValid > 0 ? 'Batal Pilih Semua' : 'Pilih Semua Valid'}
                  </button>
                </div>
              </div>

              <div className="max-h-[55vh] overflow-auto">
                <table className="w-full text-left text-body-sm">
                  <thead className="sticky top-0 z-10 border-b border-outline-variant/10 bg-surface-container-lowest">
                    <tr>
                      <th className="w-10 px-3 py-2">#</th>
                      <th className="w-16 px-2 py-2">Impor</th>
                      <th className="px-3 py-2">Teks Soal</th>
                      <th className="w-28 px-3 py-2">Tipe</th>
                      <th className="w-24 px-3 py-2">Kunci</th>
                      <th className="w-28 px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p, idx) => {
                      const hasDraft = !!p.draft
                      const isSel = selected.includes(idx)
                      const d = p.draft
                      const keys =
                        d && d.type !== 'ESSAY' && d.type !== 'MATCHING'
                          ? d.answerKey.optionIds
                          : []
                      const keyText =
                        d?.type === 'ESSAY'
                          ? 'Rubrik'
                          : keys.length > 1
                            ? `${keys.length} opsi`
                            : keys[0] ?? '-'
                      const typeText = d?.type ?? '-'
                      return (
                        <tr
                          key={idx}
                          className={cn(
                            'border-b border-outline-variant/5',
                            hasDraft ? 'bg-surface-container-lowest/40' : 'bg-error-container/40',
                            isSel && hasDraft && 'bg-primary-fixed/20',
                          )}
                        >
                          <td className="px-3 py-2 align-top text-label-sm text-on-surface-variant">{idx + 1}</td>
                          <td className="px-2 py-2 align-top">
                            {hasDraft ? (
                              <input
                                type="checkbox"
                                checked={isSel}
                                onChange={() => toggleOne(idx)}
                                className="h-4 w-4 accent-primary-container"
                              />
                            ) : (
                              <span className="text-label-sm text-outline-variant">—</span>
                            )}
                          </td>
                          <td className="max-w-xl truncate px-3 py-2 align-top text-on-surface" title={p.stemPreview}>
                            {p.stemPreview || '(kosong)'}
                          </td>
                          <td className="px-3 py-2 align-top text-label-sm uppercase tracking-wide text-on-surface-variant">
                            {typeText}
                          </td>
                          <td className="px-3 py-2 align-top text-label-sm text-on-surface-variant">{keyText}</td>
                          <td className="px-3 py-2 align-top">
                            {hasDraft ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-pine/15 px-2 py-0.5 text-label-sm text-pine">
                                <span className="h-1.5 w-1.5 rounded-full bg-pine" />
                                Valid
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-error/15 px-2 py-0.5 text-label-sm text-error">
                                <span className="h-1.5 w-1.5 rounded-full bg-error" />
                                Tidak valid
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {totalInvalid > 0 && (
                <div className="rounded-lg bg-surface-container px-space-md py-space-sm text-body-sm text-on-surface-variant shadow-elev-1">
                  Baris soal yang tidak valid ditandai error — perbaiki formatnya di DOCX (lihat contoh format di area unggah) lalu impor ulang.
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-space-sm border-t border-outline-variant/10 bg-surface-container-lowest px-space-lg py-space-md">
          <div className="flex items-center gap-space-sm text-label-md text-on-surface-variant">
            {toast && (
              <span className="inline-flex items-center gap-1 rounded-full bg-pine/15 px-2.5 py-0.5 text-pine">
                <span className="material-symbols-outlined text-[15px]">check_circle</span>
                {toast}
              </span>
            )}
            {!toast && state === 'parsed' && (
              <span>{validCount} soal siap diimpor ke bank soal</span>
            )}
          </div>
          <div className="flex items-center gap-space-sm">
            {(state === 'idle' || state === 'parsing') && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-surface-container-low px-space-lg py-2 text-label-lg text-on-surface shadow-elev-1 transition-all hover:bg-surface-container"
              >
                Tutup
              </button>
            )}
            {state === 'parsed' && (
              <>
                <button
                  type="button"
                  onClick={() => setState('idle')}
                  className="rounded-lg bg-surface-container-low px-space-lg py-2 text-label-lg text-on-surface shadow-elev-1 transition-all hover:bg-surface-container"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={validCount === 0 || !courseId || isImporting}
                  onClick={async () => {
                    if (!courseId || validCount === 0 || isImporting) return
                    setIsImporting(true)
                    setError(null)
                    try {
                      const drafts = items
                        .filter((p, idx) => p.draft && selected.includes(idx))
                        .map((p) => p.draft!)
                      const res = await importQuestions.mutateAsync({ courseId, drafts })
                      setToast(`${res.created} soal berhasil diimpor.`)
                      onImported?.(res.created)
                      setTimeout(() => setOpen(false), 900)
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Gagal mengimpor soal.')
                      setIsImporting(false)
                    }
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg bg-primary-container px-space-lg py-2.5 text-label-lg text-white shadow-elev-3 transition-all hover:bg-action',
                    (validCount === 0 || !courseId || isImporting) && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <span className={cn('material-symbols-outlined text-[18px]', isImporting && 'animate-spin')}>
                    {isImporting ? 'progress_activity' : 'download_done'}
                  </span>
                  {isImporting ? 'Mengimpor...' : `Impor ${validCount} Soal`}
                </button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
