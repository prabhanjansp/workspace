# WorkSpace — Hosting Options & Operational Cost Analysis

**Version:** 1.0.0 · **Last Updated:** 2026-12-31

---

## 1. Deployment Architecture Requirements

Because WorkSpace runs a **stateful Socket.IO + Yjs CRDT server** alongside stateless REST endpoints and a React static bundle:
1. **WebSocket Support:** The edge/proxy layer must support long-lived `wss://` upgrades (`/socket.io/`). Serverless-only function hosts (e.g., AWS Lambda / Vercel Functions) cannot hold persistent Yjs room state in memory without offloading rooms.
2. **PostgreSQL 16 + `pgvector`:** Requires managed or containerized PostgreSQL 16 supporting full-text `GIN` triggers and the `vector` extension (Phase 13).
3. **S3-Compatible Object Storage:** Presigned PUT/GET URLs work natively against AWS S3, Cloudflare R2 (zero egress fees), Backblaze B2, or self-hosted MinIO.
4. **HTTPS Same-Origin or Proper Cookie Domain:** Production `HttpOnly` + `Secure` cookies require TLS everywhere and `TRUST_PROXY=1`.

---

## 2. Hosting Tiers Comparison (Estimates as of 2026)

| Option | Stack Mapping | Approx. Monthly Cost | Key Advantages | Limitations / Watchouts |
| :--- | :--- | :--- | :--- | :--- |
| **Local Development (`docker-compose.yml`)** | Local Node + Vite + Docker Postgres/MinIO/Mailpit | **\$0** | Instant feedback, zero cloud bills, full parity with Postgres `pgvector` | Single-machine only; not internet-reachable |
| **Single-VPS Compose (`Hetzner / DigitalOcean` + `Caddy`)** | 2 vCPU / 4 GB VPS running `docker-compose.prod.yml` (`--profile tls`) + Managed or local Postgres | **\$7–\$20/mo** | Predictable flat pricing, full Docker Compose parity, Caddy automatic Let's Encrypt TLS | Manual OS security patching & backup drill monitoring required |
| **PaaS Tier (`Render / Railway / Fly.io` + `Neon Postgres` + `Cloudflare R2`)** | Managed Docker container for backend, Vercel/Cloudflare Pages or Nginx container for frontend, Neon Postgres (`pgvector`), R2 storage | **\$15–\$45/mo** | Git-push deploys, built-in HTTPS, automated Neon PITR branching, zero R2 egress fees | Horizontal autoscaling >1 API instance requires sticky sessions or Redis Yjs adapter |
| **Cloud Native (`AWS ECS Fargate` + `RDS PostgreSQL` + `S3` + `CloudFront`)** | ALB -> Fargate tasks -> Multi-AZ RDS Postgres (`pgvector`) + CloudFront SPA + S3 | **\$90–\$250+/mo** | Enterprise IAM, Multi-AZ failover, VPC isolation, KMS encryption, SOC2 alignment | Highest IAM/Terraform operational complexity and NAT/RDS cost floor |

---

## 3. Recommended Production Paths

- **Fastest Low-Cost Launch:** Deploy **`docker-compose.prod.yml` (`--profile tls`)** on a 4 GB RAM Linux VPS paired with offsite encrypted `pg_dump` backups to Cloudflare R2 and Resend SMTP.
- **Managed Scale Upgrade:** Split frontend onto Cloudflare Pages CDN, host the `backend/Dockerfile` (`runner`) on Railway/Fly.io/ECS with sticky sessions (or Redis pub/sub adapter), use **Neon / RDS PostgreSQL**, and store attachments in **Cloudflare R2 / AWS S3**.
