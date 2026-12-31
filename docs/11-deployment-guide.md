# WorkSpace — Deployment & Operations Guide

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Local Development vs. Production

| Aspect | Local Development | Production |
| :--- | :--- | :--- |
| **Runtime** | `tsx watch` + Vite HMR (`localhost:4000`, `localhost:5173`) | Compiled `node dist/server.js` + static CDN bundle behind Nginx/TLS |
| **Database** | Docker Compose `postgres:16` (`pgvector/pgvector:pg16`) | Managed PostgreSQL 16 (Neon / RDS / Railway) with TLS & pooling |
| **Object Storage** | Docker Compose MinIO (`localhost:9000`) | AWS S3 or Cloudflare R2 (private bucket + presigned URLs) |
| **Email** | Mailpit (`localhost:8025` UI) | Resend / Postmark / SES via SMTP or API |
| **Cookies** | `Secure: false` over localhost HTTP | `Secure: true`, `HttpOnly: true`, `SameSite=Lax` over HTTPS only |

---

## 2. Production Deployment Lifecycle

1. **Pre-Merge CI:** GitHub Actions runs typecheck, lint, unit tests, integration tests against a Postgres service container, build checks, and `npm audit` / Trivy/CodeQL checks.
2. **Release Branch & Tagging:** Merge `develop` -> `release/vX.Y.Z` -> `main`, tag `vX.Y.Z`.
3. **Database Migrations:** Run `npx prisma migrate deploy` as an explicit pre-deploy release step before routing traffic to new backend containers. Never use `prisma db push` in production.
4. **Zero-Downtime Rollout & Health Checks:** Platform checks `GET /api/v1/health` (verifying DB connection) before shifting traffic; graceful `SIGTERM` handler drains HTTP & Socket.IO connections and calls `prisma.$disconnect()`.
5. **Monitoring, Logging & Backups:**
   - Structured JSON logs (Pino) with `requestId`, latency, and status code (redacting `authorization`, `cookie`, `password`).
   - Automated daily PostgreSQL snapshots + point-in-time recovery (PITR) + periodic restore drills.
   - Error tracking via Sentry with source maps uploaded cleanly during CI.
