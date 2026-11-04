# CBT Kampus

Sistem Ujian Berbasis Komputer (CBT) untuk kampus — ujian, bank soal, pengawasan, dan nilai, dengan 2FA TOTP opsi per pengguna.

## Stack

- Next.js 14 App Router, TypeScript, Tailwind
- tRPC + Prisma (PostgreSQL, tanpa folder migrasi — `db:push`)
- NextAuth v4 (Credentials + Keycloak OIDC, JWT sesi)
- Redis (rate limit + BullMQ antrean webhook)
- MinIO (berkas media soal)
- Mailpit (SMTP dev) / SMTP produksi

## Struktur cepat

```
apps/web/               Next.js app (login, profil, admin, ujian, paket)
packages/db/            Prisma schema + client
docker-compose.yml      Postgres, Redis, MinIO, Mailpit, Keycloak
docs/integrasi-eksternal.md  peta titik sambung eksternal
```

## Jalankan dev

```bash
# 1. Infrastruktur (Postgres, Redis, MinIO, Mailpit, Keycloak)
docker compose up -d

# 2. Database + bucket media (sentuhan sekali ke mesin baru)
pnpm --filter db db:push
pnpm --filter db db:generate
pnpm --filter web exec tsx scripts/minio-init.ts

# 3. Konfigurasi env (salin dari apps/web/.env.example jika ada, atau buat .env)
#    Wajib: DATABASE_URL, REDIS_URL, NEXTAUTH_URL, NEXTAUTH_SECRET
#    Opsional: KEYCLOAK_* (SSO), SMTP_URL/SMTP_FROM (email), SIAKAD_* (webhook nilai)

# 4. Jalankan web + worker
pnpm --filter web dev -p 3002
pnpm --filter web worker
```

## Fitur utama

- **Login dua tahap**: sandi → TOTP (Google Authenticator/Aegis) atau kode pemulihan
- **2FA opt-in per pengguna** dari tab Profil — QR, kunci manual, 10 kode pemulihan (bcrypt, satu pakai)
- **Escrow admin**: `/admin/pengguna` → "Reset 2FA" (melepas paksa, audit + notifikasi in-app dan email)
- **Ekspor QTI 2.1** per paket soal (`.zip` untuk Moodle dkk.)
- **SSO Kampus** via Keycloak (OIDC) — aktif bila `KEYCLOAK_*` diisi
- **Email keluar** via SMTP (nodemailer, fire-and-forget; dev ditangkap Mailpit `:8025`)
- **Mode gelap** + scrollbar mengikuti tema
- **RBAC per peran**: mahasiswa, dosen, pengawas, admin, super admin

## Integrasi eksternal (tinggal diisi env)

Lihat `docs/integrasi-eksternal.md`. Yang sudah siap pakai env:

| Layanan | Env | Status |
|---------|-----|--------|
| SIAKAD webhook (nilai ujian) | `SIAKAD_WEBHOOK_URL`, `SIAKAD_WEBHOOK_SECRET` | Siap |
| SSO Keycloak | `KEYCLOAK_ISSUER`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET` | Siap |
| Email SMTP | `SMTP_URL`, `SMTP_FROM` | Siap |
| PDDikti/SIAKAD Feeder | Belum ada kredensial | Rencana di dokumen |

## Perintah bawaan

```bash
pnpm --filter web typecheck   # TypeScript
pnpm --filter web lint        # ESLint
pnpm --filter web build       # Build produksi
pnpm --filter db db:push      # Sinkronkan skema ke DB
```

## Lisensi

Tidak ada lisensi ditetapkan saat ini.
