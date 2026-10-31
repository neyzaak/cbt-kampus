/**
 * NextAuth configuration (PRD §3 roles, §4.8 auth).
 *
 * MVP: Credentials provider against the User model (identifier = NIM or
 * email). TODO(sso): swap the provider for Keycloak/OIDC/SAML — the session
 * contract (id, nim, role) and every consumer below stay untouched.
 *
 * Strategy: JWT sessions. The token carries id/nim/role so middleware
 * (edge, no DB) and the tRPC hot path gate without extra reads. Ceiling:
 * role changes propagate on next token refresh (8h maxAge) — acceptable
 * because privileged WRITE paths (assertCourseAccess, proctor session
 * scope, attempt ownership) re-verify against the DB on every call.
 */
import type { NextAuthOptions } from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import Keycloak from 'next-auth/providers/keycloak'
import { compare as bcryptCompare } from 'bcryptjs'
import { prisma } from '@cbt/db'
import { rateLimit } from '@/server/redis'
import { decryptSecret, verifyTotpWithWindow } from '@/server/totp'

/**
 * SSO Keycloak (OIDC) — aktif hanya bila KEYCLOAK_ISSUER terisi (dev:
 * docker-compose `keycloak` + realm import docker/keycloak/). Kontrak
 * sesi (id/nim/role) TETAP: callback jwt memetakan identitas IdP ke
 * baris User lokal (upsert by email, simpan ssoId) — peran & keaktifan
 * otoritatif dari DB lokal, bukan dari IdP.
 */
const ssoIssuer = process.env.KEYCLOAK_ISSUER
const ssoConfigured = !!(ssoIssuer && process.env.KEYCLOAK_CLIENT_ID && process.env.KEYCLOAK_CLIENT_SECRET)

export const authOptions: NextAuthOptions = {
  session: {
    strategy: 'jwt',
    /** Campus-day lifetime; exam sessions are ≤3h. */
    maxAge: 8 * 60 * 60,
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  providers: [
    Credentials({
      name: 'SIAKAD',
      credentials: {
        identifier: { label: 'NIM atau Email', type: 'text' },
        password: { label: 'Kata Sandi', type: 'password' },
        /** Dua-langkah TOTP — kosong pada langkah pertama. */
        totpCode: { label: 'Kode 2FA', type: 'text' },
        recoveryCode: { label: 'Kode pemulihan', type: 'text' },
      },
      async authorize(credentials, req) {
        const identifier = (credentials?.identifier ?? '').trim()
        const password = credentials?.password ?? ''
        if (!identifier || !password) return null

        // Brute-force throttle per identifier+IP. Fails CLOSED — Redis is a
        // hard dependency of the exam platform anyway (PRD §5); if it's
        // down, logins stopping is consistent with exams stopping.
        const ip =
          req?.headers?.get?.('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
        if (!(await rateLimit('login', `${identifier}:${ip}`, 10, 300))) return null

        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { email: { equals: identifier, mode: 'insensitive' } },
              { nim: identifier },
            ],
          },
        })

        // Every failure branch returns identically — no user enumeration.
        if (!user?.passwordHash || !user.isActive) return null
        const ok = await bcryptCompare(password, user.passwordHash)
        if (!ok) return null

        /*
         * 2FA dua langkah: sandi benar + `totpEnabledAt` → bukan sesi,
         * tapi lempar kode `TOTP_REQUIRED` yang diteruskan client signIn
         * (pesan authorize → query `?error=` → res.error, pola v4.24).
         * Form login lalu meminta kode/kode pemulihan dan kirim ulang.
         */
        if (user.totpEnabledAt) {
          const totpCode = (credentials?.totpCode ?? '').trim()
          const recoveryCode = (credentials?.recoveryCode ?? '').trim().toUpperCase()
          if (!totpCode && !recoveryCode) {
            throw new Error('TOTP_REQUIRED')
          }
          // Budget kode dipool dengan mutasi setup/disable di router user.
          if (!(await rateLimit('totp', user.id, 5, 300))) {
            throw new Error('TOTP_RATE_LIMIT')
          }

          if (totpCode) {
            const step = verifyTotpWithWindow(
              decryptSecret(user.totpSecret ?? ''),
              user.email,
              totpCode,
            )
            if (step == null || (user.totpLastStep != null && step <= user.totpLastStep)) {
              throw new Error('TOTP_FAILED')
            }
            await prisma.user.update({ where: { id: user.id }, data: { totpLastStep: step } })
          } else {
            const hashes = Array.isArray(user.totpRecoveryCodes)
              ? (user.totpRecoveryCodes as string[])
              : []
            let matched = -1
            for (let i = 0; i < hashes.length; i++) {
              if (await bcryptCompare(recoveryCode, hashes[i])) {
                matched = i
                break
              }
            }
            if (matched < 0) throw new Error('TOTP_FAILED')
            const rest = [...hashes]
            rest.splice(matched, 1)
            // Satu pakai — paket berkurang; habis = regen dari tab profil.
            await prisma.user.update({
              where: { id: user.id },
              data: { totpRecoveryCodes: rest },
            })
          }
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          nim: user.nim,
        }
      },
    }),
    // Dipanggil hanya bila env terpasang — komposisi provider dinamis.
    ...(ssoConfigured
      ? [
          Keycloak({
            clientId: process.env.KEYCLOAK_CLIENT_ID!,
            clientSecret: process.env.KEYCLOAK_CLIENT_SECRET!,
            issuer: ssoIssuer!,
          }),
        ]
      : []),
  ],
  callbacks: {
    async jwt({ token, user, account, trigger, session }) {
      if (account?.provider === 'keycloak') {
        // Login SSO: petakan identitas IdP → baris User lokal. Peran &
        // status aktif dibaca dari DB (admin portal tetap otoritatif);
        // akun baru otomatis STUDENT (naikkan peran lewat /admin/pengguna).
        const email = token.email?.toLowerCase()
        if (!email) throw new Error('SSO_EMAIL_MISSING')
        const row = await prisma.user.upsert({
          where: { email },
          update: { ssoId: account.providerAccountId },
          create: {
            email,
            name: token.name ?? email.split('@')[0],
            ssoId: account.providerAccountId,
            role: 'STUDENT',
          },
        })
        if (!row.isActive) throw new Error('SSO_ACCOUNT_DISABLED')
        token.id = row.id
        token.role = row.role
        token.nim = row.nim
      } else if (user) {
        // First sign-in — stamp identity onto the token (§ requirement 2).
        token.id = user.id
        token.role = user.role
        token.nim = user.nim
      }
      if (trigger === 'update' && session?.user) {
        // Client called update() after an admin changed this user's role.
        token.role = session.user.role ?? token.role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id
        session.user.role = token.role
        session.user.nim = token.nim
      }
      return session
    },
  },
}
