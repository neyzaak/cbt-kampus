'use client'

/**
 * AppShell — kerangka dashboard dosen/proktor
 * (referensi: admin_layout_proctor_navigation).
 *
 * Sidebar (desktop) + topbar + slot konten. Ikon memakai Material Symbols
 * (dimuat via layout). Status server dicek berkala lewat /api/auth/providers.
 */
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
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

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + '/')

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
                  ? 'bg-primary text-white shadow-sm'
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

          {/* Pencarian global */}
          <label className="relative min-w-0 flex-1">
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant" aria-hidden="true">
              search
            </span>
            <input
              type="search"
              placeholder="Cari ruang ujian, paket soal, NIM mahasiswa, atau jadwal CBT..."
              className="h-10 w-full rounded-full border border-transparent bg-surface-container pl-10 pr-4 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
            />
          </label>

          <button
            type="button"
            title="Bantuan"
            className="hidden size-10 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface sm:flex"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">help</span>
          </button>
          <button
            type="button"
            title="Notifikasi"
            className="relative hidden size-10 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface sm:flex"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">notifications</span>
            <span className="absolute right-2 top-2 size-2 rounded-full bg-error" aria-hidden="true" />
          </button>

          <div className="hidden text-right sm:block">
            <p className="text-label-lg text-on-surface">{userName}</p>
            <p className="text-label-md text-on-surface-variant">{userTitle}</p>
          </div>
          <div
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-white"
          >
            <span className="material-symbols-outlined text-[20px]">person</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] p-space-md lg:p-space-lg">{children}</main>
      </div>
    </div>
  )
}
