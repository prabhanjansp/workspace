# Phase 10 Learning Guide — Security Hardening & Performance Tuning

This guide teaches the core application security and performance optimization principles applied in Phase 10 following WorkSpace's 12-step methodology.

---

## Module A: OWASP Security Hardening in Depth

### Steps 1–3: Concept, Problem & Internal Working
Security works in **layers** (*Defense in Depth*). Even though React escapes JSX and Prisma parameterizes SQL, production SaaS APIs harden the transport, headers, parser, and throttling layers so a single mistake never becomes a breach:
1. **CSP & Frame Protection (`createHelmetMiddleware`):** Even if malicious markup slips somewhere, `script-src 'self'` refuses inline scripts, `object-src 'none'` kills Flash/plugin embeds, and `frame-ancestors 'none'` + `X-Frame-Options: DENY` block invisible `<iframe>` clickjacking.
2. **Fetch Metadata (`Sec-Fetch-Site`):** Modern browsers automatically send `Sec-Fetch-Site: cross-site` on third-party origins (unable to be spoofed by JavaScript). Blocking `cross-site` mutations provides an extra CSRF firewall alongside `Origin`/`Referer` checks and `SameSite=Lax`.
3. **Cache-Control on Sensitive Data:** Adding `Cache-Control: no-store` prevents shared corporate proxies or browser disk caches from storing `GET /users/me` or `GET /pages/:id/share` ACL payloads.
4. **Prototype Pollution & JSON Bombs (`inspectJsonPayloadSafety`):** `JSON.parse('{"__proto__":{"isAdmin":true}}')` creates an own `'__proto__'` key before validation runs; scanning keys & recursion depth iteratively prevents crashes and prototype tampering.
5. **Granular Rate Limiting & Proxy Trust (`TRUST_PROXY`):** Express reads `req.ip` from `X-Forwarded-For` *only* when `trust proxy` matches your proxy hop count (`1` behind a single load balancer, `0` directly exposed).

### Steps 5–8: WorkSpace Implementation & Verification
- Implemented across [security.ts](../../backend/src/middleware/security.ts), [csrf.ts](../../backend/src/middleware/csrf.ts), [rateLimit.ts](../../backend/src/middleware/rateLimit.ts), [env.ts](../../backend/src/config/env.ts), and [app.ts](../../backend/src/app.ts).
- Verified in [securityHardening.test.ts](../../backend/tests/unit/securityHardening.test.ts) and [securityPerformance.routes.test.ts](../../backend/tests/integration/securityPerformance.routes.test.ts).

### Step 9: Common Mistakes
- **Enabling `app.set('trust proxy', true)` blindly:** Lets any direct client spoof `X-Forwarded-For: 1.2.3.4` to bypass IP rate limits! Always set exact hop count (`TRUST_PROXY=1`).
- **Breaking third-party features with overly vague CSP:** Using `'unsafe-eval'` disables core XSS protection, while forgetting `ws:`/`wss:` breaks Socket.IO WebSockets!

---

## Module B: Measurement-First Performance Tuning

### Steps 1–3: PostgreSQL Query Plans, Caching & Vite Code Splitting
1. **Why Expressions on Indexed Columns Defeat Indexes (`COALESCE(search_vector, ...)`):**
   PostgreSQL builds indexes over the *exact* column or expression in the index definition. Wrapping `p.search_vector` in `COALESCE(...)` inside `WHERE` forces Postgres to evaluate `COALESCE` per row unless rewritten as `p.search_vector @@ q.tsq OR (p.search_vector IS NULL AND ...)`.
2. **Reading `EXPLAIN (ANALYZE, BUFFERS)`:**
   - Look for `Execution Time` and node types (`Seq Scan` vs `Bitmap Index Scan` vs `Index Only Scan`).
   - Notice: on very small tables (or when `90%` of a table matches one workspace), PostgreSQL intentionally prefers `Seq Scan` because sequential disk page reads beat random index hops—proving why you **measure on realistic multi-tenant row counts**!
3. **Why Caching Read Models Is Hazardous Without Strict Invalidation:**
   Caching `listWorkspacePages` per `(workspaceId, userId)` speeds up navigation tabs without leaking `RESTRICTED` pages across users, *provided* every page edit, block save, restore, share change, and role mutation calls `deleteByPrefix(workspacePagesCachePrefix(workspaceId))`.
4. **Why Bundle Splitting Matters for First Paint:**
   Rich-text editors (`Tiptap`, `ProseMirror`) + CRDTs (`Yjs`) weighed `> 730 kB` combined. Splitting `manualChunks` in [vite.config.ts](../../frontend/vite.config.ts) and lazy-loading `<WorkSpaceEditor />` inside [PageDetailPage.tsx](../../frontend/src/features/pages/PageDetailPage.tsx) dropped our main entry chunk from **`500.34 kB` -> `85.08 kB` (`24.87 kB` gzip)** so landing, auth, search, and dashboard screens load dramatically faster.

---

## Step 10: Independent Hands-On Exercises

1. **Exercise 10.1 — Measure Cache Hit Ratio:** Add a debug-only `/api/v1/health/cache` endpoint guarded by `NODE_ENV !== 'production'` returning `cache.getStats()`, click around 10 nested pages in dev, and observe `hits` vs `misses` & `evictions`.
2. **Exercise 10.2 — `EXPLAIN ANALYZE` Index Comparison:** Seed `5,000` database rows inside a `BEGIN; ... ROLLBACK;` `psql` session on `workspace_dev` and compare query plans filtering by `is_archived = false` before and after inspecting `database_rows_database_id_is_archived_sort_order_idx`.
3. **Exercise 10.3 — Selector Auditing:** Inspect other Zustand consumers across `frontend/src/features/` using `useWorkspaceUiStore()` without selectors and convert them to single-field selectors like `PageTree.tsx`.

## Step 11: Conceptual Review Questions

1. Why does wrapping an indexed column inside `COALESCE(col, fallback) @@ query` prevent PostgreSQL from using a GIN index cleanly?
2. Why did we key the workspace page tree cache by both `workspaceId` *and* `userId` (`ws-pages:${workspaceId}:${userId}`) rather than just `ws-pages:${workspaceId}`?
3. What happens in `MemoryCacheStore.set()` if the map reaches `maxEntries` exclusively because old TTL-expired entries were never requested again?
4. Why did separating `vendor-prosemirror` and `vendor-tiptap` while lazy-loading `<WorkSpaceEditor />` reduce initial bundle weight even when a user navigates directly to `/login` or `/search`?

## Step 12: Interview Preparation (Q&A)

**Q1: How do you prevent CSRF when using cookie-based authentication for a SPA?**  
**A:** Combine four layers: `HttpOnly; SameSite=Lax` (plus `Secure` in HTTPS prod) cookies, Fetch Metadata checking (`Sec-Fetch-Site: cross-site` rejection on unsafe methods), strict `Origin`/`Referer` comparison against the trusted frontend origin, and JSON-only endpoints (browsers cannot submit `application/json` cross-origin via plain HTML `<form>` without CORS preflight).

**Q2: When should you introduce Redis for caching vs. using an in-process LRU cache?**  
**A:** Start with a bounded in-process LRU + TTL cache behind a clean `CacheStore` interface in a single-instance modular monolith—zero network hop latency and zero extra infra complexity. Introduce Redis (`REDIS_URL`) when running multiple horizontal backend instances that must share invalidations, rate-limit counters, and Socket.IO pub/sub state.
