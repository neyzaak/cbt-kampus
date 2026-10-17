/**
 * Loads apps/web/.env for STANDALONE tsx processes (seed, worker).
 * Next.js loads .env automatically — tsx does NOT, so without this the
 * seed would crash with "Environment variable not found: DATABASE_URL".
 * Uses Node's stdlib env loader (≥20.12); when the file is absent
 * (containers), real environment variables apply.
 *
 * Import as the FIRST import — ES modules run dependencies in order, and
 * this must execute before @cbt/db instantiates the Prisma client.
 */
import { fileURLToPath } from 'node:url'

try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)))
} catch {
  // no .env file (container/CI) — rely on real environment variables
}
