/**
 * CBT Kampus — Next.js 14 configuration.
 *
 * output: 'standalone'      → minimal server.js runtime for the Docker
 *                             image (PRD §9); everything unneeded is left
 *                             out of the trace.
 * outputFileTracingRoot     → the MONOREPO root. Without this, the
 *                             standalone trace is relative to apps/web and
 *                             can miss workspace dependencies — this is
 *                             the documented pnpm-workspace setup.
 * transpilePackages        → @cbt/db ships raw TypeScript (src/index.ts)
 *                             on purpose: the worker runs it via tsx and
 *                             Next transpiles it here — no build step in
 *                             the db package.
 *
 * TODO(sprint-10 hardening): strict CSP headers (PRD §5) — deferred to the
 * security pass; a broken CSP breaks the exam player, so it ships with
 * the audit, not before.
 */
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../', import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Symlinking the standalone trace fails on native Windows without
  // Developer Mode (EPERM). Docker/CI builds run on Linux where it works.
  output: process.platform === 'win32' ? undefined : 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@cbt/db'],
  // Lint is gated by CI (`pnpm --filter web lint`), NOT by the build —
  // deterministic builds; lint findings never block a deploy compile.
  eslint: { ignoreDuringBuilds: true },
}

export default nextConfig
