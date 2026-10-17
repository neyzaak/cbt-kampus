/**
 * NextAuth HTTP endpoints — App Router handler (v4 pattern).
 * GET  /api/auth/session | /api/auth/csrf | /api/auth/providers …
 * POST /api/auth/callback/credentials | /api/auth/signout …
 */
import NextAuth from 'next-auth'
import { authOptions } from '@/server/auth'

const handler = NextAuth(authOptions)

export { handler as GET, handler as POST }
