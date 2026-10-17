'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Kolom pencarian hero. Enter / submit mengarah ke /search?q=<kata kunci>.
 * Halaman /search dibuat terpisah — di sini hanya tautan/navigasi.
 */
export function SearchBar() {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = query.trim()
    if (!q) {
      inputRef.current?.focus()
      return
    }
    router.push(`/search?q=${encodeURIComponent(q)}`)
  }

  return (
    <form
      onSubmit={onSubmit}
      role="search"
      className="mx-auto flex w-full max-w-2xl items-center gap-2 rounded-lg border border-input bg-card p-2 pl-4 shadow-sm transition-shadow focus-within:border-primary focus-within:shadow-[0_0_0_3px_hsl(var(--primary)/0.25)]"
    >
      <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <label htmlFor="pencarian-utama" className="sr-only">
        Cari publikasi
      </label>
      <input
        id="pencarian-utama"
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Cari judul buku, topik riset, nama dosen, atau nomor DOI…"
        className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
      />
      <kbd
        aria-hidden
        className="hidden shrink-0 items-center rounded border bg-elev2 px-1.5 py-0.5 font-mono text-[0.6875rem] text-muted-foreground sm:inline-flex"
      >
        ⌘K
      </kbd>
      <Button type="submit" className="shrink-0">
        Cari Publikasi
      </Button>
    </form>
  )
}
