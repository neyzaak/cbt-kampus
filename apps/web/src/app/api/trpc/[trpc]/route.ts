/**
 * App Router tRPC endpoint — all client traffic enters here
 * (fetch adapter; GET for queries, POST for mutations).
 *
 * Live updates (proctor grid, broadcasts) later ride the dedicated WS
 * gateway (Sprint 5) — this handler stays request/response only.
 */
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createTRPCContext } from '@/server/api/context'
import { appRouter } from '@/server/api/root'

function handler(req: Request) {
  return fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ req }),
  })
}

export { handler as GET, handler as POST }
