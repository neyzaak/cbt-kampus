import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { headers } from 'next/headers'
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
 *
 * Tema: `.dark` ditempel ke <html> SEBELUM paint (localStorage, fallback
 * preferensi sistem) sehingga tak ada kedipan terang → gelap. Script
 * inline wajib ber-nonce (CSP strict di middleware).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  const nonce = headers().get('x-nonce') ?? undefined
  const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
        <NextAuthProvider>
          <TRPCProvider>{children}</TRPCProvider>
        </NextAuthProvider>
      </body>
    </html>
  )
}
