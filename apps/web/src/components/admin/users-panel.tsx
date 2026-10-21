'use client'

/**
 * UsersPanel — manajemen pengguna ADMIN/SUPER_ADMIN (PRD A3): cari akun,
 * buat baru, ubah peran/status, reset password. Deactivate (never delete).
 * Tautan dosen/mahasiswa ke matkul tinggal di halaman Institusi per-kursus.
 */
import { useState } from 'react'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'

const IN =
  'h-9 w-full rounded-lg bg-surface-container px-3 text-body-md text-on-surface outline-none placeholder:text-outline-variant'
const BTN =
  'rounded-lg bg-action/10 px-3 py-2 text-label-md text-action shadow-elev-1 transition-colors hover:bg-action/15 disabled:opacity-50'

const ROLES = ['STUDENT', 'LECTURER', 'PROCTOR', 'ADMIN', 'SUPER_ADMIN'] as const

export function UsersPanel() {
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('')
  const list = api.admin.listUsers.useQuery({
    q: q.trim() || undefined,
    role: roleFilter === '' ? undefined : (roleFilter as (typeof ROLES)[number]),
  })

  return (
    <div className="flex flex-col gap-space-md">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => e.preventDefault()}
        role="search"
      >
        <div className="w-full sm:w-72">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, email, atau NIM/NIP…"
            aria-label="Cari pengguna"
            className={IN}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter peran"
          className={cn(IN, 'sm:w-40')}
        >
          <option value="">Semua peran</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <p className="text-label-sm text-on-surface-variant">
          {list.data ? `${list.data.length} akun (maks 50)` : '…'}
        </p>
      </form>

      {list.isError && <p className="text-body-sm text-error">{list.error.message}</p>}

      <ul className="flex flex-col gap-1.5">
        {list.data?.map((u) => (
          <li
            key={u.id}
            className={cn(
              'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-surface-container-lowest p-3 shadow-elev-1',
              !u.isActive && 'opacity-60',
            )}
          >
            <div className="min-w-0">
              <p className="text-label-lg font-semibold text-on-surface">
                {u.name}{' '}
                {!u.isActive && (
                  <span className="rounded bg-error-container px-1.5 py-0.5 text-label-sm font-semibold text-error">
                    Nonaktif
                  </span>
                )}
              </p>
              <p className="text-label-sm text-on-surface-variant">
                {u.email} · {u.nim ?? 'tanpa NIM/NIP'} · {u.role} · ajar {u._count.taughtCourses} matkul · ikut{' '}
                {u._count.enrolledCourses} matkul · {u._count.attempts} ujian
              </p>
            </div>
            <UserActions id={u.id} role={u.role} isActive={u.isActive} totpEnabled={u.totpEnabledAt != null} />
          </li>
        ))}
        {list.data && list.data.length === 0 && (
          <li className="rounded-xl bg-surface-container-lowest p-space-lg text-center text-body-sm text-on-surface-variant shadow-elev-1">
            Tidak ada akun yang cocok.
          </li>
        )}
      </ul>

      <CreateUserCard />
    </div>
  )
}

function UserActions({
  id,
  role,
  isActive,
  totpEnabled,
}: {
  id: string
  role: string
  isActive: boolean
  totpEnabled: boolean
}) {
  const utils = api.useUtils()
  const refresh = () => void utils.admin.listUsers.invalidate()
  const update = api.admin.updateUser.useMutation({ onSuccess: refresh })
  const resetPassword = api.admin.resetPassword.useMutation({
    onSuccess: () => window.alert('Sandi baru tersimpan.'),
  })
  const resetTotp = api.admin.resetTotp.useMutation({
    onSuccess: () => {
      refresh()
      window.alert('2FA target dilepas — ia dapat login tanpa kode (audit tercatat).')
    },
  })

  const unPairTotp = async () => {
    if (window.confirm('Lepas 2FA pengguna ini? Mereka login lagi tanpa kode.')) {
      await resetTotp.mutateAsync({ id })
    }
  }

  const roleRow = async () => {
    const next = window.prompt('Peran baru (STUDENT/LECTURER/PROCTOR/ADMIN/SUPER_ADMIN):', role)
    if (next && ROLES.includes(next as (typeof ROLES)[number])) {
      await update.mutateAsync({ id, role: next as (typeof ROLES)[number] })
    }
  }
  const pwRow = async () => {
    const pw = window.prompt('Sandi baru (min 8 karakter):')
    if (pw && pw.length >= 8) await resetPassword.mutateAsync({ id, password: pw })
    else if (pw !== null) window.alert('Minimum 8 karakter.')
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-label-sm">
      <button type="button" onClick={roleRow} className="font-semibold text-action hover:underline">
        Ubah peran
      </button>
      <button type="button" onClick={pwRow} className="text-on-surface-variant hover:underline">
        Reset sandi
      </button>
      {totpEnabled && (
        <button
          type="button"
          onClick={() => void unPairTotp()}
          className="font-semibold text-error/80 hover:underline"
        >
          Reset 2FA
        </button>
      )}
      <button
        type="button"
        disabled={update.isPending}
        onClick={() => update.mutate({ id, isActive: !isActive })}
        className={cn(
          'font-semibold hover:underline',
          isActive ? 'text-error' : 'text-pine',
        )}
      >
        {isActive ? 'Nonaktifkan' : 'Aktifkan'}
      </button>
      {update.error && <span className="text-error">{update.error.message}</span>}
    </div>
  )
}

function CreateUserCard() {
  const utils = api.useUtils()
  const create = api.admin.createUser.useMutation({
    onSuccess: () => {
      void utils.admin.listUsers.invalidate()
      setForm({ name: '', email: '', nim: '', role: 'STUDENT', password: '' })
    },
  })
  const [form, setForm] = useState({
    name: '',
    email: '',
    nim: '',
    role: 'STUDENT',
    password: '',
  })

  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-xl bg-surface-container-lowest p-3 shadow-elev-1"
      onSubmit={(e) => {
        e.preventDefault()
        if (!form.name.trim() || !form.email.trim() || form.password.length < 8) return
        create.mutate({
          name: form.name.trim(),
          email: form.email.trim(),
          nim: form.nim.trim() || undefined,
          role: form.role as (typeof ROLES)[number],
          password: form.password,
        })
      }}
    >
      <p className="w-full text-title-md text-on-surface">Buat akun baru</p>
      <div className="min-w-40 flex-1">
        <label className="text-label-sm text-on-surface-variant" htmlFor="acc-name">Nama</label>
        <input
          id="acc-name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={IN}
        />
      </div>
      <div className="min-w-44 flex-1">
        <label className="text-label-sm text-on-surface-variant" htmlFor="acc-email">Email</label>
        <input
          id="acc-email"
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className={IN}
        />
      </div>
      <div className="min-w-32 flex-1">
        <label className="text-label-sm text-on-surface-variant" htmlFor="acc-nim">NIM/NIP</label>
        <input
          id="acc-nim"
          value={form.nim}
          onChange={(e) => setForm({ ...form, nim: e.target.value })}
          className={IN}
        />
      </div>
      <div className="w-40">
        <label className="text-label-sm text-on-surface-variant" htmlFor="acc-role">Peran</label>
        <select
          id="acc-role"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          className={IN}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div className="min-w-40 flex-1">
        <label className="text-label-sm text-on-surface-variant" htmlFor="acc-pw">Sandi (min 8)</label>
        <input
          id="acc-pw"
          type="password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className={IN}
        />
      </div>
      <button type="submit" className={BTN} disabled={create.isPending}>
        Buat akun
      </button>
      {create.error && <p className="w-full text-label-sm text-error">{create.error.message}</p>}
    </form>
  )
}
