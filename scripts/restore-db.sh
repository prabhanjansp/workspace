#!/usr/bin/env bash
set -euo pipefail

# WorkSpace PostgreSQL Restore Script
# Usage:
#   DATABASE_URL="postgresql://user:pass@host:5432/db" ./scripts/restore-db.sh ./backups/workspace-20261231T120000Z.dump --confirm

BACKUP_FILE="${1:-}"
CONFIRM_FLAG="${2:-}"

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: Valid backup .dump file path must be passed as the first argument." >&2
  exit 1
fi

if [[ "$CONFIRM_FLAG" != "--confirm" ]]; then
  echo "ABORTED: Restoring replaces existing objects cleanly. Pass --confirm as the second argument to proceed." >&2
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL environment variable is required." >&2
  exit 1
fi

echo "Restoring PostgreSQL database from ${BACKUP_FILE}..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-acl \
  --single-transaction \
  --dbname="$DATABASE_URL" \
  "$BACKUP_FILE"

echo "Restore completed successfully."
