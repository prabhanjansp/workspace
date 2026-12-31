import type { PrismaClient } from '@prisma/client';

const initializedClients = new WeakSet<PrismaClient>();
const pendingInit = new WeakMap<PrismaClient, Promise<void>>();

/**
 * Ensures PostgreSQL GIN indexes and the weighted tsvector trigger exist even on ephemeral
 * databases bootstrapped via `prisma db push` (CI/test environments) without running SQL files.
 */
export async function ensureFtsInfrastructure(prisma: PrismaClient): Promise<void> {
  if (initializedClients.has(prisma)) {
    return;
  }

  const existingPromise = pendingInit.get(prisma);
  if (existingPromise) {
    return existingPromise;
  }

  const setupPromise = (async () => {
    try {
      await prisma.$executeRawUnsafe(`SELECT pg_advisory_lock(74829103);`);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "pages_search_vector_gin_idx"
        ON "pages" USING GIN ("search_vector");
      `);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "database_cells_value_gin_idx"
        ON "database_cells" USING GIN ("value");
      `);
      await prisma.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION pages_search_vector_trigger() RETURNS trigger AS $$
        BEGIN
          NEW.search_vector :=
            setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
            setweight(to_tsvector('english', COALESCE(NEW.plain_text, '')), 'B');
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
      `);
      await prisma.$executeRawUnsafe(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_trigger WHERE tgname = 'pages_search_vector_update'
          ) THEN
            CREATE TRIGGER pages_search_vector_update
            BEFORE INSERT OR UPDATE OF "title", "plain_text" ON "pages"
            FOR EACH ROW EXECUTE FUNCTION pages_search_vector_trigger();
          END IF;
        END $$;
      `);
      await prisma.$executeRawUnsafe(`
        UPDATE "pages"
        SET "search_vector" =
          setweight(to_tsvector('english', COALESCE("title", '')), 'A') ||
          setweight(to_tsvector('english', COALESCE("plain_text", '')), 'B')
        WHERE "search_vector" IS NULL;
      `);
      initializedClients.add(prisma);
    } finally {
      await prisma.$executeRawUnsafe(`SELECT pg_advisory_unlock(74829103);`).catch(() => {});
      pendingInit.delete(prisma);
    }
  })();

  pendingInit.set(prisma, setupPromise);
  return setupPromise;
}
