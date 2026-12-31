-- Enable pgvector extension for semantic similarity retrieval
CREATE EXTENSION IF NOT EXISTS vector;

-- Create normalized document chunks table
CREATE TABLE IF NOT EXISTS "page_chunks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "workspace_id" UUID NOT NULL,
  "page_id" UUID NOT NULL,
  "chunk_index" INTEGER NOT NULL,
  "heading" VARCHAR(255),
  "content" TEXT NOT NULL,
  "token_count" INTEGER NOT NULL,
  "content_hash" CHAR(64) NOT NULL,
  "embedding" vector(384),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "page_chunks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "page_chunks_page_id_chunk_index_key" ON "page_chunks"("page_id", "chunk_index");
CREATE INDEX IF NOT EXISTS "page_chunks_workspace_id_page_id_idx" ON "page_chunks"("workspace_id", "page_id");
CREATE INDEX IF NOT EXISTS "page_chunks_embedding_hnsw_idx"
  ON "page_chunks" USING hnsw ("embedding" vector_cosine_ops);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'page_chunks_workspace_id_fkey') THEN
    ALTER TABLE "page_chunks" ADD CONSTRAINT "page_chunks_workspace_id_fkey"
      FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'page_chunks_page_id_fkey') THEN
    ALTER TABLE "page_chunks" ADD CONSTRAINT "page_chunks_page_id_fkey"
      FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Track AI requests, token budgets, and cost estimation per workspace
CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "workspace_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "operation" VARCHAR(64) NOT NULL,
  "provider" VARCHAR(40) NOT NULL,
  "model" VARCHAR(80) NOT NULL,
  "prompt_tokens" INTEGER NOT NULL,
  "completion_tokens" INTEGER NOT NULL,
  "total_tokens" INTEGER NOT NULL,
  "estimated_cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "latency_ms" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_usage_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ai_usage_logs_workspace_id_created_at_idx" ON "ai_usage_logs"("workspace_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "ai_usage_logs_user_id_created_at_idx" ON "ai_usage_logs"("user_id", "created_at" DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_logs_workspace_id_fkey') THEN
    ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_workspace_id_fkey"
      FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_logs_user_id_fkey') THEN
    ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
