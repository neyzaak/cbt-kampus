'use client'

/**
 * ProfileScreen — Profil Pengguna & Hak Akses
 * (referensi: profil_pengajar_proktor).
 *
 * Komponen dumb: semua data masuk lewat props, jadi bisa dipakai dua mode
 * dengan UI identik —
 *   • preview  (/preview/profil): data mock persis reference;
 *   • live     (/profil): data sesi + agregat DB, values yang tidak ada di
 *     schema diberi "—" (jelasin di catatan bawah biodata — bukan stub palsu).
 *
 * Aksi di mode preview hanya menampilkan toast jujur "tidak menyimpan".
 * Di live, tombol aksi demo disembunyikan; "Keluar dari Sesi Ini" panggil
 * next-auth signOut sungguhan.
 */
import { useState, type ReactNode } from 'react'
import { signOut } from 'next-auth/react'
import { api } from '@/api/trpc'
import type { NotifPrefs } from '@/lib/notif-prefs'
import { cn } from '@/lib/utils'
import { TotpPanel, type TotpData } from './totp-panel'

export type BiodataField = {
  label: string
  value: string
  mono?: boolean
  verified?: boolean
  /** Baris bergaya input (ring) seperti WA & Ruang Kerja di reference. */
  ring?: boolean
  prefix?: string
  span2?: boolean
}

export type StatCard = {
  value: string
  label: string
  tone: 'action' | 'pine' | 'ink'
  /** 0–100, null = sembunyikan bar (data live tidak memakai bar palsu). */
  progress?: number | null
}

export type Permission = { title: string; desc: string }
export type Assignment = {
  code: string
  title: string
  sub: string
  roleLabel: string
  roleMeta: string
  primary?: boolean
}
export type LoginSession = { title: string; sub: ReactNode; activeTag?: boolean }

export type ProfileData = {
  mode: 'preview' | 'live'
  breadcrumbLabel: string
  pageTitle: string
  heroChip: string
  name: string
  roleTag?: string
  nipDot: string
  prodi: string
  faculty: string
  email: string
  activeText: string
  authorityTitle?: string
  authorityLevel?: string
  bannerChip: string
  biodataHead: { title: string; sub: string; syncBadge: string }
  biodataNote: string
  fields: BiodataField[]
  assignment?: {
    title: string
    sub: string
    badge: string
    rows: Assignment[]
  } | null
  permissions: Permission[]
  stats: StatCard[]
  statYear: string
  integrity?: { title: string; sub: string }
  historyCount: number
  /** Baris tab "Riwayat Ujian" (mahasiswa); null = tab tetap stub. */
  history?: Array<{ title: string; when: string; status: string; score: string }> | null
  device: LoginSession
  authenticator: LoginSession | null
  securityBadge: string
  updatedNote: ReactNode
  /** Preferensi notifikasi in-app milik sendiri (tab uts — nilai awal). */
  notifPrefs: NotifPrefs
  /** Status 2FA pemilik akun; null = mode preview (panel demo). */
  totp?: TotpData | null
  /** Kontak mandiri yang boleh disunting pemilik (live mode) —
   *  null/undefined = bagian input tidak dirender. */
  editable?: {
    name: string
    prodi?: string
    phone?: string
    workplace?: string
  } | null
}

const TABS = [
  { icon: 'account_box', label: 'Biodata & Akademik' },
  { icon: 'security', label: 'Keamanan & Autentikasi 2FA' },
  { icon: 'history_edu', label: 'Riwayat Ujian' },
  { icon: 'tune', label: 'Notifikasi & Preferensi Sistem' },
]

function initials(name: string) {
  return name
    .split(' ')
    .filter((w) => w && !/^(dr|prof|dr\.|prof\.)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

const STAT_TONE: Record<StatCard['tone'], string> = {
  action: 'text-action',
  pine: 'text-pine',
  ink: 'text-on-surface',
}

export function ProfileScreen(data: ProfileData) {
  const [tab, setTab] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const preview = data.mode === 'preview'
  function flashToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }
  function demoAction() {
    setToast('Mode preview — aksi demo tidak menyimpan apa pun.')
    setTimeout(() => setToast(null), 2600)
  }

  // ── Biodata mandiri (nama/prodi/phone/ruang kerja) ──────────────────────
  const [bioForm, setBioForm] = useState(data.editable ?? null)
  const [bioSaving, setBioSaving] = useState(false)
  const saveBio = api.user.updateProfile.useMutation()
  async function saveBiodata() {
    if (!bioForm) return
    setBioSaving(true)
    try {
      await saveBio.mutateAsync({
        name: bioForm.name.trim() || undefined,
        prodi: bioForm.prodi?.trim() ?? '',
        phone: bioForm.phone?.trim() ?? '',
        workplace: bioForm.workplace?.trim() ?? '',
      })
      setToast('Biodata tersimpan.')
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Gagal menyimpan.')
    } finally {
      setBioSaving(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  // ── Preferensi notifikasi (tab Notifikasi & Preferensi Sistem) ──────────
  const [prefs, setPrefs] = useState<NotifPrefs>(data.notifPrefs)
  const [prefsSaving, setPrefsSaving] = useState(false)
  const savePref = api.user.updateNotifPrefs.useMutation()
  async function saveNotifPrefs() {
    if (preview) {
      demoAction()
      return
    }
    setPrefsSaving(true)
    try {
      await savePref.mutateAsync(prefs)
      setToast('Preferensi notifikasi tersimpan.')
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Gagal menyimpan.')
    } finally {
      setPrefsSaving(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  const biodataPanel = (
    <>
      {/* Informasi Data Pengajar */}
      <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
        <div className="flex items-center justify-between pb-space-sm">
          <div className="flex items-center gap-space-sm">
            <div className="flex size-8 items-center justify-center rounded-lg bg-surface-container-high text-action">
              <span className="material-symbols-outlined text-[18px]">person_outline</span>
            </div>
            <div>
              <h3 className="text-title-md text-on-surface">{data.biodataHead.title}</h3>
              <p className="text-body-sm text-on-surface-variant">{data.biodataHead.sub}</p>
            </div>
          </div>
          {data.biodataHead.syncBadge && (
            <span className="inline-flex items-center gap-1 rounded bg-secondary-container/30 px-2 py-0.5 text-label-sm text-pine">
              <span className="material-symbols-outlined text-[14px]">cloud_done</span>
              {data.biodataHead.syncBadge}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
          {data.fields.map((f, i) => (
            <div key={i} className={cn('flex flex-col gap-1', f.span2 && 'sm:col-span-2')}>
              <label className="font-medium text-label-sm text-on-surface-variant">
                {f.label}
              </label>
              {f.ring ? (
                <div className="flex h-11 items-center rounded-lg bg-surface-container-lowest text-on-surface ring-1 ring-outline-variant/40">
                  {f.prefix && <span className="mr-2 text-on-surface-variant">{f.prefix}</span>}
                  <span className="px-space-md text-body-md">{f.value}</span>
                </div>
              ) : (
                <div className="flex h-11 items-center justify-between rounded-lg bg-surface-container-low px-space-md text-on-surface">
                  <span className={cn('text-body-md', f.mono && 'font-mono')}>{f.value}</span>
                  {f.verified && (
                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                      verified
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        {/* Biodata mandiri — nama/kontak yang bisa disunting pemilik akun. */}
        {bioForm && !preview && (
          <div className="flex flex-col gap-space-sm rounded-lg bg-surface-container-low p-space-md">
            <span className="text-label-md font-medium text-on-surface">
              Ubah data mandiri
            </span>
            <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2">
              {(
                [
                  { key: 'name', label: 'Nama Lengkap', placeholder: 'Nama lengkap' },
                  { key: 'prodi', label: 'Program Studi', placeholder: 'mis. Teknik Informatika' },
                  { key: 'phone', label: 'Nomor WhatsApp', placeholder: 'mis. +62 812…' },
                  { key: 'workplace', label: 'Ruang Kerja / Lab', placeholder: 'mis. Lab P-3' },
                ] as const
              ).map((row) => (
                <label key={row.key} className="flex flex-col gap-1">
                  <span className="text-label-sm text-on-surface-variant">{row.label}</span>
                  <input
                    value={bioForm[row.key] ?? ''}
                    placeholder={row.placeholder}
                    onChange={(e) =>
                      setBioForm((prev) =>
                        prev ? { ...prev, [row.key]: e.target.value } : prev,
                      )
                    }
                    className="h-10 rounded-lg bg-surface-container-lowest px-3 text-body-md text-on-surface outline-none ring-1 ring-outline-variant/40 focus:ring-2 focus:ring-action"
                  />
                </label>
              ))}
            </div>
            <div className="flex items-center gap-space-sm">
              <button
                type="button"
                onClick={saveBiodata}
                disabled={bioSaving}
                className="h-9 rounded-full bg-action px-4 text-label-md font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
              >
                {bioSaving ? 'Menyimpan…' : 'Simpan Biodata'}
              </button>
              <span className="text-label-sm text-on-surface-variant">
                {data.roleTag === 'STUDENT'
                  ? 'NIM & status akademik diisi lewat SIAKAD kampus — bukan di sini.'
                  : 'NIDN & jabatan diisi lewat modul kampus (PDDikti) — bukan di sini.'}
              </span>
            </div>
          </div>
        )}
        <div className="mt-1 flex items-start gap-space-sm rounded-lg bg-surface-container-low p-space-sm">
          <span className="material-symbols-outlined mt-0.5 text-[18px] text-on-surface-variant">info</span>
          <p className="text-label-sm leading-relaxed text-on-surface-variant">
            {data.biodataNote}
          </p>
        </div>
      </div>

      {/* Penugasan Pengawas / Mata kuliah diampu */}
      {data.assignment && (
        <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-space-sm">
              <div className="flex size-8 items-center justify-center rounded-lg bg-secondary-container/40 text-pine">
                <span className="material-symbols-outlined text-[18px]">co_present</span>
              </div>
              <div>
                <h3 className="text-title-md text-on-surface">{data.assignment.title}</h3>
                <p className="text-body-sm text-on-surface-variant">{data.assignment.sub}</p>
              </div>
            </div>
            {data.assignment.badge && (
              <span className="rounded-full bg-secondary-container px-2.5 py-1 text-label-sm font-medium text-on-secondary-container">
                {data.assignment.badge}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-space-xs">
            {data.assignment.rows.map((r) => (
              <div
                key={r.title}
                className={cn(
                  'flex items-center justify-between rounded-lg p-space-sm',
                  r.primary ? 'bg-surface-container' : 'bg-surface-container-low',
                )}
              >
                <div className="flex items-center gap-space-sm">
                  <div
                    className={cn(
                      'flex size-10 items-center justify-center text-title-md',
                      r.primary ? 'rounded-lg bg-action text-white' : 'rounded-lg bg-surface-container-high text-on-surface-variant',
                    )}
                  >
                    {r.code}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-label-lg text-on-surface">{r.title}</span>
                    <span className="text-body-sm text-on-surface-variant">{r.sub}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className={cn('block text-label-md', r.primary ? 'text-action' : 'text-on-surface-variant')}>
                    {r.roleLabel}
                  </span>
                  <span className="text-label-sm text-on-surface-variant">{r.roleMeta}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )

  const { icon, label } = TABS[tab]
  // Live: panel TOTP; preview: tetap stub demo (Figma).
  const totpComponent = <TotpPanel totp={data.totp ?? null} showToast={flashToast} />
  const tabPanel = tab === 1 && !preview ? totpComponent : null

  const laterPanels = (
    <div className="rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1 lg:col-span-7">
      <div className="flex items-center gap-space-sm">
        <span className="material-symbols-outlined text-[24px] text-on-surface-variant">
          {icon}
        </span>
        <div>
          <h3 className="text-title-md text-on-surface">{label}</h3>
          <p className="text-body-sm text-on-surface-variant">
            Belum diimplementasikan pada MVP ini — struktur tampilan mengikuti Fase berikutnya.
          </p>
        </div>
      </div>
    </div>
  )

  /**
   * Tab "Notifikasi & Preferensi Sistem" — hanya saklar untuk peristiwa
   * yang benar-benar mengirim notifikasi (rilis hasil & penugasan
   * pengampu). Peran tanpa peristiwa (proktor) dapat catatan jujur.
   */
  const notifRows: Array<{ key: keyof NotifPrefs; label: string; desc: string }> =
    data.roleTag === 'STUDENT'
      ? [
          {
            key: 'resultRelease',
            label: 'Hasil ujian dirilis',
            desc: 'Notifikasi bel saat skor ujianmu dipublikasikan pengampu.',
          },
        ]
      : data.roleTag === 'PROCTOR'
        ? []
        : [
            {
              key: 'lecturerAssign',
              label: 'Penugasan pengampu',
              desc: 'Notifikasi bel saat Anda ditetapkan pengampu mata kuliah.',
            },
          ]

  const notifPanel = (
    <div className="rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1 lg:col-span-7">
      <div className="flex items-center gap-space-sm">
        <span className="material-symbols-outlined text-[24px] text-action">tune</span>
        <div>
          <h3 className="text-title-md text-on-surface">Notifikasi &amp; Preferensi Sistem</h3>
          <p className="text-body-sm text-on-surface-variant">
            Berlaku untuk notifikasi in-app (ikon bel di header) — riwayat penuhnya ada di bel.
          </p>
        </div>
      </div>
      <div className="mt-space-md flex flex-col gap-space-sm">
        {notifRows.length === 0 ? (
          <div className="rounded-lg bg-surface-container-low p-space-md text-body-sm text-on-surface-variant">
            Peran pengawas belum punya peristiwa yang mengirim notifikasi — belum ada yang bisa diatur.
          </div>
        ) : (
          notifRows.map((r) => (
            <label
              key={r.key}
              className="flex items-start justify-between gap-space-md rounded-lg bg-surface-container-low p-space-sm"
            >
              <div className="flex flex-col">
                <span className="text-label-lg text-on-surface">{r.label}</span>
                <span className="text-body-sm text-on-surface-variant">{r.desc}</span>
              </div>
              <input
                type="checkbox"
                checked={prefs[r.key]}
                onChange={(e) => setPrefs({ ...prefs, [r.key]: e.target.checked })}
                className="mt-1 size-4 shrink-0 accent-[#0037b0]"
              />
            </label>
          ))
        )}
        {notifRows.length > 0 && (
          <button
            type="button"
            onClick={() => void saveNotifPrefs()}
            disabled={prefsSaving}
            className="h-9 self-start rounded-full bg-action px-4 text-label-md font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
          >
            {prefsSaving ? 'Menyimpan…' : 'Simpan Preferensi'}
          </button>
        )}
      </div>
    </div>
  )

  const historyPanel = data.history ? (
    <div className="rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1 lg:col-span-7">
      <div className="flex items-center gap-space-sm">
        <span className="material-symbols-outlined text-[24px] text-action">history_edu</span>
        <div>
          <h3 className="text-title-md text-on-surface">Riwayat Ujian</h3>
          <p className="text-body-sm text-on-surface-variant">
            Percobaan dari semua sesi terpublikasi yang Anda ikuti.
          </p>
        </div>
      </div>
      {data.history.length === 0 ? (
        <div className="mt-space-md rounded-lg bg-surface-container-low p-space-md text-body-sm text-on-surface-variant">
          Belum ada riwayat — bergabung ke sesi lewat Ruang Ujian untuk mulai.
        </div>
      ) : (
        <div className="mt-space-md flex flex-col gap-2">
          {data.history.map((h) => (
            <div
              key={h.title + h.when}
              className="flex items-center justify-between gap-space-md rounded-lg bg-surface-container-low p-space-sm"
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-label-md font-semibold text-on-surface">{h.title}</span>
                <span className="text-label-sm text-on-surface-variant">{h.when}</span>
              </div>
              <div className="flex shrink-0 items-center gap-space-sm">
                <span className="text-label-sm text-on-surface-variant">{h.status}</span>
                <span className="text-headline-sm font-bold text-action">{h.score}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  ) : null

  return (
    <div className="mx-auto w-full max-w-[1200px] px-space-md py-space-lg lg:px-space-xl">
      {/* Breadcrumb + judul + aksi */}
      <div className="mb-space-lg flex flex-col justify-between gap-space-sm md:flex-row md:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-space-xs text-label-md text-on-surface-variant">
            <span>Pengaturan Akun</span>
            <span className="material-symbols-outlined text-[14px] text-on-surface-variant">
              chevron_right
            </span>
            <span className="font-medium text-action">{data.breadcrumbLabel}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-space-sm">
            <h1 className="text-headline-lg tracking-tight text-on-surface">{data.pageTitle}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-space-sm py-0.5 text-label-sm text-on-secondary-container shadow-sm">
              <span className="size-1.5 rounded-full bg-pine" />
              {data.heroChip}
            </span>
          </div>
        </div>
        {preview && (
          <div className="flex items-center gap-space-sm">
            <button
              type="button"
              onClick={demoAction}
              className="inline-flex items-center gap-space-xs rounded-lg bg-surface-container px-space-md py-2 text-label-lg text-on-surface shadow-sm transition-all hover:bg-surface-container-high"
            >
              <span className="material-symbols-outlined text-[18px]">badge</span>
              Unduh Kartu Pengawas
            </button>
          </div>
        )}
      </div>

      {/* Banner + identitas */}
      <div className="mb-space-lg overflow-hidden rounded-xl bg-surface-container-lowest shadow-elev-1">
        <div className="relative h-36 w-full overflow-hidden bg-action">
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff_1px,transparent_1px)] opacity-15 [background-size:16px_16px]" />
          <div className="absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl" />
          {/* Chip di pojok kiri-ATAS banner: kanan-bawah bertabrakan dengan
              blok identitas yang ditarik -mt-14 ke atas banner. */}
          <div className="absolute top-3 right-5 flex items-center gap-2 text-label-sm text-white">
            <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
            {data.bannerChip}
          </div>
  </div>
        {/* Baris identitas TIDAK ditarik ke banner lagi: dulu -mt-14 membuat
            nama/badge hitam masuk banner biru (tak terbaca). Hanya avatar
            yang menjorok (-mt-16), teks tetap di bawah garis banner. */}
        {/* Jarak banner -> baris identitas ~20px (pt-5); avatar tidak lagi
            menjorok ke atas (permintaan: beri jarak 20px dari banner). */}
        <div className="relative flex flex-col items-start justify-between gap-space-md px-space-xl pb-space-lg pt-5 md:flex-row md:items-end">
          <div className="flex flex-col items-start gap-space-md sm:flex-row sm:items-end">
            <div className="flex size-28 items-center justify-center rounded-xl bg-action text-white shadow-elev-2">
              <span className="flex size-[104px] items-center justify-center rounded-lg bg-primary-fixed text-headline-lg text-action">
                {initials(data.name)}
              </span>
            </div>
            {/* min-w-0 flex-1: kolom teks bisa menyusut sehingga baris
                NIP/prodi wrap, tidak jalan di bawah kartu Otoritas. */}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-space-xs">
                <h2 className="text-title-lg font-semibold text-on-surface">{data.name}</h2>
                {data.roleTag && (
                  <span className="rounded bg-primary-fixed px-2 py-0.5 text-label-sm font-semibold text-action">
                    {data.roleTag}
                  </span>
                )}
              </div>
              <p className="flex flex-wrap items-center gap-1.5 text-body-sm text-on-surface-variant">
                <span>
                  {data.nipDot} • {data.prodi} • {data.faculty}
                </span>
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-space-md text-body-sm text-on-surface-variant">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant">mail</span>
                  {data.email}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-pine">verified</span>
                  {data.activeText}
                </span>
              </div>
            </div>
          </div>
          {data.authorityLevel && (
            <div className="flex items-center gap-space-sm rounded-lg bg-surface-container-low px-space-md py-space-sm shadow-sm">
              <div className="flex size-9 items-center justify-center rounded-lg bg-surface-container-high text-action">
                <span className="material-symbols-outlined text-[20px]">laptop_mac</span>
              </div>
              <div className="flex flex-col">
                <span className="text-label-sm leading-none text-on-surface-variant">
                  {data.authorityTitle}
                </span>
                <span className="text-label-lg font-semibold text-on-surface">
                  {data.authorityLevel}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tab */}
      <div className="mb-space-lg flex items-center gap-1 overflow-x-auto rounded-xl bg-surface-container-low p-1 shadow-sm">
        {TABS.map((t, i) =>
          i === 2 && !data.history ? null : (
          <button
            key={t.label}
            type="button"
            onClick={() => setTab(i)}
            className={cn(
              'inline-flex items-center gap-space-xs whitespace-nowrap rounded-lg px-space-md py-2 text-label-lg transition-all',
              i === tab
                ? 'bg-surface-container-lowest text-action shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
            )}
          >
            <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
            {t.label}
            {i === 2 && (
              <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-label-sm text-action">
                {data.historyCount}
              </span>
            )}
          </button>
          ))}
        </div>

      {/* Konten: kiri detail, kanan hak akses + statistik + sesi */}
      <div className="mb-space-xl grid grid-cols-1 gap-space-lg lg:grid-cols-12">
        <div className="flex flex-col gap-space-lg lg:col-span-7">
          {tab === 0
            ? biodataPanel
            : tabPanel
              ? tabPanel
              : tab === 2 && historyPanel
                ? historyPanel
                : tab === 3
                  ? notifPanel
                  : laterPanels}
        </div>

        <div className="flex flex-col gap-space-lg lg:col-span-5">
          {/* Peran & Hak Akses */}
          <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-space-sm">
                <div className="flex size-8 items-center justify-center rounded-lg bg-surface-container-high text-action">
                  <span className="material-symbols-outlined text-[18px]">verified_user</span>
                </div>
                <h3 className="text-title-md text-on-surface">Peran &amp; Hak Akses CBT</h3>
              </div>
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant">lock_open</span>
            </div>
            <div className="flex flex-col gap-2">
              {data.permissions.map((p) => (
                <div
                  key={p.title}
                  className="flex items-start gap-space-sm rounded-lg bg-surface-container-low p-2"
                >
                  <span className="material-symbols-outlined mt-0.5 text-[20px] text-pine">
                    check_circle
                  </span>
                  <div className="flex flex-col">
                    <span className="text-label-md font-semibold text-on-surface">{p.title}</span>
                    <span className="text-label-sm text-on-surface-variant">{p.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Statistik */}
          <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-space-sm">
                <div className="flex size-8 items-center justify-center rounded-lg bg-surface-container-high text-action">
                  <span className="material-symbols-outlined text-[18px]">query_stats</span>
                </div>
                <h3 className="text-title-md text-on-surface">Statistik Aktivitas CBT</h3>
              </div>
              <span className="text-label-sm text-on-surface-variant">{data.statYear}</span>
            </div>
            <div className="grid grid-cols-3 gap-space-xs">
              {data.stats.map((s) => (
                <div key={s.label} className="flex flex-col rounded-lg bg-surface-container-low p-3">
                  <span className={cn('text-headline-md font-bold', STAT_TONE[s.tone])}>
                    {s.value}
                  </span>
                  <span className="mt-1 text-label-sm leading-tight text-on-surface-variant">
                    {s.label}
                  </span>
                  {s.progress != null && (
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-action/20">
                      <div className="h-full bg-action" style={{ width: `${s.progress}%` }} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            {data.integrity && (
              <div className="flex items-center justify-between rounded-lg bg-surface-container p-3">
                <div className="flex flex-col">
                  <span className="text-label-md font-medium text-on-surface">
                    {data.integrity.title}
                  </span>
                  <span className="text-label-sm text-on-surface-variant">
                    {data.integrity.sub}
                  </span>
                </div>
                <svg className="h-6 w-20 text-pine" fill="none" viewBox="0 0 80 24">
                  <path
                    d="M2 18L18 14L32 16L46 8L60 11L78 3"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                  />
                </svg>
              </div>
            )}
          </div>

          {/* Sesi Login & Keamanan */}
          <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
            <div className="flex items-center gap-space-sm">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-action">
                <span className="material-symbols-outlined text-[18px]">devices</span>
              </div>
              <div className="flex flex-col items-start gap-1">
                <h3 className="whitespace-nowrap text-title-md text-on-surface">Sesi Login &amp; Keamanan</h3>
                <span className="inline-flex items-center gap-1 rounded bg-secondary-container px-2 py-0.5 text-label-sm font-medium text-on-secondary-container">
                  {data.securityBadge}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-surface-container-low p-space-sm">
              <div className="flex min-w-0 items-center gap-space-sm">
                <span className="material-symbols-outlined shrink-0 text-[24px] text-action">desktop_mac</span>
                <div className="flex min-w-0 flex-col">
                  <div className="flex items-center gap-1">
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-pine" />
                    <span className="text-label-md font-semibold text-on-surface">
                      {data.device.title}
                    </span>
                  </div>
                  <span className="min-w-0 font-mono text-label-sm text-on-surface-variant">
                    {data.device.sub}
                  </span>
                  <span className="text-label-sm font-medium text-pine">
                    {data.device.activeTag === false ? '—' : 'Aktif sekarang'}
                  </span>
                </div>
              </div>
            </div>
            {data.authenticator ? (
              <div className="flex items-center justify-between rounded-lg bg-surface-container p-2">
                <div className="flex items-center gap-space-sm">
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                    phonelink_lock
                  </span>
                  <div className="flex flex-col">
                    <span className="text-label-md text-on-surface">
                      {data.authenticator.title}
                    </span>
                    <span className="text-label-sm text-on-surface-variant">
                      {data.authenticator.sub}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={demoAction}
                  className="text-label-sm font-semibold text-action hover:underline"
                >
                  Konfigurasi
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-space-sm rounded-lg bg-surface-container p-2">
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                  phonelink_lock
                </span>
                <span className="text-label-sm text-on-surface-variant">
                  Autentikasi dua faktor (2FA) — belum tersedia di MVP ini.
                </span>
              </div>
            )}
            {preview ? (
              <button
                type="button"
                onClick={demoAction}
                className="flex w-full items-center justify-center gap-space-xs rounded-lg bg-error-container/40 py-2 font-label-md text-label-md font-semibold text-on-error-container transition-colors hover:bg-error-container px-space-md"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                Keluar dari Semua Sesi Lain
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOut({ redirect: false }).then(() => { window.location.href = '/login' })}
                className="flex w-full items-center justify-center gap-space-xs rounded-lg bg-error-container/40 py-2 font-label-md text-label-md font-semibold text-on-error-container transition-colors hover:bg-error-container px-space-md"
                title="JWT sessions tidak dibagi perangkat — mengakhiri sesi ini saja"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                Keluar dari Sesi Ini
              </button>
            )}
          </div>

          {/* Unduh kartu — sama lebar dengan box di atasnya, rata kanan konten. */}
          {!preview && data.roleTag !== 'STUDENT' && (
            <a
              href="/profil/kartu"
              className="flex items-center justify-center gap-space-xs rounded-xl bg-surface-container px-space-md py-2 text-label-lg text-on-surface shadow-sm transition-all hover:bg-surface-container-high"
            >
              <span className="material-symbols-outlined text-[18px]">badge</span>
              Kartu Pengawas (cetak)
            </a>
          )}
        </div>
      </div>
      <div className="flex flex-col items-center justify-between gap-space-md rounded-xl bg-surface-container-lowest px-space-lg py-space-md shadow-elev-1 sm:flex-row">
        <div className="flex flex-col gap-1 text-on-surface-variant">
          <div className="flex items-center gap-space-sm text-body-sm">
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant">history</span>
            <span className="whitespace-nowrap">{data.updatedNote}</span>
          </div>
          <span className="ml-[26px] whitespace-nowrap text-label-sm">
            Sunting biodata mandiri lewat panel &quot;Ubah data mandiri&quot; di tab Biodata.
          </span>
        </div>
        {preview ? (
          <div className="flex w-full items-center justify-end gap-space-sm sm:w-auto">
            <button
              type="button"
              onClick={demoAction}
              className="rounded-lg bg-surface-container px-space-md py-2 text-label-lg text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Batalkan
            </button>
            <button
              type="button"
              onClick={demoAction}
              className="flex items-center gap-1.5 rounded-lg bg-action px-space-lg py-2 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container"
            >
              <span className="material-symbols-outlined text-[18px]">save</span>
              Simpan Perubahan
            </button>
          </div>
        ) : undefined}
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-inverse-surface px-space-lg py-space-sm text-label-lg text-inverse-on-surface shadow-elev-3"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
