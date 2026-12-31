#!/usr/bin/env bash
set -euo pipefail

# WorkSpace PostgreSQL Compressed Backup Script
# Usage:
#   DATABASE_URL="postgresql://user:pass@host:5432/db" ./scripts/backup-db.sh
# Optional env vars:
#   BACKUP_DIR=./backups
#   RETENTION_DAYS=14

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL environment variable is required." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
OUTPUT_FILE="${BACKUP_DIR}/workspace-${TIMESTAMP}.dump"

echo "Creating compressed custom-format backup at ${OUTPUT_FILE}..."
pg_dump \
  --format=custom \
  --compress=6 \
  --no-owner \
  --no-acl \
  --dbname="$DATABASE_URL" \
  --file="$OUTPUT_FILE"

if [[ ! -s "$OUTPUT_FILE" ]]; then
  echo "ERROR: Generated backup file is empty: ${OUTPUT_FILE}" >&2
  exit 1
fi

echo "Pruning backups older than ${RETENTION_DAYS} days in ${BACKUP_DIR}..."
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'workspace-*.dump' -mtime +"$RETENTION_DAYS" -delete

ls -lh "$OUTPUT_FILE"
echo "Backup completed successfully."
