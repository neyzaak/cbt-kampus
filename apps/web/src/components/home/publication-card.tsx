import Link from 'next/link'
import { Download } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Publication } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

/* Sampul digambar dengan CSS (gradien + punggung buku) — tidak boleh memakai gambar eksternal. */
const gradients: Record<Publication['color'], string> = {
  blue: 'from-blue-500/70 via-indigo-600/50 to-indigo-900/80',
  sky: 'from-sky-500/70 via-cyan-600/50 to-blue-900/80',
  teal: 'from-teal-500/70 via-emerald-600/50 to-emerald-900/80',
  amber: 'from-amber-500/70 via-orange-600/50 to-orange-900/80',
  violet: 'from-violet-500/70 via-purple-600/50 to-purple-900/80',
  rose: 'from-rose-500/70 via-pink-600/50 to-pink-900/80',
}

function initials(title: string) {
  return title
    .split(' ')
    .filter((word) => word.length > 2)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('')
}

export function PublicationCard({ publication }: { publication: Publication }) {
  const searchHref = `/search?q=${encodeURIComponent(publication.title)}`
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border bg-card transition-colors hover:border-input">
      {/* Sampul dengan bingkai struktur sesuai "Book Cover Framing Rule" di catatan desain. */}
      <div className={cn('relative aspect-[4/3] bg-gradient-to-br', gradients[publication.color])}>
        <div
          aria-hidden
          className="absolute inset-0 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12),inset_0_0_0_2px_rgba(255,255,255,0.04)]"
        />
        <div aria-hidden className="absolute inset-y-0 left-0 w-[8%] bg-gradient-to-r from-white/10 to-transparent" />
        <span
          aria-hidden
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-serif text-5xl text-white/90 drop-shadow"
        >
          {initials(publication.title)}
        </span>
        <Badge className="absolute left-2.5 top-2.5 border-transparent bg-black/50 text-white backdrop-blur">
          {publication.type}
        </Badge>
        <Badge className="absolute right-2.5 top-2.5 border-sky-400/30 bg-sky-400/15 font-mono text-[0.625rem] text-sky-600 backdrop-blur dark:text-sky-400">
          {publication.access}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="font-mono text-[0.6875rem] text-muted-foreground">
          {publication.year} · {publication.category}
        </p>
        <h3 className="font-serif text-lg leading-snug">
          <Link
            href={searchHref}
            className="transition-colors group-hover:text-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            {publication.title}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground">{publication.authors}</p>

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3">
          <span className="rounded border px-1.5 py-0.5 font-mono text-[0.6875rem] text-muted-foreground">
            {publication.format}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Download className="size-3.5" aria-hidden />
            {publication.downloads}
          </span>
          <Button size="sm" className="ml-auto" asChild>
            <a href={searchHref} aria-label={`Unduh naskah: ${publication.title}`}>
              <Download className="size-3.5" aria-hidden />
              Unduh Naskah
            </a>
          </Button>
        </div>
      </div>
    </article>
  )
}
