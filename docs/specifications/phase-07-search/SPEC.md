# Phase 7 Specification: Full-Text Search & Command Palette (Module 7)

**Version:** `0.8.0`  
**Status:** Complete & Merged (`PR #17`, commit `b196294` into `develop`)  
**GitHub Issue:** [#16](https://github.com/prabhanjansp/workspace/issues/16)  
**Feature Branch:** `feature/search`

---

## 1. Phase Overview

- **Objective:** Deliver fast, permission-scoped workspace search powered by PostgreSQL Full-Text Search (`tsvector`, `websearch_to_tsquery`, weighted `ts_rank_cd`, `GIN` indexes) combined with database record matching, recent search persistence, and a global **`Cmd/Ctrl + K`** Command Palette.
- **Scope:**
  - Prisma SQL migration (`20261231185800_add_fts_indexes_and_trigger`) creating `pages_search_vector_gin_idx`, `database_cells_value_gin_idx`, and `pages_search_vector_update` trigger, plus concurrency-safe `ensureFtsInfrastructure` bootstrap.
  - Backend `search` module across 4 endpoints (`GET /`, `GET /suggestions`, `POST /history`, `DELETE /history`).
  - Frontend `CommandPalette` + `SearchPage` (`/workspace/:workspaceId/search`) with safe React snippet highlighting and keyboard navigation.
- **Dependencies:** Completed Phases 0–6 (`pages.plain_text` indexing trigger source maintained by `PagesService` & `BlocksService`; structured `databases`/`database_rows`/`database_cells` from Phase 6).

---

## 2. Functional Requirements

1. **Full-Text Page Search (`FR-7.1`):**
   - Ranks `pages.title` hits (`Weight A`) higher than body `pages.plain_text` hits (`Weight B`) via `setweight` + `ts_rank_cd`.
   - Uses `websearch_to_tsquery('english', q)` for natural multi-word/quoted queries paired with escaped `ILIKE` prefix fallback (`ESCAPE '\'`), excluding `isArchived = true` Trash items unless explicitly requested.
2. **Multi-Entity Workspace Coverage (`FR-7.2`):**
   - Filterable via `type`: `all | pages | databases | records | workspace`.
   - Matches structured `databases` (`title`, `description`), active `database_rows` cell values (including choice labels & workspace member names), and workspace metadata / member directory.
3. **Suggestions & Recent Search History (`FR-7.3`):**
   - `GET /suggestions` returns up to 6 deduplicated recent queries stored for that `(workspaceId, userId)` in `activity_logs` (`action: 'search.executed'`), plus matching recent pages & databases.
   - `POST /history` saves explicit query commits; `DELETE /history` clears caller history inside that workspace cleanly.
4. **Global Command Palette & Full Search Page (`FR-7.4`):**
   - `Cmd/Ctrl + K` shortcut and sidebar/header triggers open `CommandPalette` from any workspace view with debounced results, `ArrowUp`/`ArrowDown`/`Enter` keyboard navigation, category tabs, and quick link to `/workspace/:workspaceId/search`.

---

## 3. Technical Architecture

```mermaid
flowchart LR
    UI["Cmd+K CommandPalette / SearchPage"] --> TQ["TanStack Query (160ms debounce)"]
    TQ -->|"GET /workspaces/:id/search"| RBAC["createRequireWorkspaceRole('VIEWER')"]
    RBAC --> Service["SearchService"]
    Service --> FTS["PostgreSQL GIN Index + websearch_to_tsquery + ts_rank_cd"]
    Service --> DB["Database Rows & Workspace Members"]
    Service --> Log["ActivityLog (search.executed)"]
```

- **Key Security Decision (`No Raw HTML Snippets`):** PostgreSQL `ts_headline` emits plain sentinel markers (`[[WS_MARK]]...[[/WS_MARK]]`), parsed safely into `SnippetPart[]` (`{ text, highlighted }`) and rendered with standard JSX `<mark>` nodes (zero `dangerouslySetInnerHTML`).

---

## 4. Database Specification

- Added migration `backend/prisma/migrations/20261231185800_add_fts_indexes_and_trigger/migration.sql`:
  - `CREATE INDEX IF NOT EXISTS "pages_search_vector_gin_idx" ON "pages" USING GIN ("search_vector");`
  - `CREATE INDEX IF NOT EXISTS "database_cells_value_gin_idx" ON "database_cells" USING GIN ("value");`
  - `pages_search_vector_trigger()` (`BEFORE INSERT OR UPDATE OF "title", "plain_text" ON "pages"`) + initial `UPDATE "pages"` backfill.
- Recent search history leverages existing `activity_logs` indexed on `(workspace_id, created_at DESC)` without adding unnecessary tables.

---

## 5. API Specification

Mounted at `/api/v1/workspaces/:workspaceId/search` (`VIEWER+` on every route):
- `GET /` (`q`, `type`, `limit`, `includeArchived`, `recordHistory`) -> ranked results, `counts`, and `tookMs`
- `GET /suggestions` (`q`) -> `recentSearches`, `suggestedPages`, `suggestedDatabases`
- `POST /history` (`query`, `type`) -> records explicit search event (`201`)
- `DELETE /history` -> removes caller's recent searches in workspace (`removedCount`)

---

## 6. Frontend Specification

- `frontend/src/features/search/search.api.ts`, `useSearch.ts`, `HighlightedSnippet.tsx`, `CommandPalette.tsx`, `SearchPage.tsx`.
- Integrated via `useWorkspaceUiStore` (`searchPaletteOpen`), `WorkspaceShell` (`Cmd+K` listener, sidebar button, header trigger), and lazy route `/workspace/:workspaceId/search` in `router.tsx`.

---

## 7. Backend Specification

- `backend/src/modules/search/{search.types.ts,search.schema.ts,search.ranking.ts,search.fts.ts,search.service.ts,search.controller.ts,search.routes.ts}` wired into `backend/src/app.ts`.

---

## 8. Security Considerations

1. **Tenant Isolation:** Every SQL query predicates strictly on `workspace_id = $1::uuid` after `createRequireWorkspaceRole(getPrisma, 'VIEWER')` passes; outsiders receive `403`.
2. **SQL Injection Proof:** All `Prisma.$queryRaw` parameters bind cleanly via tagged template placeholders; `escapeSqlLikePattern` escapes `\`, `%`, `_` before `ILIKE ... ESCAPE '\'`.
3. **XSS-Safe Highlights:** Arbitrary page content (`<script>`) inside `ts_headline` never parses as HTML because sentinel strings map strictly to JSX text spans.

---

## 9. Testing Specification

- **Backend Unit (`searchRanking.test.ts` + suite):** `12` files, `33/33` tests passed (LIKE wildcard escaping, sentinel XSS safety, fallback snippets, primary-vs-body rank scoring).
- **Backend PostgreSQL Integration (`search.routes.test.ts` + suite):** `20` files, `54/54` tests passed (`pg_indexes` GIN verification, `Title (A)` outranking `Body (B)`, Trash exclusion, database row & member matching, suggestions/history clear, `VIEWER` 200 vs outsider `403`).
- **Frontend Component (`SearchFlows.test.tsx` + suite):** `10` files, `21/21` tests passed (`Ctrl/Cmd+K` palette open, recent/page/database suggestions, live search + `Enter` navigation, `SearchPage` category filter + clear history).
- **Playwright Chromium E2E (`e2e/search.spec.ts` + suite):** `7/7` specs passed (`17.1s`).

---

## 10. Performance Considerations

- GIN index (`pages_search_vector_gin_idx`) avoids sequential scans on page content lookup; advisory-locked one-time `WeakSet` initialization ensures zero redundant DDL overhead after startup.
- Command Palette queries remain disabled when closed (`enabled = isOpen`) and debounce typing (`160ms`).

---

## 11. Dependencies

No new npm packages introduced (`0` vulnerabilities on `npm audit --audit-level=high`).

---

## 12. Implementation Summary

- **Created:** `backend/prisma/migrations/20261231185800_add_fts_indexes_and_trigger/migration.sql`, `backend/src/modules/search/*`, `backend/tests/{unit/searchRanking.test.ts,integration/search.routes.test.ts}`, `frontend/src/features/search/*`, `frontend/src/__tests__/SearchFlows.test.tsx`, `e2e/search.spec.ts`.
- **Modified:** `backend/src/app.ts`, `frontend/src/stores/workspace.store.ts`, `frontend/src/features/workspace/WorkspaceShell.tsx`, `frontend/src/app/router.tsx`.

---

## 13. Deployment & Configuration

Deploy migration `20261231185800_add_fts_indexes_and_trigger` via `prisma migrate deploy` in production; `ensureFtsInfrastructure` automatically maintains parity on `prisma db push` test/CI databases.

---

## 14. Learning Summary

Documented in [Phase 7 Learning Guide](../../guides/phase-07-learning-guide.md), including PostgreSQL `EXPLAIN ANALYZE` exercise and FTS trade-off analysis.

---

## 15. Phase Acceptance Criteria

- [x] `tsvector` GIN index + weighted `A`/`B` trigger implemented and verified
- [x] Unified search across pages, databases, rows, and workspace members under RBAC
- [x] Recent searches, suggestions, `Cmd/Ctrl + K` Command Palette, and `/search` UI implemented
- [x] All unit (`33/33`), PostgreSQL integration (`54/54`), frontend (`21/21`), and Playwright E2E (`7/7`) tests pass
- [x] `prisma:validate`, `typecheck`, `lint`, `build`, and `npm audit --audit-level=high` pass
- [x] GitHub PR review, CI checks, and merge into `develop` (`PR #17`, commit `b196294`, 5/5 workflows passed)

---

## 16. Release Information

- **Version:** `0.8.0`
- **Branch:** `feature/search`
- **Pull Request:** [#17](https://github.com/prabhanjansp/workspace/pull/17)
- **Merge Commit:** `b196294` (merged into `develop` on 2026-12-31)
- **Related Issue:** `#16`
- **Release Date:** 2026-12-31
