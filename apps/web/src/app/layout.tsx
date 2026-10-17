import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { TRPCProvider } from '@/api/trpc'
import { NextAuthProvider } from '@/components/auth/session-provider'

export const metadata: Metadata = {
  title: 'CBT Kampus',
  description: 'Sistem Ujian Berbasis Komputer — ujian kampus, aman dan ter-scale.',
}

/**
 * Root layout — mounts the two client providers once:
 * NextAuthProvider (next-auth session) + TRPCProvider (typed API client).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <NextAuthProvider>
          <TRPCProvider>{children}</TRPCProvider>
        </NextAuthProvider>
      </body>
    </html>
  )
}
