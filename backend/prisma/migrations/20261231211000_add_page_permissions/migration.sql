-- Phase 8: Per-page access permissions for RESTRICTED sharing ACLs
CREATE TABLE IF NOT EXISTS "page_permissions" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "granted_by_id" UUID,
    "role" "WorkspaceRole" NOT NULL DEFAULT 'VIEWER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "page_permissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "page_permissions_page_id_user_id_key" ON "page_permissions"("page_id", "user_id");
CREATE INDEX IF NOT EXISTS "page_permissions_user_id_idx" ON "page_permissions"("user_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'page_permissions_page_id_fkey') THEN
    ALTER TABLE "page_permissions"
    ADD CONSTRAINT "page_permissions_page_id_fkey"
    FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'page_permissions_user_id_fkey') THEN
    ALTER TABLE "page_permissions"
    ADD CONSTRAINT "page_permissions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'page_permissions_granted_by_id_fkey') THEN
    ALTER TABLE "page_permissions"
    ADD CONSTRAINT "page_permissions_granted_by_id_fkey"
    FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
