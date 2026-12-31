# ADR-006: Direct-to-S3 Presigned URLs for Attachments

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Storing binary images/PDFs in PostgreSQL bloats database backups and RAM; proxying uploads through Express consumes Node event-loop memory and bandwidth.

## Decision
Use **S3-compatible Object Storage (MinIO locally, AWS S3 / Cloudflare R2 in production)** via short-lived **presigned PUT/GET URLs**, while keeping ownership, MIME type, byte size, and workspace/page foreign keys in PostgreSQL `attachments`.

## Consequences
Backend remains lightweight while strictly gating every upload and download behind RBAC permission checks.
