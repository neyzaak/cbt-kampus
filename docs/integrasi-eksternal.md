# Peta Integrasi Eksternal — titik sambung & cara menghidupkan

Semua jalur keluar-masuk sistem ke layar kampus. Yang sudah dibangun cukup
**diisi env**; yang belum dibangun ditandai apa yang harus ditambah.

## 1. SIAKAD — kirim nilai ujian (webhook) ✅ SIAP, tinggal env

Sudah berdiri penuh, mode `simulated` bila env kosong (log saja):

- Producer: `dispatchSiakadWebhook()` dipanggil dari `exam.ts`, `grading.ts`
  (2 titik), `proctor.ts`, `sweep.ts` — event `exam.completed`.
- Queue: BullMQ (Redis), at-least-once, 5 percobaan + backoff eksponensial,
  gagal disimpan 7 hari + tombol retry di `/admin/audit` (`listFailedWebhooks`).
- Worker: proses terpisah (`pnpm worker`), processor
  `src/server/jobs/processors/webhook-siakad.ts` — baca ulang skor FINAL dari
  DB (tidak percaya payload), POST ter-sign HMAC-SHA256
  (`x-cbt-signature`) bila secret diset.

**Menghidupkan (tanpa ubah kode):**

```
SIAKAD_WEBHOOK_URL="https://siakad.kampus.ac.id/api/cbt/exam-completed"
SIAKAD_WEBHOOK_SECRET="<rahasia-bersama, HMAC-SHA256>"
```

Kontrak payload lihat header `webhook-siakad.ts` (nim, courseCode, score,
gradedAt, …). SIAKAD wajib menolak payload tanpa signature valid.

## 2. SSO — Keycloak/OIDC ✅ SIAP, tinggal env produksi

Provider NextAuth kondisional: env terisi → tombol SSO muncul & provider
terdaftar. Mapping identitas → baris `User` lokal (upsert by email, simpan
`ssoId`); **peran & status aktif otoritatif dari DB lokal** (akun baru =
STUDENT, dinaikkan lewat `/admin/pengguna`).

**Menghidupkan:** set `KEYCLOAK_ISSUER / KEYCLOAK_CLIENT_ID /
KEYCLOAK_CLIENT_SECRET` mengarah ke IdP produksi; provisioning realm/client
contoh ada di `docker/keycloak/realm-cbt.json` (realm dev).

## 3. Email — SMTP keluar ✅ SIAP, tinggal env

`src/server/mailer.ts` (nodemailer, fire-and-forget, gagal = log saja).
Dev menangkap semua di Mailpit (`:8025`). Terpasang di: salinan email
rilis hasil (bulk, hormati preferensi mute) + reset 2FA oleh admin.

**Menghidupkan:**

```
SMTP_URL="smtps://user:pass@smtp.kampus.ac.id:465"
SMTP_FROM="CBT Kampus <no-reply@kampus.ac.id>"
```

## 4. PDDikti / SIAKAD Feeder — sinkron NIDN/jabatan ❌ BELUM dibangun

Yang sudah jadi titik sambungnya:

- Kolom `User.nim` unik (NIM/NIP satu kolom) — kunci join ke Feeder.
- `User.ssoId` (unique) — subjek IdP kampus bila SSO kampus dipakai.
- Skema berkomentar eksplisit: NIDN & jabatan akademik authoritatif dari
  PDDikti (`packages/db/prisma/schema.prisma` sekitar baris 158).
- Halaman profil menampilkan stub jujur "authoritatif dari PDDikti —
  belum tersambung" (`app/profil/page.tsx`, `user.ts` header).

**Yang harus dibangun saat kredensial ada** (butuh: URL Feeder + token/
username-password aktor + sandbox PDDikti):

1. `src/server/pddikti/client.ts` — klien Feeder (GET data mahasiswa/dosen
   by NIM/NIP); pola ikuti `mailer.ts` (env `PDDIKTI_BASE_URL` + token).
2. Job BullMQ baru `pddikti-sync` (tambah nama job di `worker.ts` processor
   — pola sudah mendukung multi-concern satu antrian) atau sinkron on-demand
   dari `/admin/pengguna` per user.
3. Kolom target: tambah `nidn`, `jabatanAkademik` (nullable) ke `User`
   (`db:push`), isi dari Feeder; profil berhenti menampilkan stub.

Jangan bentangkan kredensial Feeder ke client — jalankan lewat job/route
server-side saja.

## 5. QTI export — tanpa dependensi eksternal ✅ selesai

Route `GET /api/packages/[id]/export-qti` → zip QTI 2.1 untuk Moodle dkk.
Tidak ada titik eksternal.

---

**Ringkas:** SIAKAD-webhook, SSO, email = pasang env → jalan. PDDikti =
satu klien + satu job + dua kolom — dibuat saat kredensial Feeder diterima.
