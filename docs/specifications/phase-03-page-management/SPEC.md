# Phase 3 Specification — Page Management & Nested Navigation

**Phase Number:** 3  
**Phase Name:** Page Management & Nested Navigation  
**Version:** `0.4.0`  
**Status:** Completed (`PR #9` Merged)  
**GitHub Issue:** [#8](https://github.com/prabhanjansp/workspace/issues/8)  
**Branch:** `feature/nested-pages`

---

## 1. Phase Overview

- **Objective:** Implement infinitely nestable pages backed by a self-referencing PostgreSQL hierarchy, $O(N)$ tree assembly, cycle-safe reparenting, gap-spaced sibling ordering, breadcrumbs, favorites, recent visited/modified lists, and transactional archive/restore/delete workflows.
- **Dependencies:** Phase 0 Foundation (`PR #2`, `PR #3`), Phase 1 Auth (`PR #5`), Phase 2 Workspaces & RBAC (`PR #7`).

---

## 2. Functional Requirements

### FR-3.1: Nested Page Creation, Tree Retrieval & Ordering
- `GET /api/v1/workspaces/:workspaceId/pages` retrieves all active pages in one indexed query (`pages_tree_idx`), returning nested `tree`, `favorites`, `recentVisited` (top 5), and `recentModified` (top 5).
- `?archived=true` returns archived pages sorted by `archivedAt DESC` for Trash recovery.
- Creating root or nested pages (`EDITOR+`) validates parent membership inside the same workspace and spaces sibling `sortOrder` by `1000`.

### FR-3.2: Page Detail, Breadcrumbs, Metadata & Moving
- `GET /api/v1/pages/:pageId` resolves ordered root-to-leaf `breadcrumbs`, direct `children`, `isFavorite`, and updates `lastVisitedAt`.
- `PATCH /api/v1/pages/:pageId` updates `title`, `icon`, `coverUrl` (`preset:*` or `http:`/`https:`), `sortOrder`, and `parentId` with strict cycle detection (`wouldCreateCycle`) and cross-workspace parent rejection.

### FR-3.3: Recursive Archive, Safe Restore & Archive-Gated Delete
- `POST /api/v1/pages/:pageId/archive` (`EDITOR+`) archives the target page and active descendants atomically with a shared timestamp.
- `POST /api/v1/pages/:pageId/restore` (`EDITOR+`) restores the page and same-batch descendants, safely promoting `parentId = null` if its parent remains archived or missing.
- `DELETE /api/v1/pages/:pageId` (`ADMIN+`) permanently deletes only pages that are already archived (`400` if active).

### FR-3.4: Favorites
- `POST /api/v1/pages/:pageId/favorite` (`VIEWER+`) toggles per-user starred status in `favorites`.

---

## 3. Technical Architecture

- **Page RBAC (`createRequirePageRole`):** Resolves `pageId -> workspaceId -> workspace_members` independently on every `/pages/:pageId` call.
- **Single-Query $O(N)$ Tree Assembly:** Avoids N+1 SQL waterfalls by loading workspace pages in one indexed query and assembling `PageTreeNode[]` in `backend/src/modules/pages/pages.tree.ts`.

---

## 4. Database Specification

Reuses `pages`, `favorites`, and `activity_logs` from the initial PostgreSQL migration (`0` additional migrations required).

---

## 5. API Specification

Updated in [docs/04-api-documentation.md](../../04-api-documentation.md) and [docs/api/openapi.yaml](../../api/openapi.yaml):
- `GET /api/v1/workspaces/:workspaceId/pages` (`VIEWER+`: `200`, `403`)
- `POST /api/v1/workspaces/:workspaceId/pages` (`EDITOR+`: `201`, `400`, `403`, `404`)
- `GET /api/v1/pages/:pageId` (`VIEWER+`: `200`, `403`, `404`)
- `PATCH /api/v1/pages/:pageId` (`EDITOR+`: `200`, `400`, `403`, `404`)
- `POST /api/v1/pages/:pageId/archive` (`EDITOR+`: `200`, `403`, `404`)
- `POST /api/v1/pages/:pageId/restore` (`EDITOR+`: `200`, `400`, `403`, `404`)
- `DELETE /api/v1/pages/:pageId` (`ADMIN+`: `200`, `400`, `403`, `404`)
- `POST /api/v1/pages/:pageId/favorite` (`VIEWER+`: `200`, `400`, `403`, `404`)

---

## 6. Frontend Specification

- **Components & Pages:** `PageTree`, `PageIcon`, `PageDetailPage`, `TrashPage`, updated `WorkspaceShell` (Favorites + Recursive Pages + Trash link + Breadcrumbs topbar) and `WorkspaceDashboardPage` (Recently Visited & Modified cards).

---

## 7. Backend Specification

- `backend/src/middleware/rbac.ts` (`createRequirePageRole`)
- `backend/src/modules/pages/` (`tree`, `types`, `schema`, `service`, `controller`, `routes`)

---

## 8. Security Considerations

- Cross-workspace `parentId` moves rejected (`404`).
- Descendant cycles rejected (`400`).
- `coverUrl` validated strictly for `preset:[a-z0-9-]+` or `http:`/`https:` (blocking `javascript:` XSS).
- Non-members and `VIEWER` edits blocked independently by `createRequirePageRole` (`403`).

---

## 9. Testing Specification

- **Backend Unit Tests:** `pageTree.test.ts` (3 suites) -> **8 files, 21 tests passed**.
- **Backend Integration Tests (Supertest + PostgreSQL):** `pages.routes.test.ts` (2 comprehensive suites) -> **12 files, 34 tests passed**.
- **Frontend Component Tests:** `PagesFlows.test.tsx` (2 tests) -> **5 files, 10 tests passed**.
- **Playwright E2E:** `e2e/auth.spec.ts`, `e2e/workspaces.spec.ts`, `e2e/pages.spec.ts` -> **3 Chromium workflows passed**.

---

## 10. Performance & 11. Dependencies

- Single indexed query (`pages_tree_idx`) + $O(N)$ assembly prevents N+1 queries.
- Route-level code-splitting keeps `PageDetailPage` at `3.61 kB` gzipped and `TrashPage` at `1.17 kB` gzipped.
- Zero new npm dependencies added in Phase 3.

---

## 12. Implementation Summary & 13. Configuration

Mounted `/workspaces/:workspaceId/pages` (with `mergeParams: true`) and `/pages` in `backend/src/app.ts`; added lazy `/pages/:pageId` and `/trash` routes in `frontend/src/app/router.tsx`.

---

## 14. Learning Summary

Documented in [docs/guides/phase-03-learning-guide.md](../../guides/phase-03-learning-guide.md).

---

## 15. Phase Acceptance Criteria

- [x] Create, update, archive, restore, permanently delete, and favorite pages
- [x] Infinite nested hierarchy, breadcrumbs, ordering, and cycle-safe reparenting
- [x] Recently visited & modified tracking
- [x] All unit, PostgreSQL integration, React component, Playwright E2E, typecheck, lint, and build checks passed
- [x] GitHub PR `#9` reviewed, all 5 CI checks passed, and merged into `develop` (`2d127df`)

---

## 16. Release Information

- **Version:** `0.4.0`
- **Branch:** `feature/nested-pages`
- **Pull Request:** [#9](https://github.com/prabhanjansp/workspace/pull/9)
- **Merge Commit:** `2d127df`
- **Related Issue:** `#8`
- **Release Date:** 2026-12-31
