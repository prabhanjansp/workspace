import type { PrismaClient } from '@prisma/client';

const initializedVectorClients = new WeakSet<PrismaClient>();
const pendingVectorInit = new WeakMap<PrismaClient, Promise<void>>();

/**
 * Ensures pgvector extension, page_chunks vector(384) column, and HNSW cosine index exist
 * safely on both migrated databases and ephemeral CI schemas created via `prisma db push`.
 */
export async function ensureAiVectorInfrastructure(prisma: PrismaClient): Promise<void> {
  if (initializedVectorClients.has(prisma)) {
    return;
  }

  const existing = pendingVectorInit.get(prisma);
  if (existing) {
    return existing;
  }

  const setupPromise = (async () => {
    try {
      await prisma.$executeRawUnsafe(`SELECT pg_advisory_lock(74829104);`);
      await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE "page_chunks"
        ADD COLUMN IF NOT EXISTS "embedding" vector(384);
      `);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "page_chunks_embedding_hnsw_idx"
        ON "page_chunks" USING hnsw ("embedding" vector_cosine_ops);
      `);
      initializedVectorClients.add(prisma);
    } finally {
      await prisma.$executeRawUnsafe(`SELECT pg_advisory_unlock(74829104);`).catch(() => {});
      pendingVectorInit.delete(prisma);
    }
  })();

  pendingVectorInit.set(prisma, setupPromise);
  return setupPromise;
}
