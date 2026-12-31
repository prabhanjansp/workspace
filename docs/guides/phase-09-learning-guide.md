# Phase 9 Learning Guide — Real-Time Collaboration (`Socket.IO + Yjs CRDT`)

This guide breaks down every Phase 9 concept using WorkSpace's 12-step engineering teaching methodology.

---

## Module A: WebSockets, Socket.IO Rooms & WebSocket Security

### Step 1: Concept Introduction
HTTP is a **request-response** protocol: the client asks ("Give me comments") and the server answers, then closes or resets the exchange. A **WebSocket** upgrades one HTTP connection into a long-lived, full-duplex TCP tunnel where *both* the browser and the Node.js server can push frames at any millisecond.

### Step 2: Why It Exists
If Bob adds a comment or types a word on Alice's page, pure HTTP requires Alice to either refresh the page or poll `GET /comments` every few seconds—wasting database queries when nothing changed and introducing awkward multi-second lag when something *did* change.

### Step 3: Internal Working
1. The browser starts with an HTTP/1.1 `GET /socket.io/?EIO=4&transport=websocket` request carrying the `ws_session` `HttpOnly` cookie and `Origin` header.
2. Express doesn't handle this upgrade alone; Socket.IO intercepts `upgrade` events attached to `http.createServer(app)`.
3. Before firing `'connection'`, Socket.IO runs our async middleware (`io.use(...)`): verifying `Origin === CORS_ORIGIN` and checking the PostgreSQL `sessions` table.
4. Once authenticated, the socket joins `user:${userId}` (private notifications) and, upon verified `page:join`, joins `page:${pageId}` (document & comment updates).

### Step 4: Architecture Diagram
See [09-realtime-collaboration-sequence.mmd](../diagrams/09-realtime-collaboration-sequence.mmd).

### Step 5: Real-World Example in WorkSpace
When Owner revokes Bob's access to a `RESTRICTED` page in `SharePageModal`, `CollaborationService.removePagePermission` commits PostgreSQL, calls `realtime.revalidatePageRoom(pageId)`, and Socket.IO immediately evicts Bob's open tab (`page:access-revoked`) rather than waiting for Bob to reload.

### Step 6 & 7: Code Walkthrough & Project Location
- Handshake auth & room ACL enforcement: [realtime.gateway.ts](../../backend/src/modules/realtime/realtime.gateway.ts)
- Decoupled HTTP -> WS emitter bridge: [realtime.types.ts](../../backend/src/modules/realtime/realtime.types.ts) (`createRealtimeBridge`)
- Lifecycle binding: [server.ts](../../backend/src/server.ts) (`gateway.close()` during `SIGINT`/`SIGTERM`)

### Step 8: Testing
- Tested in [realtime.gateway.test.ts](../../backend/tests/integration/realtime.gateway.test.ts): asserts `UNAUTHORIZED` without session cookie, `FORBIDDEN_ORIGIN` on wrong origin, `FORBIDDEN` for uninvited `RESTRICTED` page members, and write rejection for `VIEWER`s.

### Step 9: Common Mistakes
1. **Authenticating WebSockets by passing `userId` in `socket.emit('join', { userId })`:** Attacker can impersonate anyone. Always derive `userId` from the cryptographically verified `HttpOnly` cookie on handshake!
2. **Skipping `Origin` checks (CSWSH):** Any malicious tab on `evil.com` sends browser cookies on WebSocket upgrades to `api.workspace.com`. Checking `socket.handshake.headers.origin` blocks cross-site hijacking.
3. **Trusting initial join permissions forever:** If a `VIEWER` joins, keep checking `hasMinimumRole(role, 'EDITOR')` on `yjs:update` AND revalidate connected sockets when sharing settings change.

---

## Module B: Conflict-Free Replicated Data Types (CRDTs) & Yjs

### Step 1: Concept Introduction
When two people edit the same sentence simultaneously ("Hello World" -> Alice inserts " Team" at index 5 while Bob deletes "World"), plain character indices break: Alice's index doesn't match Bob's document after Bob's deletion. A **CRDT** (like **Yjs**) assigns every inserted character/element a globally unique logical identity `(clientID, clock)` relative to its neighbor rather than an array offset, guaranteeing **Strong Eventual Consistency**: any two documents that receive the same set of updates *in any order* converge identically without a central lock!

### Step 2 & 3: Why CRDTs + The Single-Seeder Problem
- In [WorkSpaceEditor.tsx](../../frontend/src/features/editor/WorkSpaceEditor.tsx), Tiptap uses ProseMirror (`y-tiptap` bindings).
- **Subtle Trap (Solved in `YjsHub`):** Converting a PostgreSQL JSON document into Yjs creates new `Y.Item` IDs seeded with the converter's `clientID`. If Alice and Bob BOTH converted PostgreSQL `initialDocument` separately on open, Yjs would treat Alice's copy and Bob's copy as two separate paragraphs (`doc = Para1 + Para1`)!
- Our [yjs.hub.ts](../../backend/src/modules/realtime/yjs.hub.ts) prevents this cleanly by granting `shouldSeedFromDb = true` to **only the first `EDITOR+` client** per unseeded room and broadcasting its encoded Yjs binary state to everyone else.

### Step 5 & 6: Awareness & Version Reconciliation
- **Live Cursors:** `y-protocols/awareness` broadcasts ephemeral selection anchors & `#RRGGBB` user colors (`CollaborationCaret`) without polluting document history.
- **Avoid Infinite Save Loops:** Checking `isChangeOrigin(transaction)` inside `WorkSpaceEditor` skips Yjs remote transactions from re-marking the receiving user's tab dirty.
- **Strict Tiptap Version Alignment:** All `@tiptap/*` packages (`core`, `pm`, extensions) must share an exact deduplicated version (`3.35.3`) so ProseMirror `PluginKey` and schema class checks match at runtime.

---

## Step 10: Independent Hands-On Exercises

1. **Exercise 9.1 — Typed Ephemeral Typing Indicator:** Add an optional `'user:typing'` boolean field to `SocketYjsProvider`'s awareness state when the user has typed within the last 1.5s, and render `"Bob is typing..."` beside `<PresenceAvatars />`. *(Do not leak into PostgreSQL `blocks`.)*
2. **Exercise 9.2 — Room Eviction Test Coverage:** Write an additional integration case in `realtime.gateway.test.ts` verifying that promoting a `VIEWER` to `EDITOR` via `POST /pages/:id/share/members` emits `page:role-updated { canEdit: true }` and unlocks `yjs:update` immediately without reconnecting!
3. **Exercise 9.3 — Reconnect State Diff Verification:** In `yjsRoom.test.ts`, simulate Client A going offline, making two local edits on `docA`, reconnecting, and proving `Y.encodeStateAsUpdate(docA, serverVector)` merges cleanly with edits Bob made on `docB` during Client A's outage.

## Step 11: Conceptual Review Questions

1. Why do `SocketProvider` handshakes need an explicit `Origin` check even though HTTP REST routes already have Express `requireOriginCheck`?
2. What happens inside `YjsHub` if Alice (`shouldSeedFromDb: true`) closes her laptop *before* her initial Yjs update reaches the backend while Bob is still waiting?
3. Why must `@tiptap/starter-kit`'s `undoRedo` option be disabled when `Collaboration` is registered?
4. Why does `WorkSpaceEditor` use `isChangeOrigin(transaction)` inside its `editor.on('update', ...)` autosave listener?

## Step 12: Interview Preparation (Q&A)

**Q1: How do CRDTs (Yjs) compare to Operational Transformation (OT) for building collaborative rich-text editors?**  
**A:** OT requires every concurrent edit pair against a central server transformer (`transform(opA, opB)`), making server failover and peer/offline syncing hard to prove bug-free across rich nested trees (tables, lists, callouts). CRDTs attach commutative, idempotent metadata `(clientID, clock)` to every item so updates apply cleanly out-of-order, offline, or across server restarts—trading small structural memory overhead (tombstones) for mathematical convergence.

**Q2: How would you horizontally scale this Socket.IO + `YjsHub` design across 4 Node.js instances behind a load balancer?**  
**A:** Pair sticky sessions (`ip_hash`/cookie affinity on `/socket.io`) with `@socket.io/redis-adapter` for pub/sub broadcasts (`presence:update`, `comment:created`, `notification:new`), and externalize `YjsHub` binary updates/locks into Redis Streams or shard page rooms cleanly via consistent hashing / a dedicated collaboration service.
