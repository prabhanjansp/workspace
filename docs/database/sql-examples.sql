-- ============================================================================
-- WorkSpace SQL Reference Examples (INSERT, SELECT, JOIN, UPDATE, DELETE,
-- Transactions, Recursive Tree CTEs, Full-Text Search & EXPLAIN ANALYZE)
-- ============================================================================

-- 1. TRANSACTION: Create workspace, assign OWNER, create welcome root page, log activity
BEGIN;

WITH new_ws AS (
  INSERT INTO workspaces (name, slug, icon, owner_id)
  VALUES ('Product Design', 'product-design', 'compass', '11111111-1111-1111-1111-111111111111')
  RETURNING id, owner_id
),
add_owner AS (
  INSERT INTO workspace_members (workspace_id, user_id, role)
  SELECT id, owner_id, 'OWNER' FROM new_ws
),
welcome_page AS (
  INSERT INTO pages (workspace_id, created_by_id, last_edited_by_id, title, plain_text, sort_order)
  SELECT id, owner_id, owner_id, 'Welcome to Product Design', 'Start writing your specs here.', 1000
  FROM new_ws
  RETURNING id, workspace_id, created_by_id
)
INSERT INTO activity_logs (workspace_id, actor_id, page_id, action, entity_type, entity_id, metadata)
SELECT workspace_id, created_by_id, id, 'WORKSPACE_CREATED', 'workspace', workspace_id, '{"seed":true}'::jsonb
FROM welcome_page;

COMMIT;

-- 2. RECURSIVE CTE: Fetch nested page tree & compute depth/path breadcrumbs
WITH RECURSIVE page_tree AS (
  SELECT id, parent_id, title, sort_order, 0 AS depth, ARRAY[sort_order] AS path_order
  FROM pages
  WHERE workspace_id = '22222222-2222-2222-2222-222222222222'
    AND parent_id IS NULL
    AND is_archived = FALSE
  UNION ALL
  SELECT p.id, p.parent_id, p.title, p.sort_order, pt.depth + 1, pt.path_order || p.sort_order
  FROM pages p
  INNER JOIN page_tree pt ON p.parent_id = pt.id
  WHERE p.is_archived = FALSE
)
SELECT id, parent_id, title, depth
FROM page_tree
ORDER BY path_order;

-- 3. JOIN: List workspace members with user display info and favorite page count
SELECT
  wm.role,
  u.id AS user_id,
  u.display_name,
  u.email,
  COUNT(f.id) AS favorite_count
FROM workspace_members wm
INNER JOIN users u ON u.id = wm.user_id
LEFT JOIN favorites f ON f.user_id = u.id
WHERE wm.workspace_id = '22222222-2222-2222-2222-222222222222'
GROUP BY wm.role, u.id, u.display_name, u.email
ORDER BY wm.role, u.display_name;

-- 4. OPTIMISTIC CONCURRENCY UPDATE: Increment version only if caller version matches
UPDATE pages
SET
  title = 'Updated Architecture Spec',
  plain_text = 'Updated content body...',
  version = version + 1,
  updated_at = NOW()
WHERE id = '33333333-3333-3333-3333-333333333333'
  AND version = 3
RETURNING id, version, updated_at;

-- 5. FULL-TEXT SEARCH WITH RANKING & WORKSPACE AUTHORIZATION CHECK
SELECT
  p.id,
  p.title,
  ts_rank(p.search_vector, websearch_to_tsquery('english', 'optimistic concurrency')) AS rank,
  ts_headline('english', p.plain_text, websearch_to_tsquery('english', 'optimistic concurrency')) AS snippet
FROM pages p
INNER JOIN workspace_members wm ON wm.workspace_id = p.workspace_id
WHERE wm.user_id = '11111111-1111-1111-1111-111111111111'
  AND p.workspace_id = '22222222-2222-2222-2222-222222222222'
  AND p.is_archived = FALSE
  AND p.search_vector @@ websearch_to_tsquery('english', 'optimistic concurrency')
ORDER BY rank DESC
LIMIT 20;

-- 6. SAFE DELETE: Permanently delete only archived pages inside authorized workspace
DELETE FROM pages
WHERE id = '33333333-3333-3333-3333-333333333333'
  AND workspace_id = '22222222-2222-2222-2222-222222222222'
  AND is_archived = TRUE;

-- 7. PERFORMANCE ANALYSIS EXERCISE: Verify GIN index usage instead of Seq Scan
EXPLAIN ANALYZE
SELECT id, title
FROM pages
WHERE workspace_id = '22222222-2222-2222-2222-222222222222'
  AND search_vector @@ to_tsquery('english', 'postgresql & indexing');
