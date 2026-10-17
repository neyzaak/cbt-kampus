import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

type Props = {
  eyebrow: string
  title: string
  description?: string
  action?: { label: string; href: string }
  id: string
}

/** Kepala section yang dipakai ulang: eyebrow mono, judul serif, deskripsi, tautan aksi. */
export function SectionHeader({ eyebrow, title, description, action, id }: Props) {
  return (
    <header id={id} className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.04em] text-primary-soft">
          {eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-2xl leading-tight tracking-[-0.015em] md:text-[2.25rem]">{title}</h2>
        {description ? (
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? (
        <Link
          href={action.href}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary-soft transition-colors hover:text-primary"
        >
          {action.label}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </header>
  )
}
