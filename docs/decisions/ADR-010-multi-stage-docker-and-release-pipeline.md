# ADR-010: Multi-Stage Monorepo Docker Packaging & Pre-Deploy Migrator Pattern

- **Date:** 2026-12-31
- **Status:** Accepted
- **Related Issue:** `#28` (Phase 12)

## Context
WorkSpace uses an npm-workspaces monorepo (`package.json` + root `package-lock.json` managing `backend/` and `frontend/`). Deploying WorkSpace requires building deterministic, minimal, non-root production containers for both services, running Prisma database migrations safely ahead of application traffic, and routing `/api/` REST calls and `/socket.io/` WebSocket frames seamlessly.

## Problem
1. Running `npm ci` inside isolated `backend/` or `frontend/` Docker contexts fails when workspace lockfiles reside at repository root.
2. Bundling the `prisma` CLI and TypeScript compilers inside production runtime containers bloats container image attack surface and encourages running migrations dynamically from multiple scaling API replicas concurrently (race condition).
3. Serving static React assets separately from the Express API across different origins complicates `HttpOnly` + `SameSite=Lax` cookies and Socket.IO WebSocket connections unless unified behind a reverse proxy.

## Options Considered
1. **Separate `npx prisma migrate deploy` inside Express server startup (`server.ts`).**
   - *Rejected:* When launching N replicas simultaneously, concurrent startup migration locks collide, and failure modes become ambiguous.
2. **Run a dedicated `migrator` image target prior to `backend` rollout, serve static SPA + reverse-proxy `/api/` & `/socket.io/` via unprivileged Nginx.**
   - *Selected:* Separates migration authority cleanly via Compose `service_completed_successfully` / CI release jobs, reduces `runner` production dependencies, runs rootless containers (`node` & `nginx-unprivileged`), and guarantees single-origin cookies & WebSocket upgrades.

## Decision
1. Use repository root `.` as Docker build context paired with `.dockerignore`.
2. Structure `backend/Dockerfile` with `deps`, `builder`, `migrator`, `prod-deps`, and non-root `runner` targets (`node:22-bookworm-slim` for zero `argon2`/OpenSSL compatibility surprises).
3. Structure `frontend/Dockerfile` with `builder` -> `nginxinc/nginx-unprivileged:1.27-alpine` listening on `8080`, proxying `/api/` and `/socket.io/` (`Upgrade` headers + embedded Docker DNS resolver `127.0.0.11`).
4. Require explicit `${POSTGRES_PASSWORD:?}` and `${SESSION_SECRET:?}` parameters in `docker-compose.prod.yml` so operators cannot boot production containers with weak fallback defaults.

## Consequences
- **Positive:** Verified zero-secret image contexts, automated container healthchecks (`/api/v1/health`, `/nginx-health`), clean same-origin cookies/WebSockets, and full Compose validation on GitHub Actions (`docker-ci.yml`).
- **Negative:** Container builds must be invoked from repository root (`docker build -f backend/Dockerfile .`). Multi-replica backend deployments still require sticky load balancing or Redis adapter (Phase 10+ horizontal scaling note).
