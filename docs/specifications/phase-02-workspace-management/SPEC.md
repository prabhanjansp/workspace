# Phase 2 Specification — Workspace Management & RBAC

**Phase Number:** 2  
**Phase Name:** Workspace Management & Role-Based Access Control (RBAC)  
**Version:** `0.3.0`  
**Status:** Completed (`PR #7` Merged into `develop`)  
**GitHub Issue:** [#6](https://github.com/prabhanjansp/workspace/issues/6)  
**Branch:** `feature/workspace-management` | **PR:** [#7](https://github.com/prabhanjansp/workspace/pull/7) (`12a060b`)

---

## 1. Phase Overview

- **Objective:** Implement multi-tenant workspaces, workspace switching, member management, email-verified invitations, audit activity logging, and independent backend RBAC across `OWNER`, `ADMIN`, `EDITOR`, and `VIEWER`.
- **Dependencies:** Phase 0 Foundation (`PR #2`, `PR #3`) and Phase 1 Authentication (`PR #5`).

---

## 2. Functional Requirements

### FR-2.1: Workspace Creation, Listing, Settings & Deletion
- Creating a workspace inserts `workspaces`, `workspace_members` (`OWNER`), and `activity_logs` (`WORKSPACE_CREATED`) inside one `prisma.$transaction`.
- Auto-generates collision-safe slugs when omitted; rejects duplicate explicit slugs (`409 CONFLICT`).
- Updating workspace settings requires `ADMIN+`; deleting a workspace requires `OWNER`.

### FR-2.2: Members & Role Hierarchy (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`)
- `VIEWER+` can read workspace metadata and member lists.
- `ADMIN+` can invite (`ADMIN`/`EDITOR`/`VIEWER`), revoke invitations, and modify non-owner roles.
- Sole `OWNER` cannot be demoted or removed (`400 VALIDATION_ERROR`) unless another `OWNER` exists; reassigning ownership updates `workspaces.owner_id` atomically when an owner steps down or leaves.
- Any non-sole-owner member can remove themselves (leave workspace).

### FR-2.3: Secure Email Invitations
- Inviting generates a 256-bit random token, persists `SHA-256(token)` (`PENDING`, 7-day expiry), and sends an invitation email via `Mailer`.
- Accepting (`POST /api/v1/invitations/:token/accept`) enforces strict email equality (`invitation.email === req.user.email`), preventing token hijacking (`403 FORBIDDEN`).

---

## 3. Technical Architecture

- **Backend RBAC Middleware:** `createRequireWorkspaceRole(getPrisma, minimumRole)` (`backend/src/middleware/rbac.ts`) verifies UUID format, membership lookup in PostgreSQL, and `ROLE_RANK` (`VIEWER: 1 < EDITOR: 2 < ADMIN: 3 < OWNER: 4`).
- **Frontend State Separation:** Zustand (`useWorkspaceUiStore`) stores only `activeWorkspaceId`, `sidebarOpen`, and `createModalOpen`; TanStack Query (`useWorkspacesQuery`, `useWorkspaceMembersQuery`, `useWorkspaceInvitationsQuery`) manages all server data cleanly.

---

## 4. Database Specification

Uses existing Phase 0 tables (`workspaces`, `workspace_members`, `invitations`, `activity_logs`) with zero extra schema migrations needed.

---

## 5. API Specification

Updated in [docs/04-api-documentation.md](../../04-api-documentation.md) and [docs/api/openapi.yaml](../../api/openapi.yaml):
- `GET /api/v1/workspaces` (`200`, `401`)
- `POST /api/v1/workspaces` (`201`, `400`, `409`)
- `GET /api/v1/workspaces/:workspaceId` (`VIEWER+`: `200`, `403`, `404`)
- `PATCH /api/v1/workspaces/:workspaceId` (`ADMIN+`: `200`, `400`, `403`)
- `DELETE /api/v1/workspaces/:workspaceId` (`OWNER`: `200`, `403`)
- `GET /api/v1/workspaces/:workspaceId/members` (`VIEWER+`: `200`, `403`)
- `PATCH /api/v1/workspaces/:workspaceId/members/:memberId` (`ADMIN+`: `200`, `400`, `403`, `404`)
- `DELETE /api/v1/workspaces/:workspaceId/members/:memberId` (`VIEWER+`/self or `ADMIN+`: `200`, `400`, `403`, `404`)
- `GET /api/v1/workspaces/:workspaceId/invitations` (`ADMIN+`: `200`, `403`)
- `POST /api/v1/workspaces/:workspaceId/invitations` (`ADMIN+`: `201`, `400`, `403`, `409`)
- `DELETE /api/v1/workspaces/:workspaceId/invitations/:invitationId` (`ADMIN+`: `200`, `403`, `404`)
- `POST /api/v1/invitations/:token/accept` (`Cookie`: `200`, `401`, `403`, `409`)

---

## 6. Frontend Specification

- **Components & Pages:** `WorkspaceShell`, `WorkspaceIcon`, `CreateWorkspaceModal`, `WorkspaceDashboardPage`, `WorkspaceSettingsPage`, `AcceptInvitePage`.
- **Responsive Design:** `260px` collapsible desktop rail + mobile slide-over drawer overlay + `48px` top navigation bar.

---

## 7. Backend Specification

- `backend/src/shared/security/permissions.ts` (`ROLE_RANK`, `hasMinimumRole`, `canAssignRole`, `canRemoveMember`)
- `backend/src/middleware/rbac.ts` (`createRequireWorkspaceRole`)
- `backend/src/modules/workspaces/` (`types`, `schema`, `service`, `controller`, `routes`)

---

## 8. Security Considerations

- Both non-members and under-privileged members receive `403 Forbidden` to avoid leaking existence of private `workspaceId` UUIDs.
- Invitation acceptance rejects mismatched user email addresses (`403 Forbidden`).
- `listMembers()` selects explicit safe user fields (`id`, `email`, `displayName`, `avatarUrl`) and never leaks `passwordHash`.

---

## 9. Testing Specification

- **Backend Unit Tests:** `permissions.test.ts` (4 tests) + existing suites -> **7 files, 18 tests passed**.
- **Backend Integration Tests (Supertest + PostgreSQL):** `workspaces.routes.test.ts` (2 comprehensive multi-role suites) + `auth.routes.test.ts` + `health.routes.test.ts` -> **10 files, 29 tests passed** (sequential `fileParallelism: false` for shared test DB isolation).
- **Frontend Component Tests:** `WorkspaceFlows.test.tsx` (2 tests) + existing suites -> **4 files, 8 tests passed**.
- **Playwright E2E:** `e2e/auth.spec.ts` + `e2e/workspaces.spec.ts` -> **2 Chromium workflows passed**.

---

## 10. Performance & 11. Dependencies

- Lazy-loaded workspace routes keep main landing chunk at `139.00 kB` gzipped (`WorkspaceShell` `4.53 kB`, `WorkspaceSettingsPage` `3.59 kB`).
- No new npm dependencies added in Phase 2 (`0` audit vulnerabilities).

---

## 12. Implementation Summary & 13. Configuration

Replaced Phase 1 `WorkspaceEntryPage` placeholder with `WorkspaceDashboardPage` + `WorkspaceShell`; no new environment variables required beyond Phase 1 (`APP_BASE_URL`, `SMTP_*`).

---

## 14. Learning Summary

Documented in [docs/guides/phase-02-learning-guide.md](../../guides/phase-02-learning-guide.md).

---

## 15. Phase Acceptance Criteria

- [x] Create, update, delete, switch workspaces & workspace settings
- [x] Members list, email invitations, role updates, removals, sole-owner protection
- [x] Backend RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) enforced independently on every route
- [x] All unit, PostgreSQL integration, React component, Playwright E2E, typecheck, lint, and build checks passed
- [x] GitHub PR #7 opened, all 5 CI checks green, and merged into `develop` (`12a060b`)

---

## 16. Release Information

- **Version:** `0.3.0`
- **Branch:** `feature/workspace-management`
- **Pull Request:** [#7](https://github.com/prabhanjansp/workspace/pull/7) (`12a060b`)
- **Related Issue:** `#6`
- **Release Date:** 2026-12-31
