import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { Collection } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

/** Kartu koleksi dengan visual "tumpukan buku" dari gradien CSS (tanpa gambar). */
export function CollectionCard({ collection }: { collection: Collection }) {
  const [first, second, third] = collection.colors
  return (
    <Link
      href={`/search?q=${encodeURIComponent(collection.title)}`}
      className="group block overflow-hidden rounded-lg border bg-card transition-colors hover:border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <div className="relative h-44 border-b bg-elev2">
        <div
          aria-hidden
          className={cn(
            'absolute left-1/2 top-1/2 h-32 w-[5.5rem] -translate-x-[75%] -translate-y-1/2 rotate-[-6deg] rounded-sm shadow-lg bg-gradient-to-br',
            first,
          )}
        />
        <div
          aria-hidden
          className={cn(
            'absolute left-1/2 top-1/2 h-32 w-[5.5rem] -translate-x-1/2 -translate-y-1/2 rotate-[2deg] rounded-sm shadow-lg bg-gradient-to-br',
            second,
          )}
        />
        <div
          aria-hidden
          className={cn(
            'absolute left-1/2 top-1/2 h-32 w-[5.5rem] -translate-x-[25%] -translate-y-1/2 rotate-[8deg] rounded-sm shadow-lg bg-gradient-to-br',
            third,
          )}
        />
        <Badge className="absolute right-3 top-3 border-input bg-card/90 font-mono text-[0.625rem] backdrop-blur">
          {collection.count}
        </Badge>
      </div>

      <div className="flex flex-col gap-2 p-4">
        <h3 className="font-serif text-lg leading-snug transition-colors group-hover:text-primary-soft">
          {collection.title}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{collection.description}</p>
        <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary-soft">
          Jelajahi Koleksi
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  )
}
