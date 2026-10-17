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
import { compare as bcryptCompare } from 'bcryptjs'
import { prisma } from '@cbt/db'
import { rateLimit } from '@/server/redis'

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

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          nim: user.nim,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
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
