/**
 * TOTP 2FA (PRD §4.8) — server-only. Opt-in per user: login normal tanpa
 * 2FA sama seperti sebelumnya; saat `User.totpEnabledAt` terisi, authorize()
 * menuntut kode (dua langkah) menandai kode TOTP / kode pemulihan.
 *
 * Secret disimpan terenkripsi AES-256-GCM kunci turunan APP_SECRET —
 * DB bocor saja tidak cukup untuk membangun kode. Anti-replay memakai
 * `totpLastStep` (time-step 30s): kode yang dipakai harus pada step > itu,
 * jadi kode yang sama (atau step yang sudah konsumsi) ditolak.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import * as OTPAuth from 'otpauth'

// ponytail: kunci dev default — produksi wajib set APP_SECRET; tanpa env
// secret masih ter-lindungi-at-rest ksus hanya terhadap kebocoran DB
// murni, bukan proses host. Upgrade path: KMS/wrap key.
const KEY = createHash('sha256').update(process.env.APP_SECRET ?? 'cbt-dev-app-secret-v1').digest()

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', KEY, iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.')
}

export function decryptSecret(packed: string): string {
  const [iv, tag, enc] = packed.split('.').map((s) => Buffer.from(s, 'base64url'))
  const dec = createDecipheriv('aes-256-gcm', KEY, iv)
  dec.setAuthTag(tag)
  return Buffer.concat([dec.update(enc), dec.final()]).toString('utf8')
}

const ISSUER = 'CBT Kampus'
const PERIOD_S = 30

/** Secret baru — 20 byte (160 bit) base32, standar authenticator. */
export function newTotpSecret(): string {
  return new OTPAuth.Secret({ size: 20 }).base32
}

function totpFor(secretB32: string, label: string) {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: PERIOD_S,
    secret: OTPAuth.Secret.fromBase32(secretB32),
  })
}

/** URL otpauth:// untuk QR (dirender `qrcode`) + kunci manual. */
export function totpUrl(secretB32: string, label: string): string {
  return totpFor(secretB32, label).toString()
}

/** Kode pemulihan cadangan — 10 char hex (acak, tak ambigu saat disalin). */
export function newRecoveryCode(): string {
  return randomBytes(5).toString('hex').toUpperCase()
}

/**
 * Verifikasi kode dengan window ±1 step (±30s skew perangkat), konstanta
 * waktu (timingSafeEqual). Mengembalikan step yang cocok — pemanggil yang
 * menulis `totpLastStep` (ketentuan: step > totpLastStep atau null).
 */
export function verifyTotpWithWindow(secretB32: string, label: string, code: string): number | null {
  const clean = code.replace(/\D/g, '')
  if (clean.length !== 6) return null
  const totp = totpFor(secretB32, label)
  const base = Math.floor(Date.now() / 1000 / PERIOD_S)
  for (const step of [base, base + 1, base - 1]) {
    const expected = totp.generate({ timestamp: step * PERIOD_S * 1000 })
    const ok = timingSafeEqual(Buffer.from(expected), Buffer.from(clean))
    if (ok) return step
  }
  return null
}
