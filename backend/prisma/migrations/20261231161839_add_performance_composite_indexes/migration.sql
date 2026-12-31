-- CreateIndex
CREATE INDEX IF NOT EXISTS "attachments_workspace_id_status_created_at_idx" ON "attachments"("workspace_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "invitations_workspace_id_status_expires_at_idx" ON "invitations"("workspace_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "pages_workspace_id_is_archived_sort_order_idx" ON "pages"("workspace_id", "is_archived", "sort_order");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "pages_workspace_id_is_archived_last_visited_at_idx" ON "pages"("workspace_id", "is_archived", "last_visited_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "sessions_user_id_revoked_at_expires_at_idx" ON "sessions"("user_id", "revoked_at", "expires_at" DESC);
