'use client'

/**
 * LoginForm — kredensial SIAKAD, dua langkah bila 2FA aktif. Setelah
 * sukses, arahkan per peran (sesuai matriks RBAC middleware) dan hormati
 * ?callbackUrl.
 *
 * Langkah-1 kirim identifier+password; bila authorize() melempar
 * `TOTP_REQUIRED` (sandi benar, user punya TOTP), tampilkan input kode
 * 6 digit — atau mode kode pemulihan — dan kirim ulang semuanya.
 * authorize() menjalankan bcrypt lagi (±100 ms) sebelum cek kode.
 * Kode selain TOTP_* → pesan generik (tanpa oracle enumerasi).
 */
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { getSession, signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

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

export function LoginForm({ ssoEnabled = false }: { ssoEnabled?: boolean }) {
  const router = useRouter()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  /** null = langkah sandi; true = kode TOTP; false = kode pemulihan. */
  const [awaitTotp, setAwaitTotp] = useState<boolean | null>(null)
  const [code, setCode] = useState('')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await signIn('credentials', {
        redirect: false,
        identifier,
        password,
        ...(awaitTotp !== null
          ? awaitTotp
            ? { totpCode: code }
            : { recoveryCode: code.toUpperCase() }
          : {}),
      })
      if (!res) {
        setError('Gagal menghubungi server. Coba lagi.')
        return
      }
      if (res.error === 'TOTP_REQUIRED') {
        setAwaitTotp(true)
        setCode('')
        return
      }
      if (res.error === 'TOTP_FAILED') {
        setError(
          awaitTotp === false
            ? 'Kode pemulihan salah atau sudah terpakai.'
            : 'Kode salah. Ambil kode terbaru dari aplikasi otentikatormu.',
        )
        return
      }
      if (res.error === 'TOTP_RATE_LIMIT') {
        setError('Terlalu banyak percobaan kode. Tunggu beberapa menit lalu coba lagi.')
        return
      }
      if (res.error) {
        // Satu pesan generik — tanpa oracle enumerasi pengguna.
        setError('NIM/email atau kata sandi salah.')
        return
      }
      setAwaitTotp(null)
      setCode('')
      const session = await getSession()
      const callback = new URLSearchParams(window.location.search).get('callbackUrl')
      router.push(
        callback && callback.startsWith('/') ? callback : homeForRole(session?.user?.role),
      )
    } finally {
      setLoading(false)
    }
  }

  const totpStep = awaitTotp !== null

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
      {!totpStep && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="identifier" className="text-label-lg text-on-surface">
              NIM atau Email
            </Label>
            <Input
              id="identifier"
              autoComplete="username"
              placeholder="21101245678 atau nama@kampus.ac.id"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-label-lg text-on-surface">
              Kata Sandi
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </>
      )}

      {totpStep && (
        <div className="space-y-2">
          <Label htmlFor="totp" className="text-label-lg text-on-surface">
            {awaitTotp ? 'Kode otentikasi' : 'Kode pemulihan'}
          </Label>
          <Input
            id="totp"
            inputMode={awaitTotp ? 'numeric' : 'text'}
            autoComplete="one-time-code"
            placeholder={awaitTotp ? '••••••' : 'Kode pemulihan 10 karakter'}
            value={code}
            onChange={(e) =>
              setCode(awaitTotp ? e.target.value.replace(/\D/g, '').slice(0, 6) : e.target.value)
            }
            className={awaitTotp ? 'text-center font-mono tracking-widest' : 'font-mono'}
            autoFocus
            required
          />
          <button
            type="button"
            className="text-label-sm font-medium text-action hover:underline"
            onClick={() => {
              setAwaitTotp(awaitTotp ? false : true)
              setCode('')
              setError(null)
            }}
          >
            {awaitTotp
              ? 'Ponsel hilang? Pakai kode pemulihan'
              : 'Kembali pakai kode otentikasi'}
          </button>
        </div>
      )}

      {error && (
        <p className="text-body-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button
        type="submit"
        className="w-full"
        disabled={loading || !identifier || !password || (totpStep && code.length === 0)}
      >
        {loading ? 'Memeriksa…' : totpStep ? 'Verifikasi' : 'Masuk'}
      </Button>

      {ssoEnabled && (
        <>
          <div className="flex items-center gap-2 pt-1" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            <span className="text-label-sm text-on-surface-variant">atau</span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            type="button"
            className="h-11 w-full rounded-lg border border-line bg-surface-container-lowest text-body-md font-semibold text-on-surface shadow-elev-1 transition-colors hover:border-outline-variant hover:bg-surface-container"
            disabled={loading}
            onClick={() => {
              const callback = new URLSearchParams(window.location.search).get('callbackUrl')
              // JANGAN kirim kunci callbackUrl berisi undefined — respons
              // NextAuth jadi kosong dan redirect gagal diam-diam.
              void signIn('keycloak', callback && callback.startsWith('/') ? { callbackUrl: callback } : {})
            }}
          >
            <span className="material-symbols-outlined text-[20px] text-action">account_balance</span>
            Masuk via SSO Kampus
          </Button>
        </>
      )}
    </form>
  )
}
