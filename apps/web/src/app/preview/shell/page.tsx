import { AppShell } from '@/components/layout/app-shell'
import type { NavItem } from '@/lib/nav'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * PREVIEW Fase 1 — kerangka AppShell dengan konten contoh,
 * agar tema + shell bisa ditinjau tanpa login/database.
 */
const NAV: NavItem[] = [
  { href: '/preview/shell', label: 'Dashboard', icon: 'dashboard' },
  { href: '#bank-soal', label: 'Bank Soal', icon: 'quiz', badge: '1240' },
  { href: '#paket', label: 'Paket Ujian', icon: 'assignment', badge: '3 Aktif', badgeTone: 'success' },
  { href: '#hasil', label: 'Hasil & Evaluasi', icon: 'assessment' },
]

const STATS = [
  { label: 'Total Peserta', value: '45', icon: 'group', tone: 'bg-primary-fixed text-on-primary-fixed-variant' },
  { label: 'Aktif Mengerjakan', value: '38', icon: 'event_available', tone: 'bg-secondary-container text-on-secondary-container' },
  { label: 'Idle / Tanpa Aktivitas', value: '4', icon: 'hourglass_top', tone: 'bg-tertiary-fixed text-tertiary' },
  { label: 'Peringatan Anomali', value: '3', icon: 'warning', tone: 'bg-error-container text-on-error-container' },
]

export default function ShellPreview() {
  return (
    <AppShell role="PROKTOR" userName="Dr. Irwan Setiawan" userTitle="Koordinator Pengawas CBT" nav={NAV}>
      <div className="space-y-space-lg">
        <Card className="shadow-elev-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-headline-md">Shell Preview — Fase 1</CardTitle>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                Sidebar + topbar + status server (health check tiap 30 detik).
                Konten di bawah hanya contoh elevasi kartu.
              </p>
            </div>
            <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-label-sm font-semibold text-on-secondary-container">
              ● Live Monitoring Sesi Ujian
            </span>
          </CardHeader>
          <CardContent />
        </Card>

        <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((s) => (
            <Card key={s.label} className="shadow-elev-1">
              <CardContent className="flex items-start justify-between p-space-md pt-space-md">
                <div>
                  <p className="text-label-md text-on-surface-variant">{s.label}</p>
                  <p className="mt-1 text-[28px] font-bold leading-none text-on-surface">{s.value}</p>
                </div>
                <span className={`flex size-10 items-center justify-center rounded-lg ${s.tone}`}>
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    {s.icon}
                  </span>
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  )
}
