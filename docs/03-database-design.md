# WorkSpace — Complete Database Design (PostgreSQL 16 + Prisma)

**Version:** 1.0.0  
**Last Updated:** 2026-12-31  
**DDL Source:** [schema.sql](../database/schema.sql) | **SQL Examples:** [sql-examples.sql](../database/sql-examples.sql) | **Prisma Schema:** [schema.prisma](../../backend/prisma/schema.prisma)

---

## 1. Normalization & Hybrid JSONB Strategy

### Normal Forms Applied
1. **First Normal Form (1NF):** Atomic columns with no repeating comma-separated lists. Workspace members live in `workspace_members` (not a `member_ids` array on `workspaces`); database cells live in `database_cells` (not one wide table with `col1..col50`).
2. **Second Normal Form (2NF):** Every non-key column depends on the entire primary key. For example, in `workspace_members`, `role` depends on `(workspace_id, user_id)` jointly, while `display_name` stays in `users` and `name` stays in `workspaces`.
3. **Third Normal Form (3NF):** No transitive dependencies. `pages` stores `workspace_id` and `created_by_id` rather than duplicating `owner_email` or `workspace_name`.

### When We Use Relational Columns vs. `JSONB`
- **Relational Columns:** Identity, security credentials, foreign keys, RBAC roles, page hierarchy (`parent_id`), sort order, optimistic locking (`version`), timestamps, and foreign-keyed attachments. Relational constraints enforce referential integrity at the database level.
- **`JSONB` Columns:**
  - `blocks.content`: Tiptap/ProseMirror inline spans, marks (bold, links, colors), and block attributes (callout icon, code language). Schema varies per block type.
  - `database_properties.options`: Select choices, colors, status groups, number format.
  - `database_cells.value`: Typed JSON payload (`{ "text": "..." }`, `{ "number": 42 }`, `{ "optionId": "..." }`, `{ "checked": true }`).
  - `page_versions.snapshot`: Immutable point-in-time full document tree snapshot.
  - `activity_logs.metadata`: Contextual event payload (`{ "fromRole": "VIEWER", "toRole": "EDITOR" }`).

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ sessions : "owns"
    users ||--o{ workspace_members : "joins"
    users ||--o{ workspaces : "owns"
    workspaces ||--o{ workspace_members : "contains"
    workspaces ||--o{ invitations : "sends"
    workspaces ||--o{ pages : "contains"
    pages ||--o{ pages : "nests_under"
    pages ||--o{ blocks : "composed_of"
    blocks ||--o{ blocks : "nests_under"
    pages ||--o{ comments : "receives"
    users ||--o{ comments : "writes"
    users ||--o{ favorites : "stars"
    pages ||--o{ favorites : "starred_by"
    workspaces ||--o{ attachments : "owns"
    pages ||--o{ attachments : "embeds"
    workspaces ||--o{ databases : "hosts"
    pages ||--o| databases : "embeds"
    databases ||--o{ database_properties : "defines"
    databases ||--o{ database_rows : "stores"
    database_rows ||--o{ database_cells : "has"
    database_properties ||--o{ database_cells : "typed_by"
    pages ||--o{ page_versions : "snapshots"
    workspaces ||--o{ activity_logs : "audits"
    users ||--o{ notifications : "receives"
```

---

## 3. Complete 17-Table Specification

### 1. `users`
- **Purpose:** Stores registered user accounts and profile preferences.
- **Columns:** `id` (UUID PK), `email` (CITEXT/VARCHAR(255) UNIQUE NOT NULL), `password_hash` (TEXT NOT NULL), `display_name` (VARCHAR(120) NOT NULL), `avatar_url` (TEXT NULL), `theme_preference` (VARCHAR(16) NOT NULL DEFAULT `'system'`), `email_verified_at` (TIMESTAMPTZ NULL), `created_at` (TIMESTAMPTZ NOT NULL), `updated_at` (TIMESTAMPTZ NOT NULL).
- **Indexes:** Unique index on `LOWER(email)`.
- **Delete Behavior:** Cascading cleanup of sessions/favorites; pages/comments created by a deleted user either preserve authorship attribution via `SET NULL` or cascade if full GDPR purge is explicitly run.
- **Example:** `('018f...-0001', 'ada@workspace.dev', '$argon2id$...', 'Ada Lovelace', NULL, 'dark', ...)`

### 2. `sessions`
- **Purpose:** Tracks authenticated browser/device sessions securely using SHA-256 hashed tokens.
- **Columns:** `id` (UUID PK), `user_id` (UUID FK -> `users.id` NOT NULL), `token_hash` (CHAR(64) UNIQUE NOT NULL), `user_agent` (TEXT NULL), `ip_address` (VARCHAR(64) NULL), `expires_at` (TIMESTAMPTZ NOT NULL), `last_active_at` (TIMESTAMPTZ NOT NULL), `revoked_at` (TIMESTAMPTZ NULL), `created_at` (TIMESTAMPTZ NOT NULL).
- **Indexes:** `(user_id)`, `(expires_at)`, unique `(token_hash)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `users`.
- **Example:** `('018f...-0010', '018f...-0001', '9f86d081...', 'Mozilla/5.0...', '127.0.0.1', '2027-01-07T...', ...)`

### 3. `workspaces`
- **Purpose:** Top-level multi-tenant container isolating pages, databases, files, and members.
- **Columns:** `id` (UUID PK), `name` (VARCHAR(120) NOT NULL), `slug` (VARCHAR(140) UNIQUE NOT NULL), `icon` (VARCHAR(32) NULL), `owner_id` (UUID FK -> `users.id` NOT NULL), `settings` (JSONB NOT NULL DEFAULT `'{}'`), `created_at` (TIMESTAMPTZ NOT NULL), `updated_at` (TIMESTAMPTZ NOT NULL).
- **Indexes:** Unique `(slug)`, `(owner_id)`.
- **Delete Behavior:** `ON DELETE RESTRICT` on `owner_id` (prevents deleting a user while they still solely own active workspaces until ownership transfers or workspaces are deleted).
- **Example:** `('018f...-0100', 'Engineering HQ', 'engineering-hq', 'compass', '018f...-0001', '{"defaultRole":"EDITOR"}')`

### 4. `workspace_members`
- **Purpose:** Join table enforcing RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) per user per workspace.
- **Columns:** `id` (UUID PK), `workspace_id` (UUID FK -> `workspaces.id` NOT NULL), `user_id` (UUID FK -> `users.id` NOT NULL), `role` (`WorkspaceRole` NOT NULL), `joined_at` (TIMESTAMPTZ NOT NULL).
- **Constraints:** `UNIQUE (workspace_id, user_id)`.
- **Indexes:** `(user_id)`, `(workspace_id, role)`.
- **Delete Behavior:** `ON DELETE CASCADE` from both `workspaces` and `users`.
- **Example:** `('018f...-0200', '018f...-0100', '018f...-0001', 'OWNER', '2026-12-31T...')`

### 5. `invitations`
- **Purpose:** Stores pending/accepted email invitations to join a workspace with a target role.
- **Columns:** `id` (UUID PK), `workspace_id` (UUID FK NOT NULL), `inviter_id` (UUID FK -> `users.id` NOT NULL), `email` (VARCHAR(255) NOT NULL), `role` (`WorkspaceRole` NOT NULL), `token_hash` (CHAR(64) UNIQUE NOT NULL), `status` (`InvitationStatus` NOT NULL DEFAULT `'PENDING'`), `expires_at` (TIMESTAMPTZ NOT NULL), `created_at` (TIMESTAMPTZ NOT NULL).
- **Indexes:** `(workspace_id, email)`, unique `(token_hash)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `workspaces` and `users`.
- **Example:** `('018f...-0300', '018f...-0100', '018f...-0001', 'grace@workspace.dev', 'EDITOR', 'e3b0c4...', 'PENDING', ...)`

### 6. `pages`
- **Purpose:** Hierarchical documents inside a workspace supporting nesting, ordering, soft-archiving, optimistic concurrency, and full-text search.
- **Columns:** `id` (UUID PK), `workspace_id` (UUID FK NOT NULL), `parent_id` (UUID FK -> `pages.id` NULL), `created_by_id` (UUID FK -> `users.id` NULL), `last_edited_by_id` (UUID FK -> `users.id` NULL), `title` (VARCHAR(255) NOT NULL DEFAULT `'Untitled'`), `icon` (VARCHAR(64) NULL), `cover_url` (TEXT NULL), `visibility` (`PageVisibility` NOT NULL DEFAULT `'WORKSPACE'`), `sort_order` (DOUBLE PRECISION NOT NULL DEFAULT `0`), `version` (INTEGER NOT NULL DEFAULT `1`), `is_archived` (BOOLEAN NOT NULL DEFAULT `false`), `archived_at` (TIMESTAMPTZ NULL), `plain_text` (TEXT NOT NULL DEFAULT `''`), `search_vector` (`tsvector` NULL), `last_visited_at` (TIMESTAMPTZ NULL), `created_at`, `updated_at`.
- **Indexes:** `(workspace_id, parent_id, is_archived, sort_order)`, GIN `(search_vector)`, `(workspace_id, updated_at DESC)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `workspaces`; `ON DELETE CASCADE` on self-referencing `parent_id` (or reparent on service layer); `ON DELETE SET NULL` on user references.
- **Example:** `('018f...-0400', '018f...-0100', NULL, '018f...-0001', ..., 'Architecture Spec', 'layers', NULL, 'WORKSPACE', 1000, 3, false)`

### 7. `blocks`
- **Purpose:** Structured document blocks belonging to a page, preserving tree nesting, block type, ordering, and JSONB Tiptap content.
- **Columns:** `id` (UUID PK), `page_id` (UUID FK -> `pages.id` NOT NULL), `parent_block_id` (UUID FK -> `blocks.id` NULL), `type` (`BlockType` NOT NULL), `content` (JSONB NOT NULL DEFAULT `'{}'`), `sort_order` (DOUBLE PRECISION NOT NULL DEFAULT `0`), `version` (INTEGER NOT NULL DEFAULT `1`), `created_at`, `updated_at`.
- **Indexes:** `(page_id, parent_block_id, sort_order)`, GIN `(content)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `pages` and `parent_block_id`.
- **Example:** `('018f...-0500', '018f...-0400', NULL, 'HEADING_1', '{"text":[{"type":"text","text":"Overview"}]}', 1000, 1)`

### 8. `comments`
- **Purpose:** Threaded comments attached to a page (and optionally a specific block).
- **Columns:** `id` (UUID PK), `page_id` (UUID FK NOT NULL), `block_id` (UUID FK NULL), `author_id` (UUID FK NOT NULL), `parent_comment_id` (UUID FK NULL), `body` (TEXT NOT NULL), `is_resolved` (BOOLEAN NOT NULL DEFAULT `false`), `created_at`, `updated_at`.
- **Indexes:** `(page_id, created_at)`, `(parent_comment_id)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `pages` and `parent_comment_id`; `ON DELETE SET NULL` from `blocks`.

### 9. `favorites`
- **Purpose:** Per-user starred pages for quick sidebar access.
- **Columns:** `id` (UUID PK), `user_id` (UUID FK NOT NULL), `page_id` (UUID FK NOT NULL), `sort_order` (DOUBLE PRECISION NOT NULL DEFAULT `0`), `created_at`.
- **Constraints:** `UNIQUE (user_id, page_id)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `users` and `pages`.

### 10. `attachments`
- **Purpose:** Metadata and ownership tracking for files stored in S3-compatible object storage.
- **Columns:** `id` (UUID PK), `workspace_id` (UUID FK NOT NULL), `page_id` (UUID FK NULL), `uploader_id` (UUID FK NOT NULL), `object_key` (VARCHAR(512) UNIQUE NOT NULL), `file_name` (VARCHAR(255) NOT NULL), `mime_type` (VARCHAR(128) NOT NULL), `size_bytes` (BIGINT NOT NULL), `status` (`AttachmentStatus` NOT NULL DEFAULT `'PENDING'`), `created_at`.
- **Constraints:** `CHECK (size_bytes > 0 AND size_bytes <= 52428800)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `workspaces`, `ON DELETE SET NULL` from `pages`.

### 11. `databases`
- **Purpose:** Structured Notion-style databases (Table + Kanban views), either embedded in a page or standalone inside a workspace.
- **Columns:** `id` (UUID PK), `workspace_id` (UUID FK NOT NULL), `page_id` (UUID FK UNIQUE NULL), `title` (VARCHAR(255) NOT NULL), `description` (TEXT NULL), `default_view` (VARCHAR(24) NOT NULL DEFAULT `'table'`), `view_config` (JSONB NOT NULL DEFAULT `'{}'`), `created_at`, `updated_at`.
- **Delete Behavior:** `ON DELETE CASCADE` from `workspaces` and `pages`.

### 12. `database_properties`
- **Purpose:** Defines typed columns/schema attributes for a database.
- **Columns:** `id` (UUID PK), `database_id` (UUID FK NOT NULL), `name` (VARCHAR(120) NOT NULL), `type` (`PropertyType` NOT NULL), `options` (JSONB NOT NULL DEFAULT `'{}'`), `sort_order` (DOUBLE PRECISION NOT NULL DEFAULT `0`), `is_primary` (BOOLEAN NOT NULL DEFAULT `false`), `created_at`, `updated_at`.
- **Constraints:** `UNIQUE (database_id, name)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `databases`.

### 13. `database_rows`
- **Purpose:** Individual records/cards inside a database.
- **Columns:** `id` (UUID PK), `database_id` (UUID FK NOT NULL), `created_by_id` (UUID FK NULL), `sort_order` (DOUBLE PRECISION NOT NULL DEFAULT `0`), `is_archived` (BOOLEAN NOT NULL DEFAULT `false`), `created_at`, `updated_at`.
- **Indexes:** `(database_id, is_archived, sort_order)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `databases`, `ON DELETE SET NULL` from `users`.

### 14. `database_cells`
- **Purpose:** Stores the typed JSONB value at the intersection of one `database_row` and one `database_property`.
- **Columns:** `id` (UUID PK), `row_id` (UUID FK NOT NULL), `property_id` (UUID FK NOT NULL), `value` (JSONB NOT NULL DEFAULT `'null'`), `updated_at`.
- **Constraints:** `UNIQUE (row_id, property_id)`.
- **Indexes:** `(property_id)`, GIN `(value)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `database_rows` and `database_properties`.

### 15. `page_versions`
- **Purpose:** Immutable point-in-time document snapshots for Version History & restoration.
- **Columns:** `id` (UUID PK), `page_id` (UUID FK NOT NULL), `version_number` (INTEGER NOT NULL), `title` (VARCHAR(255) NOT NULL), `snapshot` (JSONB NOT NULL), `created_by_id` (UUID FK NULL), `created_at`.
- **Constraints:** `UNIQUE (page_id, version_number)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `pages`.

### 16. `activity_logs`
- **Purpose:** Workspace-scoped audit trail of mutations (member joins, role updates, page archives, restores).
- **Columns:** `id` (UUID PK), `workspace_id` (UUID FK NOT NULL), `actor_id` (UUID FK NULL), `page_id` (UUID FK NULL), `action` (VARCHAR(64) NOT NULL), `entity_type` (VARCHAR(48) NOT NULL), `entity_id` (UUID NOT NULL), `metadata` (JSONB NOT NULL DEFAULT `'{}'`), `created_at`.
- **Indexes:** `(workspace_id, created_at DESC)`, `(page_id, created_at DESC)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `workspaces`, `ON DELETE SET NULL` from `users` and `pages`.

### 17. `notifications`
- **Purpose:** User inbox notifications delivered in-app and via Socket.IO.
- **Columns:** `id` (UUID PK), `recipient_id` (UUID FK NOT NULL), `workspace_id` (UUID FK NULL), `actor_id` (UUID FK NULL), `type` (`NotificationType` NOT NULL), `title` (VARCHAR(255) NOT NULL), `body` (TEXT NULL), `link_path` (VARCHAR(255) NULL), `is_read` (BOOLEAN NOT NULL DEFAULT `false`), `read_at` (TIMESTAMPTZ NULL), `created_at`.
- **Indexes:** `(recipient_id, is_read, created_at DESC)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `users` (`recipient_id`) and `workspaces`.

### 18. `password_reset_tokens` *(Added in Phase 1)*
- **Purpose:** Stores single-use, 15-minute SHA-256 hashed password reset tokens separately from user credential columns so password reset history and expiry checks stay isolated and auditable.
- **Columns:** `id` (UUID PK), `user_id` (UUID FK -> `users.id` NOT NULL), `token_hash` (CHAR(64) UNIQUE NOT NULL), `expires_at` (TIMESTAMPTZ NOT NULL), `used_at` (TIMESTAMPTZ NULL), `created_at` (TIMESTAMPTZ NOT NULL).
- **Indexes:** `(user_id)`, `(expires_at)`, unique `(token_hash)`.
- **Delete Behavior:** `ON DELETE CASCADE` from `users`.
