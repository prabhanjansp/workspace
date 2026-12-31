# ADR-003: Stateful HttpOnly Cookie Sessions Over Stateless JWTs

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
WorkSpace requires multi-session management, immediate logout, session revocation on password reset, and strong XSS protection.

## Options Considered
1. Stateless JWTs in `localStorage` + `Authorization: Bearer` header.
2. Short-lived JWT access token + DB-backed refresh token.
3. **Opaque 256-bit Random Session Token in `HttpOnly`, `SameSite=Lax` Cookie backed by PostgreSQL `sessions` table (storing SHA-256 `token_hash`).**

## Decision
Adopt **Option 3 (Stateful HttpOnly Cookie Sessions)**.

## Advantages
- Immune to JavaScript token theft via XSS (`HttpOnly`).
- Instant server-side session revocation (`DELETE` / `revoked_at`).
- Easy listing of active devices/sessions per user.

## Disadvantages
- Requires a database/cache lookup per authenticated request and explicit CSRF protections (`SameSite=Lax` + Origin check).
