'use client'

/**
 * InstitusiPanel — mata kuliah + ruangan untuk ADMIN/SUPER_ADMIN.
 * Data manual kecil (matkul & ruang kampus berpindah jarang) — CRUD
 * langsung di sini, tanpa tabel per-universitas ekstra (PRD A3).
 */
import { useState } from 'react'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'

const IN = 'h-9 w-full rounded-lg bg-surface-container px-3 text-body-md text-on-surface outline-none placeholder:text-outline-variant'
const BTN = 'rounded-lg bg-action/10 px-3 py-2 text-label-md text-action shadow-elev-1 transition-colors hover:bg-action/15 disabled:opacity-50'

export function InstitusiPanel() {
  return (
    <div className="grid gap-space-lg xl:grid-cols-2">
      <CoursesCard />
      <RoomsCard />
    </div>
  )
}

/* ── Mata kuliah ─────────────────────────────────────────────────────────── */

function CoursesCard() {
  const courses = api.admin.listCourses.useQuery()
  const create = api.admin.createCourse.useMutation({ onSuccess: () => void courses.refetch() })
  const setLecturer = api.admin.setLecturer.useMutation({ onSuccess: () => void courses.refetch() })
  const setStudent = api.admin.setStudent.useMutation({ onSuccess: () => void courses.refetch() })

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [semester, setSemester] = useState(1)
  const [email, setEmail] = useState('')

  return (
    <section className="flex flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1">
      <h2 className="text-title-md font-semibold text-on-surface">Mata Kuliah ({courses.data?.length ?? '…'})</h2>
      <ul className="mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto">
        {courses.data?.map((c) => (
          <li key={c.id} className="rounded-lg bg-surface-container-low p-2.5">
            <p className="text-label-lg font-semibold text-on-surface">
              {c.code} · S{c.semester} — {c.name}
            </p>
            <p className="text-label-sm text-on-surface-variant">
              {c.lecturers.map((l) => l.email).join(', ') || 'belum ada pengampu'} · {c._count.students} mahasiswa · {c._count.packages} paket
            </p>
            <TambahPengampu
              onSubmit={(eL, hapus) =>
                setLecturer.mutate({ courseId: c.id, email: eL, remove: hapus })
              }
              error={setLecturer.error?.message}
            />
            <TambahPengampu
              peserta
              onSubmit={(eL, hapus) =>
                setStudent.mutate({ courseId: c.id, email: eL, remove: hapus })
              }
              error={setStudent.error?.message}
            />
          </li>
        ))}
        {courses.data && courses.data.length === 0 && (
          <li className="text-body-sm text-on-surface-variant">Belum ada mata kuliah.</li>
        )}
      </ul>
      <form
        className="mt-3 flex flex-wrap items-end gap-2 border-t border-outline-variant/30 pt-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (!code.trim() || !name.trim()) return
          create.mutate(
            { code: code.trim(), name: name.trim(), semester },
            {
              onSuccess: () => {
                setCode('')
                setName('')
              },
            },
          )
        }}
      >
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode (CS-301)" className={cn(IN, 'w-32')} aria-label="Kode mata kuliah" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama mata kuliah" className={cn(IN, 'w-48 flex-1')} aria-label="Nama mata kuliah" />
        <select value={semester} onChange={(e) => setSemester(Number(e.target.value))} className={cn(IN, 'w-16')} aria-label="Semester">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button type="submit" className={BTN}>Tambah</button>
      </form>
      <p className="mt-1 text-label-sm text-error">{create.error?.message}</p>
    </section>
  )
}

function TambahPengampu({
  onSubmit,
  error,
  peserta,
}: {
  onSubmit: (email: string, remove: boolean) => void
  error?: string
  /** Mode peserta: tautkan/lepas mahasiswa dari matkul. */
  peserta?: boolean
}) {
  const [val, setVal] = useState('')
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <input
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={peserta ? 'email mahasiswa' : 'email pengampu'}
        aria-label={peserta ? 'Email mahasiswa' : 'Email pengampu'}
        className="h-7 flex-1 rounded-md bg-surface-container-lowest px-2 text-label-sm text-on-surface outline-none"
      />
      <button type="button" onClick={() => { if (val.trim()) { onSubmit(val.trim(), false); setVal('') } }} className="text-label-sm font-semibold text-action hover:underline">
        Tautkan
      </button>
      <button type="button" onClick={() => { if (val.trim()) { onSubmit(val.trim(), true); setVal('') } }} className="text-label-sm font-semibold text-on-surface-variant hover:underline">
        Lepas
      </button>
      {error && <span className="text-label-sm text-error">{error}</span>}
    </div>
  )
}

/* ── Ruangan ─────────────────────────────────────────────────────────────── */

function RoomsCard() {
  const rooms = api.admin.listRooms.useQuery()
  const create = api.admin.createRoom.useMutation({ onSuccess: () => void rooms.refetch() })
  const remove = api.admin.deleteRoom.useMutation({ onSuccess: () => void rooms.refetch() })

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(40)

  return (
    <section className="flex flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-elev-1">
      <h2 className="text-title-md font-semibold text-on-surface">Ruangan ({rooms.data?.length ?? '…'})</h2>
      <ul className="mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto">
        {rooms.data?.map((r) => (
          <li key={r.id} className="flex items-center justify-between rounded-lg bg-surface-container-low p-2.5">
            <div className="min-w-0">
              <p className="text-label-lg font-semibold text-on-surface">{r.code} — {r.name}</p>
              <p className="text-label-sm text-on-surface-variant">kapasitas {r.capacity} · dipakai {r._count.sessions} sesi</p>
            </div>
            <button
              type="button"
              title="Hapus ruangan"
              onClick={() => remove.mutate({ id: r.id })}
              className="rounded-md p-1.5 text-outline-variant transition-colors hover:bg-error-container hover:text-error"
            >
              <span className="material-symbols-outlined text-[18px]">delete_outline</span>
            </button>
          </li>
        ))}
        {rooms.data && rooms.data.length === 0 && (
          <li className="text-body-sm text-on-surface-variant">Belum ada ruangan.</li>
        )}
      </ul>
      <form
        className="mt-3 flex flex-wrap items-end gap-2 border-t border-outline-variant/30 pt-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (!code.trim() || !name.trim()) return
          create.mutate(
            { code: code.trim(), name: name.trim(), capacity },
            {
              onSuccess: () => {
                setCode('')
                setName('')
              },
            },
          )
        }}
      >
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode (R-101)" className={cn(IN, 'w-32')} aria-label="Kode ruangan" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama ruangan" className={cn(IN, 'w-44 flex-1')} aria-label="Nama ruangan" />
        <input
          type="number"
          min={1}
          value={capacity}
          onChange={(e) => setCapacity(Number(e.target.value))}
          className={cn(IN, 'w-24')}
          aria-label="Kapasitas"
        />
        <button type="submit" className={BTN}>Tambah</button>
      </form>
      <p className="mt-1 text-label-sm text-error">{create.error?.message ?? remove.error?.message}</p>
    </section>
  )
}
