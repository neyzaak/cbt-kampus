import Link from 'next/link'

/**
 * INDEKS PREVIEW — satu pintu untuk melihat tampilan semua halaman web
 * tanpa login/database. Buka dari sini, lalu pindah lewat sidebar.
 */
const PAGES = [
  {
    href: '/',
    icon: 'home',
    title: 'Beranda',
    desc: 'Landing page utama aplikasi.',
    tone: 'bg-panel-dim text-action',
  },
  {
    href: '/login',
    icon: 'login',
    title: 'Login',
    desc: 'Form masuk mahasiswa, dosen, dan proktor.',
    tone: 'bg-panel-soft text-action',
  },
  {
    href: '/exam',
    icon: 'pin',
    title: 'Join Ujian',
    desc: 'Halaman masuk ruang ujian (butuh database aktif).',
    tone: 'bg-panel-raised text-action',
  },
  {
    href: '/preview/shell',
    icon: 'dashboard',
    title: 'Shell Dashboard — Fase 1',
    desc: 'Sidebar + topbar + status server (health check tiap 30 detik).',
    tone: 'bg-primary-fixed text-action',
  },
  {
    href: '/preview/student',
    icon: 'fact_check',
    title: 'Exam Player — Fase 2',
    desc: 'Papan soal, palet navigasi, panel kode, modal submit.',
    tone: 'bg-secondary-container text-on-secondary-container',
  },
  {
    href: '/preview/proctor',
    icon: 'shield_person',
    title: 'Dashboard Proktor — Fase 3',
    desc: '4 stat cards, grid peserta, anomali, filter, pengumuman.',
    tone: 'bg-tertiary-fixed text-tertiary',
  },
  {
    href: '/preview/profil',
    icon: 'account_circle',
    title: 'Profil Pengguna — Fase 5',
    desc: 'Biodata, hak akses, statistik, sesi login. Live: /profil (data DB).',
    tone: 'bg-primary-fixed text-action',
  },
  {
    href: '/preview/lecturer',
    icon: 'edit_square',
    title: 'Dosen (Question Builder) — Fase 4',
    desc: 'Editor soal live + impor massal DOCX (bank soal).',
    tone: 'bg-error-container text-on-error-container',
  },
]

export default function PreviewIndexPage() {
  return (
    <main className="min-h-dvh bg-surface-container-low">
      <div className="mx-auto max-w-5xl space-y-space-lg p-space-md lg:p-space-xl">
        <header className="flex items-center gap-space-md">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-action text-white">
            <span className="material-symbols-outlined text-[26px]">school</span>
          </span>
          <div>
            <h1 className="font-headline-lg text-headline-lg tracking-tight text-on-surface">
              CBT Kampus — Indeks Halaman
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Semua tampilan bisa ditinjau tanpa login atau database. Setelah membuka satu
              halaman, gunakan sidebar untuk berpindah.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-3">
          {PAGES.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="group flex flex-col gap-space-sm rounded-xl bg-panel p-space-md shadow-elev-1 transition-all hover:-translate-y-0.5 hover:shadow-elev-2"
            >
              <span
                className={`flex size-10 items-center justify-center rounded-lg ${p.tone}`}
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[22px]">{p.icon}</span>
              </span>
              <span className="font-title-md text-title-md text-on-surface group-hover:text-action">
                {p.title}
              </span>
              <span className="font-body-sm text-body-sm text-on-surface-variant">{p.desc}</span>
              <span className="mt-auto flex items-center gap-1 pt-space-xs font-label-md text-label-md text-action">
                Buka
                <span className="material-symbols-outlined text-[16px] transition-transform group-hover:translate-x-0.5">
                  arrow_forward
                </span>
              </span>
            </Link>
          ))}
        </div>

        <p className="text-center font-body-sm text-body-sm text-on-surface-variant">
          Route nyata: <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono">/login</code>,{' '}
          <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono">/exam</code> —
          data live butuh PostgreSQL + Redis (Docker).
        </p>
      </div>
    </main>
  )
}
