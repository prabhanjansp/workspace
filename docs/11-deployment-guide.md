# WorkSpace — Production Deployment & Operations Guide

**Version:** 1.2.0 · **Last Updated:** 2026-12-31

---

## 1. Local Development vs. Production

| Aspect | Local Development (`docker-compose.yml`) | Production (`docker-compose.prod.yml`) |
| :--- | :--- | :--- |
| **Runtime** | `tsx watch` + Vite HMR (`localhost:4000`, `localhost:5173`) | Compiled `node backend/dist/server.js` (`runner` stage) + Nginx SPA/Proxy (`nginx-unprivileged`) |
| **User Privileges** | Local host user | Explicit non-root containers (`USER node` UID 1000, `nginx` UID 101) |
| **Database** | Local Postgres 16 container (`5432`) + isolated test Postgres (`5433`) | Managed PostgreSQL 16 + `pgvector` (`?sslmode=require`) or persistent production volume |
| **Schema Updates** | `npm run prisma:migrate` (`prisma migrate dev`) | `migrator` target (`npx prisma migrate deploy --schema=backend/prisma/schema.prisma`) |
| **Object Storage** | Docker Compose MinIO (`http://localhost:9000`) | AWS S3 or Cloudflare R2 (private bucket + CORS + presigned URLs) |
| **Email** | Mailpit (`http://localhost:8025` UI) | Transactional SMTP provider (Resend / Postmark / AWS SES) |
| **Cookies & Proxy** | `Secure: false` over localhost HTTP, `TRUST_PROXY=0` | `Secure: true`, `HttpOnly: true`, `SameSite=Lax`, `TRUST_PROXY=1` behind TLS terminator |

---

## 2. Container Architecture

1. **Backend Image (`backend/Dockerfile`):** Built from repository root context (`.`) so npm workspaces resolve root `package-lock.json`.
   - `migrator` target: contains `prisma` CLI and runs idempotent production migrations (`npx prisma migrate deploy`) **before** new backend containers accept traffic.
   - `runner` target: minimal `node:22-bookworm-slim` runtime excluding devDependencies (`TypeScript`, `Vitest`, `ESLint`, `prisma` CLI), running as non-root `node` with a built-in `/api/v1/health` `HEALTHCHECK`.
2. **Frontend Image (`frontend/Dockerfile` + `frontend/nginx.conf`):**
   - Builds the optimized Vite SPA and copies `dist/` into `nginxinc/nginx-unprivileged:1.27-alpine` listening on port `8080`.
   - Serves immutable cache headers on hashed `/assets/`, `no-store` on `/index.html`, gzip compression, client-side React Router `try_files` fallback, `/nginx-health` readiness endpoint, and reverse proxies `/api/` and WebSocket `/socket.io/` to `backend:4000`.
3. **Optional Automatic TLS (`deploy/Caddyfile`):**
   - Starting Compose with `--profile tls` runs Caddy on ports `80`/`443` with automatic Let's Encrypt HTTPS certificates and HSTS security headers.

---

## 3. Running Production Stack Locally

```bash
# 1. Create production env file and generate strong secrets
cp .env.production.example .env.production
openssl rand -hex 32   # paste into SESSION_SECRET in .env.production

# 2. Set CORS_ORIGIN / APP_BASE_URL to http://localhost:8080 for local Compose verification
# 3. Validate compose syntax
docker compose -f docker-compose.prod.yml --env-file .env.production config --quiet

# 4. Build and boot database -> migrator -> backend -> frontend Nginx proxy
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build

# 5. Verify live stack
curl -fsS http://127.0.0.1:8080/nginx-health
curl -fsS http://127.0.0.1:8080/api/v1/health
```

---

## 4. CI/CD Workflows (`.github/workflows/`)

- **`docker-ci.yml`:** Triggered on PRs/pushes touching Docker, backend, or frontend sources. Validates `docker-compose.prod.yml`, builds `migrator`, `backend`, and `frontend` images via Buildx, boots the entire stack, and verifies `/nginx-health`, `/api/v1/health` (`status: ok`, `database: connected`), and SPA fallback routing.
- **`release-cd.yml`:** Triggered by semantic release tags (`v*.*.*`) or manual `workflow_dispatch`. Publishes immutable tagged container images (`workspace-backend`, `workspace-migrator`, `workspace-frontend`) to `ghcr.io` with Buildx caching and least-privilege `packages: write` permissions.

---

## 5. Backups, Recovery & Rollbacks

### Database Backups & Restore Drills
- **Create Backup:** `DATABASE_URL="$PROD_DB_URL" ./scripts/backup-db.sh` creates compressed `pg_dump --format=custom` files under `./backups/` and prunes dumps older than `RETENTION_DAYS` (default `14`).
- **Restore Backup:** `DATABASE_URL="$TARGET_DB_URL" ./scripts/restore-db.sh ./backups/workspace-YYYYMMDDTHHMMSSZ.dump --confirm` restores atomically inside a single transaction. Never run restore directly against live production without testing on a staging clone first.

### Zero-Downtime Rollback Procedure
1. **Application Regression:** Re-deploy the previous immutable image tag (`ghcr.io/<owner>/workspace-backend:vX.Y.Z` + `workspace-frontend:vX.Y.Z`). Backward-compatible additive database migrations ensure old application containers continue operating safely.
2. **Database Regression:** Because `prisma migrate deploy` guarantees forward-only deterministic history, restore from the pre-deploy `pg_dump` snapshot or managed PostgreSQL PITR timestamp.

---

## 6. Monitoring, Logging & Error Tracking

- **Structured Logs (Pino):** JSON logs output to stdout (collected natively by Docker, Datadog, CloudWatch, or Grafana Loki) with `requestId`, route latency (`requestTiming`), and redaction of `authorization`, `cookie`, and `password` fields.
- **Health Probes:** Configure orchestrators (ECS/Kubernetes/Fly) to point readiness probes at `/api/v1/health` (`200` when Postgres responds to `SELECT 1`, `503` if degraded) and `/nginx-health`.
- **Error Tracking:** Forward `5xx` unhandled errors and client ErrorBoundary exceptions cleanly via Sentry DSN secrets injected at runtime without exposing stack traces to clients.
