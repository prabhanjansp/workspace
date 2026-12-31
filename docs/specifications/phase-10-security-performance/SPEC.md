# Phase 10 Specification: Security Hardening & Performance Tuning

**Version:** `0.11.0`  
**Status:** Complete & Merged (`PR #23`, commit `71be02f` into `develop`)  
**GitHub Issue:** [#22](https://github.com/prabhanjansp/workspace/issues/22)  
**Pull Request:** [#23](https://github.com/prabhanjansp/workspace/pull/23)  
**Feature Branch:** `feature/security-performance`

---

## 1. Phase Overview

- **Objective:** Audit and harden WorkSpace's security posture (OWASP Top 10 protections, HTTP security headers, CSRF, JSON bomb/prototype checks, granular rate limiting, secret validation) and measure/optimize end-to-end performance across PostgreSQL (`EXPLAIN ANALYZE`, connection pooling, composite indexes, GIN query rewrite), Node/Express (compression, latency instrumentation, bounded LRU/TTL cache), and React/Vite (route/component lazy loading + manual vendor chunk splitting).
- **Dependencies:** Completed Phases 0–9 (`v0.10.0`).

---

## 2. Functional & Non-Functional Requirements

1. **HTTP Security Headers & Sensitive Response Cache Protection (`NFR-10.1`):**
   - Configure explicit `helmet` Content Security Policy (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, dynamic `S3_ENDPOINT` & `CORS_ORIGIN` `ws:`/`wss:` allowlisting), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, production `HSTS`, and `Permissions-Policy`.
   - Enforce `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Expires: 0` on `/api/v1/auth`, `/api/v1/users`, `/api/v1/notifications`, and `/api/v1/pages/:pageId/share`.
2. **CSRF, JSON Structural Guard & Rate Limiting (`NFR-10.2`):**
   - Reject mutating requests with `Sec-Fetch-Site: cross-site` in [csrf.ts](../../../backend/src/middleware/csrf.ts).
   - Inspect parsed JSON request bodies iteratively for forbidden prototype keys (`__proto__`, `constructor`, `prototype`) and nesting depth `> 40` in [security.ts](../../../backend/src/middleware/security.ts).
   - Apply granular rate limiters (`authRateLimiter`, `searchRateLimiter`, `uploadRateLimiter`, `apiRateLimiter`) via unified `createRateLimiter()` factory and configure `trust proxy` via `TRUST_PROXY`.
   - Reject default/placeholder `SESSION_SECRET` strings at boot in `production` mode inside [env.ts](../../../backend/src/config/env.ts).
3. **Database Performance & Pooling (`NFR-10.3`):**
   - Append explicit `connection_limit` (`DATABASE_POOL_MAX`) & `pool_timeout` (`DATABASE_POOL_TIMEOUT_SEC`) cleanly in [prisma.ts](../../../backend/src/config/prisma.ts).
   - Add 5 composite B-Tree indexes (`20261231161839_add_performance_composite_indexes`) covering active sessions, workspace page trees, recently visited pages, pending invitations, and ready attachments.
   - Refactor [search.service.ts](../../../backend/src/modules/search/search.service.ts) `WHERE` clause so `p.search_vector @@ q.tsq` avoids `COALESCE(...)` index suppression.
4. **Backend Compression, Timing & Bounded Caching (`NFR-10.4`):**
   - Enable `compression({ threshold: 1024 })` and `X-Response-Time` latency instrumentation + `>= 250ms` slow-request logging in [requestTiming.ts](../../../backend/src/middleware/requestTiming.ts).
   - Add bounded `MemoryCacheStore` (`1000` entries, `30s` TTL, expired-sweep before LRU eviction) for ACL-scoped `listWorkspacePages(workspaceId, userId)` reads with prefix invalidation on all mutations.
5. **Frontend Bundle Optimization & Memoization (`NFR-10.5`):**
   - Split Rollup chunks (`vendor-react`, `vendor-tiptap`, `vendor-prosemirror`, `vendor-yjs`, `vendor-realtime`, `vendor-icons`) in [vite.config.ts](../../../frontend/vite.config.ts) and lazy-load `WorkSpaceEditor` inside [PageDetailPage.tsx](../../../frontend/src/features/pages/PageDetailPage.tsx) to keep all chunks `< 500 kB`.
   - Optimize [PageTree.tsx](../../../frontend/src/features/pages/PageTree.tsx) with `React.memo` and granular Zustand selectors.

---

## 3. Technical Architecture

See [ADR-008](../../decisions/ADR-008-security-hardening-and-caching.md).

```mermaid
flowchart LR
    Client["Browser (Code-Split Vite SPA)"] -->|HTTPS| MW["Express Security Pipeline\nTrustProxy -> RequestId -> Timing -> Helmet CSP -> PermissionsPolicy -> Compression -> JsonDepth -> CSRF -> RateLimits"]
    MW -->|Read| Cache["CacheStore (MemoryCacheStore LRU/TTL)"]
    Cache -->|Miss| Prisma["Prisma Client (Pooled DSN)"]
    MW -->|Write| Services["Pages / Blocks / Collaboration / Workspaces"]
    Services -->|Invalidate Prefix| Cache
    Services -->|Indexed Queries| PG[("PostgreSQL 16 (Composite + GIN Indexes)")]
```

---

## 4. Database Specification & `EXPLAIN ANALYZE` Benchmarks

- Added Prisma migration [20261231161839_add_performance_composite_indexes](../../../backend/prisma/migrations/20261231161839_add_performance_composite_indexes/migration.sql):
  - `sessions_user_id_revoked_at_expires_at_idx` ON `sessions(user_id, revoked_at, expires_at DESC)`
  - `invitations_workspace_id_status_expires_at_idx` ON `invitations(workspace_id, status, expires_at)`
  - `pages_workspace_id_is_archived_sort_order_idx` ON `pages(workspace_id, is_archived, sort_order)`
  - `pages_workspace_id_is_archived_last_visited_at_idx` ON `pages(workspace_id, is_archived, last_visited_at DESC)`
  - `attachments_workspace_id_status_created_at_idx` ON `attachments(workspace_id, status, created_at DESC)`
- **Observed Multi-Tenant PostgreSQL 16 `EXPLAIN (ANALYZE, BUFFERS)` Results (`4,000` pages across `20` workspaces, `2,000` sessions):**
  - Workspace page tree scan: `Bitmap Index Scan` — `0.079 ms` execution time (`shared hit=123`)
  - Selective full-text search query: `Bitmap Index Scan` — `0.040 ms` execution time (`shared hit=123`)
  - User active sessions lookup: `Bitmap Index Scan` — `0.031 ms` execution time (`shared hit=47`)

---

## 5. Security Middleware & Endpoint Matrix

- Applied globally in [app.ts](../../../backend/src/app.ts): `createHelmetMiddleware()`, `permissionsPolicyMiddleware`, `compression`, `requireSafeJsonPayload(40)`, `requireOriginCheck`, `apiRateLimiter`, `requestTimingMiddleware`.
- Sensitive `noStoreSensitiveHeaders`: `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/notifications/*`, `/api/v1/pages/:pageId/share`.
- Endpoint-specific throttles: `searchRateLimiter` (`/workspaces/:id/search`), `uploadRateLimiter` (`/workspaces/:id/attachments/presign`, `/users/me/avatar/presign`), `authRateLimiter` (`/auth/*`).

---

## 6 & 7. Frontend & Backend Implementation Summary

- **Backend Created:** `backend/src/middleware/security.ts`, `backend/src/middleware/requestTiming.ts`, `backend/src/shared/cache/cache.service.ts`, `backend/prisma/migrations/20261231161839_add_performance_composite_indexes/migration.sql`, `backend/tests/unit/securityHardening.test.ts`, `backend/tests/integration/securityPerformance.routes.test.ts`.
- **Backend Updated:** `env.ts`, `prisma.ts`, `csrf.ts`, `rateLimit.ts`, `app.ts`, `schema.prisma`, `search.service.ts`, `pages.service.ts`, `blocks.service.ts`, `collaboration.service.ts`, `workspaces.service.ts`, `search.routes.ts`, `attachments.routes.ts`, `users.routes.ts`, `collaboration.routes.ts`.
- **Frontend Updated:** `frontend/vite.config.ts`, `frontend/src/features/pages/PageDetailPage.tsx`, `frontend/src/features/pages/PageTree.tsx`.
- **Config Updated:** `.env.example`, `backend/package.json`.

---

## 8 & 9. Security & Testing Verification

- **Backend Unit (`securityHardening.test.ts` — 5 tests):** Verifies production `SESSION_SECRET` rejection, Prisma pool query string injection, prototype pollution & deep JSON rejection, `Sec-Fetch-Site: cross-site` CSRF blocking, and `MemoryCacheStore` TTL/LRU/prefix eviction.
- **Backend PostgreSQL Integration (`securityPerformance.routes.test.ts` — 2 tests):** Verifies live HTTP headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`, `X-Response-Time`), `400 VALIDATION_ERROR` on `__proto__`, `403` on cross-site fetch metadata, deterministic `429 RATE_LIMITED`, page-tree cache hit + mutation invalidation, and `EXPLAIN ANALYZE` plans.
- **Full Regression:** `26` backend test files (`71` tests), `12` frontend test files (`26` tests), `9/9` Playwright E2E Chromium specs, `npm audit`: `0` vulnerabilities.

---

## 10. Performance Benchmarks (Bundle & Build)

- Main entry bundle `dist/assets/index-*.js` dropped from `500.34 kB` (`154.26 kB` gzip) -> **`85.08 kB` (`24.87 kB` gzip)** (`-83%`).
- `WorkSpaceEditor-*.js` dropped from `739.06 kB` (`230.37 kB` gzip) -> lazy-loaded `45.57 kB` (`12.55 kB` gzip) + isolated `vendor-tiptap` (`332.26 kB`) & `vendor-prosemirror` (`261.81 kB`) chunks.
- Vite production build produces **zero chunk-size warnings** (`✓ built in 1.50s`).

---

## 11. Dependencies

- **`backend/package.json`:** Added `compression@^1.8.1` (runtime) and `@types/compression@^1.8.1` (devDependency); verified `npm audit --audit-level=high`: `0` vulnerabilities.

---

## 12–16. Acceptance & Release Status

- **Related Issue:** [#22](https://github.com/prabhanjansp/workspace/issues/22)
- **Git Branch:** `feature/security-performance`
- **Pull Request:** [#23](https://github.com/prabhanjansp/workspace/pull/23) (merged commit `71be02f` into `develop`, `2026-12-31T16:26:22Z`)
