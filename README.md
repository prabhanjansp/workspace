# WorkSpace

**Your knowledge. Your workspace. Your way.**

WorkSpace is a full-stack, Notion-inspired SaaS productivity and knowledge management platform built with **React, TypeScript, Express, Prisma, and PostgreSQL**. It combines rich block editing, nested pages, structured Table/Kanban databases, full-text search, and real-time collaboration under a modular, production-grade architecture.

> **Current Milestone:** Phase 13 — AI Features & `pgvector` RAG (`v1.0.0` Complete Roadmap) · [Project Status](PROJECT_STATUS.md) · [Phase 13 Spec](docs/specifications/phase-13-ai-features/SPEC.md) · [Landing UI Spec](docs/specifications/ui-landing-refresh/SPEC.md)

---

## 1. Product Overview

WorkSpace is designed to achieve two equal goals:
1. **Production SaaS Craft:** Clean modular boundaries, strict TypeScript, database constraints, optimistic concurrency control, security-first cookies & RBAC, and automated CI.
2. **Engineering Mastery:** Progressive module-by-module implementation supported by architecture diagrams, ADRs, SQL labs, and learning guides.

## 2. Design & Visual Artifacts

- **Public Landing Page:** Warm editorial landing page crafted on the **Warm Stone (`#F7F5F0` / `#111110`) & Terracotta (`#C25934` / `#DE734E`)** palette paired with `Inter` & `JetBrains Mono` typography, architectural grid backdrops, custom hero & collaboration illustrations (`frontend/public/assets/`), interactive Document/Table/Kanban sandbox, and the SVG **Animated Map Route Visualization** with `prefers-reduced-motion` support and live Light/Dark theme switching.
- **Design System Docs:** Complete token, palette, typography, spacing, accessibility, and 18-screen specifications under [docs/design/](docs/design/design-system.md), [ADR-009](docs/decisions/ADR-009-warm-stone-terracotta-design-system.md), and [UI Refresh Spec](docs/specifications/ui-landing-refresh/SPEC.md).
- **Application Screenshots:**

| Light Mode (`Warm Stone #F7F5F0`) | Dark Mode (`Warm Charcoal #111110`) |
| :--- | :--- |
| ![WorkSpace Landing Light](public/screenshots/landing-light-hero.png) | ![WorkSpace Landing Dark](public/screenshots/landing-dark-hero.png) |

## 3. Main Features (Planned & Implemented)

- **Phase 0 (Completed):** Modular Express API (`/api/v1/health`), Zod env validation, centralized error envelope, PostgreSQL & Prisma schema, Design System tokens, reusable UI primitives, and Landing Page with Animated Map Route.
- **Phase 1 (Completed):** `HttpOnly` cookie session auth (Argon2id), multi-session management & revocation, transactional password reset (Mailpit SMTP in dev), user profile & S3 presigned avatar uploads, CSRF origin checks, Auth/Settings UI, and Playwright E2E tests.
- **Phase 2 (Completed):** Multi-tenant workspaces (`workspaces`, `workspace_members`, `invitations`, `activity_logs`), backend-enforced RBAC (`OWNER`/`ADMIN`/`EDITOR`/`VIEWER`), email-verified invitations, Workspace Switcher, Members & Settings UI, and full integration + E2E tests.
- **Phase 3 (Completed):** Infinite self-referencing `pages` hierarchy, $O(N)$ tree assembly, cycle-safe reparenting, gap-spaced sibling ordering, breadcrumbs, favorites, recent visited/modified lists, recursive Trash archive/restore, and E2E tests.
- **Phase 4 (Completed):** Flagship Tiptap rich-text block editor supporting all 16 block types, `/` slash commands, floating `BubbleMenu` inline formatting toolbar (Bold, Italic, Underline, Strike, Inline Code, Text Color, Background Highlight, Safe Links), custom React NodeViews (`Callout`, `Toggle`, `Bookmark`, `LinkCard`, `Image`), drag-and-drop & keyboard block reordering, PostgreSQL `blocks` persistence with `plain_text` indexing, optimistic `expectedVersion` (`409 CONFLICT`), and E2E tests.
- **Phase 5 (Completed):** Production autosave controller (`800ms` debounce, `3000ms` `maxWait`, `AbortController` cancellation, bounded exponential backoff retry, React Router `useBlocker` + `beforeunload` navigation protection, `409` reload recovery) plus S3/MinIO presigned attachments (`GET/POST presign/confirm/download/DELETE`, 25 MB & MIME safety validation, `PageAttachmentsPanel`, and direct image block uploads).
- **Phase 6 (Completed):** Notion-style Table & Kanban structured databases (`databases`, `database_properties`, `database_rows`, `database_cells`) across all 9 `PropertyType` values (`TEXT`, `NUMBER`, `SELECT`, `MULTI_SELECT`, `DATE`, `CHECKBOX`, `URL`, `PERSON`, `STATUS`), dynamic column management, sorting & filtering, drag-and-drop & accessible Kanban cards, and end-to-end persistence.
- **Phase 7 (Completed):** PostgreSQL full-text search (`tsvector`, GIN indexes, weighted trigger `A` title > `B` body, `websearch_to_tsquery`, `ts_rank_cd`, XSS-safe highlighted snippets), searching pages, database rows, and workspace members alongside recent searches, suggestions, `/search` view, and global **`Cmd/Ctrl + K`** Command Palette.
- **Phase 8 (Completed):** Page sharing ACLs (`WORKSPACE` / `RESTRICTED` / `PUBLIC_READ` with `page_permissions` overrides & unauthenticated `/public/pages/:id`), threaded comments & `@mention` alerts, in-app `NotificationCenter` bell, ACL-filtered `ActivityLog` feed, and automatic/manual `page_versions` snapshots with LCS line diffs & one-click atomic restore.
- **Phase 9 (Completed):** Authenticated Socket.IO WebSocket gateway (`HttpOnly` cookie handshake + CSWSH Origin check), room-level `RESTRICTED` ACL enforcement & live revocation, server-coordinated `YjsHub` CRDT merging with single-editor DB seeding lock, collaborative Tiptap editing + remote collaborator cursors (`CollaborationCaret`), `<PresenceAvatars />`, and live push updates for saves, comments, sharing, restores, and notifications.
- **Phase 10 (Completed):** Explicit Helmet CSP & `Permissions-Policy`, `Cache-Control: no-store` on sensitive endpoints, `Sec-Fetch-Site: cross-site` CSRF defense, iterative prototype-pollution & JSON depth guards, route-scoped rate limiters (`search`, `upload`, `auth`), gzip compression, `X-Response-Time` instrumentation, Prisma connection pool tuning, 5 composite PostgreSQL indexes (`EXPLAIN ANALYZE` verified), FTS GIN query rewrite, bounded `MemoryCacheStore` (`30s` TTL/LRU with strict ACL invalidation), Rollup vendor chunking, and lazy `<WorkSpaceEditor />` loading (`-83%` initial JS entry size).
- **Phase 11 (Completed):** `@vitest/coverage-v8` (`npm run test:coverage`), expanded backend unit & PostgreSQL/Socket.IO integration tests (`28` files / `76` tests achieving `85.57%` line coverage across `src/`), frontend guard/recovery/trash component tests (`13` files / `30` tests), and full 10-spec Playwright Chromium E2E suite adding multi-user UI RBAC & `RESTRICTED` page restriction checks (`e2e/permissions.spec.ts`).
- **Phase 12 (Completed):** Multi-stage rootless `backend/Dockerfile` (`migrator` + `runner`), rootless `frontend/Dockerfile` (`nginxinc/nginx-unprivileged` + `/api/` & `/socket.io/` proxy), `docker-compose.prod.yml` with Caddy HTTPS profile (`deploy/Caddyfile`), `.env.production.example`, `.dockerignore`, PostgreSQL backup & restore scripts (`scripts/backup-db.sh`, `scripts/restore-db.sh`), automated `docker-ci.yml` live Compose verification, and `release-cd.yml` GHCR publishing.
- **Phase 13 (Completed — v1.0.0):** Permission-enforced PostgreSQL `pgvector` RAG knowledge search (`page_chunks` HNSW `vector(384)`, `ai_usage_logs` daily token quota), pluggable `AiProvider` (`OpenAiCompatibleProvider` + deterministic fallback), document/meeting-note summarization, AI writing assistant, task extraction with checklist insertion, smart organization, and interactive AI drawers in `PageDetailPage` & `SearchPage`.

## 4. Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Tiptap v3 (ProseMirror), Yjs, Socket.IO Client, Radix UI Slot, React Hook Form, Zod, Zustand, TanStack Query, React Router, Lucide Icons
- **Backend:** Node.js, TypeScript, Express, Prisma ORM, Socket.IO, Yjs, Compression, Argon2id, Nodemailer, AWS SDK S3 Presigner, Zod, Pino, Helmet, CORS, Express Rate Limit
- **Database & Infra:** PostgreSQL 16 (`pgvector/pgvector:pg16`), MinIO (`cgr.dev/chainguard/minio`), Mailpit, Docker Compose
- **Testing & Quality:** Vitest, Supertest, Testing Library, Playwright, ESLint, Prettier, GitHub Actions

## 5. System Architecture

```mermaid
flowchart LR
    User["User Browser (React + Vite)"] -->|HTTPS REST /api/v1| API["Node.js + Express Modular Monolith"]
    User -->|WSS Socket.IO + Yjs CRDT| RT["Socket.IO Gateway + YjsHub"]
    User -->|Presigned URLs| S3["S3 / MinIO Object Storage"]
    API -->|Prisma ORM + SQL| DB[("PostgreSQL 16 + pgvector")]
```

- Deep dive: [System Architecture](docs/02-system-architecture.md) · [Architecture Decisions](docs/decisions/ADR-007-realtime-socketio-yjs.md)

## 6. Database Overview

20 core normalized relational + `JSONB` + `pgvector` tables defined in [docs/database/schema.sql](docs/database/schema.sql) and [backend/prisma/schema.prisma](backend/prisma/schema.prisma):
`users`, `sessions`, `password_reset_tokens`, `workspaces`, `workspace_members`, `invitations`, `pages`, `blocks`, `comments`, `favorites`, `attachments`, `databases`, `database_properties`, `database_rows`, `database_cells`, `page_versions`, `activity_logs`, `notifications`, `page_chunks`, `ai_usage_logs`.

- Deep dive: [Database Design](docs/03-database-design.md) · [SQL Examples](docs/database/sql-examples.sql)

## 7. Project Structure

```text
workspace/
├── .github/                  # PR/Issue templates & CI workflows
├── backend/                  # Modular Express + Prisma + TypeScript API
│   ├── prisma/schema.prisma
│   ├── src/
│   │   ├── config/           # Env, Logger, Prisma singleton
│   │   ├── middleware/       # RequestId, Timing, Security/CSP, Auth, RBAC, CSRF, Validate, RateLimit, ErrorHandler
│   │   ├── shared/           # AppError, Cache (LRU/TTL), Crypto, Permissions, Mailer, S3 Storage, Response Envelope
│   │   └── modules/          # health, auth, users, workspaces, pages, blocks, attachments, databases, search, collaboration, realtime, ai
│   └── tests/
├── frontend/                 # Feature-based React + Vite + Tailwind SPA
│   └── src/
│       ├── components/       # UI primitives & common layout utilities
│       ├── features/         # landing, auth, settings, workspace, pages, editor, attachments, databases, search, collaboration, realtime, ai, system
│       ├── stores/           # Zustand UI theme store
│       └── styles/           # CSS semantic design tokens
├── e2e/                      # Playwright full-stack Chromium E2E specs
├── docs/                     # PRD, Architecture, DB, API, Design, ADRs, Specs
├── docker-compose.yml        # PostgreSQL 16 + pgvector, MinIO, Mailpit
└── package.json              # npm workspaces root scripts
```

## 8. Prerequisites

- **Node.js** `>= 20` (tested on Node `26.x`) and **npm** `>= 10`
- **Docker** (for local PostgreSQL 16, MinIO, and Mailpit)

## 9. Local Installation & Environment Setup

```bash
# 1. Install workspace dependencies
npm install

# 2. Create local environment file
cp .env.example .env

# 3. Start local PostgreSQL, MinIO, and Mailpit (requires Docker)
docker compose up -d

# 4. Validate and generate Prisma client
npm run prisma:validate
npm run prisma:generate
```

## 10. Database Setup

When local Docker PostgreSQL is running:

```bash
npm run prisma:migrate -- --name init
```

## 11. Development Commands

```bash
# Run backend API (http://localhost:4000)
npm run dev:backend

# Run frontend app (http://localhost:5173)
npm run dev:frontend
```

## 12. Testing & Quality Commands

```bash
npm run typecheck
npm run lint
npm run test
npm run test:coverage
npm run test:e2e
```

## 13. Build & Production Docker Deployment

```bash
# Local workspace builds
npm run build

# Production Compose stack (copy & edit secrets in .env.production first)
cp .env.production.example .env.production
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build

# Database backup & verified restore
DATABASE_URL="$PROD_DATABASE_URL" ./scripts/backup-db.sh
DATABASE_URL="$TARGET_DATABASE_URL" ./scripts/restore-db.sh ./backups/workspace-<timestamp>.dump --confirm
```

Full production container, TLS, CI/CD secrets, hosting costs, and recovery runbooks are documented in [Deployment Guide](docs/11-deployment-guide.md) and [Hosting & Cost Analysis](docs/architecture/hosting-and-cost-analysis.md).

## 14. Documentation Links

- [Product Requirements (PRD)](docs/01-product-requirements.md)
- [System Architecture](docs/02-system-architecture.md)
- [Database Design](docs/03-database-design.md)
- [REST API Specification](docs/04-api-documentation.md) & [OpenAPI YAML](docs/api/openapi.yaml)
- [Frontend Architecture](docs/05-frontend-architecture.md) & [Backend Architecture](docs/06-backend-architecture.md)
- [Authentication Design](docs/07-authentication-design.md) & [Editor Architecture](docs/08-editor-architecture.md)
- [Security Guidelines](docs/09-security-guidelines.md) & [Testing Strategy](docs/10-testing-strategy.md)
- [Development Roadmap](docs/12-development-roadmap.md) & [Design System](docs/design/design-system.md)
- [Phase 0](docs/guides/phase-00-learning-guide.md) · [Phase 1](docs/guides/phase-01-learning-guide.md) · [Phase 2](docs/guides/phase-02-learning-guide.md) · [Phase 3](docs/guides/phase-03-learning-guide.md) · [Phase 4](docs/guides/phase-04-learning-guide.md) · [Phase 5](docs/guides/phase-05-learning-guide.md) · [Phase 6](docs/guides/phase-06-learning-guide.md) · [Phase 7](docs/guides/phase-07-learning-guide.md) · [Phase 8](docs/guides/phase-08-learning-guide.md) · [Phase 9](docs/guides/phase-09-learning-guide.md) · [Phase 10](docs/guides/phase-10-learning-guide.md) · [Phase 11](docs/guides/phase-11-learning-guide.md) · [Phase 12](docs/guides/phase-12-learning-guide.md) · [Phase 13 Learning Guide](docs/guides/phase-13-learning-guide.md)

## 15. Contribution Guidelines

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## 16. Roadmap

- **Phase 0:** Foundation, Architecture, Design System, Landing Page *(Completed)*
- **Phase 1:** Authentication & User Management *(Completed)*
- **Phase 2:** Workspace Management & RBAC *(Completed)*
- **Phase 3:** Page Management & Nested Navigation *(Completed)*
- **Phase 4:** Block-Based Editor (Tiptap) *(Completed)*
- **Phase 5:** Autosave Hardening & S3 Attachments *(Completed)*
- **Phase 6:** Database & Kanban Views *(Completed)*
- **Phase 7:** Full-Text Search & Command Palette *(Completed)*
- **Phase 8:** Sharing, Comments, Notifications & Version History *(Completed)*
- **Phase 9:** Real-Time Collaboration (`Socket.IO + Yjs`) *(Completed)*
- **Phase 10:** Security Hardening & Performance Tuning *(Completed)*
- **Phase 11:** Comprehensive Testing Suite *(Completed)*
- **Phase 12:** Docker, CI/CD & Production Deployment *(Completed)*
- **Phase 13:** AI Features & `pgvector` RAG *(Completed — v1.0.0)*

## 17. License

Licensed under the [MIT License](LICENSE).
