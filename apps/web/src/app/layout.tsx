import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Inter, JetBrains_Mono, Newsreader } from 'next/font/google'
import Script from 'next/script'
import './globals.css'
import { TRPCProvider } from '@/api/trpc'
import { NextAuthProvider } from '@/components/auth/session-provider'

/* Font di-host sendiri oleh next/font (tanpa CDN). */
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const newsreader = Newsreader({ subsets: ['latin'], variable: '--font-newsreader' })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' })

export const metadata: Metadata = {
  title: 'CBT Kampus',
  description: 'Sistem Ujian Berbasis Komputer — ujian kampus, aman dan ter-scale.',
}

/**
 * Root layout — mounts the two client providers once:
 * NextAuthProvider (next-auth session) + TRPCProvider (typed API client).
 * Script theme-init menyinkronkan class .dark sebelum paint agar tidak berkedip.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${newsreader.variable} ${jetbrains.variable} min-h-dvh bg-background font-sans text-foreground antialiased`}
      >
        <Script id="theme-init" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;var c=document.documentElement.classList;d?c.add('dark'):c.remove('dark')}catch(e){}`}
        </Script>
        <NextAuthProvider>
          <TRPCProvider>{children}</TRPCProvider>
        </NextAuthProvider>
      </body>
    </html>
  )
}
