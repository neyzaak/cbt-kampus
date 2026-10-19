/**
 * Route RBAC (PRD §3) — edge middleware, no DB on the hot path.
 *
 *   /exam/*    → STUDENT only
 *   /proctor/* → PROCTOR or ADMIN
 *   /admin/*   → LECTURER or ADMIN
 *
 * NOTE: this is exactly the matrix you specified. SUPER_ADMIN is not on
 * the /admin or /proctor lists — the tRPC layer still admits it everywhere
 * (roleProcedure), so add it to RULES below if ops needs the UI too.
 *
 * Defense in depth: middleware is the page-level gate; every tRPC
 * procedure re-gates by role AND re-verifies scoped access against the DB
 * (course ownership, attempt ownership, session assignment) — a stale
 * token can never widen a privilege.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

/** Role literals only — no @prisma/client import on the edge. */
const RULES: Array<{ prefix: string; roles: readonly string[] }> = [
  { prefix: '/exam', roles: ['STUDENT'] },
  { prefix: '/riwayat', roles: ['STUDENT'] },
  { prefix: '/proctor', roles: ['PROCTOR', 'ADMIN'] },
  { prefix: '/admin', roles: ['LECTURER', 'ADMIN'] },
]

export async function middleware(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  const rule = RULES.find((r) => req.nextUrl.pathname.startsWith(r.prefix))

  // Not logged in → to the login page, back here after.
  if (!token) {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', req.nextUrl.pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Logged in but the role doesn't fit this tree → 403, NOT a login
  // redirect (re-authenticating won't fix permissions).
  if (rule && !rule.roles.includes(String(token.role))) {
    return new NextResponse('Forbidden: peran Anda tidak memiliki akses ke halaman ini.', {
      status: 403,
    })
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/exam/:path*', '/riwayat/:path*', '/proctor/:path*', '/admin/:path*'],
}
