# Environment Configuration & Secrets Matrix

> Never commit `.env` or `.env.production` files. CI (`security-checks.yml`) and `.dockerignore` both block tracked secret files.

| Variable | Local Development (`.env`) | Production Requirement (`.env.production` / Vault) | Validation Rule (`env.ts`) |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development` | `production` | Enum: `development \| test \| production` |
| `PORT` | `4000` | `4000` (internal container port) | `1..65535` |
| `TRUST_PROXY` | `0` | `1` (behind Nginx/Caddy/ALB) | `0..5` |
| `LOG_LEVEL` | `debug` | `info` or `warn` | Pino log level enum |
| `CORS_ORIGIN` | `http://localhost:5173` | Exact origin (`https://workspace.example.com`) | Valid URL |
| `APP_BASE_URL` | `http://localhost:5173` | Public app URL for invite/reset links | Valid URL |
| `DATABASE_URL` | `postgresql://workspace:workspace_dev_password@localhost:5432/workspace_dev` | Managed TLS Postgres URL (`?sslmode=require`) | Non-empty connection string |
| `DATABASE_POOL_MAX` | `20` | `20–50` sized per instance count vs DB max connections | `1..100` |
| `SESSION_SECRET` | Dev-only default | 64+ hex random string (`openssl rand -hex 32`) | Rejects `dev-only-` / `replace-with-` prefixes when `NODE_ENV=production` |
| `S3_ENDPOINT` | `http://localhost:9000` (MinIO) | Regional AWS S3 or Cloudflare R2 HTTPS endpoint | Valid URL |
| `SMTP_HOST` / `PORT` | `localhost` / `1025` (Mailpit) | Production SMTP host (`587` STARTTLS) | Host string & port `1..65535` |
