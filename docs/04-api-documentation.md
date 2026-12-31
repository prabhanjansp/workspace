# WorkSpace — REST API Specification (`/api/v1`)

**Version:** 1.0.0  
**Base URL:** `/api/v1`  
**OpenAPI Spec:** [openapi.yaml](../api/openapi.yaml)

---

## 1. API Design Principles

1. **Consistent Envelope:**
   - **Success:** `{ "success": true, "data": <payload>, "message": "<human-readable>", "meta": { "requestId": "..." } }`
   - **Error:** `{ "success": false, "error": { "code": "<MACHINE_CODE>", "message": "<safe summary>", "details": [] }, "meta": { "requestId": "..." } }`
2. **HTTP Methods & Idempotency:**
   - `GET`: Safe and idempotent reads (never mutate server state).
   - `POST`: Non-idempotent resource creation (`201 Created`) or actions.
   - `PUT`: Full idempotent replacement.
   - `PATCH`: Partial update (e.g., optimistic concurrency autosave `version` check).
   - `DELETE`: Idempotent resource removal or archival (`200 OK` or `204 No Content`).
3. **Pagination, Filtering & Sorting:**
   - Cursor or page/limit query params (`?page=1&limit=20&sortBy=updatedAt&sortOrder=desc&q=...`) with validated upper limits (`limit <= 100`).
4. **Rate Limiting:** Tiered sliding-window limits (strict on `/auth/login`, `/auth/register`, `/auth/forgot-password`; moderate on standard APIs).

---

## 2. Complete Endpoint Catalog

### Health (Phase 0)
| Method | Endpoint | Auth | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | Liveness & PostgreSQL readiness check | `200`, `503` |

### Authentication & Users (Phase 1)
| Method | Endpoint | Auth | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Create user account & start session | `201`, `400`, `409`, `429` |
| `POST` | `/api/v1/auth/login` | Public | Verify credentials & issue `HttpOnly` cookie | `200`, `400`, `401`, `429` |
| `POST` | `/api/v1/auth/logout` | Cookie | Revoke current session & clear cookie | `200`, `401` |
| `POST` | `/api/v1/auth/password-reset/request` | Public | Issue single-use reset token | `200`, `400`, `429` |
| `POST` | `/api/v1/auth/password-reset/confirm` | Public | Reset password & revoke old sessions | `200`, `400`, `401` |
| `GET` | `/api/v1/auth/sessions` | Cookie | List active sessions for current user | `200`, `401` |
| `DELETE` | `/api/v1/auth/sessions` | Cookie | Revoke all other active sessions except current | `200`, `401` |
| `DELETE` | `/api/v1/auth/sessions/:sessionId` | Cookie | Revoke a specific session | `200`, `401`, `404` |
| `GET` | `/api/v1/users/me` | Cookie | Get current user profile | `200`, `401` |
| `PATCH` | `/api/v1/users/me` | Cookie | Update display name, avatar, theme prefs | `200`, `400`, `401` |
| `POST` | `/api/v1/users/me/avatar/presign` | Cookie | Issue presigned S3 PUT URL for avatar (`png`/`jpeg`/`webp`, `<= 5 MB`) | `201`, `400`, `401` |
| `POST` | `/api/v1/users/me/avatar/confirm` | Cookie | Verify S3 avatar upload & update user profile | `200`, `400`, `403` |
| `GET` | `/api/v1/users/me/avatar` | Cookie | Redirect (`302`) to presigned avatar URL | `302`, `401`, `404` |

### Workspaces & Membership (Phase 2)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces` | Cookie | List workspaces user belongs to | `200`, `401` |
| `POST` | `/api/v1/workspaces` | Cookie | Create workspace (caller becomes `OWNER`) | `201`, `400`, `409` |
| `GET` | `/api/v1/workspaces/:workspaceId` | `VIEWER+` | Get workspace details | `200`, `403`, `404` |
| `PATCH` | `/api/v1/workspaces/:workspaceId` | `ADMIN+` | Update workspace name, icon, settings | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/workspaces/:workspaceId` | `OWNER` | Permanently delete workspace | `200`, `403`, `404` |
| `GET` | `/api/v1/workspaces/:workspaceId/members` | `VIEWER+` | List workspace members & roles | `200`, `403` |
| `GET` | `/api/v1/workspaces/:workspaceId/invitations` | `ADMIN+` | List pending non-expired invitations | `200`, `403` |
| `POST` | `/api/v1/workspaces/:workspaceId/invitations` | `ADMIN+` | Invite user by email with role (`ADMIN`/`EDITOR`/`VIEWER`) | `201`, `400`, `403`, `409` |
| `DELETE` | `/api/v1/workspaces/:workspaceId/invitations/:invitationId` | `ADMIN+` | Revoke pending workspace invitation | `200`, `403`, `404` |
| `POST` | `/api/v1/invitations/:token/accept` | Cookie | Accept workspace invitation (verified email match) | `200`, `401`, `403`, `409` |
| `PATCH` | `/api/v1/workspaces/:workspaceId/members/:memberId` | `OWNER`/`ADMIN` | Change member role (sole-owner protected) | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/workspaces/:workspaceId/members/:memberId` | `ADMIN+` or Self | Remove member or leave workspace | `200`, `400`, `403`, `404` |

### Pages & Hierarchy (Phase 3 & 10)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/pages` | `VIEWER+` | Retrieve workspace page tree, favorites & recent pages (or `?archived=true`) | `200`, `403` |
| `POST` | `/api/v1/workspaces/:workspaceId/pages` | `EDITOR+` | Create root or nested page | `201`, `400`, `403`, `404` |
| `GET` | `/api/v1/pages/:pageId` | `VIEWER+` | Get page metadata, breadcrumbs, child subpages, `blocks` & `document` JSON | `200`, `403`, `404` |
| `PATCH` | `/api/v1/pages/:pageId` | `EDITOR+` | Rename, move parent (cycle-safe), reorder, set icon/cover | `200`, `400`, `403`, `404` |
| `POST` | `/api/v1/pages/:pageId/archive` | `EDITOR+` | Soft-archive page (and descendants) | `200`, `403`, `404` |
| `POST` | `/api/v1/pages/:pageId/restore` | `EDITOR+` | Restore archived page | `200`, `403`, `404` |
| `DELETE` | `/api/v1/pages/:pageId` | `ADMIN+` | Permanently delete archived page | `200`, `403`, `404` |
| `POST` | `/api/v1/pages/:pageId/favorite` | `VIEWER+` | Toggle favorite for current user | `200`, `403`, `404` |
| `GET` | `/api/v1/pages/:pageId/versions` | `VIEWER+` | List document snapshot versions | `200`, `403` |
| `POST` | `/api/v1/pages/:pageId/versions` | `EDITOR+` | Save manual page version snapshot checkpoint | `201`, `400`, `403` |
| `GET` | `/api/v1/pages/:pageId/versions/:versionId` | `VIEWER+` | View snapshot content and LCS diff vs current page | `200`, `403`, `404` |
| `POST` | `/api/v1/pages/:pageId/versions/:versionId/restore` | `EDITOR+` | Backup current state & restore historical snapshot | `200`, `403`, `404` |

### Blocks & Autosave (Phase 4–5)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pages/:pageId/blocks` | `VIEWER+` | List ordered page blocks & reconstructed Tiptap `document` JSON | `200`, `403`, `404` |
| `PATCH` | `/api/v1/pages/:pageId/content` | `EDITOR+` | Atomic document/block sync, `plainText` update & `expectedVersion` check | `200`, `400`, `403`, `409` |
| `POST` | `/api/v1/pages/:pageId/blocks` | `EDITOR+` | Insert single validated block (`afterBlockId` / `sortOrder`) | `201`, `400`, `403`, `404` |
| `PATCH` | `/api/v1/blocks/:blockId` | `EDITOR+` | Update single block content/order (`createRequireBlockRole`) | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/blocks/:blockId` | `EDITOR+` | Delete single block & bump `page.version` | `200`, `400`, `403`, `404` |

### Databases, Properties, Rows & Cells (Phase 6)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/databases` | `VIEWER+` | List workspace databases with live counts | `200`, `403` |
| `POST` | `/api/v1/workspaces/:workspaceId/databases` | `EDITOR+` | Create structured database (default or custom columns) | `201`, `400`, `403`, `409` |
| `GET` | `/api/v1/databases/:databaseId` | `VIEWER+` | Fetch database schema, properties & filtered/sorted rows | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/v1/databases/:databaseId` | `EDITOR+` | Update database title, description, `defaultView`, or `viewConfig` | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/databases/:databaseId` | `ADMIN+` | Delete database permanently | `200`, `403`, `404` |
| `POST` | `/api/v1/databases/:databaseId/properties` | `EDITOR+` | Add typed column/property | `201`, `400`, `403`, `409` |
| `PATCH` | `/api/v1/database-properties/:propertyId` | `EDITOR+` | Rename/reconfigure property | `200`, `400`, `403`, `409` |
| `DELETE` | `/api/v1/database-properties/:propertyId` | `EDITOR+` | Remove non-primary property & cells | `200`, `400`, `403`, `404` |
| `POST` | `/api/v1/databases/:databaseId/rows` | `EDITOR+` | Add row record | `201`, `400`, `403` |
| `PATCH` | `/api/v1/database-rows/:rowId` | `EDITOR+` | Update row cells / order | `200`, `400`, `403` |
| `DELETE` | `/api/v1/database-rows/:rowId` | `EDITOR+` | Delete row record | `200`, `403` |

### Attachments (Phase 5)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/attachments` | `VIEWER+` | List `READY` attachments (optional `?pageId=`) | `200`, `403` |
| `POST` | `/api/v1/workspaces/:workspaceId/attachments/presign` | `EDITOR+` | Validate MIME/size (`<= 25 MB`) & return S3 PUT URL | `201`, `400`, `403`, `404`, `503` |
| `POST` | `/api/v1/attachments/:attachmentId/confirm` | `EDITOR+` | Verify object in S3/MinIO & mark `READY` | `200`, `400`, `403`, `404` |
| `GET` | `/api/v1/attachments/:attachmentId/download` | `VIEWER+` | Issue short-lived presigned GET URL (`?redirect=true` 302) | `200`, `302`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/attachments/:attachmentId` | `EDITOR+` | Delete object from S3 & remove DB metadata | `200`, `403`, `404` |

### Sharing, Comments, Notifications & Activity (Phase 8–9)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/search` | `VIEWER+` | PostgreSQL `tsvector` + GIN search across pages, databases, rows & members (`q`, `type`, `limit`, `includeArchived`, `recordHistory`) | `200`, `400`, `403` |
| `GET` | `/api/v1/workspaces/:workspaceId/search/suggestions` | `VIEWER+` | Recent user searches, prefix suggestions, recent pages & active databases | `200`, `400`, `403` |
| `POST` | `/api/v1/workspaces/:workspaceId/search/history` | `VIEWER+` | Record an explicit search entry in `activity_logs` | `201`, `400`, `403` |
| `DELETE` | `/api/v1/workspaces/:workspaceId/search/history` | `VIEWER+` | Clear current user's recent searches in workspace | `200`, `403` |
| `GET` | `/api/v1/pages/:pageId/share` | `VIEWER+` | Inspect page visibility & collaborator overrides | `200`, `403`, `404` |
| `PATCH` | `/api/v1/pages/:pageId/share` | `ADMIN+` / Creator | Update visibility (`WORKSPACE`, `RESTRICTED`, `PUBLIC_READ`) | `200`, `400`, `403`, `404` |
| `POST` | `/api/v1/pages/:pageId/share/members` | `ADMIN+` / Creator | Grant/update per-page member permission & notify user | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/pages/:pageId/share/members/:userId` | `ADMIN+` / Creator | Remove explicit collaborator permission | `200`, `403`, `404` |
| `GET` | `/api/v1/public/pages/:pageId` | Public | Read `PUBLIC_READ` unarchived snapshot without auth | `200`, `404` |
| `GET` | `/api/v1/pages/:pageId/comments` | `VIEWER+` | List threaded page comments and replies | `200`, `403` |
| `POST` | `/api/v1/pages/:pageId/comments` | `VIEWER+` | Add comment / reply & emit `@mention` notifications | `201`, `400`, `403` |
| `PATCH` | `/api/v1/comments/:commentId` | Author / `EDITOR+` | Edit comment body (author) or resolve thread (`EDITOR+`) | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/comments/:commentId` | Author or `ADMIN+` | Delete comment | `200`, `403`, `404` |
| `GET` | `/api/v1/notifications` | Cookie | List user notifications & unread count | `200`, `401` |
| `PATCH` | `/api/v1/notifications/:notificationId/read` | Cookie | Mark notification read | `200`, `403`, `404` |
| `POST` | `/api/v1/notifications/read-all` | Cookie | Mark all notifications read | `200`, `401` |
| `GET` | `/api/v1/workspaces/:workspaceId/activity` | `VIEWER+` | ACL-filtered workspace audit/activity feed | `200`, `403` |

### AI Assistant (Phase 13)
| Method | Endpoint | Auth & Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/workspaces/:workspaceId/ai/ask` | `VIEWER+` | ACL-filtered RAG question answering | `200`, `400`, `403`, `429` |
| `POST` | `/api/v1/pages/:pageId/ai/summarize` | `VIEWER+` | Summarize authorized page content | `200`, `403`, `429` |
| `POST` | `/api/v1/pages/:pageId/ai/extract-tasks` | `EDITOR+` | Extract structured action items | `200`, `403`, `429` |

---

## 3. Validation & Error Codes

Standard error `code` values:
- `VALIDATION_ERROR` (`400`)
- `UNAUTHORIZED` (`401`)
- `FORBIDDEN` (`403`)
- `NOT_FOUND` (`404`)
- `CONFLICT` (`409` — duplicate slug/email or stale document `version`)
- `PAYLOAD_TOO_LARGE` (`413`)
- `RATE_LIMITED` (`429`)
- `INTERNAL_ERROR` (`500`)
- `SERVICE_UNAVAILABLE` (`503`)
