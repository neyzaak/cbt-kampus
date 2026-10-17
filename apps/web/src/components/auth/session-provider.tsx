'use client'

/**
 * SessionProvider wrapper — mount ONCE in app/layout.tsx (Sprint 0
 * scaffold execution). Gives client components useSession(); the session
 * cookie is httpOnly, so the client never touches credentials.
 */
import { SessionProvider } from 'next-auth/react'
import type { Session } from 'next-auth'
import type { ReactNode } from 'react'

export function NextAuthProvider({
  children,
  session,
}: {
  children: ReactNode
  session?: Session | null
}) {
  return (
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      {children}
    </SessionProvider>
  )
}
