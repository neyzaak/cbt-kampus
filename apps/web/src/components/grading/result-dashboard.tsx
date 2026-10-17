'use client'

/**
 * ResultDashboard — PRD §4.7: final scores for one session.
 * shadcn Table + TanStack Table (sorting), search filter, and "Export to
 * CSV".
 *
 * ponytail: the CSV is generated client-side from the same rows the table
 * renders — zero server work, WYSIWYG with what the lecturer sees. The
 * SIAKAD-format export (server-side, PRD §4.8 webhook/batch) is a
 * different deliverable and ships with that integration.
 */
import { useMemo, useState } from 'react'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { api } from '@/api/trpc'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ResultsRow } from './types'

type ResultDashboardProps = {
  sessionId: string
}

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Sedang ujian',
  PAUSED: 'Dijeda',
  SUBMITTED: 'Sudah submit',
  GRADED: 'Dinilai',
  DISQUALIFIED: 'Diskualifikasi',
}

/** RFC-4180-lite: quote cells containing separators/quotes/newlines. */
function csvCell(v: string | number | null | undefined): string {
  const s = String(v ?? '')
  return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

function exportCsv(rows: ResultsRow[], sessionId: string) {
  const header = ['nim', 'nama', 'status', 'nilai', 'essay_graded', 'essay_total', 'submitted_at']
  const body = rows.map((r) =>
    [
      r.nim ?? '',
      r.name,
      STATUS_LABELS[r.status] ?? r.status,
      r.score?.toFixed(2) ?? '',
      r.essayGraded,
      r.essayTotal,
      r.submittedAt ?? '',
    ]
      .map(csvCell)
      .join(','),
  )
  const blob = new Blob([[header.join(','), ...body].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `hasil-${sessionId}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

const col = createColumnHelper<ResultsRow>()

const columns = [
  col.accessor('nim', { header: 'NIM' }),
  col.accessor('name', { header: 'Nama' }),
  col.accessor('status', {
    header: 'Status',
    cell: (info) => (
      <Badge variant="outline">{STATUS_LABELS[info.getValue()] ?? info.getValue()}</Badge>
    ),
  }),
  col.accessor('score', {
    header: 'Nilai',
    cell: (info) =>
      info.getValue() != null ? (
        <span className="font-medium tabular-nums">{info.getValue()!.toFixed(2)}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  }),
  col.accessor((r) => `${r.essayGraded}/${r.essayTotal}`, {
    id: 'essay',
    header: 'Essay',
    cell: (info) => (
      <span className="text-xs text-muted-foreground tabular-nums">{info.getValue()}</span>
    ),
  }),
  col.accessor('submittedAt', {
    header: 'Waktu Submit',
    cell: (info) =>
      info.getValue() ? (
        <span className="text-xs">{new Date(info.getValue()!).toLocaleString('id-ID')}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  }),
]

export function ResultDashboard({ sessionId }: ResultDashboardProps) {
  const { data: rows, isLoading } = api.grading.getResults.useQuery({ sessionId })

  const [filter, setFilter] = useState('')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'score', desc: true }])

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const list = rows ?? []
    return q
      ? list.filter(
          (r) =>
            r.name.toLowerCase().includes(q) || (r.nim ?? '').toLowerCase().includes(q),
        )
      : list
  }, [rows, filter])

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  const average = useMemo(() => {
    const graded = filtered.filter((r) => r.score != null)
    if (graded.length === 0) return null
    return graded.reduce((sum, r) => sum + (r.score ?? 0), 0) / graded.length
  }, [filtered])

  const pendingEssays = useMemo(
    () => filtered.reduce((sum, r) => sum + (r.essayTotal - r.essayGraded), 0),
    [filtered],
  )

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <Input
            placeholder="Cari nama / NIM…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Cari peserta"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>
            {filtered.length} peserta
            {average != null && <> · rata-rata <span className="font-medium text-foreground">{average.toFixed(2)}</span></>}
            {pendingEssays > 0 && <> · <span className="font-medium text-amber-700 dark:text-amber-400">{pendingEssays} essay menunggu</span></>}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportCsv(filtered, sessionId)}
            disabled={filtered.length === 0}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {(rows ?? []).length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Belum ada peserta pada sesi ini.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((h) => (
                    <TableHead
                      key={h.id}
                      className="cursor-pointer select-none"
                      onClick={h.column.getToggleSortingHandler()}
                      aria-sort={
                        h.column.getIsSorted() === 'asc'
                          ? 'ascending'
                          : h.column.getIsSorted() === 'desc'
                            ? 'descending'
                            : 'none'
                      }
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getIsSorted() === 'asc' && ' ↑'}
                      {h.column.getIsSorted() === 'desc' && ' ↓'}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-8 text-center text-sm text-muted-foreground">
                    Tidak ada peserta yang cocok.
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
