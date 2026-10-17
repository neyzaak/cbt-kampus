import Link from 'next/link'
import { BookOpen, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/site/theme-toggle'

const navLinks = [
  { label: 'Jelajahi', href: '/search?q=' },
  { label: 'Koleksi', href: '#koleksi' },
  { label: 'Tentang', href: '#' },
]

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <div className="container flex h-16 items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 font-serif text-lg font-medium">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="size-4" aria-hidden />
          </span>
          Repositori Kampus
        </Link>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 text-sm md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="rounded-md px-3 py-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Button variant="outline" size="sm" asChild>
            <a href="#">Masuk</a>
          </Button>
          <a
            href="#"
            aria-label="Akun saya"
            className="hidden size-8 place-items-center rounded-full bg-elev2 text-muted-foreground transition-colors hover:text-foreground sm:grid"
          >
            <UserRound className="size-4" aria-hidden />
          </a>
        </div>
      </div>
    </header>
  )
}
