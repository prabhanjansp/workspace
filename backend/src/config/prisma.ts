import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/**
 * Attaches explicit Prisma connection pool limits (`connection_limit` and `pool_timeout`)
 * when not already overridden on the Postgres DSN.
 */
export function buildPooledDatabaseUrl(
  rawUrl: string,
  poolMax = env.DATABASE_POOL_MAX,
  poolTimeoutSec = env.DATABASE_POOL_TIMEOUT_SEC,
): string {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', String(poolMax));
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', String(poolTimeoutSec));
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Returns a shared PrismaClient instance when DATABASE_URL is configured.
 * Returning null when unconfigured allows Phase 0 health checks and unit tests
 * to boot cleanly before a database container is running.
 */
export function getPrismaClient(): PrismaClient | null {
  if (!env.DATABASE_URL) {
    return null;
  }

  if (!globalForPrisma.prisma) {
    const pooledUrl = buildPooledDatabaseUrl(env.DATABASE_URL);
    globalForPrisma.prisma = new PrismaClient({
      datasources: { db: { url: pooledUrl } },
      log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  return globalForPrisma.prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.prisma) {
    await globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
  }
}
