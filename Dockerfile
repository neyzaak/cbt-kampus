# syntax=docker/dockerfile:1
# ============================================================================
# CBT Kampus — production images (PRD §9)
#
#   Web:    docker build -t cbt-kampus/web .
#   Worker: docker build --target worker -t cbt-kampus/worker .
#
# Base: node:20-slim (Debian), NOT alpine — Prisma query engines are
# unreliable on musl; slim is Prisma's documented base and still ~50% of a
# full node image.
#
# pnpm version is pinned by the root package.json `packageManager` field
# (corepack) — same version locally, in CI, and here.
# ============================================================================

# ── deps: install workspace packages + generate the Prisma client ─────────
FROM node:20-slim AS deps
RUN corepack enable
WORKDIR /repo

# Manifests only — maximizes layer caching: source changes never bust this.
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/db/package.json packages/db/
COPY apps/web/package.json apps/web/

# NOTE: no NODE_ENV here — devDeps (typescript, prisma CLI, tsx) must install.
RUN pnpm install --frozen-lockfile

# Prisma client + its linux engine generated ONCE, so both the builder and
# the worker target inherit it through the copied node_modules.
COPY packages/db/prisma ./packages/db/prisma
RUN pnpm --filter @cbt/db db:generate

# ── builder: compile the Next.js app (standalone output) ───────────────────
FROM node:20-slim AS builder
RUN corepack enable
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /repo/node_modules ./node_modules
COPY --from=deps /repo/packages/db/node_modules ./packages/db/node_modules
COPY --from=deps /repo/apps/web/node_modules ./apps/web/node_modules
COPY . .

RUN pnpm --filter web build

# ── runner: minimal Next.js runtime (~<200MB, K8s-ready) ─────────────────
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

# Standalone preserves the monorepo layout (outputFileTracingRoot = repo
# root) → server.js sits at apps/web/server.js; static + public must be
# copied to the SAME relative paths.
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/public ./apps/web/public

USER nextjs
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

# ── worker: the BullMQ consumer (PRD §2 jobs box) ─────────────────────────
# The standalone trace covers only the web server, so the worker target
# keeps the workspace with devDeps (tsx) from the deps stage and runs the
# jobs entry directly. Same image family, different target — one codebase.
FROM node:20-slim AS worker
RUN corepack enable
WORKDIR /repo
ENV NODE_ENV=production

COPY --from=deps /repo/node_modules ./node_modules
COPY --from=deps /repo/packages/db/node_modules ./packages/db/node_modules
COPY --from=deps /repo/apps/web/node_modules ./apps/web/node_modules
COPY . .

USER node
WORKDIR /repo/apps/web
CMD ["node_modules/.bin/tsx", "src/server/jobs/worker.ts"]
