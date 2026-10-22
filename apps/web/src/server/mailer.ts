/**
 * Mailer — SMTP out (nodemailer). Dev: Mailpit di docker-compose
 * (smtp://localhost:1025, UI :8025 menangkap SEMUA penerima). Produksi:
 * wajib SMTP_URL (host ber-auth); tanpa env, kirim dilog-dan-dilewati —
 * kegagalan email TIDAK boleh menggagalkan mutasi yang memicunya.
 *
 * ponytail: fire-and-forget tanpa queue/retry — jumlah email kecil
 * (notifikasi rilis hasil per kelas, reset 2FA). Queue (BullMQ sudah ada)
 * menyusul bila volume/bounce jadi masalah.
 */
import nodemailer from 'nodemailer'

const FROM = process.env.SMTP_FROM ?? 'CBT Kampus <no-reply@cbt.dev>'

function transport() {
  const url = process.env.SMTP_URL ?? 'smtp://localhost:1025'
  return nodemailer.createTransport(url)
}

export function sendMail(opts: { to: string; subject: string; text: string }): void {
  void transport()
    .sendMail({ from: FROM, to: opts.to, subject: opts.subject, text: opts.text })
    .catch((err) => {
      console.error('[mailer] kirim gagal:', err instanceof Error ? err.message : err)
    })
}

/** Kirim banyak email sekaligus tanpa menahan mutasi. */
export function sendMailBulk(messages: Array<{ to: string; subject: string; text: string }>): void {
  for (const m of messages) sendMail(m)
}
