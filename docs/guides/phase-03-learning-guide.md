# Phase 3 Learning Guide — Recursive Hierarchies, Adjacency Lists & Cycle Prevention

This guide explains the recursive data modeling and tree algorithms implemented in **Phase 3**.

---

## Concept 1: Self-Referencing Tables & Tree Assembly

1. **Concept Introduction:** A page inside WorkSpace can contain subpages, which contain further subpages. We model this hierarchy using a **self-referencing foreign key** (`pages.parent_id REFERENCES pages(id)`).
2. **Why It Exists:** Fixed tables like `folders` + `subfolders` cap nesting depth (e.g., max 2 levels). An adjacency list (`parent_id`) supports infinite nesting in one table.
3. **Internal Working:**
   - **Avoid N+1 queries:** Instead of querying `SELECT * FROM pages WHERE parent_id = ?` for every node in a loop, we run **one indexed query** (`WHERE workspace_id = $1 AND is_archived = FALSE ORDER BY sort_order ASC`) using the composite index `pages_tree_idx`.
   - Then `buildPageTree()` (`backend/src/modules/pages/pages.tree.ts`) assembles the nested JSON tree in **$O(N)$ linear time** using a `Map`.
4. **Cycle Prevention (`wouldCreateCycle`):** Moving `Root (A)` under `Grandchild (C)` creates a cycle (`A -> C -> B -> A`). Before committing `parentId`, the backend walks upward from `targetParentId` -> `parentId` to confirm `pageId` never appears in the destination's ancestor chain.
5. **Safe Restore From Trash:** If `Parent A` and `Child B` are archived together at timestamp `T`, restoring `Parent A` restores `Child B` too—while restoring `Child B` alone when `Parent A` remains in Trash promotes `Child B` cleanly to workspace root (`parentId = null`) so it never disappears into an invisible archived parent!
6. **Common Mistakes:**
   - Issuing recursive SQL queries from React one folder at a time (N+1 waterfall).
   - Allowing `PATCH /pages/:id` to accept a `parentId` belonging to a different workspace (cross-tenant hierarchy leak).
   - Allowing permanent deletion before soft-archiving.
7. **Hands-On Exercise (Attempt Independently):**
   - **Objective:** Write a PostgreSQL `WITH RECURSIVE` query (or service method) that computes the **total descendant count** under a given `pageId` directly in SQL, and compare `EXPLAIN ANALYZE` against our $O(N)$ in-memory approach.
8. **Review Questions:**
   - Why do we store `sort_order` as `DOUBLE PRECISION` (`Float`) spaced by `1000` instead of dense integers `1, 2, 3`?
   - What happens if `Child B` was archived individually yesterday, and today `Parent A` is archived and immediately restored?
   - Why does `createRequirePageRole` check `page.workspaceId` against `workspace_members` on every `/pages/:pageId` request?
