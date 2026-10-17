import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SearchBar } from '@/components/home/search-bar'
import { formatOptions } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

export function HeroSection() {
  return (
    <section className="border-b bg-background pb-12 pt-14 text-center md:pb-16 md:pt-20" aria-labelledby="hero-title">
      <div className="container">
        <p className="inline-flex items-center rounded-full border bg-card px-3.5 py-1 font-mono text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-primary-soft">
          Portal Repositori Ilmiah Terbuka
        </p>
        <h1
          id="hero-title"
          className="mx-auto mt-5 max-w-3xl font-serif text-4xl leading-[1.12] tracking-[-0.02em] md:text-[3.5rem] md:leading-[1.1]"
        >
          Akses Terbuka Khazanah Intelektual & Karya Ilmiah Kampus
        </h1>
        <p className="mx-auto mt-4 max-w-prose text-sm leading-relaxed text-muted-foreground md:text-base">
          Eksplorasi ribuan tesis, skripsi, jurnal terakreditasi, dan buku referensi akademik secara
          bebas, sahih, dan terpercaya untuk mendukung riset terbuka.
        </p>

        <div className="mt-8">
          <SearchBar />
        </div>

        <div
          role="group"
          aria-label="Pratinjau format"
          className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm"
        >
          <span className="mr-1 text-muted-foreground">Pratinjau Format:</span>
          {formatOptions.map((format) => (
            <Link
              key={format}
              href={`/search?q=${encodeURIComponent(format)}`}
              className={`rounded-md border px-3 py-1.5 transition-colors ${
                format === 'Semua'
                  ? 'border-primary/60 bg-primary/10 text-primary-soft'
                  : 'bg-card text-muted-foreground hover:border-input hover:text-foreground'
              }`}
            >
              {format}
            </Link>
          ))}
          <Link
            href="/search?q="
            className="ml-1 inline-flex items-center gap-1.5 px-2 py-1.5 text-primary-soft transition-colors hover:text-primary"
          >
            Pencarian Lanjutan
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  )
}
