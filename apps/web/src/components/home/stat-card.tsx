import { Database, FileText, Globe2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Stat } from '@/lib/home-data' // DATA CONTOH - ganti dengan data asli nanti

const icons: Record<Stat['icon'], LucideIcon> = {
  fileText: FileText,
  database: Database,
  globe: Globe2,
}

export function StatCard({ stat }: { stat: Stat }) {
  const Icon = icons[stat.icon]
  return (
    <div className="flex items-start gap-4 rounded-lg border bg-card p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/15 text-primary-soft">
        <Icon className="size-5" aria-hidden />
      </span>
      <div>
        <p className="font-serif text-2xl leading-none tracking-[-0.01em]">{stat.value}</p>
        <p className="mt-1.5 text-sm font-medium">{stat.label}</p>
        <p className="text-xs text-muted-foreground">{stat.sub}</p>
      </div>
    </div>
  )
}
