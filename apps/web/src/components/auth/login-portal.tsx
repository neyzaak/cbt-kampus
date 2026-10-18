'use client'

/**
 * LoginPortal — gerbang masuk penuh (referensi: login_portal).
 *
 * Layout, tabel helpdesk, dan salinan banner diambil 1:1 dari reference.
 * Yang berbeda secara sadar (auth nyata > tetap fiksi):
 *   • Status strip = hasil probe DB/Redis sungguhan dari server (props).
 *   • Jam = jam klien saat ini, label "Waktu Klien" (hors mount: placeholder
 *     agar hydration tidak copot).
 *   • Dua tab peran hanya mengganti label/ikon; kredensial SIAKAD sama
 *     (identifier menerima NIM maupun email — auto deteksi peran server).
 *   • Tab mahasiswa TIDAK punya field token ujian: token dimasukkan di
 *     ruang ujian (/exam), bukan di login (aliran nyata PRD).
 *   • SSO Google & tombol "Unduh Kunci .seb" dinonaktifkan dengan label
 *     jujur "menyusul" — tidak ada keberhasilan palsu.
 *   • "2FA Aktif" reference diganti "Sesi 30 Hari" (klaim yang benar).
 */
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { getSession, signIn } from 'next-auth/react'
import { cn } from '@/lib/utils'

export type StackStatus = {
  db: { ok: boolean; ms: number }
  queue: { ok: boolean; ms: number }
  checkedAt: Date
}

function homeForRole(role?: string): string {
  switch (role) {
    case 'STUDENT':
      return '/exam'
    case 'PROCTOR':
      return '/proctor'
    case 'LECTURER':
    case 'ADMIN':
    case 'SUPER_ADMIN':
      return '/admin'
    default:
      return '/'
  }
}

const HELPDESK = [
  {
    icon: 'contact_support',
    tone: 'text-action',
    title: 'Pusat Bantuan Ujian (Helpdesk)',
    desc: 'Mengalami kendala otentikasi token atau reset sesi ujian? Hubungi admin proktor di ruang server.',
    foot: ['Gedung Rektorat Lt. 2', 'Ext. 4022'],
  },
  {
    icon: 'security_update_good',
    tone: 'text-pine',
    title: 'Protokol Keamanan Ketat',
    desc: 'Peralihan tab browser, split screen, atau aktivitas screenshot tercatat otomatis pada log proktor pengawas.',
    foot: ['Integritas Akademik • SK Rektor No. 104/2024'],
  },
  {
    icon: 'devices',
    tone: 'text-tertiary',
    title: 'Spesifikasi Minimal Perangkat',
    desc: 'Resolusi layar min. 1280x720, RAM 4GB, koneksi internet stabil min. 2 Mbps per workstation.',
    foot: ['CBT Core v2.4.1', 'Build 2024.11'],
  },
]

// Grafik batang "Kepadatan Server" persis reference (statis, dekoratif).
const SPARK: Array<{ pct: number; peak?: boolean }> = [
  { pct: 30 },
  { pct: 45 },
  { pct: 88, peak: true },
  { pct: 94, peak: true },
  { pct: 76, peak: true },
  { pct: 60 },
  { pct: 50 },
  { pct: 82, peak: true },
  { pct: 68 },
  { pct: 40 },
]

type Role = 'proctor' | 'student'

export function LoginPortal({ status }: { status: StackStatus }) {
  const router = useRouter()
  const [role, setRole] = useState<Role>('proctor')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [clock, setClock] = useState<string | null>(null)
  const [bannerOpen, setBannerOpen] = useState(true)

  useEffect(() => {
    const tick = () =>
      setClock(
        `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} Waktu Klien`,
      )
    tick()
    const id = setInterval(tick, 1_000)
    return () => clearInterval(id)
  }, [])

  const stackOk = status.db.ok && status.queue.ok

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await signIn('credentials', { redirect: false, identifier, password })
      if (!res || res.error) {
        // Satu pesan generik — tanpa oracle enumerasi pengguna.
        setError('NIM/email atau kata sandi salah.')
        return
      }
      const session = await getSession()
      const callback = new URLSearchParams(window.location.search).get('callbackUrl')
      router.push(
        callback && callback.startsWith('/') ? callback : homeForRole(session?.user?.role),
      )
    } finally {
      setLoading(false)
    }
  }

  const submitLabel =
    role === 'proctor' ? 'Masuk ke Dashboard Pengawas' : 'Mulai Pengerjaan Ujian'
  const identifierLabel = role === 'proctor' ? 'NIP / Email Institusi' : 'NIM atau Email'
  const identifierHint =
    role === 'proctor'
      ? 'Format: @kampus.ac.id atau NIM dosen'
      : 'NIM (mis. 211012345678) atau email kampus'
  const identifierIcon = role === 'proctor' ? 'alternate_email' : 'school'

  return (
    <div className="min-h-dvh bg-background text-body-md text-on-surface">
      {/* Header */}
      <header className="fixed top-0 z-40 w-full bg-background/80 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-space-md lg:px-space-xl">
          <div className="flex items-center gap-space-sm">
            <div className="flex size-9 items-center justify-center rounded-lg bg-action text-white shadow-sm">
              <span className="material-symbols-outlined text-[22px]">school</span>
            </div>
            <div className="flex flex-col">
              <span className="text-title-md leading-tight tracking-tight text-on-surface">
                CBT Kampus
              </span>
              <span className="text-label-sm leading-none text-on-surface-variant">
                Universitas Digital Nusantara
              </span>
            </div>
          </div>
          <div className="flex items-center gap-space-md">
            <div className="flex items-center gap-1 text-pine">
              <span className="material-symbols-outlined text-[18px]">verified</span>
              <span className="text-label-sm font-semibold">Portal Resmi CBT</span>
            </div>
            <div className="h-5 w-px bg-outline-variant" />
            <a
              href="#helpdesk"
              className="flex items-center gap-1 text-on-surface-variant transition-colors hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[18px]">help_outline</span>
              <span className="text-label-sm">Bantuan</span>
            </a>
          </div>
        </div>
      </header>

      <main className="flex w-full min-h-dvh flex-col items-center justify-center bg-background px-space-md py-space-xl pt-16">
        <div className="mx-auto flex w-full max-w-6xl flex-col py-space-md lg:py-space-xl">
          {/* Status strip — probe nyata */}
          <div className="mb-space-lg flex flex-wrap items-center justify-between gap-space-sm rounded-xl bg-surface-container-low px-space-md py-space-sm shadow-sm">
            <div className="flex items-center gap-space-sm">
              <span className="relative flex size-2.5">
                <span
                  className={cn(
                    'absolute inline-flex h-full w-full rounded-full opacity-75',
                    stackOk ? 'animate-ping bg-pine' : 'bg-error',
                  )}
                />
                <span
                  className={cn(
                    'relative inline-flex size-2.5 rounded-full',
                    stackOk ? 'bg-pine' : 'bg-error',
                  )}
                />
              </span>
              <span className="text-label-sm font-medium text-on-surface-variant">
                Server Ujian:{' '}
                <strong className={cn('font-semibold', stackOk ? 'text-pine' : 'text-error')}>
                  {stackOk ? 'Online' : 'Terganggu'}
                </strong>{' '}
                (DB {status.db.ok ? `${status.db.ms}ms` : 'DOWN'} • Redis{' '}
                {status.queue.ok ? `${status.queue.ms}ms` : 'DOWN'})
              </span>
            </div>
            <div className="flex items-center gap-space-md">
              <div className="flex items-center gap-1.5 text-label-sm text-on-surface-variant">
                <span className="material-symbols-outlined text-[16px] text-action">schedule</span>
                <span>{clock ?? 'MM:SS Waktu Klien'}</span>
              </div>
              <div className="h-3.5 w-px bg-outline-variant" />
              <span className="flex items-center gap-1 text-label-sm font-semibold text-pine">
                <span className="material-symbols-outlined text-[15px]">lock</span>
                Enkripsi SSL 256-Bit
              </span>
            </div>
          </div>

          {/* Banner pengumuman */}
          {bannerOpen && (
            <div className="mb-space-xl flex items-start gap-space-md rounded-xl bg-surface-container-high p-space-md shadow-sm">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-container/10 text-primary-container">
                <span className="material-symbols-outlined text-[24px]">campaign</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center gap-space-sm">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-action">
                    Informasi Penting
                  </span>
                  <span className="inline-flex items-center rounded-full bg-secondary-container px-2 py-0.5 text-label-sm font-semibold text-on-secondary-container">
                    Sesi Aktif
                  </span>
                </div>
                <p className="text-body-sm leading-relaxed text-on-surface-variant">
                  Ujian Tengah Semester Ganjil TA 2024/2025 sedang berlangsung. Pastikan
                  menggunakan peramban resmi yang terverifikasi (
                  <strong>Google Chrome v118+</strong> atau <strong>Safe Exam Browser (SEB)</strong>)
                  serta nonaktifkan ekstensi pemblokir skrip sebelum mengakses sesi ujian.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pengumuman"
                onClick={() => setBannerOpen(false)}
                className="shrink-0 p-1 text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          )}

          {/* Split 5/7 */}
          <div className="grid grid-cols-1 items-start gap-space-xl lg:grid-cols-12">
            {/* Kiri: konteks institusi */}
            <div className="order-2 flex flex-col gap-space-lg lg:order-1 lg:col-span-5">
              <div className="rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
                <div className="mb-space-md flex items-center gap-space-sm text-action">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-action text-white shadow-sm">
                    <span className="material-symbols-outlined text-[22px]">verified_user</span>
                  </div>
                  <div>
                    <h2 className="text-title-lg leading-snug text-on-surface">
                      Autentikasi Terpusat
                    </h2>
                    <p className="text-label-sm text-on-surface-variant">
                      Single Sign-On SSO Universitas Digital Nusantara
                    </p>
                  </div>
                </div>
                <p className="mb-space-md text-body-sm leading-relaxed text-on-surface-variant">
                  Portal CBT merupakan instrumen asesmen formal berstandar ISO 27001 untuk
                  seluruh civitas akademika. Seluruh rekam jejak pengerjaan, waktu klik, dan
                  integritas sesi dimonitor secara real-time.
                </p>

                <div className="mb-space-md rounded-lg bg-surface-container-low p-space-md">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-label-sm font-semibold text-on-surface">
                      Kepadatan Server Ujian Hari Ini
                    </span>
                    <span className="text-label-sm font-semibold text-pine">
                      99.98% Uptime
                    </span>
                  </div>
                  <div className="flex h-12 w-full items-end gap-1.5 pt-2">
                    {SPARK.map((b, i) => (
                      <div
                        key={i}
                        title={`${String(6 + i).padStart(2, '0')}:00 - ${b.pct}%`}
                        className={cn(
                          'flex-1 rounded-t transition-colors',
                          b.peak ? 'bg-primary-container' : 'bg-surface-container-highest',
                        )}
                        style={{ height: `${b.pct}%` }}
                      />
                    ))}
                  </div>
                  <div className="flex justify-between pb-2 text-label-sm text-on-surface-variant">
                    <span>06:00</span>
                    <span>Sesi Berjalan (UTS)</span>
                    <span>16:00</span>
                  </div>
                </div>

                {[
                  ['Validasi Protokol Safe Exam', 'Siap', ''],
                  ['Sinkronisasi Waktu Server NTP', 'Tepat', ''],
                  ['Penyimpanan Jawaban Otomatis', 'Aktif (10s)', 'text-pine font-semibold'],
                ].map(([label, value, valueCls], i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 text-body-sm transition-colors hover:bg-surface-container-low"
                  >
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-pine">
                        check_circle
                      </span>
                      <span className="text-body-sm text-on-surface">{label}</span>
                    </div>
                    <span className={cn('text-label-sm', valueCls || 'text-on-surface-variant')}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Kartu lab — salinan statis reference; foto diganti pola CSS */}
              <div className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-elev-1">
                <div className="h-44 w-full bg-primary-container">
                  <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(#ffffff_1px,transparent_1px)] opacity-20 [background-size:18px_18px]">
                    <span className="material-symbols-outlined text-[64px] text-white/70">
                      desktop_windows
                    </span>
                  </div>
                </div>
                <div className="bg-surface-container-lowest p-space-md">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-label-sm font-semibold uppercase tracking-wider text-action">
                        Pusat Asesmen Digital
                      </p>
                      <h4 className="text-title-md text-on-surface">
                        Lab Komputer Terpadu Gedung C
                      </h4>
                    </div>
                    <span className="material-symbols-outlined text-[24px] text-action">
                      desktop_windows
                    </span>
                  </div>
                  <p className="mt-1 text-body-sm text-on-surface-variant">
                    Kapasitas 450 PC berstandar CBT Nasional siap melayani sesi mandiri &amp;
                    terjadwal.
                  </p>
                </div>
              </div>
            </div>

            {/* Kanan: form */}
            <div className="order-1 lg:order-2 lg:col-span-7">
              <div className="rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-2 lg:p-space-xl">
                <div className="mb-space-lg flex items-start justify-between">
                  <div>
                    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-surface-container-high px-2.5 py-1 text-label-sm font-semibold text-action">
                      <span className="material-symbols-outlined text-[16px]">key</span>
                      Gerbang Masuk Sesi Ujian
                    </div>
                    <h1 className="text-headline-lg tracking-tight text-on-surface">
                      Masuk ke Portal CBT
                    </h1>
                    <p className="mt-1 text-body-sm text-on-surface-variant">
                      Silakan pilih peran akademik Anda untuk membuka modul asesmen.
                    </p>
                  </div>
                  <div className="hidden items-center gap-1 rounded-lg bg-surface-container px-3 py-1.5 text-label-sm text-on-surface-variant sm:flex">
                    <span className="material-symbols-outlined text-[16px] text-pine">vpn_lock</span>
                    Jaringan Kampus
                  </div>
                </div>

                {/* Role tabs */}
                <div className="mb-space-lg flex items-center rounded-xl bg-surface-container-low p-1.5">
                  {(
                    [
                      { id: 'proctor' as const, icon: 'badge', label: 'Dosen / Proktor' },
                      { id: 'student' as const, icon: 'stairs', label: 'Mahasiswa Peserta' },
                    ]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setRole(t.id)
                        setError(null)
                      }}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-label-lg transition-all duration-200',
                        role === t.id
                          ? 'bg-surface-container-lowest font-semibold text-action shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface',
                      )}
                    >
                      <span className="material-symbols-outlined text-[20px]">{t.icon}</span>
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>

                <form onSubmit={(e) => void onSubmit(e)} className="space-y-space-md">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="identifier"
                      className="flex items-center justify-between text-label-lg font-semibold text-on-surface"
                    >
                      <span>{identifierLabel}</span>
                      <span className="text-label-sm font-normal text-on-surface-variant">
                        {identifierHint}
                      </span>
                    </label>
                    <div className="relative">
                      <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[20px] text-outline-variant">
                        {identifierIcon}
                      </span>
                      <input
                        id="identifier"
                        autoComplete="username"
                        placeholder={
                          role === 'proctor'
                            ? 'budi.santoso@kampus.ac.id'
                            : 'Contoh: 2110502041'
                        }
                        className="h-11 w-full rounded-lg bg-surface-container-lowest pr-4 pl-11 text-body-md text-on-surface shadow-sm outline-none transition-all placeholder:text-outline-variant focus:bg-surface-container-low"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="password"
                      className="flex items-center justify-between text-label-lg font-semibold text-on-surface"
                    >
                      <span>Kata Sandi Akun SSO</span>
                      <a
                        href="#helpdesk"
                        className="text-label-sm text-action hover:underline"
                      >
                        Lupa Sandi?
                      </a>
                    </label>
                    <div className="relative">
                      <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[20px] text-outline-variant">
                        password
                      </span>
                      <input
                        id="password"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Masukkan kata sandi portal Anda"
                        className="h-11 w-full rounded-lg bg-surface-container-lowest pl-11 pr-11 text-body-md text-on-surface shadow-sm outline-none transition-all placeholder:text-outline-variant focus:bg-surface-container-low"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        aria-label="Tampilkan sandi"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center justify-center p-1 text-on-surface-variant transition-colors hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          {showPass ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="flex cursor-pointer select-none items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="size-4 cursor-pointer rounded bg-surface-container accent-[#1d4ed8]"
                      />
                      <span className="text-body-sm text-on-surface">
                        Ingat sesi di workstation ini
                      </span>
                    </label>
                    <div className="flex items-center gap-1 text-label-sm text-on-surface-variant" title="Sesi NextAuth JWT bertahan hingga 30 hari">
                      <span className="material-symbols-outlined text-[16px] text-pine">
                        security
                      </span>
                      <span>Sesi 30 Hari</span>
                    </div>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg bg-error-container px-space-md py-space-sm text-body-sm text-on-error-container"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !identifier || !password}
                    className="mt-space-md flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary-container text-label-lg text-white shadow-sm transition-all duration-200 hover:bg-primary disabled:opacity-60"
                  >
                    {role === 'student' && (
                      <span className="material-symbols-outlined text-[20px]">play_circle</span>
                    )}
                    <span>
                      {loading ? 'Mengotentikasi ke Direktori Kampus…' : submitLabel}
                    </span>
                    {!loading && role === 'proctor' && (
                      <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                    )}
                  </button>
                </form>

                {/* Divider + SSO */}
                <div className="relative my-space-lg flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="h-px w-full bg-surface-container-highest" />
                  </div>
                  <span className="relative bg-surface-container-lowest px-4 text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Atau Otentikasi Terintegrasi
                  </span>
                </div>
                <button
                  type="button"
                  disabled
                  title="Belum terintegrasi — gunakan akun SIAKAD (menyusul)"
                  className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-3 rounded-lg bg-surface-container-low text-label-lg text-on-surface opacity-70 shadow-sm transition-colors"
                >
                  <svg className="size-5" viewBox="0 0 24 24">
                    <path d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.03h3.88c2.27-2.09 3.66-5.17 3.66-9.12z" fill="#4285F4" />
                    <path d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.03c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.94H1.27v3.13C3.25 21.31 7.31 24 12 24z" fill="#34A853" />
                    <path d="M5.28 14.28c-.25-.72-.38-1.49-.38-2.28s.13-1.56.38-2.28V6.59H1.27C.46 8.21 0 10.05 0 12s.46 3.79 1.27 5.41l4.01-3.13z" fill="#FBBC05" />
                    <path d="M12 4.77c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.27 6.59l4.01 3.13c.95-2.84 3.6-4.95 6.72-4.95z" fill="#EA4335" />
                  </svg>
                  <span>Masuk dengan Google Workspace Kampus</span>
                </button>

                {/* SEB strip */}
                <div className="mt-space-md flex items-center justify-between rounded-lg bg-background p-space-sm">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-action">
                      terminal
                    </span>
                    <span className="text-body-sm text-on-surface-variant">
                      Konfigurasi Safe Exam Browser (.seb)
                    </span>
                  </div>
                  <span className="flex items-center gap-1 text-label-sm font-medium text-on-surface-variant" title="Menyusul">
                    Unduh Kunci (menyusul)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Helpdesk */}
          <div
            id="helpdesk"
            className="mb-space-lg mt-space-xl grid grid-cols-1 gap-space-lg rounded-xl bg-surface-container-lowest p-space-lg pt-space-lg shadow-elev-1 md:grid-cols-3"
          >
            {HELPDESK.map((h) => (
              <div key={h.title} className="flex items-start gap-space-sm">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high">
                  <span className={cn('material-symbols-outlined text-[22px]', h.tone)}>
                    {h.icon}
                  </span>
                </div>
                <div>
                  <h4 className="text-title-md text-on-surface">{h.title}</h4>
                  <p className="mt-1 text-body-sm text-on-surface-variant">{h.desc}</p>
                  <div className="mt-2 flex items-center gap-3">
                    {h.foot.map((f, i) => (
                      <span
                        key={f}
                        className={cn(
                          'text-label-sm',
                          i < 2 && h.foot.length === 2 ? 'font-semibold text-action' : 'text-on-surface-variant',
                        )}
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="flex flex-col items-center justify-between gap-2 px-space-sm text-on-surface-variant sm:flex-row sm:text-left">
            <p className="text-label-sm">
              © 2024 Universitas Digital Nusantara. Hak Cipta Dilindungi Undang-Undang.
            </p>
            <div className="flex items-center gap-space-md text-label-sm">
              <a href="#" className="transition-colors hover:text-action">
                Panduan Peserta Ujian
              </a>
              <span>•</span>
              <a href="#" className="transition-colors hover:text-action">
                Kebijakan Privasi Asesmen
              </a>
              <span>•</span>
              <a href="#" className="transition-colors hover:text-action">
                Status Jaringan Kampus
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
