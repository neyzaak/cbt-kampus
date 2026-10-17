/**
 * tRPC initialization — the single place server-side procedures are born.
 * Every router composes these primitives; nothing else may call initTRPC.
 */
import { initTRPC, TRPCError } from '@trpc/server'
import superjson from 'superjson'
import type { Role } from '@cbt/db'
import type { Context } from './context'

const t = initTRPC.context<Context>().create({
  // Date passes through losslessly; slightly compresses payloads too.
  transformer: superjson,
})

/** Unauthenticated queries (health, public pages) — nothing sensitive. */
export const publicProcedure = t.procedure

/** Must be logged in. Role gates below add the PRD §3 matrix. */
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' })
  }
  return next({ ctx: { ...ctx, user: ctx.user } })
})

/**
 * Must be logged in AND hold one of the given roles (PRD §3).
 * Applied at procedure definition, so a stub can never ship unprotected —
 * the gate exists before the logic does.
 */
export const roleProcedure = (roles: Role[]) =>
  protectedProcedure.use(async ({ ctx, next }) => {
    if (!roles.includes(ctx.user.role)) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Insufficient role' })
    }
    return next()
  })

export const router = t.router
export const mergeRouters = t.mergeRouters
