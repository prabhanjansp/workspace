# Phase 12 Learning Guide — Docker, CI/CD & Production Deployment

This guide teaches you how WorkSpace moves from `npm run dev` on your laptop to immutable, non-root production containers deployed behind TLS and backed by automated migrations and database backups.

---

## Step 1: Concept Introduction
In development (`tsx watch` + Vite HMR), your source TypeScript files compile continuously on your host machine using shared local environment variables. In production, deploying raw source code and installing `devDependencies` (like Vitest, TypeScript, and ESLint) on servers is slow, fragile, and widens the security attack surface. **Docker** packages only compiled JavaScript (`backend/dist`, `frontend/dist`) and minimal runtime dependencies into reproducible images, while **CI/CD** automates verification, container builds, migrations, and safe rollouts.

## Step 2: Why It Exists
- **"Works on my machine" elimination:** Guarantees exact Node.js `22` / OpenSSL / Nginx / PostgreSQL `16` versions from CI through production.
- **Smallest attack surface:** Production containers exclude compilers (`tsc`), package caches, test harnesses, and `.env` files.
- **Origin & WebSocket unification:** Production reverse proxies (Nginx & Caddy) serve static JS/CSS alongside `/api/` and `/socket.io/` under one HTTPS domain so `HttpOnly` + `Secure` cookies and WebSockets work without third-party CORS headaches.

## Step 3: Internal Working
1. **Multi-Stage Builds & Layer Caching (`backend/Dockerfile`, `frontend/Dockerfile`):**
   - Docker executes `COPY package.json package-lock.json` and `npm ci` *before* copying `src/`. If dependencies did not change, Docker reuses cached dependency layers in seconds.
   - Only `builder` compiles TypeScript (`tsc -p tsconfig.build.json` / `vite build`). The final `runner` stage discards build tooling completely (`--omit=dev` / static files into `nginxinc/nginx-unprivileged:1.27-alpine`).
2. **Pre-Deploy Migrator vs App Startup:**
   - A dedicated `migrator` image target runs `npx prisma migrate deploy` once (`restart: "no"`), completing **before** `backend` starts (`depends_on: migrator: condition: service_completed_successfully`).
3. **Reverse Proxy & Real-Time Upgrades (`frontend/nginx.conf`):**
   - Nginx serves `/assets/*` directly from disk with long immutable cache headers (`30d`), returns `/index.html` for React Router SPA routes (`try_files`), and upgrades `/socket.io/` connections (`proxy_http_version 1.1` + `Upgrade` + `Connection "upgrade"`).

## Step 4: Architecture Diagram
See [docs/diagrams/10-deployment-architecture.mmd](../diagrams/10-deployment-architecture.mmd).

## Step 5: Real-World Example in WorkSpace
When running `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build`:
1. `postgres` boots with `pgvector/pgvector:pg16` and passes `pg_isready`.
2. `migrator` runs all Prisma SQL migrations (`users` through `page_permissions` and GIN FTS triggers) and exits `0`.
3. `backend` verifies `NODE_ENV=production` + non-placeholder `SESSION_SECRET` (`loadEnv()`), binds `:4000`, and turns healthy when `/api/v1/health` queries `SELECT 1`.
4. `frontend` serves the Warm Stone React SPA on `:8080` and forwards API & Socket.IO calls cleanly to `backend:4000`.

## Step 6 & 7: Code Demonstration & Project Implementation
- Monorepo multi-stage container build: [backend/Dockerfile](../../backend/Dockerfile) and [frontend/Dockerfile](../../frontend/Dockerfile).
- Nginx proxy & SPA routing: [frontend/nginx.conf](../../frontend/nginx.conf).
- Automated TLS edge option: [deploy/Caddyfile](../../deploy/Caddyfile).
- Backup & restore automation: [scripts/backup-db.sh](../../scripts/backup-db.sh) and [scripts/restore-db.sh](../../scripts/restore-db.sh).
- GitHub Actions pipelines: [docker-ci.yml](../../.github/workflows/docker-ci.yml) and [release-cd.yml](../../.github/workflows/release-cd.yml).

## Step 8: Testing
- Unit validation of `loadEnv()` production guards and deployment artifact contracts: `backend/tests/unit/deploymentConfig.test.ts`.
- Real multi-container Compose boot & reverse-proxy integration smoke test executed on every PR by GitHub Actions in `.github/workflows/docker-ci.yml`.

## Step 9: Common Mistakes
1. **Copying `.env` inside Docker builds:** Leaks development/CI secrets into published layers (mitigated by `.dockerignore`).
2. **Running `prisma db push` in production:** Skips migration history and can destructively drop columns without explicit review.
3. **Forgetting `Upgrade` headers in Nginx `/socket.io/`:** Silently degrades WebSocket traffic to HTTP long-polling or fails completely.
4. **Hardcoding `SESSION_SECRET` defaults in `docker-compose.prod.yml`:** Using `${SESSION_SECRET:?...}` fails fast if the operator omits a secret.
5. **Running containers as `root`:** Compromised Node/Nginx processes gain root inside the container; explicit `USER node` and `nginxinc/nginx-unprivileged` follow least-privilege isolation.

## Step 10: Hands-On Exercises
1. **Docker Layer & Image Audit:** Build `workspace-migrator:local` and `workspace-backend:local` (`docker build -f backend/Dockerfile ...`) and compare image sizes (`docker images`) to confirm TypeScript & Vitest are excluded from `runner`.
2. **Backup & Restore Drill:** Run `./scripts/backup-db.sh` against local Postgres (`workspace_dev`), create a temporary DB `workspace_restore_test`, run `./scripts/restore-db.sh ... --confirm`, and verify `SELECT COUNT(*) FROM pages;` matches.
3. **Environment Failure Mode Check:** Boot the backend container with `NODE_ENV=production` and `SESSION_SECRET=dev-only-test-secret-over-32-chars` — observe fast fail-closed startup error before HTTP port binding.

## Step 11: Comprehension Review Questions
1. Why must Docker build commands for WorkSpace run with context `.` instead of `./backend`?
2. Why does `frontend/nginx.conf` declare `no-cache` on `/index.html` while using `immutable` on `/assets/`?
3. Why does `TRUST_PROXY=1` matter for rate limiting and cookie security behind Caddy or Nginx?

## Step 12: Interview Preparation Q&A
- **Q: How do you perform zero-downtime database migrations in containerized SaaS deployments?**  
  *A:* Use expand-and-contract additive migrations (never break old columns while v1 is still running), execute `prisma migrate deploy` as an isolated pre-deploy job (`migrator`) rather than inside N API container entrypoints, verify readiness healthchecks on v2 containers before shifting traffic, and drain `SIGTERM` sockets gracefully.
- **Q: Why use multi-stage Docker builds?**  
  *A:* They separate build-time compilers, lockfile caches, and devDependencies (`builder`) from minimal production runtime artifacts (`runner`), cutting image size, build times, and CVE surface area dramatically.
