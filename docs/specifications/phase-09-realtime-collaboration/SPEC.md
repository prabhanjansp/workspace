# Phase 9 Specification: Real-Time Collaboration (`Socket.IO + Yjs`)

**Version:** `0.10.0`  
**Status:** Complete & Merged (`PR #21`, commit `1e541e2` into `develop`)  
**GitHub Issue:** [#20](https://github.com/prabhanjansp/workspace/issues/20)  
**Pull Request:** [#21](https://github.com/prabhanjansp/workspace/pull/21)  
**Feature Branch:** `feature/realtime-collaboration`

---

## 1. Phase Overview

- **Objective:** Upgrade WorkSpace from asynchronous collaboration into live multi-user real-time collaboration using an authenticated Socket.IO WebSocket gateway, per-page Yjs CRDT synchronization (`@tiptap/extension-collaboration`), remote collaborator carets (`@tiptap/extension-collaboration-caret`), live presence badges, and real-time REST event pushes for comments, page sharing, metadata updates, version restores, and user notifications.
- **Scope:** Backend `realtime` module (`YjsHub` + `attachRealtimeGateway`), `RealtimeEmitter` / `createRealtimeBridge()` integration into `BlocksService`, `CollaborationService`, and `PagesService`, Vite `/socket.io` WS proxy config, frontend `SocketProvider`, `SocketYjsProvider`, `PresenceAvatars`, collaborative Tiptap extensions in `WorkSpaceEditor`, live query cache invalidations in `PageDetailPage`, and comprehensive unit, integration, component, and 2-browser Playwright E2E tests.
- **Dependencies:** Phases 0–8 (`ws_session` cookies, `assertPageRole`, Tiptap v3 block editor, PostgreSQL `blocks` & `page.version` OCC, comments, page sharing ACLs, notifications).

---

## 2. Functional Requirements

1. **Authenticated WebSocket Connections (`FR-9.1`):**
   - Connections authenticate on handshake via the existing `ws_session` `HttpOnly` cookie (`hashToken` -> non-revoked, unexpired `Session` in PostgreSQL) paired with strict `Origin` header matching against `CORS_ORIGIN`.
   - Unauthenticated or cross-origin connections fail immediately with `UNAUTHORIZED` / `FORBIDDEN_ORIGIN`.
2. **Page Room Authorization & Dynamic Revalidation (`FR-9.2`):**
   - `page:join` validates UUID payload and verifies `assertPageRole(..., 'VIEWER')` in PostgreSQL, blocking uninvited users on `RESTRICTED` pages and archived pages.
   - `VIEWER` sockets receive read-only sync state (`canEdit: false`) and are rejected with `FORBIDDEN` if they emit `yjs:update`.
   - When page visibility or member permissions change (`share:updated`), active sockets in the room are dynamically revalidated—promoting/demoting edit permissions or evicting removed members with `page:access-revoked`.
3. **Conflict-Free Collaborative Block Editing (`FR-9.3`):**
   - Multiple editors typing concurrently in the same page merge deterministically via Yjs binary CRDT frames relayed through `YjsHub`.
   - A leader-guarded seeding flag (`shouldSeedFromDb`) ensures the initial PostgreSQL document is converted into `Y.XmlFragment('default')` by at most one editor once per unseeded room, preventing duplicated content.
   - Remote collaborator cursors and colored selection labels render live via `@tiptap/extension-collaboration-caret` and `y-protocols/awareness`.
   - Collaborative `Undo`/`Redo` operates locally per client (`StarterKit` `undoRedo: false`, handled by Yjs `yUndoPlugin`).
4. **Live Presence & Real-Time UI Pushes (`FR-9.4`):**
   - `PresenceAvatars` renders live connection status (`Live · N online`) and deduplicated collaborator avatars with deterministic colors and `Editing`/`Viewing` roles.
   - PostgreSQL saves (`page:saved`) broadcast updated `version` numbers across peers; comments (`comment:created`/`updated`/`deleted`), metadata (`page:meta-updated`), sharing (`share:updated`), version restores (`yjs:reset`), and user notifications (`notification:new`) invalidate TanStack Query caches immediately without polling.

---

## 3. Technical Architecture

See [09-realtime-collaboration-sequence.mmd](../../diagrams/09-realtime-collaboration-sequence.mmd) and [ADR-007](../../decisions/ADR-007-realtime-socketio-yjs.md).

```mermaid
flowchart TB
    Editor["WorkSpaceEditor (Tiptap + Collaboration + CollaborationCaret)"] <-->|Binary Yjs & Awareness| Provider["SocketYjsProvider (Y.Doc + Awareness)"]
    Provider <-->|WSS /socket.io (withCredentials)| Proxy["Vite WS Proxy / Load Balancer"]
    Proxy <--> Gateway["Socket.IO Gateway (Cookie Auth + Origin Check + assertPageRole)"]
    Gateway <--> Hub["YjsHub (Room Y.Doc, Single-Seeder Lock, Presence)"]
    REST["BlocksService / CollaborationService / PagesService"] -->|RealtimeEmitter Bridge| Gateway
    REST <--> DB[("PostgreSQL 16 (Sessions, Pages, Blocks, Comments, Notifications)")]
```

---

## 4. Database Specification

- **No new SQL migration required:** Phase 9 builds cleanly on the Phase 0–8 PostgreSQL schema (`sessions`, `pages`, `page_permissions`, `blocks`, `comments`, `notifications`, `page_versions`).
- Document persistence remains stored in normalized `blocks` and `page_versions` rows via debounced `PATCH /api/v1/pages/:id/content`, synchronized across peers via `page:saved`.

---

## 5. Realtime & Event Specification

| Event | Direction | Payload | Auth / RBAC |
| :--- | :--- | :--- | :--- |
| `page:join` | Client -> Server (Ack) | `{ pageId }` | Session + `assertPageRole(VIEWER+)` |
| `page:leave` | Client -> Server | `{ pageId }` | Active room member |
| `yjs:sync-state` | Server -> Joining Client | `{ pageId, state, shouldSeedFromDb, serverSeeded, canEdit, presence }` | Room `VIEWER+` |
| `yjs:seed-request` | Server -> Promoted Editor | `{ pageId }` | Promoted `EDITOR+` if leader drops |
| `yjs:update` | Client <-> Room Peers | `{ pageId, update, originSocketId? }` | Must hold cached `EDITOR+` role (`<= 2 MiB`) |
| `awareness:update` | Client <-> Room Peers | `{ pageId, update, originSocketId? }` | Room member (`<= 64 KiB`) |
| `presence:update` | Server -> Room | `{ pageId, users: PresenceUser[] }` | Room member |
| `page:saved` | Server -> Room | `{ pageId, version, savedByUserId, updatedAt }` | Emitted by `BlocksService` after DB commit |
| `comment:created\|updated\|deleted` | Server -> Room | `{ pageId, commentId }` | Emitted by `CollaborationService` |
| `share:updated` | Server -> Room | `{ pageId, visibility }` | Emitted by `CollaborationService` |
| `page:meta-updated` | Server -> Room | `{ pageId, workspaceId, title }` | Emitted by `PagesService` |
| `page:role-updated` | Server -> Socket | `{ pageId, canEdit }` | Revalidation on share change |
| `page:access-revoked` | Server -> Socket | `{ pageId }` | Emitted upon room eviction |
| `yjs:reset` | Server -> Room | `{ pageId, version }` | Emitted on snapshot restore |
| `notification:new` | Server -> `user:<id>` | `{ notificationCountDelta }` | Emitted to target user only |

---

## 6. Frontend Specification

- **New module:** `frontend/src/features/realtime/`:
  - [realtime.types.ts](../../../frontend/src/features/realtime/realtime.types.ts)
  - [SocketContext.tsx](../../../frontend/src/features/realtime/SocketContext.tsx)
  - [SocketYjsProvider.ts](../../../frontend/src/features/realtime/SocketYjsProvider.ts)
  - [PresenceAvatars.tsx](../../../frontend/src/features/realtime/PresenceAvatars.tsx)
- **Updated modules:**
  - [App.tsx](../../../frontend/src/app/App.tsx): Mounted `<SocketProvider>` inside `<QueryClientProvider>`.
  - [WorkSpaceEditor.tsx](../../../frontend/src/features/editor/WorkSpaceEditor.tsx): Optional `socket` + `collaborativeUser` integration adding Yjs `Collaboration` + `CollaborationCaret`, disabling `StarterKit` `undoRedo` in CRDT mode, skipping remote Yjs mutations (`isChangeOrigin`) from triggering duplicate autosaves, handling `page:saved` version bumps and collaborative `409` auto-resolution while preserving full Phase 5 unit/offline behavior.
  - [PageDetailPage.tsx](../../../frontend/src/features/pages/PageDetailPage.tsx): Displays `<PresenceAvatars />`, subscribes to `comment:*`, `share:updated`, `page:meta-updated`, handles `page:access-revoked` and `yjs:reset`, and re-keys `WorkSpaceEditor` cleanly on mode switches or restores.
  - [globals.css](../../../frontend/src/styles/globals.css): Styled `.collaboration-carets__caret` and `.collaboration-carets__label`.
  - [vite.config.ts](../../../frontend/vite.config.ts): Enabled WebSocket proxying (`ws: true`) on `/socket.io` in both dev `server` and `preview` proxies.

---

## 7. Backend Specification

- **New module:** `backend/src/modules/realtime/`:
  - [realtime.types.ts](../../../backend/src/modules/realtime/realtime.types.ts): Shared types, `createRealtimeBridge()`, deterministic hex color palette, strict cookie parser.
  - [yjs.hub.ts](../../../backend/src/modules/realtime/yjs.hub.ts): `YjsHub` room coordinator (`joinRoom`, `applyUpdate`, `leaveRoom`, `leaveAllRooms`, `updateSocketPermission`, `resetRoom`, `destroyAll`).
  - [realtime.gateway.ts](../../../backend/src/modules/realtime/realtime.gateway.ts): `attachRealtimeGateway()` mounting Socket.IO handshake middleware, Zod payload validation, room ACL checks, binary relays, and dynamic `revalidatePageRoom`.
- **Integration hooks:** [server.ts](../../../backend/src/server.ts) (wrapped Express in `http.createServer` + graceful `gateway.close()`), [app.ts](../../../backend/src/app.ts), [blocks.service.ts](../../../backend/src/modules/blocks/blocks.service.ts), [collaboration.service.ts](../../../backend/src/modules/collaboration/collaboration.service.ts), and [pages.service.ts](../../../backend/src/modules/pages/pages.service.ts).

---

## 8. Security Considerations

- **WebSocket Authentication:** Uses the server-issued `HttpOnly` `ws_session` cookie (not client-supplied identity tokens or URL query secrets), validated via SHA-256 `tokenHash` lookup and session expiry/revocation checks in PostgreSQL.
- **CSWSH Prevention:** Rejects Socket.IO handshakes whose `Origin` header does not match `CORS_ORIGIN`.
- **Room & Write Authorization:** Enforces `assertPageRole(VIEWER+)` on `page:join` (protecting `RESTRICTED` and archived pages) and requires `EDITOR+` before applying or broadcasting `yjs:update`. Revalidates live sockets synchronously whenever sharing permissions change.
- **Payload Boundedness & XSS:** Enforces `2 MiB` frame limit on `yjs:update`, `64 KiB` on `awareness:update`, UUID schema checks on `pageId`, and relies on `@tiptap/extension-collaboration-caret` strict 6-digit hex color sanitization + text-node cursor rendering.

---

## 9. Testing Specification

- **Backend Unit (`backend/tests/unit/yjsRoom.test.ts` — 4 tests):** Verifies viewer non-seeding, single-editor seed leadership, concurrent Yjs update convergence, seeder handoff on disconnect, memory cleanup when room empties, room reset, cookie decoding, and hex palette stability.
- **Backend Integration (`backend/tests/integration/realtime.gateway.test.ts` — 2 tests):** Exercises live Socket.IO over HTTP + PostgreSQL: unauthenticated rejection, CSWSH wrong-origin rejection, `RESTRICTED` ACL denial/allowance, `VIEWER` write blocking, 2-client CRDT convergence, presence updates, REST comment/`@mention` notification broadcasts, `page:saved` version broadcast, snapshot restore `yjs:reset`, and live access revocation eviction.
- **Frontend Unit/Component (`frontend/src/__tests__/RealtimeFlows.test.tsx` — 3 tests):** Verifies `PresenceAvatars` deduplication/overflow, `SocketYjsProvider` dual-client convergence without duplicate seeding, `SocketProvider` notification cache invalidation, and remote `page:saved` version syncing in `WorkSpaceEditor`.
- **End-to-End (`e2e/realtime.spec.ts`):** Spawns two separate authenticated Chromium contexts (Owner + Invited Editor via UI flow), verifies `Live · 2 online`, verifies bidirectional live typing without reload, waits for debounced autosave, and confirms live comment streaming between browsers.

---

## 10. Performance Considerations

- Yjs document state updates transmit compact binary frames directly in memory without hitting PostgreSQL on every keystroke; PostgreSQL persists debounced JSON/block updates (`800ms` debounce / `3000ms` `maxWait`).
- Empty rooms destroy their `Y.Doc` immediately (`leaveRoom`) to guarantee bounded server RAM usage.
- Frontend `Tiptap` packages (`@tiptap/*`) were pinned to exact `3.35.3` and deduplicated via `npm dedupe` to prevent duplicate `@tiptap/core` / `@tiptap/pm` copies from bloating the bundle or breaking ProseMirror plugin identity.

---

## 11. Dependencies

- **`backend` (`backend/package.json`):**
  - `socket.io@^4.8.4`, `yjs@^13.6.33`, `y-protocols@^1.0.7` (runtime), `socket.io-client@^4.8.4` (devDependency for integration testing)
- **`frontend` (`frontend/package.json`):**
  - `socket.io-client@^4.8.4`, `yjs@^13.6.33`, `y-protocols@^1.0.7`, `@tiptap/y-tiptap@^3.3.3`
  - Pinned `@tiptap/*` extensions/core to exact `3.35.3` (`@tiptap/extension-collaboration@3.35.3`, `@tiptap/extension-collaboration-caret@3.35.3`, etc.)

---

## 12. Implementation Summary

- **Created Backend Files:** `backend/src/modules/realtime/{realtime.types.ts,yjs.hub.ts,realtime.gateway.ts}`, `backend/tests/unit/yjsRoom.test.ts`, `backend/tests/integration/realtime.gateway.test.ts`
- **Modified Backend Files:** `backend/src/app.ts`, `backend/src/server.ts`, `backend/src/modules/blocks/blocks.service.ts`, `backend/src/modules/collaboration/collaboration.service.ts`, `backend/src/modules/pages/pages.service.ts`, `backend/package.json`
- **Created Frontend & E2E Files:** `frontend/src/features/realtime/{realtime.types.ts,SocketContext.tsx,SocketYjsProvider.ts,PresenceAvatars.tsx}`, `frontend/src/__tests__/RealtimeFlows.test.tsx`, `e2e/realtime.spec.ts`
- **Modified Frontend Files:** `frontend/src/app/App.tsx`, `frontend/src/features/editor/WorkSpaceEditor.tsx`, `frontend/src/features/pages/PageDetailPage.tsx`, `frontend/src/styles/globals.css`, `frontend/vite.config.ts`, `frontend/package.json`

---

## 13. Deployment and Configuration

- Ensure reverse proxies (Nginx, Caddy, Cloudflare, ALB, etc.) forward WebSocket `Upgrade: websocket` / `Connection: Upgrade` headers on `/socket.io/*` to the backend port (`PORT`) and maintain sticky sessions if horizontally scaling past 1 backend replica (Redis adapter planned for Phase 10/12).
- `CORS_ORIGIN` must match the exact public frontend origin for WebSocket handshakes to succeed.

---

## 14. Learning Summary

Covered in full 12-step detail in [Phase 9 Learning Guide](../../guides/phase-09-learning-guide.md): HTTP polling vs. WebSockets, Socket.IO gateway & rooms, cookie handshake auth + CSWSH protection, CRDT (`Y.Doc`) convergence vs. OT, leader-guarded initial seeding, `y-protocols/awareness` carets, React 19 StrictMode provider lifecycles, hands-on exercises, review questions, and interview prep.

---

## 15. Phase Acceptance Criteria

- [x] Socket.IO gateway attaches cleanly to Express HTTP server with cookie handshake auth & CSWSH checks
- [x] Page rooms enforce `assertPageRole` (`RESTRICTED` page privacy & `VIEWER` write restrictions)
- [x] Multi-user Yjs CRDT synchronization + remote collaborator cursors (`CollaborationCaret`) implemented
- [x] Live presence avatars & online collaborator counts rendered cleanly in page header
- [x] REST saves, comments, mentions, share changes, and version restores push real-time updates cleanly
- [x] Unit, PostgreSQL integration, React component, and 2-browser Playwright E2E tests pass cleanly (`npm audit`: 0 high/critical vulnerabilities)

---

## 16. Release Information

- **Version:** `0.10.0`
- **Git Branch:** `feature/realtime-collaboration`
- **Related Issue:** [#20](https://github.com/prabhanjansp/workspace/issues/20)
- **Pull Request:** [#21](https://github.com/prabhanjansp/workspace/pull/21) (merged commit `1e541e2` into `develop`, `2026-12-31T16:09:28Z`)
