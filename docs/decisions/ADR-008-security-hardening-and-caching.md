# ADR-008: Defense-in-Depth Security Middleware, Bounded In-Process Caching & Bundle Splitting

**Status:** Accepted  
**Date:** 2026-12-31  
**Phase:** Phase 10 — Security Hardening & Performance Tuning

---

## Context
With functional Modules 1–9 live (Auth, Workspaces, Pages, Tiptap Editor, Autosave, Databases, Full-Text Search, Sharing/History, and Real-Time Socket.IO + Yjs), WorkSpace accumulated heavy Tiptap/Yjs frontend dependencies (`~739 kB` eager editor chunk) and frequent workspace sidebar reads (`4` parallel Prisma queries per page tree fetch), alongside growing attack surface across auth, upload presigning, search, and WebSocket origins.

## Problem
How do we harden OWASP controls and materially improve frontend/backend/DB efficiency without introducing premature infrastructure complexity (mandatory Redis clusters or separate CDN workers) before Phase 12 deployment?

## Options Considered
1. **Unconditional Redis Cluster & Server-Side Page Caching Right Now:** Adds mandatory Redis operational dependency to every local test and CI pipeline even though single-process deployments fit easily on one Node instance cleanly.
2. **In-Memory Bounded Cache + Pluggable `CacheStore` Interface + PostgreSQL Query/Index Tuning + Rollup Chunking:** Zero mandatory infrastructure overhead locally or in CI, measurable speedups (`0.03–0.08 ms` DB plans, `83%` smaller initial JS entry bundle), explicit prefix invalidation keeping ACL boundaries strict, and clean `REDIS_URL` config readiness for Phase 12 horizontal scaling.

## Decision
Implement **Option 2**:
- Enforce explicit Helmet CSP (`default-src 'self'`, `frame-ancestors 'none'`), `Permissions-Policy`, `Referrer-Policy`, `Cache-Control: no-store` on sensitive endpoints, `Sec-Fetch-Site: cross-site` CSRF blocking, prototype-pollution/JSON-depth inspection, gzip response compression, and route-scoped rate limiters (`apiRateLimiter`, `authRateLimiter`, `searchRateLimiter`, `uploadRateLimiter`).
- Add `CacheStore` / `MemoryCacheStore` (bounded `1000`-entry LRU + `30s` TTL) scoped strictly per `(workspaceId, userId)` with synchronous invalidation across all page, block, share, version-restore, and member-role mutations.
- Tune PostgreSQL via composite indexes (`20261231161839_add_performance_composite_indexes`), rewrite `SearchService` `WHERE` predicate so `pages.search_vector` GIN index stays index-eligible, configure `connection_limit` / `pool_timeout`, and split Vite vendor chunks (`vendor-react`, `vendor-tiptap`, `vendor-prosemirror`, `vendor-yjs`, `vendor-realtime`, `vendor-icons`) + lazy `<WorkSpaceEditor />`.

## Consequences
- **Positive:** Vite builds cleanly with zero `>500 kB` warnings (`index.js`: `85.08 kB`), sensitive routes are never HTTP-cached, search/tree/session lookups stay sub-millisecond in PostgreSQL `EXPLAIN ANALYZE`, and cache invalidation is verified against `RESTRICTED` ACL changes.
- **Negative / Future Migration:** Multi-replica deployments in Phase 12 will back `CacheStore` with Redis using `REDIS_URL` paired with `@socket.io/redis-adapter`.
