# ADR-007: Real-Time Collaboration with Socket.IO & Yjs CRDT

**Status:** Accepted  
**Date:** 2026-12-31  
**Phase:** Phase 9 — Real-Time Collaboration

---

## Context
Phase 8 delivered asynchronous collaboration (`RESTRICTED`/`PUBLIC_READ` page ACLs, threaded comments, version snapshots, notifications, and activity logs). However, two users editing the same page simultaneously had to reload to see changes, hit `409 CONFLICT` on concurrent saves, had no awareness of who else was online, and relied on polling/mutation-triggered invalidation for comments and notifications.

## Problem
We need a real-time synchronization layer that satisfies five architectural constraints:
1. Strong WebSocket authentication and page-level authorization (`ws_session` `HttpOnly` cookie, CSWSH Origin checks, `RESTRICTED` page ACLs, and `VIEWER` write blocking).
2. Deterministic conflict-free convergence for rich-text edits (Yjs CRDT + Tiptap `Collaboration` / `CollaborationCaret`).
3. Elimination of duplicate initial document insertion when multiple collaborators join an unseeded page simultaneously.
4. Compatibility with existing PostgreSQL `blocks` storage, optimistic locking (`pages.version`), and existing standalone offline editor tests.
5. Minimal server-side DOM complexity (no headless JSDOM/ProseMirror schema execution inside Node API workers unless required).

## Options Considered
1. **Operational Transformation (OT) over custom WebSockets:** High algorithm complexity for nested block trees and marks; hard to reason about edge-case convergence under disconnect/reconnect.
2. **Hocuspocus Dedicated Node Server:** Adds a second backend process and port/deployment topology outside our modular monolith before scale justifies it.
3. **In-Process Socket.IO Gateway + Binary Yjs Room Hub (`YjsHub`) integrated into `server.ts`:** Reuses our Express HTTP server, Prisma connection, `assertPageRole`, `hashToken`, and CSWSH `CORS_ORIGIN` rules cleanly behind a typed `RealtimeEmitter` / `createRealtimeBridge()` interface.

## Decision
Implement **Option 3**: attach a Socket.IO gateway (`attachRealtimeGateway`) directly to the Express `http.Server` in `backend/src/server.ts`, coordinate per-page `Y.Doc` binary state and presence via `YjsHub`, wire REST side-effects cleanly via `RealtimeEmitter`, and bridge Yjs + `y-protocols/awareness` into Tiptap using `SocketYjsProvider`.

## Key Design Mechanics
- **Single-Seeder Room Lock:** `YjsHub` assigns `shouldSeedFromDb = true` to at most one `EDITOR+` socket per unseeded room, converting PostgreSQL `initialDocument` into Yjs binary state once via `prosemirrorToYXmlFragment`. Subsequent editors and viewers receive the accumulated `Y.Doc` state directly without re-seeding.
- **Remote vs. Local Transaction Filtering:** `WorkSpaceEditor` skips Yjs remote transactions (`isChangeOrigin(transaction)`) so remote edits never trigger redundant autosave loops on receiving tabs.
- **Version Broadcast Synchronization:** Successful PostgreSQL saves (`BlocksService`) broadcast `page:saved { version }` to `page:<pageId>` so peers stay synchronized on the latest DB version and avoid unnecessary `409 Conflict` interrupts.
- **Safe Offline/Unit-Test Mode:** Without an active Socket.IO connection, `WorkSpaceEditor` seamlessly keeps standalone `StarterKit` undo/redo and strict Phase 5 `409 Conflict` semantics intact.

## Consequences
- **Positive:** Sub-second multi-browser editing, live presence/cursors, instant comment & notification push, zero extra infrastructure processes in Phase 9.
- **Negative / Future Evolution:** In-memory `YjsHub` assumes single-instance sticky WebSocket routing; scaling to multiple Node replicas in Phase 10/12 will add the `@socket.io/redis-adapter` and optional persistent Yjs binary snapshot compaction in PostgreSQL or Redis.
