# Backup, Disaster Recovery & Migration Runbook

## 1. Automated PostgreSQL Backups
WorkSpace includes [scripts/backup-db.sh](../../scripts/backup-db.sh) wrapping `pg_dump --format=custom`:
```bash
DATABASE_URL="$PROD_DATABASE_URL" RETENTION_DAYS=14 ./scripts/backup-db.sh
```
In managed cloud deployments (Neon / AWS RDS), enable automated daily snapshots + **Point-In-Time Recovery (PITR)** WAL archiving alongside offsite backup copies stored in a separate region/bucket.

## 2. Database Restore Verification Drill
Test restores quarterly against a scratch database using [scripts/restore-db.sh](../../scripts/restore-db.sh):
```bash
DATABASE_URL="$STAGING_DATABASE_URL" ./scripts/restore-db.sh ./backups/workspace-20261231T120000Z.dump --confirm
```
After restoration, verify table counts and trigger functions (`pages_search_vector_update`) and run `GET /api/v1/health`.

## 3. Forward-Only Production Migrations
Execute migrations cleanly using the dedicated `migrator` Docker stage before shifting API traffic:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrator
```
This runs `npx prisma migrate deploy --schema=backend/prisma/schema.prisma`, applying pending SQL migrations atomically without invoking development drift prompts (`migrate dev`) or unsafe schema overrides (`db push`).
