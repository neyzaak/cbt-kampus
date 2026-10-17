'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SectionHeader } from '@/components/home/section-header'
import { PublicationCard } from '@/components/home/publication-card'
import { publications } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

type LoadState = 'loading' | 'ready' | 'empty' | 'error'

/**
 * Section "Paling Banyak Diunduh" + contoh nyata state loading/kosong/error.
 * Simulasi siklus data asinkron (tanpa pengambilan data sungguhan).
 * Pratinjau state: /?state=loading | empty | error
 * (DATA CONTOH - hapus simulasi saat data asli dipakai)
 */
export function TrendingSection() {
  const [state, setState] = useState<LoadState>('loading')

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('state')
    const target: LoadState =
      param === 'loading' || param === 'empty' || param === 'error' ? param : 'ready'
    const timer = setTimeout(() => setState(target), 600)
    return () => clearTimeout(timer)
  }, [])

  function retry() {
    setState('loading')
    setTimeout(() => setState('ready'), 600)
  }

  return (
    <section className="container py-12 md:py-16" aria-labelledby="unggulan-title">
      <SectionHeader
        id="unggulan-title"
        eyebrow="Kurasi Mingguan"
        title="Paling Banyak Diunduh Minggu Ini"
        description="Naskah dan buku dengan frekuensi akses dan unduhan tertinggi minggu ini di lingkungan riset akademik."
        action={{ label: 'Lihat Semua Karya Unggulan', href: '/search?q=' }}
      />

      {state === 'loading' ? <TrendingSkeleton /> : null}
      {state === 'error' ? <TrendingError onRetry={retry} /> : null}
      {state === 'empty' ? <TrendingEmpty /> : null}
      {state === 'ready' ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {publications.map((publication) => (
            <PublicationCard key={publication.id} publication={publication} />
          ))}
        </div>
      ) : null}
    </section>
  )
}

function TrendingSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-lg border bg-card">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-2.5 p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

function TrendingEmpty() {
  return (
    <div className="rounded-lg border bg-card p-12 text-center">
      <SearchX className="mx-auto size-10 text-muted-foreground" aria-hidden />
      <h3 className="mt-4 font-serif text-lg">Belum ada karya terkurasi</h3>
      <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">
        Koleksi unggulan minggu ini masih kosong. Coba jelajahi seluruh repositori.
      </p>
      <Button variant="outline" className="mt-5" asChild>
        <a href="/search?q=">Jelajahi Semua</a>
      </Button>
    </div>
  )
}

function TrendingError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-card p-12 text-center">
      <AlertTriangle className="mx-auto size-10 text-destructive" aria-hidden />
      <h3 className="mt-4 font-serif text-lg">Gagal memuat karya unggulan</h3>
      <p className="mx-auto mt-1 max-w-prose text-sm text-muted-foreground">
        Terjadi kesalahan saat mengambil data. Periksa koneksi lalu coba lagi.
      </p>
      <Button className="mt-5" onClick={onRetry}>
        Coba Lagi
      </Button>
    </div>
  )
}
