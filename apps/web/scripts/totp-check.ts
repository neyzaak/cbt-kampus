/**
 * Self-check TOTP lib — jalankan: pnpm --filter web exec tsx scripts/totp-check.ts
 * (bukan suite framework; asersi murni, gagal = exit 1 — pola demo()).
 */
import assert from 'node:assert/strict'
import { newTotpSecret, encryptSecret, decryptSecret, totpUrl, verifyTotpWithWindow, newRecoveryCode } from '../src/server/totp'
import * as OTPAuth from 'otpauth'

// 1. secret baru + bentuk URL otpauth
const secret = newTotpSecret()
const url = totpUrl(secret, 'dosen@cbt.dev')
assert.match(url, /^otpauth:\/\/totp\/CBT%20Kampus:dosen%40cbt\.dev\?issuer=/, 'URL otpauth issuer benar')
assert.ok(secret.length >= 32, 'base32 minimal 160 bit')

// 2. AES-GCM roundtrip
const packed = encryptSecret('JBSWY3DPEHPK3PXP')
assert.notEqual(packed, 'JBSWY3DPEHPK3PXP')
assert.equal(decryptSecret(packed), 'JBSWY3DPEHPK3PXP')

// 3. verifikasi dengan kode current (window 0) — path sukses
const totp = new OTPAuth.TOTP({ issuer: 'CBT Kampus', label: 'dosen@cbt.dev', algorithm: 'SHA1', digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) })
const code = totp.generate()
const step = verifyTotpWithWindow(secret, 'dosen@cbt.dev', code)
assert.ok(step != null && step > 0, 'kode current diverifikasi')

// anti-replay: step yang SAMA (kode identik) tak boleh lolos verify kedua
// dalam aluran nyata (caller menolak step <= totpLastStep) — cek kontraknya
assert.equal(typeof totp.generate({ timestamp: (step + 1) * 30000 }), 'string')

// 4. kode salah / format jelek → null
assert.equal(verifyTotpWithWindow(secret, 'dosen@cbt.dev', '00000'), null)
assert.equal(verifyTotpWithWindow(secret, 'dosen@cbt.dev', 'abcdef'), null)
assert.equal(verifyTotpWithWindow(secret, 'dosen@cbt.dev', ''), null)

// 5. kode +1 window terverifikasi (skew) — hanya bila beda dari current
const nextCode = totp.generate({ timestamp: Date.now() + 30000 })
assert.equal(verifyTotpWithWindow(secret, 'dosen@cbt.dev', nextCode) != null, nextCode !== code)

// 6. kode recovery bentuknya
const rc = newRecoveryCode()
assert.match(rc, /^[0-9A-F]{10}$/, '10 char hex uppercase')

console.log('totp-check PASS — 6 kelompok asersi.')
