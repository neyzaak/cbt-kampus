import { PrismaClient } from '@prisma/client'

/**
 * Prisma singleton for the whole workspace.
 *
 * Next.js dev hot-reload re-imports every module on save — without the
 * global guard each reload would open a new connection pool and exhaust
 * max_connections (docker-compose caps dev at 500) within a session of
 * edits. Production keeps a single client per process.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export * from '@prisma/client'
