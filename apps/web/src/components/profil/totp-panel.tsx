'use client'
/**
 * TotpPanel — tab "Keamanan & Autentikasi 2FA" (live mode). Opt-in TOTP:
 *
 *  belum aktif → tombol Aktifkan → QR + kunci manual → masukkan kode 6
 *  digit → daftar 10 kode pemulihan (dilihat SEKALI, tersimpan bcrypt).
 *
 *  aktif → chip status + sisa kode pemulihan, [Nonaktifkan] &
 *  [Regenerasi kode pemulihan], keduanya minta kode 6 digit teratas.
 *
 * Semua mutasi memakai budget rate `totp` (5/5 menit) yang sama dengan
 * authorize() — spam kode di panel juga mengunci login kodenya sendiri.
 */
import { useState } from 'react'
import QRCode from 'qrcode'
import { api } from '@/api/trpc'

/** Status 2FA yang dikirim server ke panel — tanpa secret, bukan bitfield. */
export type TotpData = { enabled: boolean; recoveryRemaining: number } | null

export function TotpPanel({
  totp,
  showToast,
}: {
  totp: TotpData
  showToast: (msg: string) => void
}) {
  // Prioritas lokal (hasil mutasi) — halaman server tidak mengecek
  // refetch client, jadi panel mengelola statusnya sendiri sampai reload.
  const [local, setLocal] = useState<TotpData | null>(null)
  const status = local ?? totp
  const enabled = status?.enabled ?? false
  const remaining = status?.recoveryRemaining ?? 0

  // 'idle' → 'enrolling' (QR tampil) → 'enabled' (baru) / kembali idle
  const [enrolling, setEnrolling] = useState<{ url: string; secret: string } | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [recovery, setRecovery] = useState<string[] | null>(null)

  const finish = (msg: string, codes?: string[]) => {
    showToast(msg)
    setCode('')
    setBusy(false)
    if (codes) {
      setRecovery(codes)
    }
  }

  const start = api.user.totpStart.useMutation({
    async onSuccess(data) {
      setEnrolling({ url: data.url, secret: data.secret })
      setQr(await QRCode.toDataURL(data.url, { margin: 1, width: 176 }))
      setBusy(false)
    },
    onError() {
      showToast('Gagal memulai pendaftaran 2FA.')
      setBusy(false)
    },
  })

  const enable = api.user.totpEnable.useMutation({
    onSuccess(data) {
      setLocal({ enabled: true, recoveryRemaining: 10 })
      setEnrolling(null)
      setQr(null)
      void finish('2FA aktif. Simpan kode penyelamat — hanya tampil sekali.', data.recoveryCodes)
    },
    onError(err) {
      showToast(err.message)
      setBusy(false)
    },
  })

  const disable = api.user.totpDisable.useMutation({
    onSuccess() {
      setLocal({ enabled: false, recoveryRemaining: 0 })
      setEnrolling(null)
      setQr(null)
      void finish('2FA dinonaktifkan.')
    },
    onError(err) {
      showToast(err.message)
      setBusy(false)
    },
  })

  const regen = api.user.totpRegenRecovery.useMutation({
    onSuccess(data) {
      setLocal({ enabled: true, recoveryRemaining: 10 })
      void finish('Kode pemulihan baru. Paket lama hangus.', data.recoveryCodes)
    },
    onError(err) {
      showToast(err.message)
      setBusy(false)
    },
  })

  function claimCode(run: (c: string) => void) {
    if (code.replace(/\d/g, '').length > 0 && code.trim().length !== 6) return
    setBusy(true)
    run(code.trim())
  }

  const inputBox = (
    <div className="flex items-center gap-space-sm">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="••••••"
        className="h-10 w-28 rounded-lg bg-surface-container-lowest text-center font-mono text-body-lg tracking-widest outline-none ring-1 ring-outline-variant/40 focus:ring-2 focus:ring-action"
        aria-label="Kode otentikasi 6 digit"
      />
    </div>
  )

  return (
    <div className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-1">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-space-sm">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-action">
            <span className="material-symbols-outlined text-[18px]">security</span>
          </div>
          <h3 className="text-title-md text-on-surface">Otentikasi Dua Faktor (TOTP)</h3>
        </div>
        {enabled && !recovery && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-space-sm py-0.5 text-label-sm font-medium text-on-primary-container">
            <span className="size-1.5 rounded-full bg-pine" />
            AKTIF
          </span>
        )}
      </div>

      {!enabled && !enrolling && recovery == null && (
        <div className="flex flex-col gap-space-sm">
          <p className="text-body-sm text-on-surface-variant">
            Lapisan sandi kedua: setiap login meminta kode 6 digit dari aplikasi otentikator
            (Google Authenticator, Aegis, 1Password). Dapat dinonaktifkan kapan saja dari tab ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setBusy(true)
              start.mutate()
            }}
            disabled={busy}
            className="self-start rounded-full bg-action px-4 text-label-md font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Menyiapkan…' : 'Aktifkan 2FA'}
          </button>
        </div>
      )}

      {enrolling && (
        <div className="flex flex-col gap-space-sm">
          <div className="flex items-start gap-space-md">
            <img src={qr ?? undefined} alt="Kode QR untuk aplikasi otentikator" className="size-44 shrink-0 rounded-lg bg-white p-1" />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-label-md text-on-surface">Pindai dengan aplikasi otentikatormu, atau masukkan kunci manual:</span>
              <code className="break-all rounded-lg bg-surface-container-low px-2 py-1.5 font-mono text-label-sm text-on-surface">{enrolling.secret}</code>
            </div>
          </div>
          <div className="flex items-center gap-space-sm">
            {inputBox}
            <button
              type="button"
              onClick={() => claimCode((c) => enable.mutate({ code: c }))}
              disabled={busy || code.length !== 6}
              className="self-start rounded-full bg-action px-4 text-label-md font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Memeriksa…' : 'Verifikasi & Aktifkan'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEnrolling(null)
                setCode('')
              }}
              className="self-start rounded-full px-3 py-2 text-label-md text-on-surface-variant hover:bg-surface-container"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {enabled && recovery == null && (
        <div className="flex flex-col gap-space-sm">
          <p className="text-body-sm text-on-surface-variant">
            Kode 6 digit diminta saat login. Sisa kode pemulihan: <strong>{remaining}</strong>{' '}
            {remaining <= 3 && remaining > 0 && '— regenerasi bila menyusut.'}
          </p>
          <div className="flex flex-wrap items-center gap-space-sm">
            {inputBox}
            <button
              type="button"
              onClick={() => claimCode((c) => disable.mutate({ code: c }))}
              disabled={busy || code.length !== 6}
              className="rounded-lg bg-error-container/40 px-space-md py-2 text-label-md font-semibold text-on-error-container transition-colors hover:bg-error-container disabled:opacity-50"
            >
              Nonaktifkan
            </button>
            <button
              type="button"
              onClick={() => claimCode((c) => regen.mutate({ code: c }))}
              disabled={busy || code.length !== 6}
              className="rounded-lg bg-surface-container px-space-md py-2 text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-50"
            >
              Regenerasi kode pemulihan
            </button>
          </div>
        </div>
      )}

      {recovery && (
        <div className="flex flex-col gap-space-sm">
          <p className="text-body-sm text-on-surface">
            Kode pemulihan (dipakai sekali, saat ponsel otentikator hilang). <strong>Simpan sekarang — hanya tampil kali ini.</strong>
          </p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-container-low p-space-md font-mono text-label-lg text-on-surface sm:grid-cols-5">
            {recovery.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <div className="flex items-center gap-space-sm">
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(recovery.join('\n')).then(() => showToast('Kode pemulihan disalin ke clipboard.'))}
              className="rounded-lg bg-surface-container px-space-md py-2 text-label-md text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Salin semua
            </button>
            <button
              type="button"
              onClick={() => {
                setRecovery(null)
                setCode('')
              }}
              className="rounded-full bg-action px-4 text-label-md font-semibold text-white transition-opacity hover:opacity-90"
            >
              Saya sudah menyimpan
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
