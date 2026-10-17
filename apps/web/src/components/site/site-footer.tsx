import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import { footerColumns, footerBadges } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="container grid gap-10 py-12 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2.5 font-serif text-lg font-medium">
            <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
              <BookOpen className="size-4" aria-hidden />
            </span>
            Repositori Kampus
          </p>
          <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">
            Stasiun repositori institusi untuk karya ilmiah, jurnal, dan arsip digital dengan interoperabilitas terbuka.
          </p>
        </div>

        {footerColumns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.04em] text-muted-foreground">
              {column.title}
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {column.links.map((link) => (
                <li key={link.label}>
                  <a href={link.href} className="text-muted-foreground transition-colors hover:text-primary-soft">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t">
        <div className="container flex flex-col items-center justify-between gap-3 py-4 text-xs text-muted-foreground md:flex-row">
          <p>© 2025 Repositori Digital Intelektual. Setiap hak cipta dilindungi undang-undang.</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {footerBadges.map((badge) => (
              <li key={badge} className="rounded-full border px-2.5 py-0.5 font-mono text-[0.625rem]">
                {badge}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  )
}
