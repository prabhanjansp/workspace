# Phase 12 Specification — Docker, CI/CD & Production Deployment

## 1. Phase Overview
- **Phase Name:** Docker, CI/CD & Production Deployment
- **Phase Number:** Phase 12
- **Objective:** Deliver production-ready container packaging, edge reverse proxying, automated Compose orchestration, database backup/recovery automation, CI build/smoke pipelines, and hosting/operations documentation.
- **Scope:** `.dockerignore`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `deploy/Caddyfile`, `docker-compose.prod.yml`, `.env.production.example`, `scripts/backup-db.sh`, `scripts/restore-db.sh`, `.github/workflows/docker-ci.yml`, `.github/workflows/release-cd.yml`, `backend/tests/unit/deploymentConfig.test.ts`, and Phase 12 docs.
- **Expected Outcome:** Complete deterministic container build and deployment lifecycle ready for any Linux VPS, PaaS, or managed container orchestrator.
- **Dependencies:** Built atop Phase 11 (`b364300`) cleanly on `feature/docker-deployment`.

---

## 2. Functional Requirements
1. **Production Backend Containerization (`backend/Dockerfile`):**
   - Provide `migrator` target (`prisma migrate deploy`) and minimal non-root `runner` target (`node:22-bookworm-slim`, `USER node`, zero devDependencies except generated Prisma Client runtime).
   - Expose `/api/v1/health` Docker `HEALTHCHECK`.
2. **Production Frontend Containerization (`frontend/Dockerfile` + `frontend/nginx.conf`):**
   - Compile static Vite SPA and serve via `nginxinc/nginx-unprivileged:1.27-alpine` (`8080`, rootless).
   - Proxy `/api/` and WebSocket-upgraded `/socket.io/` to `backend:4000`, expose `/nginx-health`, set asset cache policies (`immutable` on `/assets/`, `no-store` on `/index.html`), gzip compression, and security headers.
3. **Production Orchestration & TLS (`docker-compose.prod.yml`, `deploy/Caddyfile`, `.env.production.example`):**
   - Orchestrate `postgres` (`pgvector:pg16`), `minio`, `migrator`, `backend`, `frontend`, and optional `caddy` TLS profile with strict required variable checks (`${POSTGRES_PASSWORD:?}`, `${DATABASE_URL:?}`, `${SESSION_SECRET:?}`).
4. **Backups, Recovery & CI/CD (`scripts/`, `.github/workflows/`):**
   - Provide custom compressed `pg_dump` backup (`backup-db.sh`) with retention pruning and confirmation-guarded single-transaction `pg_restore` (`restore-db.sh`).
   - Run automated multi-container Compose smoke validation on PRs (`docker-ci.yml`) and release tag GHCR publishing (`release-cd.yml`).

---

## 3. Technical Architecture
- Follows [ADR-010](../decisions/ADR-010-multi-stage-docker-and-release-pipeline.md) and [10-deployment-architecture.mmd](../diagrams/10-deployment-architecture.mmd).
- Same-origin Nginx reverse proxying ensures `HttpOnly`, `SameSite=Lax` cookies and Socket.IO WebSockets operate identically behind Caddy TLS termination (`TRUST_PROXY=1`).

---

## 4. Database Specification
No new database tables added in Phase 12. Production containers enforce deterministic migration execution via `migrator` (`npx prisma migrate deploy --schema=backend/prisma/schema.prisma`) against PostgreSQL 16 (`pgvector/pgvector:pg16`).

---

## 5. API Specification
Reuses existing REST & WebSocket API endpoints, anchoring orchestrator health verification on `GET /api/v1/health` (`200` connected / `503` degraded) and edge health verification on `GET /nginx-health` (`200 ok`).

---

## 6. Frontend Specification
Production build compiles static assets into Nginx root (`/usr/share/nginx/html`) with `VITE_API_BASE_URL=/api/v1` and same-origin Socket.IO connections cleanly proxied through Nginx.

---

## 7. Backend Specification
Compiled Node.js `dist/server.js` validates environment strictness at boot via `loadEnv()` (`backend/src/config/env.ts`), rejecting development placeholder `SESSION_SECRET` values in `NODE_ENV=production` and honoring `TRUST_PROXY=1` and `SIGINT`/`SIGTERM` graceful connection draining.

---

## 8. Security Considerations
- **Rootless Runtime Containers:** `USER node` (UID `1000`) and `nginxinc/nginx-unprivileged` (UID `101`).
- **Build Context Isolation:** `.dockerignore` blocks `.env`, `.env.*`, `.git`, `node_modules`, and test artifacts from leaking into image layers.
- **No Hardcoded Prod Fallbacks:** `docker-compose.prod.yml` aborts via Compose `:?` parameter checks if `POSTGRES_PASSWORD`, `DATABASE_URL`, or `SESSION_SECRET` are unset.
- **Least-Privilege Workflows:** `docker-ci.yml` requests `contents: read`; `release-cd.yml` scopes `packages: write` exclusively to tag/manual container publishing.

---

## 9. Testing Specification
- **Unit Verification:** `backend/tests/unit/deploymentConfig.test.ts` validates production `loadEnv()` rules and structural integrity of Dockerfiles, Nginx config, Compose rules, `.dockerignore`, Caddyfile, and backup scripts.
- **Shell Syntax Validation:** `bash -n scripts/backup-db.sh` and `bash -n scripts/restore-db.sh`.
- **Docker Build & Compose Integration CI:** `.github/workflows/docker-ci.yml` builds all 3 container targets, validates Compose YAML, boots Postgres + Migrator + Backend + Frontend, and verifies live HTTP `/nginx-health`, `/api/v1/health` (`status: ok`, `database: connected`), and SPA fallback routing.

---

## 10. Performance Considerations
- Multi-stage layer separation minimizes image download size and layer rebuild duration.
- Nginx gzip compression + 30-day immutable caching on Vite hashed bundles cuts repeat transfer overhead.

---

## 11. Dependencies
- Base images pinned to major/minor versions: `node:22-bookworm-slim`, `nginxinc/nginx-unprivileged:1.27-alpine`, `caddy:2-alpine`, `pgvector/pgvector:pg16`, `cgr.dev/chainguard/minio:latest`.
- GitHub Actions: `actions/checkout@v4`, `docker/setup-buildx-action@v3`, `docker/login-action@v3`, `docker/build-push-action@v6`.

---

## 12. Implementation Summary
- **Created:** `.dockerignore`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.prod.yml`, `deploy/Caddyfile`, `.env.production.example`, `scripts/backup-db.sh`, `scripts/restore-db.sh`, `.github/workflows/docker-ci.yml`, `.github/workflows/release-cd.yml`, `backend/tests/unit/deploymentConfig.test.ts`, `docs/decisions/ADR-010-multi-stage-docker-and-release-pipeline.md`, `docs/deployment/backup-and-recovery.md`, `docs/guides/phase-12-learning-guide.md`, `docs/specifications/phase-12-deployment/SPEC.md`, `docs/releases/phase-12-completion-report.md`.
- **Modified:** `backend/package.json` (`prisma:deploy`), `.github/workflows/security-checks.yml` (allow `.env.*.example` templates), `docs/11-deployment-guide.md`, `docs/deployment/environments.md`, `docs/architecture/hosting-and-cost-analysis.md`, `docs/diagrams/10-deployment-architecture.mmd`, `docs/12-development-roadmap.md`, `README.md`, `CHANGELOG.md`, `PROJECT_STATUS.md`.

---

## 13. Deployment and Configuration
See [docs/11-deployment-guide.md](../../11-deployment-guide.md) and `.env.production.example`.

---

## 14. Learning Summary
Documented in [docs/guides/phase-12-learning-guide.md](../../guides/phase-12-learning-guide.md).

---

## 15. Phase Acceptance Criteria
- [x] Multi-stage backend (`migrator` + `runner`) and frontend (`nginx-unprivileged`) Dockerfiles created.
- [x] `docker-compose.prod.yml`, `deploy/Caddyfile`, `.dockerignore`, and `.env.production.example` configured with explicit secret guards.
- [x] Backup (`backup-db.sh`) & confirmation-protected restore (`restore-db.sh`) scripts validated.
- [x] `.github/workflows/docker-ci.yml` and `.github/workflows/release-cd.yml` authored.
- [x] TypeScript, ESLint, backend unit suite (`52/52`), and deployment config tests passed locally; Docker CI smoke verified on PR.

---

## 16. Release Information
- **Phase Version:** `0.13.0`
- **Git Branch:** `feature/docker-deployment`
- **Related Issue:** `#28`
- **Target Branch:** `develop`
