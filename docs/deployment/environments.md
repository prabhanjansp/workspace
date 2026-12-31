# Environment Configuration Matrix

| Variable | Local Default | Production Requirement |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | `production` |
| `PORT` | `4000` | Platform-assigned or `4000` |
| `DATABASE_URL` | `postgresql://workspace:workspace_dev@localhost:5432/workspace_dev` | Managed Postgres TLS URL (`?sslmode=require`) |
| `CORS_ORIGIN` | `http://localhost:5173` | Exact HTTPS frontend origin |
| `SESSION_SECRET` | Dev-only random 32+ char string | Vault secret (64+ chars, never committed) |
| `S3_ENDPOINT` | `http://localhost:9000` (MinIO) | AWS S3 or Cloudflare R2 endpoint |
