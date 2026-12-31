# WorkSpace — Development & Learning Roadmap

**Version:** 1.0.0  
**Last Updated:** 2027-01-01

> **Phase Numbering Note:** Follows Section 14's 14-phase structure (`Phase 0` through `Phase 13`), keeping Sharing/Comments (`Phase 8`) cleanly separated from Real-Time CRDT Collaboration (`Phase 9`) so the block editor and permissions stabilize before introducing Yjs synchronization.

---

## Timeline Overview (16–20 Weeks Guided Build)

| Phase | Title | Est. Duration | Primary Learning Focus | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | Environment Setup & Project Foundation | Week 1 | Monorepo, TypeScript, Express lifecycle, PostgreSQL/Prisma modeling, Design System, CI | **Completed** |
| **Phase 1** | Authentication & User Management | Weeks 2–3 | Cookies, Argon2id, Sessions, CSRF, Middleware, Auth UI | **Completed** |
| **Phase 2** | Workspace Management & RBAC | Weeks 4–5 | Multi-tenancy, Roles (`OWNER`/`ADMIN`/`EDITOR`/`VIEWER`), Invitations, Transactions | **Completed** |
| **Phase 3** | Page Management & Nested Navigation | Weeks 6–7 | Self-referencing SQL trees, Recursive CTEs/queries, Breadcrumbs, Archive/Restore | **Completed** |
| **Phase 4** | Block-Based Editor (Tiptap) | Weeks 8–9 | ProseMirror AST, Nodes & Marks, Slash Commands, Custom Blocks | **Completed** |
| **Phase 5** | Autosave, Concurrency & Attachments | Weeks 10–11 | Debouncing, AbortController, Optimistic Locking (`version`), S3 Presigned URLs | **Completed** |
| **Phase 6** | Database & Kanban Views | Weeks 12–13 | EAV vs JSONB modeling, Dynamic Filtering/Sorting, Table & Kanban UI | **Completed** |
| **Phase 7** | Full-Text Search & Command Palette | Week 14 | `tsvector`, `tsquery`, GIN indexes, Ranking, `Cmd+K` Palette | **Completed** |
| **Phase 8** | Sharing, Comments, Notifications & History | Week 15 | ACL overrides, Threaded Comments, Activity Logs, Document Snapshots | Completed |
| **Phase 9** | Real-Time Collaboration | Week 16 | WebSockets, Socket.IO Rooms, Presence, Yjs CRDT Merging | Completed |
| **Phase 10** | Security Hardening & Performance Tuning | Week 17 | OWASP audit, `EXPLAIN ANALYZE`, Connection pooling, Bundle splitting | Completed |
| **Phase 11** | Comprehensive Testing Suite | Week 18 | 85–90% coverage on business logic, Playwright E2E workflows | Completed |
| **Phase 12** | Docker, CI/CD & Production Deployment | Week 19 | Multi-stage Dockerfiles, TLS, Managed Postgres/S3, Monitoring & Backups | Completed |
| **Phase 13** | AI Features & `pgvector` RAG | Week 20+ | Embeddings, `pgvector` similarity search, Permission-aware RAG, Summarization | Completed |

---

## Phase-by-Phase Blueprint Details

### Phase 0: Environment Setup & Project Foundation
- **Learning Objectives:** Node.js event loop, Express middleware chain, TypeScript strictness, Zod env validation, normalized PostgreSQL schema design, Design System tokens, Git branching & CI.
- **Deliverables:** Complete docs blueprint, 17-table SQL + Prisma schema, Design System specs, GitHub Actions workflows, Backend `/api/v1/health`, Frontend shell + Landing Page with Animated Map Route, `phase-00` `SPEC.md` & completion report.
- **Completion Gate:** Backend & frontend typecheck, lint, unit tests, and production builds pass cleanly.

### Phase 1: Authentication & User Management
- **Concepts:** AuthN vs AuthZ, `HttpOnly`/`SameSite=Lax` cookies, Argon2id hashing, opaque hashed session tokens, multi-session revocation, password reset flow.
- **DB/API/FE:** `users`, `sessions`; `/api/v1/auth/*` & `/api/v1/users/me`; Login, Register, Forgot Password, Profile & Active Sessions UI.
- **Common Mistakes:** Storing plaintext/JWT tokens in `localStorage`; skipping session revocation on password reset; trusting client `userId`.

### Phase 2: Workspace Management
- **Concepts:** Multi-tenant data isolation, RBAC middleware composition, atomic workspace + owner membership transactions, invitation tokens.
- **DB/API/FE:** `workspaces`, `workspace_members`, `invitations`; `/api/v1/workspaces/*`; Workspace switcher, creation modal, members & roles settings.
- **Common Mistakes:** Allowing the sole `OWNER` to be downgraded or removed; missing membership check on nested resource endpoints.

### Phase 3: Page Management & Nested Navigation
- **Concepts:** Adjacency list (`parent_id`), preventing circular parent moves, recursive tree loading, fractional/integer ordering, soft archive vs hard delete.
- **DB/API/FE:** `pages`, `favorites`; `/api/v1/workspaces/:id/pages`, `/api/v1/pages/:id`; Collapsible sidebar tree, breadcrumbs, favorites, trash/archive view.
- **Common Mistakes:** N+1 queries loading page children one-by-one; allowing Page A to move inside its own descendant Page B (cycle).

### Phase 4: Block-Based Editor
- **Concepts:** ProseMirror Node/Mark schema, immutable transactions, Tiptap extensions, custom React NodeViews (`callout`, `toggle`, `bookmark`), slash commands.
- **DB/API/FE:** `blocks`; Tiptap editor supporting all 16 block types, inline formatting toolbar, drag handle reordering.
- **Common Mistakes:** Storing raw unvalidated HTML instead of structured JSON; mutating ProseMirror state directly.

### Phase 5: Autosave, Concurrency & Attachments
- **Concepts:** Debouncing vs throttling, `AbortController`, optimistic concurrency control (`version`), exponential retry backoff, S3 presigned PUT/GET flows.
- **DB/API/FE:** `attachments`, `pages.version`; `PATCH /api/v1/pages/:id/content`, presign/confirm/download endpoints; save status pill, conflict resolution dialog, image block uploader.
- **Common Mistakes:** Last-write-wins silently overwriting newer tab edits; proxying large image binaries through Node.js memory.

### Phase 6: Database & Kanban Views
- **Concepts:** Hybrid relational + JSONB EAV modeling (`databases`, `database_properties`, `database_rows`, `database_cells`), server/client filtering and sorting.
- **DB/API/FE:** All 4 database tables; 9 property types; Table view and drag-and-drop Kanban board grouped by Status/Select.
- **Common Mistakes:** Storing the entire database table in one giant JSON blob (impossible to index/filter reliably at row scale).

### Phase 7: Search
- **Concepts:** Why `ILIKE '%term%'` causes sequential scans; `tsvector`, `tsquery`, `GIN` indexes, `ts_rank` weighting (title `A` > content `B`), security scoping.
- **DB/API/FE:** `pages.search_vector` + GIN index; `/api/v1/workspaces/:id/search`; `Cmd+K` Command Palette with recent searches and suggestions.
- **Common Mistakes:** Returning search snippets from pages the user is not authorized to view.

### Phase 8: Sharing, Comments, Notifications & History
- **Concepts:** Workspace vs restricted page ACLs, threaded comments, immutable `activity_logs`, `page_versions` snapshots & diff restoration.
- **DB/API/FE:** `comments`, `notifications`, `activity_logs`, `page_versions`; Sharing modal, right-side comments drawer, notification bell, version history drawer.

### Phase 9: Real-Time Collaboration
- **Concepts:** WebSocket handshake auth, Socket.IO rooms, ephemeral presence states, CRDT conflict-free merging via Yjs + `@tiptap/extension-collaboration`.
- **DB/API/FE:** Socket.IO server + Yjs provider; live cursor/presence avatars, instant notifications, real-time collaborative editing.

### Phases 10–13: Security/Performance -> Testing -> Deployment -> AI (`pgvector`)
- **Phase 10:** `EXPLAIN ANALYZE` profiling, Redis caching/adapter if justified, OWASP security audit.
- **Phase 11:** Complete unit, Supertest integration, and Playwright E2E regression suite.
- **Phase 12:** Production multi-stage Docker images, CI/CD deployment, managed Postgres/S3, TLS, backups, Sentry.
- **Phase 13:** Document chunking, embeddings, `pgvector` HNSW/IVFFlat index, strictly ACL-filtered RAG pipeline, summarization & task extraction.
