'use client'

/**
 * AppShell — kerangka dashboard dosen/proktor
 * (referensi: admin_layout_proctor_navigation).
 *
 * Sidebar (desktop) + topbar + slot konten. Ikon memakai Material Symbols
 * (dimuat via layout). Status server dicek berkala lewat /api/auth/providers.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { api } from '@/api/trpc'
import { cn } from '@/lib/utils'

export type NavItem = {
  href: string
  label: string
  /** Nama ikon Material Symbols, mis. "dashboard". */
  icon: string
  badge?: string
  /** Warna badge: default biru muda, "success" teal. */
  badgeTone?: 'info' | 'success'
}

/**
 * Nav seluruh halaman dosen/admin (/admin/*). Sumber TUNGGAL — sebelumnya
 * konstanta NAV disalin per halaman dan label mulai saling lepas.
 * Halaman admin-only (institusi/pengguna/audit) memakai ADMIN_NAV penuh;
 * dosen memakai LECTURER_NAV (terfilter).
 */
export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Beranda', icon: 'home' },
  { href: '/admin/bank', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/admin/institusi', label: 'Institusi', icon: 'domain' },
  { href: '/admin/pengguna', label: 'Pengguna', icon: 'group' },
  { href: '/admin/audit', label: 'Audit Antrean', icon: 'monitor_heart' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

const ADMIN_ONLY_HREFS = new Set(['/admin/institusi', '/admin/pengguna', '/admin/audit'])
export const LECTURER_NAV: NavItem[] = ADMIN_NAV.filter(
  (n) => !ADMIN_ONLY_HREFS.has(n.href),
)

/** Nav mahasiswa (/exam, /riwayat, /profil) — sumber tunggal halaman peserta. */
export const STUDENT_NAV: NavItem[] = [
  { href: '/exam', label: 'Ruang Ujian', icon: 'quiz' },
  { href: '/riwayat', label: 'Riwayat Ujian', icon: 'history_edu' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

/**
 * Nav sesuai peran — halaman bersama dosen/admin (/admin, bank, paket,
 * hasil) memilih dari sini, bukan hardcode LECTURER_NAV yang membuat
 * item khusus admin hilang saat admin masuk ke halaman itu.
 */
export function navForRole(role: string): NavItem[] {
  return role === 'ADMIN' || role === 'SUPER_ADMIN' ? ADMIN_NAV : LECTURER_NAV
}

type AppShellProps = {
  /** Chip peran di samping logo, mis. "PROKTOR" / "DOSEN". */
  role: string
  institution?: string
  userName: string
  userTitle: string
  nav: NavItem[]
  children: ReactNode
}

export function AppShell({
  role,
  institution = 'Universitas Digital Nusantara',
  userName,
  userTitle,
  nav,
  children,
}: AppShellProps) {
  const pathname = usePathname()
  const [serverUp, setServerUp] = useState<boolean | null>(null)

  // Health check ringan — endpoint auth merespons tanpa DB.
  useEffect(() => {
    const check = () =>
      fetch('/api/auth/providers', { cache: 'no-store' })
        .then((r) => setServerUp(r.ok))
        .catch(() => setServerUp(false))
    check()
    const id = setInterval(check, 30_000)
    return () => clearInterval(id)
  }, [])

  // Longest-match: /admin/results hanya menyalakan "Hasil & Penilaian",
  // bukan juga "Beranda" (/admin) — prefix lama membuat dua item aktif.
  const activeHref = nav
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + '/'))
    .reduce<(typeof nav)[number] | null>(
      (best, i) => (!best || i.href.length > best.href.length ? i : best),
      null,
    )?.href
  const isActive = (href: string) => activeHref === href

  return (
    <div className="min-h-dvh bg-surface-container-low">
      {/* ── Sidebar (desktop) ─────────────────────────────────────────── */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r border-border bg-surface-container-lowest lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-4">
          <div
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container"
          >
            <span className="material-symbols-outlined text-[22px]">school</span>
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-title-md text-on-surface">
              CBT Kampus
              <span className="rounded-full bg-secondary-container px-1.5 py-0.5 text-label-sm font-semibold text-on-secondary-container">
                {role}
              </span>
            </p>
            <p className="truncate text-label-md text-on-surface-variant">{institution}</p>
          </div>
        </div>

        <p className="px-5 pb-2 pt-4 text-label-md font-semibold uppercase tracking-wider text-on-surface-variant">
          Menu Ujian
        </p>
        <nav className="flex-1 space-y-1 px-3">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-label-lg transition-colors',
                isActive(item.href)
                  ? 'bg-action text-white shadow-sm'
                  : 'text-on-surface hover:bg-surface-container',
              )}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {item.icon}
              </span>
              <span className="flex-1">{item.label}</span>
              {item.badge && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-label-sm font-semibold',
                    item.badgeTone === 'success'
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'bg-primary-fixed text-on-primary-fixed-variant',
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="p-3">
          <div className="flex items-center justify-between rounded-xl border border-border bg-surface-container-lowest px-3 py-2.5 shadow-elev-1">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex size-2 rounded-full',
                  serverUp === false ? 'bg-error' : 'bg-secondary',
                )}
                aria-hidden="true"
              />
              <div className="text-label-md text-on-surface">
                Server Ujian
                <span className="block text-label-sm text-on-surface-variant">
                  {serverUp === false ? 'Offline' : 'Online'}
                </span>
              </div>
            </div>
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
              dns
            </span>
          </div>
        </div>
      </aside>

      {/* ── Kolom konten ──────────────────────────────────────────────── */}
      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface-container-lowest px-4">
          {/* Logo ringkas (mobile) */}
          <div
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container lg:hidden"
          >
            <span className="material-symbols-outlined text-[20px]">school</span>
          </div>

          {/* Pencarian global — hasil lompat (sesi aktif / paket) */}
          <HeaderQuickSearch />

          {/* Klaster kanan: lonceng + identitas + avatar, menempel tepi kanan */}
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <NotificationsButton />

            <div className="hidden text-right sm:block">
              <p className="text-label-lg text-on-surface">{userName}</p>
              <p className="text-label-md text-on-surface-variant">{userTitle}</p>
            </div>
            <div
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action text-white"
            >
              <span className="material-symbols-outlined text-[20px]">person</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] p-space-md lg:p-space-lg">{children}</main>
      </div>
    </div>
  )
}

/**
 * Pencarian global header: hasil lompatan dari search.quick (tRPC), aktif
 * mulai 2 karakter. Chrome, bukan indeks penuh — cukup untuk per role.
 */
function HeaderQuickSearch() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const debounced = useDebounce(q, 200)
  const results = api.search.quick.useQuery({ q: debounced }, {
    enabled: debounced.trim().length >= 2,
  })

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div ref={boxRef} className="relative min-w-0 flex-1 sm:max-w-md">
      <span
        className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant"
        aria-hidden="true"
      >
        search
      </span>
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const first = results.data?.[0]
            if (first) {
              router.push(first.href)
              setOpen(false)
            }
          }
          if (e.key === 'Escape') setOpen(false)
        }}
        aria-label="Cari sesi aktif atau paket soal"
        placeholder="Cari sesi aktif / paket soal…"
        className="h-10 w-full rounded-full border border-transparent bg-surface-container pl-10 pr-4 text-body-md text-on-surface placeholder:text-outline focus:border-action focus:bg-surface-container-lowest focus:outline-none"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-xl bg-panel shadow-elev-2">
          {results.isPending && (
            <p className="px-4 py-3 text-body-sm text-on-surface-variant">Mencari…</p>
          )}
          {results.isError ? (
            <p className="px-4 py-3 text-body-sm text-error">{results.error.message}</p>
          ) : results.data && results.data.length > 0 ? (
            <ul>
              {results.data.map((r) => (
                <li key={r.href + r.label}>
                  <Link
                    href={r.href}
                    onClick={() => setOpen(false)}
                    className="block px-4 py-2.5 transition-colors hover:bg-surface-container"
                  >
                    <span className="block truncate text-label-lg font-medium text-on-surface">
                      {r.label}
                    </span>
                    <span className="text-label-sm text-on-surface-variant">{r.sub}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-body-sm text-on-surface-variant">
              Tidak ada hasil untuk “{q.trim()}”.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function useDebounce<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

/**
 * Bantuan + Notifikasi: bell dari tabel Notification sungguhan (badge titik
 * merah = hitungan belum-dibaca nyata), daftar 20 terbaru + taut tujuan.
 */
function NotificationsButton() {
  const [open, setOpen] = useState(false)
  const list = api.notification.list.useQuery(undefined, { refetchOnWindowFocus: false })
  const readAll = api.notification.readAll.useMutation({
    onSuccess: () => void list.refetch(),
  })
  const markRead = api.notification.markRead.useMutation({
    onSuccess: () => void list.refetch(),
  })
  const del = api.notification.delete.useMutation({
    onSuccess: () => void list.refetch(),
  })
  const utils = api.useUtils()
  const unread = list.data?.unread ?? 0

  return (
    <div className="relative hidden sm:block">
      <button
        type="button"
        title="Notifikasi"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-10 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
      >
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          notifications
        </span>
        {unread > 0 && (
          <span
            className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[9px] font-bold text-white"
            title={`${unread} belum dibaca`}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-72 overflow-hidden rounded-xl bg-panel shadow-elev-2">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-label-lg font-semibold text-on-surface">Notifikasi</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => readAll.mutate()}
                className="text-label-sm font-semibold text-action hover:underline"
              >
                Tandai dibaca
              </button>
            )}
          </div>
          {list.data?.items.length ? (
            <ul className="max-h-80 overflow-y-auto">
              {list.data.items.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    'relative border-b border-line/60 last:border-0',
                    !n.readAt && 'bg-primary-container/10',
                  )}
                >
                  {n.href ? (
                    <a
                      href={n.href}
                      onClick={() => {
                        if (!n.readAt) markRead.mutate({ id: n.id })
                        setOpen(false)
                      }}
                      className="block px-3 py-2.5 pr-9 transition-colors hover:bg-surface-container"
                    >
                      <p className="text-label-md font-semibold text-on-surface">{n.title}</p>
                      <p className="text-label-sm text-on-surface-variant">{n.body}</p>
                      <p className="text-label-sm text-outline-variant">
                        {new Date(n.createdAt).toLocaleString('id-ID')}
                      </p>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => markRead.mutate({ id: n.id })}
                      className="block w-full px-3 py-2.5 pr-9 text-left transition-colors hover:bg-surface-container"
                    >
                      <p className="text-label-md font-semibold text-on-surface">{n.title}</p>
                      <p className="text-label-sm text-on-surface-variant">{n.body}</p>
                      <p className="text-label-sm text-outline-variant">
                        {new Date(n.createdAt).toLocaleString('id-ID')}
                      </p>
                    </button>
                  )}
                  <button
                    type="button"
                    title="Hapus notifikasi ini"
                    aria-label={`Hapus ${n.title}`}
                    onClick={() => del.mutate({ id: n.id })}
                    className="absolute right-2 top-2.5 text-on-surface-variant transition-colors hover:text-error"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-3 text-body-sm text-on-surface-variant">
              Belum ada notifikasi. Pengumuman proktor muncul langsung dalam ujian.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
