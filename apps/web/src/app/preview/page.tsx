import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * PREVIEW MODE — browse every role's UI without a login or database.
 * Not protected by middleware (only /exam, /proctor, /admin are matched);
 * components that need server data fall back to their designed empty
 * states, prop-driven ones render with mock data.
 */
const PREVIEWS = [
  {
    href: '/preview/student',
    title: 'Mahasiswa — Exam Player',
    desc: 'Split-pane player, navigator soal, timer live, indikator auto-save, shortcut Alt+←/→/F/S — semua interaktif dengan data mock.',
  },
  {
    href: '/preview/proctor',
    title: 'Proktor — Monitoring',
    desc: 'Grid kartu peserta (🟢🟡🔴⚫), warning tab-switch, detail sheet; plus dashboard live-nya (kosong tanpa koneksi).',
  },
  {
    href: '/preview/lecturer',
    title: 'Dosen & Admin — Authoring, Grading, Hasil',
    desc: 'Question editor, package builder + panel konfigurasi, penilaian essay anonim, tabel hasil + export CSV, monitor webhook.',
  },
]

export default function PreviewIndex() {
  return (
    <main className="container max-w-2xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-amber-500 text-sm font-bold text-amber-950">
          PV
        </div>
        <div>
          <h1 className="text-lg font-semibold">CBT Kampus — UI Preview</h1>
          <p className="text-xs text-muted-foreground">
            Mode mock: tanpa login, tanpa database. Komponen yang butuh server
            menampilkan empty state-nya.
          </p>
        </div>
      </div>

      {PREVIEWS.map((p) => (
        <Link key={p.href} href={p.href} className="block rounded-xl transition-colors hover:bg-accent/40">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">{p.title}</CardTitle>
              <span aria-hidden="true" className="text-muted-foreground">→</span>
            </CardHeader>
            <CardContent>
              <CardDescription>{p.desc}</CardDescription>
            </CardContent>
          </Card>
        </Link>
      ))}

      <p className="text-xs text-muted-foreground">
        Halaman login yang sesungguhnya ada di{' '}
        <Link href="/login" className="underline">
          /login
        </Link>{' '}
        — memerlukan PostgreSQL + Redis aktif.
      </p>
    </main>
  )
}
