/**
 * NextAuth module augmentation — the session/JWT carry id, nim and role
 * (PRD §3). Without this, `session.user.id` and friends don't type.
 */
import type { DefaultSession } from 'next-auth'
import type { Role } from '@cbt/db'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      nim: string | null
      role: Role
    } & DefaultSession['user']
  }

  interface User {
    id: string
    nim: string | null
    role: Role
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string
    nim: string | null
    role: Role
  }
}
