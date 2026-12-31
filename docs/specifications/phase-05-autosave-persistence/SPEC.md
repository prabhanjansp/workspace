# Phase 5 Specification — Autosave Hardening & S3 Attachments

**Phase Number:** 5  
**Phase Name:** Autosave Hardening, Concurrency & S3 Attachments  
**Version:** `0.6.0`  
**Status:** Complete & Merged (`PR #13`, commit `a1bab3a` into `develop`)  
**GitHub Issue:** [#12](https://github.com/prabhanjansp/workspace/issues/12)  
**Branch:** `feature/autosave-attachments`

---

## 1. Phase Overview

- **Objective:** Eliminate autosave race conditions and data loss via `maxWait` debouncing, `AbortController` request cancellation, bounded exponential backoff retries, and navigation protection, while delivering production-ready **S3/MinIO Presigned File & Image Attachments** (Module 9).
- **Dependencies:** Phase 0 (`S3StorageService`), Phase 1–3 (`auth`, `workspaces`, `pages`), Phase 4 (`WorkSpaceEditor`, `blocks`).

---

## 2. Functional Requirements

### FR-5.1: Hardened Autosave & Concurrency Controller
- **Debouncing + `maxWait`:** Typing schedules a debounced save (`800ms`) bounded by a `3000ms` maximum wait so continuous editing persists periodically.
- **Request Cancellation & Single-Flight Queueing:** Edits during an active HTTP save queue one follow-up save executed only after the new `version` returns (preventing self-inflicted `409` races), while `Cmd/Ctrl+S`, page switches, and unmount abort pending requests cleanly via `AbortController`.
- **Bounded Retry Backoff:** Transient network/`5xx` save errors enter `Retrying (k/3)...` using `[1000ms, 2000ms, 4000ms]` backoff before falling back to manual `"Retry now"`. Client errors (`4xx`, including `409 CONFLICT`) never auto-retry blindly.
- **Navigation Protection:** Registered `window.beforeunload` AND React Router `useBlocker` via [UnsavedChangesPrompt.tsx](../../../frontend/src/features/editor/UnsavedChangesPrompt.tsx) prompting `"Stay & edit"`, `"Discard & leave"`, or `"Save & leave"`.

### FR-5.2: Presigned S3/MinIO Attachments & Image Uploader
- `POST /api/v1/workspaces/:workspaceId/attachments/presign` (`EDITOR+`): Validates safe MIME allowlist (`PNG`, `JPEG`, `WEBP`, `GIF`, `PDF`, `TXT`, `MD`, `CSV`, `JSON`, `DOCX`, `XLSX`), caps size at `25 MB`, verifies optional `pageId` belongs to the workspace and is not archived, generates a server-owned UUID object key (`workspaces/:workspaceId/attachments/:id.:ext`), presigns the PUT URL, and records `PENDING` metadata.
- `POST /api/v1/attachments/:attachmentId/confirm` (`EDITOR+`): Confirms object existence in S3/MinIO via `HeadObjectCommand` and transitions status to `READY`.
- `GET /api/v1/workspaces/:workspaceId/attachments` (`VIEWER+`, `?pageId=`): Lists confirmed `READY` attachments.
- `GET /api/v1/attachments/:attachmentId/download` (`VIEWER+`): Returns short-lived presigned GET URL (`3600s`) or `302` redirect when `?redirect=true`.
- `DELETE /api/v1/attachments/:attachmentId` (`EDITOR+`): Removes S3 object via `DeleteObjectCommand` and deletes Postgres row cleanly.
- [ImageBlockNode.tsx](../../../frontend/src/features/editor/extensions/ImageBlockNode.tsx) and [PageAttachmentsPanel.tsx](../../../frontend/src/features/attachments/PageAttachmentsPanel.tsx) integrate direct file uploads via `uploadWorkspaceAttachment`.

---

## 3. Technical Architecture

```mermaid
sequenceDiagram
    actor Editor as Browser Editor
    participant API as Express Attachments API
    participant DB as PostgreSQL (attachments)
    participant S3 as MinIO / S3 Bucket
    Editor->>API: POST /workspaces/:id/attachments/presign
    API->>S3: Ensure bucket & presign PUT URL
    API->>DB: INSERT attachments (status=PENDING)
    API-->>Editor: { attachment, uploadUrl }
    Editor->>S3: PUT file directly to S3 (zero Node proxy RAM)
    Editor->>API: POST /attachments/:attachmentId/confirm
    API->>S3: HeadObjectCommand verifyObjectExists
    API->>DB: UPDATE status = READY + ActivityLog
    API-->>Editor: { attachment }
```

---

## 4. Database Specification

- Reuses `attachments` (`size_bytes` `BigInt` serialized via `Number(row.sizeBytes)` in DTOs) and `activity_logs` from initial schema (`0` migrations required).

---

## 5. API Specification

Documented in [docs/04-api-documentation.md](../../04-api-documentation.md) and [docs/api/openapi.yaml](../../api/openapi.yaml):
- `GET /api/v1/workspaces/:workspaceId/attachments` (`200`, `403`)
- `POST /api/v1/workspaces/:workspaceId/attachments/presign` (`201`, `400`, `403`, `404`, `503`)
- `POST /api/v1/attachments/:attachmentId/confirm` (`200`, `400`, `403`, `404`)
- `GET /api/v1/attachments/:attachmentId/download` (`200`, `302`, `400`, `403`, `404`)
- `DELETE /api/v1/attachments/:attachmentId` (`200`, `403`, `404`)

---

## 6. Frontend Specification

- `frontend/src/features/attachments/` (`attachments.api.ts`, `useAttachments.ts`, `PageAttachmentsPanel.tsx`).
- `frontend/src/features/editor/` (`WorkSpaceEditor.tsx`, `EditorToolbar.tsx`, `UnsavedChangesPrompt.tsx`, `EditorUploadContext.tsx`, `ImageBlockNode.tsx`).

---

## 7. Backend Specification

- `backend/src/shared/storage/s3.ts` (`deleteObject`)
- `backend/src/middleware/rbac.ts` (`createRequireAttachmentRole`)
- `backend/src/modules/attachments/` (`types`, `schema`, `service`, `controller`, `routes`)

---

## 8. Security Considerations

- Active-content MIMEs (`image/svg+xml`, `text/html`) rejected server-side; filenames stripped of directory traversal & control chars (`sanitizeAttachmentFileName`); S3 keys are server-generated UUIDs.
- Unconfigured S3 fails cleanly (`503`) before creating `PENDING` database rows.
- Every attachment read/write enforces independent workspace RBAC via `createRequireAttachmentRole`.

---

## 9. Testing Specification

- **Backend Unit Tests:** `tests/unit/attachments.schema.test.ts` -> **10 files, 26 tests passed**.
- **Backend Integration Tests (Supertest + PostgreSQL):** `tests/integration/attachments.routes.test.ts` -> **16 files, 43 tests passed**.
- **Frontend Component & Controller Tests:** `AutosaveFlows.test.tsx` (3 tests) + `AttachmentsFlows.test.tsx` (2 tests) -> **8 files, 17 tests passed**.
- **Playwright Chromium E2E:** `e2e/autosave-navigation.spec.ts` + existing 4 suites -> **5 Playwright workflows passed (`12.4s`)**.

---

## 10. Performance & 11. Dependencies

- Browser streams binaries directly to S3/MinIO via presigned PUT URLs (`0` binary buffering in Node.js heap).
- Zero new npm packages required (`0` vulnerabilities in `npm audit --audit-level=high`).

---

## 12. Implementation Summary & 13. Deployment Notes

- Set `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, and `S3_REGION` (pre-configured for MinIO in `docker-compose.yml`). Without S3 env vars, attachment presign returns `503` while editor/page workflows remain operational.

---

## 14. Learning Summary

Documented in [docs/guides/phase-05-learning-guide.md](../../guides/phase-05-learning-guide.md).

---

## 15. Phase Acceptance Criteria

- [x] `800ms` debounce + `3000ms` `maxWait` + single-flight queueing + `AbortController` cancellation
- [x] Exponential retry backoff + `409` conflict guard + `beforeunload` / `useBlocker` navigation protection
- [x] Presign, direct PUT, confirm, list, download (`200`/`302`), delete attachments & direct `ImageBlockNode` uploads
- [x] Unit, PostgreSQL integration, React component, Playwright E2E, typecheck, lint, `npm audit`, and build passed
- [x] GitHub PR review, CI checks, and merge into `develop` (`PR #13`, commit `a1bab3a`, 5/5 workflows passed)

---

## 16. Release Information

- **Version:** `0.6.0`
- **Branch:** `feature/autosave-attachments`
- **Pull Request:** [#13](https://github.com/prabhanjansp/workspace/pull/13)
- **Merge Commit:** `a1bab3a` (merged into `develop` on 2026-12-31)
- **Related Issue:** `#12`
- **Release Date:** 2026-12-31
