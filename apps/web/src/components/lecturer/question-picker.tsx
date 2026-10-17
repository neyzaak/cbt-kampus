'use client'

/**
 * QuestionPicker — dialog over question.list (search + shadcn Table) that
 * hands the builder pinned version ids. PRD §4.2: sections pin EXACT
 * versions, so this returns `versionId` (the current version) — never the
 * question id.
 */
import { useEffect, useState } from 'react'
import { api } from '@/api/trpc'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export type PickedQuestion = { questionVersionId: string; label: string }

type QuestionPickerProps = {
  courseId: string
  open: boolean
  /** Version ids already pinned in the target section — shown disabled. */
  excludeIds: string[]
  onClose: () => void
  onAssign: (items: PickedQuestion[]) => void
}

const TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: 'PG',
  MULTIPLE_CHOICE: 'PG Kompleks',
  TRUE_FALSE: 'B/S',
  ESSAY: 'Essay',
  MATCHING: 'Matching',
  ORDERING: 'Ordering',
  FILL_BLANK: 'Isian',
}

export function QuestionPicker({ courseId, open, excludeIds, onClose, onAssign }: QuestionPickerProps) {
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  /** versionId → stem label (kept for the assign payload). */
  const [selected, setSelected] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  // Fresh selection every time the dialog opens.
  useEffect(() => {
    if (!open) setSelected(new Map())
  }, [open])

  const { data, isLoading } = api.question.list.useQuery(
    { courseId, search: debounced || undefined, page: 1, pageSize: 50 },
    { enabled: open, placeholderData: (prev) => prev },
  )

  const assign = () => {
    onAssign([...selected].map(([questionVersionId, label]) => ({ questionVersionId, label })))
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Pilih soal dari bank</DialogTitle>
        </DialogHeader>

        <Input
          placeholder="Cari soal… (filter tipe/kesulitan/tag: Sprint 4 polish)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="max-h-[60vh] overflow-y-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Soal</TableHead>
                <TableHead className="w-32">Tipe</TableHead>
                <TableHead className="w-20 text-center">Kesulitan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }, (_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={4}>
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && data?.items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                    Tidak ada soal — buat dulu lewat bank soal.
                  </TableCell>
                </TableRow>
              )}
              {data?.items.map((q) => {
                const label = q.stem.slice(0, 100)
                const excluded = excludeIds.includes(q.versionId)
                return (
                  <TableRow key={q.versionId}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Pilih soal: ${label}`}
                        disabled={excluded}
                        checked={selected.has(q.versionId)}
                        onCheckedChange={(c) =>
                          setSelected((prev) => {
                            const next = new Map(prev)
                            if (c === true) next.set(q.versionId, label)
                            else next.delete(q.versionId)
                            return next
                          })
                        }
                      />
                    </TableCell>
                    <TableCell className="max-w-md truncate" title={q.stem}>
                      {label}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{TYPE_LABELS[q.type] ?? q.type}</Badge>
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{q.difficulty}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="sm:justify-between">
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {selected.size} soal dipilih
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Batal
            </Button>
            <Button onClick={assign} disabled={selected.size === 0}>
              Tambahkan ke section
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
