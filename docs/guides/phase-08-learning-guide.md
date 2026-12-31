# Phase 8 Learning Guide — Page ACLs, Snapshots & Diff Restoration

This guide walks through how **Phase 8** layers per-resource authorization (`page_permissions`), immutable `page_versions` snapshots, and event-driven notifications over an existing multi-tenant workspace model.

---

## Concept 1: Workspace RBAC vs Resource-Level ACLs (`RESTRICTED` Pages)

Up through Phase 7, authorization checked **Workspace Membership (`OWNER` / `ADMIN` / `EDITOR` / `VIEWER`)** alone. Real SaaS tools also support per-document overrides (`Private / Restricted` vs `Workspace` vs `Public Read`):

1. **Workspace Default (`WORKSPACE`):** Inherited role from `workspace_members`.
2. **Restricted (`RESTRICTED`):** Look up `(pageId, userId)` in `page_permissions`:
   - If the caller is neither the workspace `OWNER`, the `page.createdById`, nor listed in `page_permissions`, **every** surface (`GET /pages/:id`, block saves, comments, sidebar tree, full-text search, and activity feed) denies access (`403` or omits the title).
3. **Why Enforce Across Tree & Search Queries Too?** Returning a `RESTRICTED` page's title inside the sidebar navigation tree or search autocomplete even though clicking it gives `403` is a classic **Metadata Disclosure vulnerability**. Filtering with `canUserAccessPage` closes every leak.

---

## Concept 2: Immutable Snapshots vs Event Deltas (`page_versions`)

Why store full reconstructed `{ title, blocks, plainText }` snapshots in `PageVersion` instead of replaying hundreds of partial block patches?

- **O(1) Restoration:** Rebuilding a document at `v12` doesn't risk broken delta chains across past schema changes; restoring atomically swaps active `blocks` inside one `prisma.$transaction`, **while backing up the current live state first** so even a wrong restore is reversible!
- **Avoiding Autosave Bloat:** Autosave fires frequently during typing. Recording automatic checkpoints only when `>= 30s` have elapsed since the previous snapshot — plus manual `"Save version"` milestones — balances safety with lean PostgreSQL storage.
- **LCS Line Diff (`versions.diff.ts`):** Extracting readable lines (`extractSnapshotLines`) and running Longest Common Subsequence (`computeLineDiff`) highlights exact `+ added` / `- removed` sections between live prose and any checkpoint cleanly in plain JSON without runtime diff library bloat.

---

## Hands-On Exercise (Attempt Independently)

1. **Objective:** Add a `"Filter: Unresolved only"` toggle inside [CommentsPanel.tsx](../../frontend/src/features/collaboration/CommentsPanel.tsx) that filters visible threads to `!comment.isResolved` while showing a count of open vs resolved threads, and verify toggling works inside [CollaborationFlows.test.tsx](../../frontend/src/__tests__/CollaborationFlows.test.tsx).

---

## Conceptual Review Questions

1. Why does `restorePageVersion` create a backup `PageVersion` of the current live content *before* deleting & re-inserting restored blocks?
2. Suppose `visibility` is switched from `PUBLIC_READ` back to `RESTRICTED` while an external visitor still has the public link open and clicks refresh. What HTTP status does `GET /api/v1/public/pages/:pageId` return, and why?
3. Why must `createRequirePageRole` resolve `pageId -> workspaceId` AND `page_permissions` independently on every request instead of trusting a frontend role prop?
