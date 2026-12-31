# Phase 5 Learning Guide — Concurrency, Autosave Control & Presigned Object Storage

This guide explains the distributed systems patterns implemented in **Phase 5**: preventing stale saves, protecting navigation, and offloading binary file uploads directly to S3-compatible object storage.

---

## Concept 1: Debounce + `maxWait` + Single-Flight Versioning

1. **Why pure debouncing isn't enough:** A `800ms` debounce delays saving until the user pauses typing — meaning someone typing steadily for 2 minutes would lose everything if their laptop crashed before pausing! Adding a **`maxWait` (`3000ms`)** timer guarantees periodic checkpoints during continuous typing.
2. **Why naive parallel autosaves fail with OCC (`409`):** If Request A (`expectedVersion: 1`) is still over the network when the user types again and Request B (`expectedVersion: 1`) fires concurrently, A increments Postgres to `version = 2` and B fails with `409 Conflict`!
3. **Our Single-Flight Queue + `AbortController`:**
   - Automatic saves arriving while `inFlightRef.current` is true mark `queuedFollowUpRef.current = true` instead of firing prematurely with a stale `expectedVersion`.
   - Manual `Cmd/Ctrl+S`, page switches, and unmount abort stalled/obsolete HTTP calls cleanly via `AbortController`.
   - Transient network/`5xx` errors trigger bounded exponential backoff (`1s -> 2s -> 4s`) while semantic client rejections (`409`, `400`, `403`) stop immediately so user conflict prompts appear safely.

---

## Concept 2: Presigned S3 / MinIO Uploads vs Proxying Through Node.js

```mermaid
sequenceDiagram
    Browser->>ExpressAPI: 1. POST /presign (fileName, mimeType, sizeBytes)
    ExpressAPI->>Browser: 2. Short-lived signed PUT URL (300s)
    Browser->>MinIO: 3. Direct binary PUT (0 Node RAM!)
    Browser->>ExpressAPI: 4. POST /confirm
    ExpressAPI->>MinIO: 5. HeadObject verify exists -> DB status READY
```

- **Why Presigned URLs win in SaaS architecture:** Uploading a 25 MB PDF through Express buffers memory/sockets in Node.js (and times out behind serverless reverse proxies). Issuing a cryptographically signed 5-minute S3 `PUT` URL lets the browser upload directly to MinIO/S3 while PostgreSQL keeps ownership, MIME type, and RBAC metadata.
- **Security Controls (`attachments.schema.ts`, `rbac.ts`):**
  - **MIME Allowlist:** Excludes `image/svg+xml` and `text/html` because inline SVGs can contain `<script>` payloads.
  - **Server-Assigned Keys:** User filenames are sanitized only for display (`sanitizeAttachmentFileName`) while S3 object keys use server UUIDs (`workspaces/<wsId>/attachments/<id>.<ext>`), preventing directory traversal (`../`).
  - **Two-Phase `PENDING -> READY` Confirmation:** Confirms the binary actually arrived in S3 (`HeadObjectCommand`) before marking the attachment active.

---

## Common Mistakes

1. **Calling `useBlocker` unconditionally inside tests using `<MemoryRouter>`:** `useBlocker` throws unless mounted under a Data Router (`createBrowserRouter` / `createMemoryRouter`). Guarding via `UNSAFE_DataRouterContext` keeps unit tests and production clean.
2. **Returning `BigInt` directly in Express JSON responses:** Prisma maps Postgres `BIGINT` (`size_bytes`) to JS `bigint`, causing `JSON.stringify` to throw unless converted cleanly to `number` (`Number(row.sizeBytes)`).
3. **Trusting `Confirm` `objectKey` from client or storing client paths:** Always generate `objectKey` server-side from `workspaceId` and `attachmentId`.

---

## Hands-On Exercise (Attempt Independently)

1. **Objective:** Add a `"Copy Markdown Link"` button inside [PageAttachmentsPanel.tsx](file:///Users/prabhanjansp/.gemini/antigravity/scratch/workspace/frontend/src/features/attachments/PageAttachmentsPanel.tsx) that copies `[fileName](/api/v1/attachments/<id>/download?redirect=true)` using `navigator.clipboard.writeText`, and add a unit test verifying clipboard invocation and feedback state in [AttachmentsFlows.test.tsx](file:///Users/prabhanjansp/.gemini/antigravity/scratch/workspace/frontend/src/__tests__/AttachmentsFlows.test.tsx).

---

## Conceptual Review Questions

1. Why does storing `sizeBytes` cleanly inside PostgreSQL while storing binary bytes in S3/MinIO scale better than storing `BYTEA` blobs inside PostgreSQL?
2. What happens if a user triggers `autosave`, disconnects Wi-Fi for 1.5 seconds, and reconnects? How do `retryDelaysMs` and `expectedVersion` interact?
3. Why did we disallow `image/svg+xml` in `ALLOWED_ATTACHMENT_MIMES` even though it is technically an image MIME type?
