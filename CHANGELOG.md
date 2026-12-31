# Changelog

All notable changes to **WorkSpace** are documented in this file following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2027-01-01 — Phase 13: AI Features & `pgvector` Permission-Aware RAG

### Added
- PostgreSQL `pgvector` schema & migration `20270101000000_add_ai_pgvector` adding `page_chunks` (`vector(384)` + `HNSW vector_cosine_ops` index) and `ai_usage_logs` alongside concurrency-safe runtime bootstrap (`ai.vector.ts`).
- Modular backend `ai` engine (`ai.chunking.ts`, `ai.embeddings.ts`, `ai.provider.ts`, `ai.schema.ts`, `ai.service.ts`, `ai.controller.ts`, `ai.routes.ts`) implementing pluggable `AiProvider` (`OpenAiCompatibleProvider` when `AI_API_KEY` is configured + deterministic offline NLP/embedding engine), RAG grounding evaluator, `aiRateLimiter`, and `AI_DAILY_TOKEN_LIMIT` quota enforcement (`429 RATE_LIMITED`).
- Strict SQL-boundary `RESTRICTED` ACL & archived-Trash exclusion inside `pgvector` cosine similarity search and smart parent suggestions so unauthorized private content never reaches prompts or citations.
- 8 REST endpoints under `/api/v1/workspaces/:workspaceId/ai/*` and `/api/v1/pages/:pageId/ai/*` synced in [docs/api/openapi.yaml](docs/api/openapi.yaml).
- Frontend AI experience (`AiPageAssistantPanel`, `WorkspaceRagPanel`, `PageCollaborationPanel` AI tab, `PageDetailPage` `AI Assistant`, and `SearchPage` `Ask AI (RAG)` mode) supporting document/meeting summaries, writing drafts with page insertion, checklist task extraction, and one-click parent organization.
- Comprehensive unit (`aiEngine.test.ts`), PostgreSQL `pgvector` integration (`ai.routes.test.ts`), component (`AiFlows.test.tsx`), and multi-user E2E (`e2e/ai.spec.ts`) suites plus `ADR-011`, Phase 13 `SPEC.md`, completion report, and learning guide.

## [0.13.0] - 2026-12-31 — Phase 12: Docker, CI/CD & Production Deployment

### Added
- Multi-stage monorepo container definitions: [backend/Dockerfile](backend/Dockerfile) (`deps`, `builder`, `migrator`, `prod-deps`, non-root `runner` with `/api/v1/health` `HEALTHCHECK`) and [frontend/Dockerfile](frontend/Dockerfile) (`nginxinc/nginx-unprivileged:1.27-alpine` on port `8080`).
- Production edge proxy ([frontend/nginx.conf](frontend/nginx.conf)) providing `/api/` and `/socket.io/` WebSocket upgrades, gzip compression, long-term static asset caching, security headers, `/nginx-health`, and SPA fallback routing.
- Full-stack production orchestration ([docker-compose.prod.yml](docker-compose.prod.yml)), optional automatic Let's Encrypt HTTPS profile ([deploy/Caddyfile](deploy/Caddyfile)), secret template ([.env.production.example](.env.production.example)), and strict [.dockerignore](.dockerignore).
- PostgreSQL compressed backup and confirmation-guarded transactional restore tooling ([scripts/backup-db.sh](scripts/backup-db.sh), [scripts/restore-db.sh](scripts/restore-db.sh)).
- GitHub Actions container CI/CD workflows: [.github/workflows/docker-ci.yml](.github/workflows/docker-ci.yml) (Buildx builds + full Compose live health smoke test) and [.github/workflows/release-cd.yml](.github/workflows/release-cd.yml) (`ghcr.io` image publishing on tags/manual dispatch).
- Production environment & artifact test suite ([deploymentConfig.test.ts](backend/tests/unit/deploymentConfig.test.ts)), [ADR-010](docs/decisions/ADR-010-multi-stage-docker-and-release-pipeline.md), expanded [docs/11-deployment-guide.md](docs/11-deployment-guide.md), [hosting-and-cost-analysis.md](docs/architecture/hosting-and-cost-analysis.md), [backup-and-recovery.md](docs/deployment/backup-and-recovery.md), Phase 12 `SPEC.md`, completion report, and learning guide.

## [0.12.1] - 2026-12-31 — UI & Landing Page Refresh (`Warm Stone & Terracotta`)

### Changed
- Replaced the legacy blue accent palette (`#2F4FDE` / `#5C7CFA`) and cool slate tokens across `frontend/src/styles/tokens.css`, `frontend/src/styles/globals.css`, `Button.tsx`, `Badge.tsx`, `Card.tsx`, `Logo.tsx`, `PageIcon.tsx`, `AuthLayout.tsx`, and `FoundationStatusPage.tsx` with the curated **Warm Stone & Terracotta** design system (`#F7F5F0` / `#C25934` / `#A84826` light, `#111110` / `#1B1917` / `#DE734E` / `#EA8562` dark, `--accent-foreground`, and earthy `#2F6F58` / `#5BB58F` route indicators).
- Configured `Inter` & `JetBrains Mono` typography cleanly in `frontend/index.html`, `tailwind.config.ts`, `tokens.css`, and `globals.css`, and implemented `.surface-card`, `.artifact-header`, `.kbd-key`, `.bg-hero-grid`, `.custom-scrollbar`, and `.animate-fade-in` utility primitives.
- Upgraded all landing page sections (`LandingHeader`, `HeroSection`, `AnimatedMapRoute`, `FeatureShowcase`, `InteractivePreview`, `HowItWorksAndFooter`) and replaced stale `"Phase 0 Foundation"` strings with cohesive product storytelling.

### Added
- Three bespoke editorial visual assets stored in `frontend/public/assets/` and `docs/design/artifacts/` (`hero-studio-illustration.jpg`, `cover-warm-terracotta.jpg`, `collaboration-nodes-visual.jpg`) plus rendered screenshots in `public/screenshots/`.
- Automated browser visual/interaction verification in `e2e/landing.spec.ts` and updated `LandingPage.test.tsx`.
- Documentation updates: `ADR-009`, `docs/specifications/ui-landing-refresh/SPEC.md`, `docs/releases/ui-landing-refresh-completion-report.md`, and synchronized `docs/design/` system guides.

## [0.12.0] - 2026-12-31 — Phase 11: Comprehensive Testing Suite

### Added
- V8 coverage instrumentation via `@vitest/coverage-v8@5.1.2` across `backend`, `frontend`, and root (`npm run test:coverage`).
- Backend error, infrastructure & schema edge-case unit suite ([errorAndInfra.test.ts](backend/tests/unit/errorAndInfra.test.ts)) lifting `errorHandler.ts` to `100%`, `s3.ts` to `93.54%`, and `mailer.ts` to `87.5%` line coverage.
- PostgreSQL + live Socket.IO invariant integration suite ([edgeCases.routes.test.ts](backend/tests/integration/edgeCases.routes.test.ts)) verifying sole-`OWNER` deletion/demotion guards, `OWNER` transfer, email-mismatched invite denial, page cycle rejection, block CRUD ordering, archive/restore root-promotion, dynamic `VIEWER -> EDITOR` promotion, and mid-seed failover (raising backend overall coverage to `85.57%` Lines / `87.72%` Functions across `28` files / `76` tests).
- Frontend coverage expansion suite ([Phase11CoverageFlows.test.tsx](frontend/src/__tests__/Phase11CoverageFlows.test.tsx)) testing `ErrorBoundary`, `RequireAuth`/`RedirectIfAuthenticated`, `ForgotPasswordPage`, `ResetPasswordPage`, `AcceptInvitePage`, `TrashPage`, and Zustand stores (`13` files / `30` tests).
- Multi-browser RBAC Playwright Chromium E2E test ([permissions.spec.ts](e2e/permissions.spec.ts)) bringing total E2E specs to `10/10` (`VIEWER` read-only enforcement & `RESTRICTED` denial -> explicit share unlock).
- Updated [docs/10-testing-strategy.md](docs/10-testing-strategy.md), Phase 11 `SPEC.md`, completion report, and learning guide.

## [0.11.0] - 2026-12-31 — Phase 10: Security Hardening & Performance Tuning

### Added
- OWASP security middleware ([security.ts](backend/src/middleware/security.ts), [csrf.ts](backend/src/middleware/csrf.ts)): explicit Helmet Content Security Policy, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/auth`, `/users`, `/notifications`, `/pages/:id/share`, `Sec-Fetch-Site: cross-site` mutation blocking, iterative prototype-pollution (`__proto__`/`constructor`/`prototype`) & JSON nesting-depth (`maxDepth = 40`) inspection, and production placeholder `SESSION_SECRET` rejection at startup.
- Granular rate limiting (`apiRateLimiter`, `authRateLimiter`, `searchRateLimiter`, `uploadRateLimiter`) built via unified `createRateLimiter` factory alongside `TRUST_PROXY` support (`env.ts`) and gzip `compression({ threshold: 1024 })` + `X-Response-Time` latency logging ([requestTiming.ts](backend/src/middleware/requestTiming.ts)).
- Database & caching optimizations: Prisma pool parameter injection (`DATABASE_POOL_MAX`, `DATABASE_POOL_TIMEOUT_SEC`), migration `20261231161839_add_performance_composite_indexes` adding 5 composite indexes (`sessions`, `invitations`, `pages`, `attachments`), GIN-friendly `SearchService` FTS `WHERE` predicate, and bounded `MemoryCacheStore` (`1000` entries, `30s` TTL, expired pruning + prefix invalidation across all mutations).
- Frontend optimization: Vite Rollup `manualChunks` (`vendor-react`, `vendor-tiptap`, `vendor-prosemirror`, `vendor-yjs`, `vendor-realtime`, `vendor-icons`), lazy `<WorkSpaceEditor />` inside `PageDetailPage.tsx` (reducing initial `index.js` entry bundle by 83% with 0 chunk warnings), and `React.memo` + granular Zustand selectors in `PageTree.tsx`.
- Security & performance unit/integration test suites (`securityHardening.test.ts`, `securityPerformance.routes.test.ts` with live PostgreSQL `EXPLAIN ANALYZE`), ADR-008, Phase 10 `SPEC.md`, completion report, and learning guide.

## [0.10.0] - 2026-12-31 — Phase 9: Real-Time Collaboration (`Socket.IO + Yjs`)

### Added
- Authenticated Socket.IO WebSocket gateway (`backend/src/modules/realtime/`) bound to the Express HTTP server (`server.ts`) validating `HttpOnly` `ws_session` cookies, enforcing CSWSH `Origin` checks, validating payloads with Zod, and enforcing `assertPageRole` (`VIEWER` minimum on `page:join`, `EDITOR+` required for `yjs:update`).
- `YjsHub` CRDT room coordinator managing per-page `Y.Doc` binary state, single-editor DB seeding lock (`shouldSeedFromDb`), seeder failover on disconnect, room cleanup on empty exit, version-restore resets (`resetRoom`), and live permission revalidation (`revalidatePageRoom` with `page:role-updated` & `page:access-revoked` eviction).
- `createRealtimeBridge()` hooking REST services (`BlocksService.syncPageContent`/`createBlock`/`updateBlock`/`deleteBlock`, `CollaborationService` comments/share/version restore, and `PagesService.updatePage`) to live Socket.IO room (`page:<pageId>`) and user notification (`user:<userId>`) broadcasts.
- Frontend `realtime` module (`SocketContext.tsx`, `SocketYjsProvider.ts`, `PresenceAvatars.tsx`, `realtime.types.ts`) integrated into `App.tsx`, `WorkSpaceEditor.tsx` (`@tiptap/extension-collaboration` + `@tiptap/extension-collaboration-caret`, `isChangeOrigin` autosave skip, remote `page:saved` version synchronization), and `PageDetailPage.tsx` (presence badges, live comment/share/metadata cache invalidation, and restore reset handling).
- Vite `/socket.io` WebSocket proxy (`ws: true`), pinned deduplicated Tiptap `3.35.3` dependency tree, ADR-007, Phase 9 sequence diagram update, Phase 9 `SPEC.md`, completion report, learning guide, and full backend/frontend/2-browser Playwright E2E test suites (`yjsRoom.test.ts`, `realtime.gateway.test.ts`, `RealtimeFlows.test.tsx`, `e2e/realtime.spec.ts`).

## [0.9.0] - 2026-12-31 — Phase 8: Sharing, Comments, Notifications & Version History

### Added
- Prisma schema & migration `20261231211000_add_page_permissions` introducing `page_permissions` (`PagePermission`) for explicit per-member ACL overrides on `RESTRICTED` pages.
- Effective page-level ACL enforcement (`assertPageRole`, `canUserAccessPage`, `createRequireCommentRole`) across `rbac.ts`, `PagesService` trees/recents, `BlocksService`, and `SearchService` (`RESTRICTED` pages blocked with `403` and hidden from unshared members).
- Backend `collaboration` module (`collaboration.types.ts`, `collaboration.schema.ts`, `versions.diff.ts`, `collaboration.service.ts`, `collaboration.controller.ts`, `collaboration.routes.ts`) implementing 15 REST endpoints:
  - Page sharing (`GET/PATCH /pages/:pageId/share`, `POST /pages/:pageId/share/members`, `DELETE /pages/:pageId/share/members/:userId`) and unauthenticated `GET /public/pages/:pageId` (`PUBLIC_READ`).
  - Threaded comments & replies (`GET/POST /pages/:pageId/comments`, `PATCH/DELETE /comments/:commentId`) with `@mention` parsing, resolution toggles, and notification dispatch.
  - Version history (`GET/POST /pages/:pageId/versions`, `GET /versions/:versionId` with LCS line diff, `POST /versions/:versionId/restore` with pre-restore backup checkpoint) paired with automatic 30s checkpoints inside `BlocksService.syncPageContent`.
  - Notifications (`GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`) and ACL-filtered workspace activity feed (`GET /workspaces/:workspaceId/activity`), plus `ROLE_CHANGE` notifications in `WorkspacesService`.
- Frontend `collaboration` feature (`SharePageModal`, `CommentsPanel`, `VersionHistoryPanel`, `PageCollaborationPanel`, `NotificationCenter`, `PublicPageView`) integrated into `PageDetailPage`, `WorkspaceShell`, `WorkspaceDashboardPage` (`Recent Activity`), and `/public/pages/:pageId` route.
- Tests (`versionsDiff.test.ts`, `collaboration.routes.test.ts`, `CollaborationFlows.test.tsx`, `e2e/collaboration.spec.ts`), Phase 8 `SPEC.md`, completion report, learning guide, and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.8.0] - 2026-12-31 — Phase 7: Full-Text Search & Command Palette

### Added
- Prisma migration `20261231185800_add_fts_indexes_and_trigger` adding PostgreSQL GIN indexes (`pages_search_vector_gin_idx`, `database_cells_value_gin_idx`), automated `pages_search_vector_update` trigger (`title` Weight `A` > `plain_text` Weight `B`), backfill SQL, and concurrency-safe idempotent CI setup in `search.fts.ts`.
- Backend `search` module (`search.types.ts`, `search.schema.ts`, `search.ranking.ts`, `search.fts.ts`, `search.service.ts`, `search.controller.ts`, `search.routes.ts`) mounted at `/api/v1/workspaces/:workspaceId/search` (`GET /`, `GET /suggestions`, `POST /history`, `DELETE /history`).
- Cross-workspace search across pages (`websearch_to_tsquery`, `ts_rank_cd`, XSS-safe `ts_headline` sentinel tokens, escaped `ILIKE` prefix fallback, archived Trash excluded), structured databases, typed database row cells, and workspace members/settings under strict `VIEWER+` RBAC.
- Frontend `search` feature (`search.api.ts`, `useSearch.ts`, `HighlightedSnippet.tsx`, `CommandPalette.tsx`, `SearchPage.tsx`) integrated globally via **`Cmd/Ctrl + K`** and header/sidebar controls in `WorkspaceShell`, plus dedicated `/workspace/:workspaceId/search` route.
- Tests (`searchRanking.test.ts`, `search.routes.test.ts`, `SearchFlows.test.tsx`, `e2e/search.spec.ts`), Phase 7 `SPEC.md`, completion report, learning guide (including PostgreSQL `EXPLAIN ANALYZE` lab), and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.7.0] - 2026-12-31 — Phase 6: Database & Kanban Views

### Added
- Hybrid Relational + JSONB dynamic database backend module (`databases.types.ts`, `databases.schema.ts`, `databases.validation.ts`, `databases.service.ts`, `databases.controller.ts`, `databases.routes.ts`) supporting all 9 `PropertyType` values (`TEXT`, `NUMBER`, `SELECT`, `MULTI_SELECT`, `DATE`, `CHECKBOX`, `URL`, `PERSON`, `STATUS`).
- Entity-level database RBAC middleware (`createRequireDatabaseRole`, `createRequireDatabasePropertyRole`, `createRequireDatabaseRowRole`) parameterized via `createRequireEntityWorkspaceRole` in `rbac.ts`.
- REST endpoints (`GET/POST /workspaces/:id/databases`, `GET/PATCH/DELETE /databases/:id`, `POST /databases/:id/properties`, `PATCH/DELETE /database-properties/:id`, `POST /databases/:id/rows`, `PATCH/DELETE /database-rows/:id`) with strict typed cell validation, workspace `PERSON` membership checks, safe URL filtering, sole-primary property delete guard, row sorting, filtering, search, and `ActivityLog` auditing.
- Frontend `databases` feature (`databases.api.ts`, `useDatabases.ts`, `PropertyCellEditor.tsx`, `TableView.tsx`, `KanbanView.tsx`, `CreateDatabaseModal.tsx`, `DatabaseDetailPage.tsx`) wired into `WorkspaceShell` sidebar, `WorkspaceDashboardPage`, and lazy `/workspace/:workspaceId/databases/:databaseId` route.
- Tests (`databasesValidation.test.ts`, `databases.routes.test.ts`, `DatabasesFlows.test.tsx`, `e2e/databases.spec.ts`), Phase 6 `SPEC.md`, completion report, learning guide, and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.6.0] - 2026-12-31 — Phase 5: Autosave Hardening & S3 Attachments

### Added
- Autosave controller hardening in `WorkSpaceEditor` & `EditorToolbar`: `800ms` debounce paired with `3000ms` `maxWait`, single-flight serialization with follow-up queueing, `AbortController` request cancellation (`Ctrl/Cmd+S` supersede, page switch, unmount), bounded exponential retry backoff on transient errors, and `beforeunload` + React Router `useBlocker` (`UnsavedChangesPrompt`) navigation protection.
- Backend `attachments` module (`attachments.schema.ts`, `attachments.service.ts`, `attachments.controller.ts`, `attachments.routes.ts`), `createRequireAttachmentRole` RBAC middleware, and `S3StorageService.deleteObject`.
- REST endpoints (`GET /workspaces/:id/attachments`, `POST /workspaces/:id/attachments/presign`, `POST /attachments/:id/confirm`, `GET /attachments/:id/download`, `DELETE /attachments/:id`) enforcing strict MIME allowlist (excluding SVG/HTML XSS vectors), 25 MB limit, filename sanitization, and workspace RBAC.
- Frontend `PageAttachmentsPanel` and direct image file uploads inside `ImageBlockNode` via `EditorUploadContext`.
- Tests (`attachments.schema.test.ts`, `attachments.routes.test.ts`, `AutosaveFlows.test.tsx`, `AttachmentsFlows.test.tsx`, `e2e/autosave-navigation.spec.ts`), Phase 5 `SPEC.md`, completion report, learning guide, and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.5.0] - 2026-12-31 — Phase 4: Block-Based Editor (Tiptap)

### Added
- Backend `blocks` module (`blocks.types.ts`, `blocks.mapper.ts`, `blocks.schema.ts`, `blocks.service.ts`, `blocks.controller.ts`, `blocks.routes.ts`) and `createRequireBlockRole` RBAC middleware.
- REST endpoints for page content sync & single-block CRUD (`GET /api/v1/pages/:pageId/blocks`, `PATCH /api/v1/pages/:pageId/content`, `POST /api/v1/pages/:pageId/blocks`, `PATCH /api/v1/blocks/:blockId`, `DELETE /api/v1/blocks/:blockId`) plus enriched `GET /api/v1/pages/:pageId` returning ordered `blocks` and reconstructed Tiptap `document` JSON.
- ProseMirror AST validation & sanitization rejecting unsupported block types, depth overflow, and `javascript:` / `data:` URLs while extracting normalized `plain_text` for PostgreSQL `tsvector` triggers and enforcing optimistic `expectedVersion` (`409 CONFLICT`).
- Frontend Tiptap v3 (`3.35.3`) editor (`WorkSpaceEditor`, `EditorToolbar`, `InlineSelectionBar`, `SlashCommandMenu`) supporting all 16 block types (Paragraph, Heading 1–3, Bullet List, Numbered List, Checklist, Code Block, Quote, Callout, Divider, Image, Link Card, Table, Toggle Block, Bookmark), `/` slash commands, floating `BubbleMenu`, inline colors/highlights/links, drag-and-drop grip + toolbar block reordering, debounced autosave, `409` conflict recovery, and `VIEWER` read-only mode.
- Unit tests (`blocksMapper.test.ts`), PostgreSQL Supertest integration tests (`blocks.routes.test.ts`), React component tests (`EditorFlows.test.tsx`), Playwright E2E test (`e2e/editor.spec.ts`), Phase 4 `SPEC.md`, completion report, learning guide, and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.4.0] - 2026-12-31 — Phase 3: Page Management & Nested Navigation

### Added
- Page-level RBAC middleware (`createRequirePageRole`) resolving page -> workspace -> membership role independently.
- Backend `pages` module (`pages.tree.ts`, `pages.service.ts`, `pages.controller.ts`, `pages.routes.ts`) supporting single-query $O(N)$ tree assembly, breadcrumbs, `lastVisitedAt` & recent lists, gap-spaced `sortOrder`, ancestor cycle prevention, recursive archive, safe root-promoting restore, archive-gated delete, and per-user `favorites`.
- Frontend recursive `PageTree` sidebar navigation, `PageDetailPage` (breadcrumbs, cover presets, icon picker, inline title edit, Move/Reorder controls, subpages), `TrashPage`, and Dashboard recent pages cards.
- Unit tests (`pageTree.test.ts`), PostgreSQL Supertest integration suite (`pages.routes.test.ts`), React component tests (`PagesFlows.test.tsx`), Playwright Chromium E2E test (`e2e/pages.spec.ts`), Phase 3 `SPEC.md`, completion report, learning guide, and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.3.0] - 2026-12-31 — Phase 2: Workspace Management & RBAC

### Added
- Backend RBAC permission engine (`shared/security/permissions.ts`), `createRequireWorkspaceRole` middleware (`middleware/rbac.ts`), and `workspaces` module (`/api/v1/workspaces/*` and `/api/v1/invitations/:token/accept`) with atomic transactions and `activity_logs` audit events.
- Email-verified workspace invitations (`SmtpMailer.sendWorkspaceInvitationEmail`) with strict recipient email verification and sole-`OWNER` protection.
- Frontend `WorkspaceShell`, `CreateWorkspaceModal`, Workspace Switcher, `WorkspaceDashboardPage`, `WorkspaceSettingsPage` (Members, Invitations, Danger Zone), and `AcceptInvitePage` (`/invite/:token`).
- Unit tests (`permissions.test.ts`), PostgreSQL Supertest integration tests (`workspaces.routes.test.ts`), React component tests (`WorkspaceFlows.test.tsx`), and Playwright E2E test (`e2e/workspaces.spec.ts`).
- Phase 2 `SPEC.md`, completion report, learning guide, and updated OpenAPI / README / PROJECT_STATUS docs.

## [0.2.0] - 2026-12-31 — Phase 1: Authentication & User Management

### Added
- PostgreSQL `password_reset_tokens` model & Prisma migration (`20261231092641_add_password_reset_tokens`).
- Backend `auth` & `users` modules: Argon2id registration/login, `HttpOnly`/`SameSite=Lax` cookie sessions backed by SHA-256 `tokenHash`, multi-session listing/revocation, transactional password reset with Mailpit SMTP transport, profile editing, and S3/MinIO presigned avatar upload flow.
- Security middleware: `createRequireAuth`, `requireOriginCheck` CSRF protection, and `authRateLimiter`.
- Frontend screens: `/login`, `/register`, `/forgot-password`, `/reset-password`, protected `/workspace`, `/settings`, `RequireAuth`/`RedirectIfAuthenticated` guards, and `React.lazy()` route code-splitting.
- Automated tests: Argon2id/Zod/CSRF unit tests, PostgreSQL Supertest integration suite (`auth.routes.test.ts`), React auth/settings component tests (`AuthFlows.test.tsx`), and Playwright Chromium E2E test (`e2e/auth.spec.ts`).
- Phase 1 documentation: `docs/specifications/phase-01-authentication/SPEC.md`, `docs/releases/phase-01-completion-report.md`, `docs/guides/phase-01-learning-guide.md`, and expanded OpenAPI specs.

## [0.1.0] - 2026-12-31 — Phase 0: Project Foundation

### Added
- Complete Product Requirements, System Architecture, 10 Mermaid Diagrams, Security Guidelines, Testing Strategy, Deployment Guide, and 14-Phase Learning Roadmap (`docs/`).
- Complete 17-table PostgreSQL 16 DDL (`docs/database/schema.sql`), SQL reference exercises (`docs/database/sql-examples.sql`), and Prisma schema (`backend/prisma/schema.prisma`).
- 6 Architecture Decision Records (`docs/decisions/ADR-001` to `ADR-006`) and OpenAPI 3.1 contract (`docs/api/openapi.yaml`).
- Complete Product Design System (`docs/design/`) covering tokens, typography, spacing, components, accessibility, 18 application screens, and Landing Page Animated Map Route spec.
- GitHub Issue/PR templates and CI workflows (`frontend-ci`, `backend-ci`, `integration-tests`, `e2e-tests`, `security-checks`).
- Backend foundation (`backend/`) with strict TypeScript, Zod environment config, centralized error handling, security middleware (`helmet`, `cors`, rate limit), and `GET /api/v1/health`.
- Frontend foundation (`frontend/`) with React 19, Vite, Tailwind CSS, semantic light/dark design tokens, Zustand theme store, TanStack Query client, reusable UI primitives, and the responsive Landing Page with the custom SVG Animated Map Route Visualization.
- Local infrastructure definition (`docker-compose.yml`) for PostgreSQL 16 (`pgvector`), MinIO (S3), and Mailpit.
