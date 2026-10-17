/**
 * Per-request context: who is calling, plus the singletons the resolvers
 * share (Prisma, Redis). Created once per request by the fetch adapter.
 */
import type { Role } from '@cbt/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { prisma } from '@cbt/db'
import type Redis from 'ioredis'
import { redis } from '@/server/redis'

export type SessionUser = {
  id: string
  name: string
  role: Role
  nim: string | null
}

export type Context = {
  user: SessionUser | null
  prisma: typeof prisma
  redis: Redis
  ip: string | null
}

/**
 * Session identity from the NextAuth JWT (PRD §4.8 — Credentials provider
 * for the MVP; swapping in Keycloak/SAML later only changes server/auth.ts,
 * not this contract).
 *
 * The JWT carries id/nim/role, so the hot path pays ZERO extra DB reads.
 * Ceiling: a role change applies here only after token refresh (8h maxAge
 * or an update trigger) — but every privileged WRITE path re-verifies
 * against the DB live (assertCourseAccess, requireAttemptSnapshot, proctor
 * session scope), so token staleness never widens a privilege.
 */
async function resolveUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions)
  const u = session?.user
  return u ? { id: u.id, name: u.name ?? '', role: u.role, nim: u.nim } : null
}

/** Extract the client IP — behind the campus proxy/LB, x-forwarded-for wins. */
function clientIp(req: Request): string | null {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    null
  )
}

export async function createTRPCContext({ req }: { req: Request }): Promise<Context> {
  return {
    user: await resolveUser(),
    prisma,
    redis,
    ip: clientIp(req),
  }
}
