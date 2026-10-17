'use client'

/**
 * Client-side tRPC bindings + provider (PRD §2: end-to-end type safety).
 * `api` is the typed client every component imports; TRPCProvider mounts
 * once in app/layout.tsx (wired at Sprint 0 scaffold execution).
 */
import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createTRPCReact } from '@trpc/react-query'
import { httpBatchLink } from '@trpc/client'
import superjson from 'superjson'
import type { AppRouter } from '@/server/api/root'

export const api = createTRPCReact<AppRouter>({})

function getBaseUrl() {
  if (typeof window !== 'undefined') return '' // browser: same origin
  return process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
}

export function TRPCProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false },
        },
      }),
  )

  const [trpcClient] = useState(() =>
    api.createClient({
      links: [
        httpBatchLink({
          url: `${getBaseUrl()}/api/trpc`,
          transformer: superjson,
          // No manual headers: the httpOnly NextAuth session cookie rides
          // along same-origin by default (see server/api/context.ts).
        }),
      ],
    }),
  )

  return (
    <api.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </api.Provider>
  )
}
