'use client'

/**
 * BankWorkspace — halaman /admin yang utuh: panel daftar soal (bank) di
 * kiri + editor di kanan. Klik soal = mode edit (prafill versi saat ini,
 * simpan = versi baru yang immutable). Soal Baru mengosongkan editor.
 */
import { useState } from 'react'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'
import { QuestionForm } from './question-form'

const TYPE_SHORT: Record<string, string> = {
  SINGLE_CHOICE: 'PG',
  MULTIPLE_CHOICE: 'PG+',
  TRUE_FALSE: 'B/S',
  ESSAY: 'Esai',
  MATCHING: 'Jodoh',
  ORDERING: 'Urut',
  FILL_BLANK: 'Isian',
}

export function BankWorkspace({
  courseId,
  courseName,
}: {
  courseId: string
  courseName: string
}) {
  const [editingId, setEditingId] = useState<string | null>(null)

  return (
    <div className="grid items-start gap-space-md xl:grid-cols-[340px_minmax(0,1fr)]">
      <BankList courseId={courseId} activeId={editingId} onSelect={setEditingId} />
      <div className="min-w-0">
        {/* key remount = setName state bersih saat ganti target edit → baru */}
        <QuestionForm
          key={editingId ?? 'new'}
          courseId={courseId}
          questionId={editingId ?? undefined}
          courseName={courseName}
        />
      </div>
    </div>
  )
}


function BankList({
  courseId,
  activeId,
  onSelect,
}: {
  courseId: string
  activeId: string | null
  onSelect: (id: string | null) => void
}) {
  const [search, setSearch] = useState('')
  const utils = api.useUtils()
  const deleteQ = api.question.delete.useMutation({
    onSuccess: () => {
      if (activeId) onSelect(null) // editor menunjuk soal yang terhapus
      void utils.question.list.invalidate()
    },
  })
  const list = api.question.list.useQuery({
    courseId,
    search: search.trim() || undefined,
    pageSize: 50,
  })

  return (
    <aside className="flex max-h-[calc(100dvh-8rem)] flex-col rounded-xl bg-surface-container-lowest shadow-elev-1">
      <div className="flex items-center justify-between border-b border-outline-variant/30 p-space-md">
        <div className="flex min-w-0 items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-action">folder_open</span>
          <div className="min-w-0">
            <p className="text-title-md font-semibold text-on-surface">Bank Soal</p>
            <p className="text-label-sm text-on-surface-variant">
              {list.isPending ? 'Memuat…' : `${list.data?.total ?? 0} soal`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-label-md shadow-elev-1 transition-all',
            activeId === null
              ? 'bg-primary-container text-white'
              : 'bg-action/10 text-action hover:bg-action/15',
          )}
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          Baru
        </button>
      </div>
      <div className="p-space-sm">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari soal (kata kunci)…"
          aria-label="Cari soal di bank"
          className="h-9 w-full rounded-lg bg-surface-container px-3 text-body-sm text-on-surface outline-none placeholder:text-outline-variant"
        />
      </div>
      <ul className="flex-1 overflow-y-auto px-space-sm pb-space-md">
        {list.isError && (
          <li className="p-2 text-body-sm text-error">{list.error.message}</li>
        )}
        {!list.isPending && list.data && list.data.items.length === 0 && (
          <li className="px-2 py-6 text-center text-body-sm text-on-surface-variant">
            {search.trim()
              ? 'Tidak ada soal yang cocok.'
              : 'Bank masih kosong — buat soal pertama di editor.'}
          </li>
        )}
        {list.data?.items.map((q) => (
          <li key={q.id} className="relative mb-1">
            <button
              type="button"
              onClick={() => onSelect(q.id)}
              aria-pressed={activeId === q.id}
              className={cn(
                'block w-full rounded-lg p-2.5 text-left transition-colors',
                activeId === q.id
                  ? 'bg-primary-container/15 ring-1 ring-primary-container'
                  : 'hover:bg-surface-container',
              )}
            >
              <span className="flex items-center gap-2">
                <span className="shrink-0 rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-[10px] font-semibold text-on-surface-variant">
                  {TYPE_SHORT[q.type] ?? q.type}
                </span>
                <span className="text-label-sm text-on-surface-variant">v{q.version}</span>
              </span>
              <span className="mt-1 line-clamp-2 block text-body-sm text-on-surface">
                {q.stem}
              </span>
            </button>
            <button
              type="button"
              title="Hapus soal dari bank"
              disabled={deleteQ.isPending}
              onClick={() => {
                if (!window.confirm('Hapus soal ini permanen dari bank? (soal yang masih dipin paket ditolak otomatis)')) return
                deleteQ.mutate({ questionId: q.id })
              }}
              className="absolute right-1.5 top-1.5 rounded-md p-1 text-outline-variant transition-colors hover:bg-error-container hover:text-error disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">delete_outline</span>
            </button>
            {deleteQ.isError && (
              <p className="px-2.5 pb-1 text-label-sm text-error">{deleteQ.error.message}</p>
            )}
          </li>
        ))}
      </ul>
    </aside>
  )
}
