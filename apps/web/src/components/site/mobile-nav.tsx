import Link from 'next/link'
import { Home, Library, Search, UserRound } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const items: { label: string; href: string; icon: LucideIcon }[] = [
  { label: 'Beranda', href: '/', icon: Home },
  { label: 'Cari', href: '/search?q=', icon: Search },
  { label: 'Koleksi', href: '#koleksi', icon: Library },
  { label: 'Akun', href: '#', icon: UserRound },
]

/** Navigasi bawah khusus mobile (390px) — pengganti nav header yang disembunyikan. */
export function MobileNav() {
  return (
    <nav
      aria-label="Navigasi utama mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              className="flex flex-col items-center gap-1 py-2.5 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:text-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <item.icon className="size-5" aria-hidden />
              <span>{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
