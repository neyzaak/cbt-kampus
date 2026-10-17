import Link from 'next/link'
import { ArrowRight, Building2, FileStack, History, LibraryBig } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { taxonomy, type CountRow, type TaxonomyCard as TaxonomyCardType } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

const icons: Record<TaxonomyCardType['icon'], LucideIcon> = {
  library: LibraryBig,
  history: History,
  fileStack: FileStack,
  building: Building2,
}

/** Baris "label + jumlah" yang dipakai ulang oleh keempat kartu taksonomi. */
function CountRowItem({ row }: { row: CountRow }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border/60 py-2.5 last:border-0">
      <div className="min-w-0">
        <p className="truncate text-sm">{row.label}</p>
        {row.meta ? <p className="text-xs text-muted-foreground">{row.meta}</p> : null}
      </div>
      <span className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[0.6875rem] text-muted-foreground">
        {row.count}
      </span>
    </li>
  )
}

function TaxonomyCard({ card }: { card: TaxonomyCardType }) {
  const Icon = icons[card.icon]
  return (
    <div className="flex flex-col rounded-lg border bg-card p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/15 text-primary-soft">
          <Icon className="size-[1.125rem]" aria-hidden />
        </span>
        <div>
          <h3 className="font-serif text-lg leading-snug">{card.title}</h3>
          <p className="text-xs text-muted-foreground">{card.description}</p>
        </div>
      </div>
      <ul className="mt-4 flex-1">
        {card.rows.map((row) => (
          <CountRowItem key={row.label} row={row} />
        ))}
      </ul>
      {card.footer ? (
        <Link
          href="/search?q="
          className="mt-4 inline-flex items-center gap-1.5 self-start rounded-md border px-3 py-1.5 text-sm text-primary-soft transition-colors hover:border-input hover:bg-accent"
        >
          {card.footer.label} — {card.footer.meta}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      ) : null}
    </div>
  )
}

export function TaxonomySection() {
  return (
    <section className="container py-12 md:py-16" aria-labelledby="taksonomi-title">
      <header className="mb-8 max-w-2xl">
        <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.04em] text-primary-soft">
          Eksplorasi Terstruktur
        </p>
        <h2 id="taksonomi-title" className="mt-2 font-serif text-2xl tracking-[-0.015em] md:text-[2.25rem]">
          Jelajahi Berdasarkan Taksonomi
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
          Telusuri konteks akademik dengan lini masa yang terstruktur sesuai standar metadata Dewey
          Decimal dan Dublin Core.
        </p>
      </header>
      <div className="grid gap-5 md:grid-cols-2">
        {taxonomy.map((card) => (
          <TaxonomyCard key={card.id} card={card} />
        ))}
      </div>
    </section>
  )
}
