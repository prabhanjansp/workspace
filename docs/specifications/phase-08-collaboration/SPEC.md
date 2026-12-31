# Phase 8 Specification: Sharing, Comments, Notifications & Version History

**Version:** `0.9.0`  
**Status:** Complete & Merged (`PR #19`, commit `19386d4` into `develop`)  
**GitHub Issue:** [#18](https://github.com/prabhanjansp/workspace/issues/18)  
**Feature Branch:** `feature/collaboration`

---

## 1. Phase Overview

- **Objective:** Deliver asynchronous collaboration and governance across WorkSpace: fine-grained `RESTRICTED`/`WORKSPACE`/`PUBLIC_READ` page sharing, threaded comments with `@mention` alerts, an in-app notification center, an ACL-filtered workspace activity feed, and automated + manual page version snapshots with line diffs and atomic restoration.
- **Dependencies:** Completed Phases 0–7 (`Page`, `Comment`, `PageVersion`, `Notification`, `ActivityLog` models; Tiptap block persistence & OCC `version` tracking; workspace RBAC).

---

## 2. Functional Requirements

1. **Page Sharing & ACL Enforcement (`FR-8.1`):**
   - `WORKSPACE` pages inherit workspace member roles (`VIEWER`/`EDITOR`/`ADMIN`/`OWNER`).
   - `RESTRICTED` pages restrict access exclusively to workspace `OWNER`, the page creator (`createdById`), and users granted explicit entries in `page_permissions`. Unauthorized workspace members receive `403 Forbidden` across page, block, comment, version endpoints and cannot see restricted titles in sidebar trees, activity logs, or full-text search.
   - `PUBLIC_READ` pages expose read-only content at unauthenticated `GET /api/v1/public/pages/:pageId` (`/public/pages/:pageId` in React).
2. **Threaded Comments (`FR-8.2`):**
   - Page viewers (`VIEWER+`) create top-level comments and nested replies (`parentCommentId`).
   - Resolution toggling (`isResolved`) permitted for the comment author or `EDITOR+`; editing body restricted strictly to the author; deleting permitted for author or `ADMIN+`.
   - Creating a comment notifies page creator, parent comment author, and `@DisplayName` mentioned workspace members cleanly inside `notifications`.
3. **Version History & Restore (`FR-8.3`):**
   - Auto-checkpoints inside `BlocksService.syncPageContent` every `>= 30s` (or on initial save) paired with manual `"Save version"` checkpoints (`POST /pages/:pageId/versions`).
   - Computes LCS line diffs (`GET /pages/:pageId/versions/:versionId`) and restores historical snapshot blocks + title atomically after backing up current live content (`POST /pages/:pageId/versions/:versionId/restore`).
4. **Notifications & Activity Feed (`FR-8.4`):**
   - `NotificationCenter` fetches `/api/v1/notifications`, displays unread count, and supports per-item read or `Mark all read`.
   - `WorkspaceDashboardPage` displays recent workspace activity (`GET /api/v1/workspaces/:workspaceId/activity`), filtering out `RESTRICTED` pages the caller cannot read.

---

## 3. Technical Architecture

```mermaid
flowchart TB
    UI["SharePageModal / PageCollaborationPanel / NotificationCenter"] --> TQ["TanStack Query Hooks"]
    TQ -->|"/pages/:id/share, /comments, /versions"| PageACL["assertPageRole + PagePermission ACLs"]
    TQ -->|"/notifications, /workspaces/:id/activity"| WSACL["requireAuth / requireViewer"]
    PageACL --> Service["CollaborationService (prisma.$transaction)"]
    Service --> Diff["versions.diff.ts (LCS Line Diff)"]
    Service --> DB[("PostgreSQL: page_permissions, comments, page_versions, notifications, activity_logs")]
```

---

## 4. Database Specification

- Added migration [20261231211000_add_page_permissions](file:///Users/prabhanjansp/.gemini/antigravity/scratch/workspace/backend/prisma/migrations/20261231211000_add_page_permissions/migration.sql):
  - Table `page_permissions`: `id (UUID PK)`, `page_id (UUID FK -> pages CASCADE)`, `user_id (UUID FK -> users CASCADE)`, `granted_by_id (UUID FK -> users SET NULL)`, `role (WorkspaceRole)`, `created_at`, `updated_at`, unique index `(page_id, user_id)`, index `(user_id)`.

---

## 5. API Specification

Implemented 15 REST endpoints documented in [04-api-documentation.md](../04-api-documentation.md) and [openapi.yaml](../api/openapi.yaml):
- `GET / PATCH /api/v1/pages/:pageId/share`, `POST /api/v1/pages/:pageId/share/members`, `DELETE /api/v1/pages/:pageId/share/members/:userId`, `GET /api/v1/public/pages/:pageId`
- `GET / POST /api/v1/pages/:pageId/comments`, `PATCH / DELETE /api/v1/comments/:commentId`
- `GET / POST /api/v1/pages/:pageId/versions`, `GET /api/v1/pages/:pageId/versions/:versionId`, `POST /api/v1/pages/:pageId/versions/:versionId/restore`
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:notificationId/read`, `POST /api/v1/notifications/read-all`, `GET /api/v1/workspaces/:workspaceId/activity`

---

## 6. Frontend Specification

- Built `frontend/src/features/collaboration/{collaboration.api.ts,useCollaboration.ts,SharePageModal.tsx,CommentsPanel.tsx,VersionHistoryPanel.tsx,PageCollaborationPanel.tsx,NotificationCenter.tsx,PublicPageView.tsx}`.
- Wired into `PageDetailPage.tsx` (Share modal, right-side Comments & History drawer, `editorEpoch` remount on version restore), `WorkspaceShell.tsx` (`NotificationCenter`), `WorkspaceDashboardPage.tsx` (`Recent Activity`), and `router.tsx` (`/public/pages/:pageId`).

---

## 7 & 8. Backend & Security Considerations

- **Multi-Layer ACLs:** `RESTRICTED` page filtering enforced at route middleware (`createRequirePageRole`, `createRequireBlockRole`, `createRequireCommentRole`), `PagesService` listings, `SearchService` SQL queries, and `CollaborationService.listWorkspaceActivity`.
- **Unauthenticated Surface Isolation:** `/api/v1/public/pages/:pageId` returns only title, icon, cover, updated timestamp, and reconstructed read-only document JSON when `visibility === 'PUBLIC_READ'` and `isArchived === false`, omitting workspace IDs, creators, comments, and history.

---

## 9 & 10. Testing & Performance

- **Backend Unit (`versionsDiff.test.ts` + suite):** `13` files, `35/35` passed.
- **Backend Integration (PostgreSQL 16 `collaboration.routes.test.ts` + suite):** `22` files, `58/58` passed.
- **Frontend Component (`CollaborationFlows.test.tsx` + suite):** `11` files, `23/23` passed.
- **Playwright Chromium E2E (`e2e/collaboration.spec.ts` + suite):** `8/8` specs passed (`19.2s`).
- **Build & Audit:** `typecheck`, `lint`, `vite build`, and `npm audit --audit-level=high` (`0` vulnerabilities) passed.

---

## 11–16. Dependencies, Artifacts & Release Info

- No third-party npm packages added.
- **Version:** `0.9.0` · **Branch:** `feature/collaboration` · **Pull Request:** [#19](https://github.com/prabhanjansp/workspace/pull/19) (`19386d4` into `develop`) · **GitHub Issue:** `#18` · **Release Date:** 2026-12-31
- [x] Backend & Frontend implemented and verified across all test tiers
- [x] GitHub PR review, 5/5 CI checks, and merge into `develop` (`PR #19`, commit `19386d4`)
