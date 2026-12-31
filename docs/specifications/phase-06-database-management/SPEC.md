# Phase 6 Specification: Database & Kanban Views (Module 6)

**Version:** `0.7.0`  
**Status:** Complete & Merged (`PR #15`, commit `14db4ca` into `develop`)  
**GitHub Issue:** [#14](https://github.com/prabhanjansp/workspace/issues/14)  
**Feature Branch:** `feature/database-views`

---

## 1. Phase Overview

- **Objective:** Build Notion-inspired structured databases powered by a Hybrid Relational + JSONB model (`databases`, `database_properties`, `database_rows`, `database_cells`), supporting interactive Table and Kanban views across all 9 property types.
- **Scope:**
  - Backend `databases` module with strict per-column runtime type validation across all 9 `PropertyType` values, entity-level RBAC middleware, sorting/filtering/search, transactional cell upserts, and `ActivityLog` auditing.
  - Frontend `databases` feature with Sidebar directory, Creation Modal, interactive `TableView` (inline editors, add/delete properties, sort/filter toolbar), and `KanbanView` (grouped columns, drag-and-drop & accessible card transitions, inline card creation).
- **Expected Outcome:** Workspace editors can create and organize structured databases and toggle seamlessly between Table and Kanban workflows with PostgreSQL durability.
- **Dependencies:** Completed Phases 0–5 (Prisma `PropertyType` & database tables defined in Phase 0; workspace RBAC from Phase 2; `WorkspaceShell` sidebar layout from Phases 2–5).

---

## 2. Functional Requirements

1. **Workspace Database Lifecycle (`FR-6.1`):**
   - `VIEWER+` lists workspace databases with live active `propertyCount` & `rowCount`.
   - `EDITOR+` creates databases (`title`, optional `description`, optional 1:1 `pageId`, `defaultView: 'table' | 'kanban'`, default 5 properties or custom schema).
   - `EDITOR+` updates database title/description/`defaultView`/`viewConfig`.
   - `ADMIN+` deletes a database permanently (`200`). `EDITOR`/`VIEWER` receive `403`.
2. **Dynamic Property Columns (`FR-6.2`):**
   - Supports all 9 `PropertyType` values: `TEXT`, `NUMBER`, `SELECT`, `MULTI_SELECT`, `DATE`, `CHECKBOX`, `URL`, `PERSON`, `STATUS`.
   - Enforces unique column names per database (`409 Conflict` on duplicate).
   - Rejects deleting the sole `isPrimary` title column (`400 ValidationError`).
3. **Rows & Typed Cells (`FR-6.3`):**
   - Validates every cell value against its column schema inside `prisma.$transaction`: finite `NUMBER`, valid calendar `DATE`, safe `http(s):`/`/` `URL` (blocking `javascript:`/`data:`), valid choice IDs for `SELECT`/`STATUS`/`MULTI_SELECT`, and active workspace membership for `PERSON` UUIDs.
   - Supports `q` search, `filterPropertyId` (`eq`, `neq`, `contains`, `is_empty`, `is_not_empty`), and typed sorting (`asc`/`desc`) while keeping empty cells sorted consistently.
4. **Table & Kanban UI Views (`FR-6.4`):**
   - Table View renders typed inline cell controls, clickable `URL` links, member selectors, column header sort indicators, property creator, and `+ New row`.
   - Kanban View groups rows by `STATUS` or `SELECT` choices (plus `No Status` column when needed) and supports HTML5 drag-and-drop AND an accessible status selector dropdown + inline column card creation.

---

## 3. Technical Architecture

```mermaid
flowchart TB
    UI["TableView / KanbanView / FilterBar"] --> TQ["TanStack Query + Optimistic Cache (useDatabases.ts)"]
    TQ -->|"/api/v1/workspaces/:id/databases & /databases/*"| RBAC["createRequireEntityWorkspaceRole"]
    RBAC --> Controller["DatabasesController"]
    Controller --> Service["DatabasesService (prisma.$transaction)"]
    Service --> Validation["databases.validation.ts (9-Type Normalizer)"]
    Service --> DB[("PostgreSQL: databases, database_properties, database_rows, database_cells")]
```

- **Key Decision:** Kept Hybrid Relational Metadata + JSONB cell storage per [ADR-002](../../decisions/ADR-002-postgresql-jsonb.md), preventing dynamic DDL (`ALTER TABLE`) while preserving foreign-key cascades and transactional uniqueness (`@@unique([rowId, propertyId])`, `@@unique([databaseId, name])`).

---

## 4. Database Specification

Utilizes existing tables introduced cleanly in Phase 0 Prisma schema (`backend/prisma/schema.prisma`, `0` new schema migrations needed):
- `databases` (`id`, `workspace_id`, optional `@unique page_id`, `title`, `description`, `default_view`, `view_config Json`)
- `database_properties` (`id`, `database_id`, `name`, `type PropertyType`, `options Json`, `sort_order`, `is_primary`, `@@unique([databaseId, name])`)
- `database_rows` (`id`, `database_id`, `created_by_id`, `sort_order`, `is_archived`)
- `database_cells` (`id`, `row_id`, `property_id`, `value Json`, `@@unique([rowId, propertyId])`, storing `Prisma.JsonNull` when cleared)

---

## 5. API Specification

Implemented 11 endpoints under `/api/v1`:
- `GET /workspaces/:workspaceId/databases` (`VIEWER+`)
- `POST /workspaces/:workspaceId/databases` (`EDITOR+`)
- `GET /databases/:databaseId` (`VIEWER+`)
- `PATCH /databases/:databaseId` (`EDITOR+`)
- `DELETE /databases/:databaseId` (`ADMIN+`)
- `POST /databases/:databaseId/properties` (`EDITOR+`)
- `PATCH /database-properties/:propertyId` (`EDITOR+`)
- `DELETE /database-properties/:propertyId` (`EDITOR+`)
- `POST /databases/:databaseId/rows` (`EDITOR+`)
- `PATCH /database-rows/:rowId` (`EDITOR+`)
- `DELETE /database-rows/:rowId` (`EDITOR+`)

---

## 6. Frontend Specification

- **API & Hooks:** `frontend/src/features/databases/databases.api.ts`, `frontend/src/features/databases/useDatabases.ts` (including optimistic Kanban/Table cache updates in `useUpdateRowMutation`).
- **UI Components:** `PropertyCellEditor.tsx` (9 typed renderers/editors), `TableView.tsx`, `KanbanView.tsx`, `CreateDatabaseModal.tsx`, `DatabaseDetailPage.tsx`.
- **Shell Integration:** `WorkspaceShell.tsx` (`Databases` sidebar list + modal trigger), `WorkspaceDashboardPage.tsx` (`Databases & Boards` card + `+ New database` action), `router.tsx` (lazy route `/workspace/:workspaceId/databases/:databaseId`), `workspace.store.ts`.

---

## 7. Backend Specification

- **RBAC:** `createRequireEntityWorkspaceRole`, `createRequireDatabaseRole`, `createRequireDatabasePropertyRole`, and `createRequireDatabaseRowRole` in `backend/src/middleware/rbac.ts` + `backend/src/types/express.d.ts`.
- **Databases Module:** `databases.types.ts`, `databases.schema.ts`, `databases.validation.ts`, `databases.service.ts`, `databases.controller.ts`, `databases.routes.ts`, mounted in `backend/src/app.ts`.

---

## 8. Security Considerations

1. **Independent Entity RBAC:** Every `/databases/:id`, `/database-properties/:id`, and `/database-rows/:id` call resolves to `workspaceId` on the server and checks `WorkspaceMember.role`, returning `403` for outsiders.
2. **XSS / Unsafe URL Blocking:** `isSafeCellUrl` rejects `javascript:`, `data:`, `vbscript:`, and protocol-relative `//` URLs across API & client rendering.
3. **Tenant Membership Enforcement:** `PERSON` cells verify every assigned UUID belongs to `workspace_members` inside the same database transaction.
4. **Role-Gated Destructive Operations:** Deleting an entire database requires `ADMIN+`; deleting primary title column is blocked server-side (`400`).

---

## 9. Testing Specification

- **Unit Tests:** `backend/tests/unit/databasesValidation.test.ts` (validates all 9 types, rejects invalid dates/infinity/unsafe URLs/non-members, verifies search/filter/sort comparators). Total backend unit suite: `11` files, `29` tests passed.
- **Integration Tests (PostgreSQL):** `backend/tests/integration/databases.routes.test.ts` (full DB/property/row lifecycle, Kanban move & query filters, RBAC across `OWNER`/`EDITOR`/`VIEWER`/outsider, `PERSON` constraint, 1:1 `pageId` uniqueness `409`). Total backend suite: `18` files, `48` tests passed.
- **Frontend Tests:** `frontend/src/__tests__/DatabasesFlows.test.tsx` (Table cell edit, add `NUMBER` column, Kanban switch & column move, inline card add, `VIEWER` read-only enforcement). Total frontend suite: `9` files, `19` tests passed.
- **E2E Tests (Playwright Chromium):** `e2e/databases.spec.ts` (register -> workspace -> create database -> add row & `Points` property -> switch to Kanban -> move card to `Done` -> reload persisted state). Total E2E suite: `6` passed (`14.7s`).

---

## 10. Performance Considerations

- Single relational round-trip per database read via Prisma `include: { properties, rows: { include: { cells } } }` ordered deterministically without N+1 queries.
- `useUpdateRowMutation` performs optimistic query cache updates across matching detail filters for instant Kanban card and checkbox interactions before server confirmation.

---

## 11. Dependencies

No new third-party runtime packages introduced in Phase 6 (`0` vulnerabilities on `npm audit --audit-level=high`).

---

## 12. Implementation Summary

- **Created Backend Files:** `backend/src/modules/databases/{databases.types.ts,databases.schema.ts,databases.validation.ts,databases.service.ts,databases.controller.ts,databases.routes.ts}`, `backend/tests/unit/databasesValidation.test.ts`, `backend/tests/integration/databases.routes.test.ts`.
- **Modified Backend Files:** `backend/src/types/express.d.ts`, `backend/src/middleware/rbac.ts`, `backend/src/app.ts`.
- **Created Frontend & E2E Files:** `frontend/src/features/databases/{databases.api.ts,useDatabases.ts,PropertyCellEditor.tsx,TableView.tsx,KanbanView.tsx,CreateDatabaseModal.tsx,DatabaseDetailPage.tsx}`, `frontend/src/__tests__/DatabasesFlows.test.tsx`, `e2e/databases.spec.ts`.
- **Modified Frontend Files:** `frontend/src/stores/workspace.store.ts`, `frontend/src/features/workspace/{WorkspaceShell.tsx,WorkspaceDashboardPage.tsx}`, `frontend/src/app/router.tsx`.

---

## 13. Deployment & Configuration

No new environment variables or schema migrations required (uses existing PostgreSQL 16 schema). Standard Docker Compose PostgreSQL/MinIO/Mailpit services apply cleanly.

---

## 14. Learning Summary

Documented in [Phase 6 Learning Guide](../../guides/phase-06-learning-guide.md), covering Hybrid Relational vs JSONB schemas, entity-level RBAC resolution, `Prisma.JsonNull`, and Table/Kanban state projection.

---

## 15. Phase Acceptance Criteria

- [x] All 9 `PropertyType` values implemented, validated, and tested
- [x] Table view and Kanban view implemented with interactive editing and persistence
- [x] Backend unit (`29/29`) and PostgreSQL integration (`48/48`) tests pass
- [x] Frontend component (`19/19`) and Playwright E2E (`6/6`) tests pass
- [x] `prisma:validate`, `typecheck`, `lint`, production `build`, and `npm audit --audit-level=high` pass
- [x] GitHub PR review, CI checks, and merge into `develop` (`PR #15`, commit `14db4ca`, 5/5 workflows passed)

---

## 16. Release Information

- **Version:** `0.7.0`
- **Branch:** `feature/database-views`
- **Pull Request:** [#15](https://github.com/prabhanjansp/workspace/pull/15)
- **Merge Commit:** `14db4ca` (merged into `develop` on 2026-12-31)
- **Related Issue:** `#14`
- **Release Date:** 2026-12-31
