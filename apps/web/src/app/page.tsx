import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site/site-header'
import { SiteFooter } from '@/components/site/site-footer'
import { MobileNav } from '@/components/site/mobile-nav'
import { HeroSection } from '@/components/home/hero-section'
import { StatCard } from '@/components/home/stat-card'
import { CollectionCard } from '@/components/home/collection-card'
import { TaxonomySection } from '@/components/home/taxonomy-grid'
import { OaiBanner } from '@/components/home/oai-banner'
import { TrendingSection } from '@/components/home/states'
import { collections, stats } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

export const metadata: Metadata = {
  title: 'Repositori Kampus — Akses Terbuka Khazanah Intelektual',
  description:
    'Portal repositori ilmiah terbuka: eksplorasi ribuan tesis, jurnal terakreditasi, dan buku referensi akademik.',
}

export default function HomePage() {
  return (
    <>
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Lewati ke konten utama
      </a>

      <SiteHeader />

      <main id="konten-utama" className="pb-20 md:pb-0">
        <HeroSection />

        <section className="container py-10 md:py-12" aria-label="Statistik repositori">
          <div className="grid gap-4 sm:grid-cols-3">
            {stats.map((stat) => (
              <StatCard key={stat.label} stat={stat} />
            ))}
          </div>
        </section>

        <TrendingSection />

        <section id="koleksi" className="border-t bg-card/40 py-12 md:py-16" aria-labelledby="koleksi-title">
          <div className="container">
            <header className="mb-8 max-w-2xl">
              <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.04em] text-primary-soft">
                Kurasi Institusi
              </p>
              <h2 id="koleksi-title" className="mt-2 font-serif text-2xl tracking-[-0.015em] md:text-[2.25rem]">
                Koleksi Unggulan Perpustakaan
              </h2>
              <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
                Kompilasi khusus yang dikurasi dari kekayaan koleksi unggulan, dipilah berdasarkan
                karakter disiplin.
              </p>
            </header>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {collections.map((collection) => (
                <CollectionCard key={collection.id} collection={collection} />
              ))}
            </div>
          </div>
        </section>

        <TaxonomySection />
        <OaiBanner />
      </main>

      <SiteFooter />
      <MobileNav />
    </>
  )
}
