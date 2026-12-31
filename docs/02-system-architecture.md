# WorkSpace — System Architecture

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Architectural Style: Modular Monolith

WorkSpace uses a **Modular Monolith** architecture rather than microservices.

### Why a Modular Monolith?
1. **Transactional Consistency:** Creating a workspace + assigning the owner + logging activity + creating a default root page happens inside a single PostgreSQL `ACID` transaction. Microservices would require distributed sagas/two-phase commits.
2. **Zero Network Hop Overhead:** Modules communicate via typed TypeScript service interfaces in-process instead of HTTP/gRPC serialization across containers.
3. **Strict Domain Boundaries Without Operational Tax:** Each business domain (`auth`, `workspaces`, `pages`, `blocks`, `databases`, `search`, `attachments`, `notifications`) owns its routes, controllers, services, repositories, and schemas under `backend/src/modules/`. If a module like AI or real-time sync ever needs independent scaling, it already has clean boundaries ready to extract.
4. **Simpler CI/CD, Testing & Debugging:** One backend process, one integration test harness, and one deployment pipeline.

---

## 2. Layered System Architecture

### Frontend Layer
`React 19 + TypeScript` → `TanStack Query (Server State)` & `Zustand (UI State)` → `Typed Fetch API Client` → `Express REST API + Socket.IO`

### Backend Layer
`Express Router (/api/v1)` → `Middleware (RequestId, Helmet, CORS, RateLimit, Auth, RBAC, Zod Validation)` → `Controller (HTTP parsing/response formatting)` → `Service (Business logic, transactions, domain rules)` → `Repository / Prisma Client` → `PostgreSQL 16`

### Storage Layer
`Frontend` → `Backend Presign Endpoint (Permission + MIME/Size Check)` → `Presigned S3 PUT URL` → `Direct Upload to S3 / MinIO` → `Backend Confirm Endpoint (Save Attachment Metadata in PostgreSQL)`

### Real-Time Layer
`Socket.IO Server` → `Cookie Session Handshake Auth` → `Workspace/Page Room Authorization` → `Presence + Notifications + Yjs Sync Events`

---

## 3. Architecture Diagrams

### 3.1 High-Level System Architecture

```mermaid
flowchart LR
    User["User Browser (React + Vite + Tiptap)"] -->|HTTPS REST /api/v1| API["Node.js + Express Modular Monolith"]
    User -->|WSS Socket.IO| RT["Socket.IO Gateway (Auth + Rooms)"]
    User -->|Presigned PUT/GET| S3["S3-Compatible Object Storage (MinIO / R2 / S3)"]

    API -->|Prisma ORM + SQL| DB[("PostgreSQL 16 + pgvector")]
    RT -->|Session Verification & Persistence| DB
    API -->|Generate Presigned URLs| S3
    API -.->|Optional Phase 10+ Cache/Adapter| Redis[("Redis Cache & Pub/Sub")]
    API -.->|Phase 13 AI Workflows| LLM["LLM & Embeddings Provider"]
```

*Beginner Explanation:* Your browser talks to three things: the **Express API** for normal actions (login, saving pages), **Socket.IO** for live updates (who is viewing a page right now), and **Object Storage** directly for heavy files like images so large uploads don't choke your Node.js server. Everything structured (users, pages, blocks, permissions) lives safely in **PostgreSQL**.

### 3.2 Frontend Architecture

```mermaid
flowchart TD
    Router["React Router"] --> Public["Public Routes (Landing / Auth)"]
    Router --> AppShell["Protected App Shell (Sidebar, Topbar, Command Palette)"]

    AppShell --> Features["Feature Modules (Workspaces, Pages, Editor, Databases, Search)"]
    Features --> Query["TanStack Query (Server Cache, Optimistic Updates, Retries)"]
    Features --> Zustand["Zustand Store (Theme, Sidebar Toggle, Active Modals)"]
    Features --> Tiptap["Tiptap Editor State (ProseMirror Document + Debounced Autosave)"]

    Query --> Client["Typed API Client (credentials: include, CSRF Header)"]
    Client --> Backend["/api/v1/*"]
```

*Beginner Explanation:* We separate **server data** (pages, users, databases) managed by TanStack Query from **local UI state** (is the sidebar collapsed? is dark mode on?) managed by Zustand, so we never store stale duplicate copies of database records.

### 3.3 Backend Modular Monolith Architecture

```mermaid
flowchart TD
    Req["HTTP Request"] --> GlobalMW["Global Middleware (RequestId, Helmet, CORS, CookieParser, RateLimit)"]
    GlobalMW --> Router["/api/v1 Router"]
    Router --> RouteMW["Route Middleware (requireAuth, requireWorkspaceRole, validateZod)"]
    RouteMW --> Controller["Module Controller (Extract req, invoke Service, return ApiResponse)"]
    Controller --> Service["Module Service (Business Rules, Transactions, Version Checks)"]
    Service --> Repo["Repository / Prisma Client"]
    Repo --> PG[("PostgreSQL")]
    Controller -->|next err| ErrMW["Centralized Error Handler (AppError / Prisma / Zod -> Standard JSON)"]
```

*Beginner Explanation:* Every HTTP request flows through security checkpoints (middleware) before reaching a controller. Controllers stay thin—they only translate HTTP inputs/outputs. Services contain the actual business rules and talk to PostgreSQL via Prisma/repositories.

### 3.4 Database Architecture

```mermaid
flowchart TB
    Identity["Identity Domain: users, sessions"] --> Tenancy["Tenancy Domain: workspaces, workspace_members, invitations"]
    Tenancy --> Knowledge["Knowledge Domain: pages, blocks, page_versions, favorites"]
    Knowledge --> Structured["Structured Data: databases, database_properties, database_rows, database_cells"]
    Knowledge --> Collab["Collaboration: comments, activity_logs, notifications, attachments"]
    Knowledge --> SearchIdx["Search & AI: tsvector GIN Indexes + Phase 13 pgvector"]
```

### 3.5 Authentication Sequence

```mermaid
sequenceDiagram
    actor User
    participant UI as React App
    participant API as Express Auth Controller
    participant AuthSvc as Auth Service
    participant DB as PostgreSQL

    User->>UI: Submit email & password
    UI->>API: POST /api/v1/auth/login
    API->>AuthSvc: Validate payload (Zod) & verify credentials
    AuthSvc->>DB: SELECT user by email
    DB-->>AuthSvc: User record (password_hash)
    AuthSvc->>AuthSvc: Verify Argon2id hash (constant-time)
    AuthSvc->>DB: INSERT session (hashed token, expires_at, ip, user_agent)
    DB-->>AuthSvc: Session created
    AuthSvc-->>API: User DTO + raw session token
    API-->>UI: 200 OK + Set-Cookie: ws_session=... (HttpOnly, Secure, SameSite=Lax)
```

### 3.6 Page Creation Sequence

```mermaid
sequenceDiagram
    actor User
    participant UI as Sidebar / App
    participant API as Pages Route
    participant RBAC as Workspace Role Middleware
    participant Svc as Page Service
    participant DB as PostgreSQL

    User->>UI: Click "+ New Page" under parent
    UI->>API: POST /api/v1/workspaces/:wid/pages
    API->>RBAC: Verify session & role >= EDITOR
    RBAC-->>API: Authorized
    API->>Svc: createPage(workspaceId, parentId, userId)
    Svc->>DB: BEGIN TRANSACTION
    Svc->>DB: Validate parent_id belongs to same workspace
    Svc->>DB: INSERT INTO pages (...) RETURNING *
    Svc->>DB: INSERT INTO activity_logs (PAGE_CREATED)
    Svc->>DB: COMMIT
    DB-->>Svc: Created page
    Svc-->>UI: 201 Created { success: true, data: page }
```

### 3.7 Block Save Sequence

```mermaid
sequenceDiagram
    actor User
    participant Tiptap as Tiptap Editor
    participant API as Pages/Blocks API
    participant Svc as Document Service
    participant DB as PostgreSQL

    User->>Tiptap: Edit blocks / reorder nodes
    Tiptap->>API: PATCH /api/v1/pages/:id/content (blocks + version: 4)
    API->>Svc: saveDocument(pageId, blocks, expectedVersion=4)
    Svc->>DB: BEGIN TRANSACTION
    Svc->>DB: UPDATE pages SET version = version + 1, search_vector = ... WHERE id = :id AND version = 4
    alt Row count == 0
        Svc->>DB: ROLLBACK
        Svc-->>API: Throw AppError(409, "CONFLICT")
        API-->>Tiptap: 409 Conflict (Prompt merge/reload)
    else Row count == 1
        Svc->>DB: Sync normalized blocks table
        Svc->>DB: COMMIT
        Svc-->>Tiptap: 200 OK { version: 5, savedAt }
    end
```

### 3.8 Autosave Sequence

```mermaid
sequenceDiagram
    actor User
    participant Editor as Tiptap Editor
    participant Queue as Autosave Controller
    participant API as Express Backend

    User->>Editor: Types characters
    Editor->>Queue: onUpdate (dirty = true, status = "Unsaved")
    Note over Queue: Wait 800ms idle debounce (maxWait 3000ms)
    Queue->>Queue: Abort previous in-flight request if superseded
    Queue->>API: PATCH /api/v1/pages/:id/content (version: N)
    alt Success
        API-->>Queue: 200 OK (version: N+1)
        Queue-->>Editor: status = "Saved"
    else Network Failure
        API--xQueue: Timeout / 503
        Queue-->>Editor: status = "Retrying" (Exponential Backoff)
    end
```

### 3.9 Real-Time Collaboration Sequence (Phase 9)

```mermaid
sequenceDiagram
    actor Alice
    actor Bob
    participant WS as Socket.IO + Yjs Room
    participant DB as PostgreSQL

    Alice->>WS: Connect (Cookie Auth) & join room page:123
    WS->>DB: Verify Alice has VIEWER+ access to page:123
    WS-->>Bob: Broadcast presence_joined(Alice)
    Alice->>WS: Emit yjs_update(CRDT binary delta)
    WS->>WS: Apply delta to Y.Doc & broadcast to page:123
    WS-->>Bob: Receive yjs_update & merge conflict-free
    WS->>DB: Periodically persist compacted Yjs state + blocks JSON
```

### 3.10 Production Deployment Architecture

```mermaid
flowchart LR
    CDN["CDN / Edge (Cloudflare / Vercel)"] -->|Static React Bundle| Browser["User Browser"]
    Browser -->|HTTPS API + WSS| LB["HTTPS Reverse Proxy / Load Balancer"]
    LB --> Backend["Node.js Backend Container (Docker)"]
    Backend --> PG[("Managed PostgreSQL + pgvector")]
    Backend --> S3["S3 / Cloudflare R2 Object Storage"]
    PG -->|Automated Daily Snapshots| Backups["Encrypted Offsite Backups"]
```

---

## 4. Hosting Options & Operational Cost Analysis

| Component | Recommended Option (MVP/Prod) | Alternative | Limitations | Approx. Monthly Cost (Starter -> Scale) |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** | Vercel or Cloudflare Pages | Netlify / S3 + CloudFront | Static SPA hosting; needs SPA fallback rule for client routes | \$0 (Hobby/Free) -> \$20/mo |
| **Backend API** | Railway / Render / Fly.io (Docker) | AWS ECS Fargate / DigitalOcean App Platform | Free tiers spin down (cold starts); always-on needed for Socket.IO | \$5–\$15/mo -> \$25–\$60/mo |
| **PostgreSQL** | Neon / Supabase / Railway Postgres / AWS RDS | Self-hosted Docker on VPS | Free tiers pause or cap storage (~0.5 GB) & connections; use pooling | \$0–\$19/mo -> \$25–\$100/mo |
| **Object Storage** | Cloudflare R2 or AWS S3 | Backblaze B2 / MinIO | R2 has zero egress fees; S3 charges ~\$0.09/GB egress | \$0–\$5/mo (10–50 GB) |
| **CI/CD & Errors** | GitHub Actions + Sentry | BetterStack / Datadog | Free tiers cap build minutes (2,000/mo) and error events | \$0 -> \$26/mo |

*Note:* During local development (Phase 0–11), everything runs cleanly for **\$0** via Docker Compose (PostgreSQL 16 + pgvector + MinIO + Mailpit).
