import { ArrowRight, Database } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Banner standar interoperabilitas OAI-PMH di atas footer. */
export function OaiBanner() {
  return (
    <section className="container pb-12 md:pb-16" aria-labelledby="oai-title">
      <div className="flex flex-col gap-6 rounded-lg border bg-card p-6 md:flex-row md:items-center md:p-8">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary-soft">
          <Database className="size-6" aria-hidden />
        </span>
        <div className="flex-1">
          <h2 id="oai-title" className="font-serif text-xl leading-snug md:text-2xl">
            Pusat Integrasi Standar & Pertukaran Metadata
          </h2>
          <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted-foreground">
            Implementasi protokol interoperabilitas global OAI-PMH 2.0, agregasi otomatis, dan
            pertukaran metadata dengan agregator internasional.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" asChild>
            <a href="#">
              Spesifikasi Publik Core
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </Button>
          <Button asChild>
            <a href="#">Ekspor OAI-PMH</a>
          </Button>
        </div>
      </div>
    </section>
  )
}
