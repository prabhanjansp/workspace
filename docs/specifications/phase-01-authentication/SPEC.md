# Phase 1 Specification — Authentication & User Management

**Phase Number:** 1  
**Phase Name:** Authentication & User Management  
**Version:** `0.2.0`  
**Status:** Completed (`PR #5` Merged into `develop`)  
**GitHub Issue:** [#4](https://github.com/prabhanjansp/workspace/issues/4)  
**Branch:** `feature/authentication` | **PR:** [#5](https://github.com/prabhanjansp/workspace/pull/5) (`fbe350b`)

---

## 1. Phase Overview

- **Objective:** Implement production-grade user registration, cookie-based session login/logout, Argon2id password hashing, single-use password reset, current-user profile management, S3 presigned profile picture uploads, and multi-session device management.
- **Scope:** PostgreSQL `password_reset_tokens` migration, `auth` and `users` backend modules, `requireAuth` & CSRF `requireOriginCheck` middleware, React auth/settings UI with React Hook Form + Zod, and full unit, PostgreSQL Supertest integration, React component, and Playwright E2E tests.
- **Dependencies:** Phase 0 Project Foundation (`PR #2`, `PR #3`).

---

## 2. Functional Requirements

### FR-1.1: Registration (`POST /api/v1/auth/register`)
- **Behavior:** Normalizes email (`trim().toLowerCase()`), validates strength (`>= 8` chars with letters & numbers), hashes password with Argon2id, inserts `users` + `sessions` atomically inside `prisma.$transaction`, sets `HttpOnly`, `SameSite=Lax` `ws_session` cookie, and returns `201 Created` with sanitized `UserDto`.
- **Errors:** `400 VALIDATION_ERROR` on malformed fields/mass assignment; `409 CONFLICT` on duplicate email (case-insensitive).

### FR-1.2: Login & Logout (`POST /api/v1/auth/login`, `/logout`)
- **Behavior:** Verifies password via Argon2id (and performs dummy verification on unknown email to mitigate timing side-channels), creates a PostgreSQL `Session` row storing only `SHA-256(token)`, issues `ws_session` cookie. Logout marks `revoked_at` and clears the cookie.
- **Errors:** Identical generic `401 Invalid email or password` prevents account enumeration.

### FR-1.3: Multi-Session Management (`GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/:sessionId`)
- **Behavior:** Lists active (`revokedAt IS NULL AND expiresAt > NOW()`) sessions sorted by `lastActiveAt DESC` with `isCurrent` flag, allows revoking one specific session or all other sessions.
- **Security:** Strictly scoped by `userId` (`WHERE id = :id AND user_id = :reqUserId`) blocking cross-user IDOR revocation (`404`).

### FR-1.4: Password Reset (`POST /api/v1/auth/password-reset/request`, `/confirm`)
- **Behavior:** Generates 256-bit single-use token (15-min TTL), stores `SHA-256` hash in `password_reset_tokens`, delivers reset link via `Mailer` (`SmtpMailer` / Mailpit in dev). Confirming updates `users.passwordHash`, marks open reset tokens `usedAt`, and revokes **all** active sessions in one `prisma.$transaction`.

### FR-1.5: Profile & Avatar Management (`GET/PATCH /api/v1/users/me`, `POST /me/avatar/presign`, `POST /me/avatar/confirm`, `GET /me/avatar`)
- **Behavior:** Updates `displayName`, `themePreference`, and validated `http`/`https` `avatarUrl`. Supports direct-to-S3/MinIO presigned PUT uploads (`image/png`, `image/jpeg`, `image/webp`, `<= 5 MB`) verified via `HeadObject` and served via cookie-authenticated `302` redirect to presigned GET URL.

---

## 3. Technical Architecture

- **Stateful Cookie Sessions:** Raw 256-bit token in `HttpOnly`, `SameSite=Lax` cookie; SHA-256 `tokenHash` in PostgreSQL `sessions`.
- **CSRF Mitigation:** `requireOriginCheck` verifies `Origin` / `Referer` against `CORS_ORIGIN` on all `POST`, `PUT`, `PATCH`, `DELETE` mutations.
- **Frontend Route Guards & Lazy Loading:** `RequireAuth` and `RedirectIfAuthenticated` wrap lazy-loaded routes in `frontend/src/app/router.tsx`, backed by TanStack Query `['auth', 'me']`.

---

## 4. Database Specification

- **New Migration:** `20261231092641_add_password_reset_tokens` applied to `workspace_dev` (`5432`) and `workspace_test` (`5433`).
- **Table Added:** `password_reset_tokens` (`id`, `user_id` FK -> `users.id ON DELETE CASCADE`, `token_hash` UNIQUE, `expires_at`, `used_at`, `created_at`).
- **Updated Docs:** [docs/03-database-design.md](../../03-database-design.md), [docs/database/schema.sql](../../database/schema.sql).

---

## 5. API Specification

Documented in [docs/04-api-documentation.md](../../04-api-documentation.md) and [docs/api/openapi.yaml](../../api/openapi.yaml):
- `POST /api/v1/auth/register` (`201`, `400`, `409`, `429`)
- `POST /api/v1/auth/login` (`200`, `400`, `401`, `429`)
- `POST /api/v1/auth/logout` (`200`, `401`, `403`)
- `GET /api/v1/auth/sessions` (`200`, `401`)
- `DELETE /api/v1/auth/sessions` & `/sessions/:sessionId` (`200`, `401`, `404`)
- `POST /api/v1/auth/password-reset/request` (`200`, `400`, `429`)
- `POST /api/v1/auth/password-reset/confirm` (`200`, `400`, `401`, `429`)
- `GET /api/v1/users/me` & `PATCH /api/v1/users/me` (`200`, `400`, `401`)
- `POST /api/v1/users/me/avatar/presign`, `/confirm`, `GET /me/avatar` (`201`/`200`/`302`, `400`, `403`, `404`)

---

## 6. Frontend Specification

- **Components & Pages:** `Input` UI primitive, `AuthLayout`, `RequireAuth`, `RedirectIfAuthenticated`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `SettingsPage`, `WorkspaceEntryPage`.
- **State:** Server state via TanStack Query (`useCurrentUser`, `useSessionsQuery`, auth mutations); forms via React Hook Form + Zod (`zodResolver`); client theme synced to Zustand `useThemeStore`.

---

## 7. Backend Specification

- **Security & Infra:** `backend/src/shared/security/crypto.ts`, `backend/src/shared/email/mailer.ts`, `backend/src/shared/storage/s3.ts`.
- **Middleware:** `createRequireAuth`, `requireOriginCheck`, `authRateLimiter`.
- **Modules:** `backend/src/modules/auth/` and `backend/src/modules/users/`.

---

## 8. Security Considerations

- Argon2id memory-hard password hashing (`19456 KiB`, `t=2`, `p=1`).
- Never leaks `passwordHash` or `tokenHash` in any DTO (`toUserDto`).
- Rejects `javascript:` / `data:` URLs in `avatarUrl`.
- Rejects cross-user session revocations (`404`) and cross-user S3 avatar key confirmations (`403`).
- Rate-limits auth routes (`authRateLimiter`: `25 req / 15 min` outside tests).

---

## 9. Testing Specification

- **Backend Unit Tests (Vitest):** 6 files, 14 tests passed (`crypto.test.ts`, `auth.schema.test.ts`, `csrf.test.ts`, `env.test.ts`, `appError.test.ts`, `health.service.test.ts`).
- **Backend Integration Tests (Supertest + PostgreSQL `5433`):** 2 files, 9 tests passed (`auth.routes.test.ts` 6 tests + `health.routes.test.ts` 3 tests). Total backend: **8 files, 23 tests passed**.
- **Frontend Component Tests (Vitest + Testing Library):** 3 files, 6 tests passed (`AuthFlows.test.tsx` 3 tests, `AnimatedMapRoute.test.tsx` 2 tests, `LandingPage.test.tsx` 1 test).
- **Playwright E2E Tests (`e2e/auth.spec.ts`):** 1 full-stack Chromium flow passed (Register -> Reload Session Persistence -> Settings Display Name Update -> Logout -> Auth Guard Redirect -> Re-login Persistence).

---

## 10. Performance Considerations

- Route-level `React.lazy()` code-splitting added in `frontend/src/app/router.tsx` keeping the landing bundle (`index-*.js`) at `446.87 kB` (`138.74 kB` gzipped) with individual lazy route chunks `0.9 kB`–`3.4 kB` gzipped.
- `requireAuth` debounces `lastActiveAt` DB writes to once every 5 minutes per session to avoid unnecessary write amplification on rapid reads.

---

## 11. Dependencies

- **Backend Added:** `argon2@^0.45.3`, `nodemailer@^11.4.1`, `@aws-sdk/client-s3@^3.1200.0`, `@aws-sdk/s3-request-presigner@^3.1200.0`.
- **Frontend Added:** `react-hook-form@^7.94.0`, `@hookform/resolvers@^7.1.2`.
- **Root Added:** `@playwright/test@^1.66.1`.
- **Security Audit:** `npm audit --audit-level=high` -> `0 vulnerabilities`.

---

## 12. Implementation Summary

Implemented complete backend & frontend Phase 1 authentication, multi-session revocation, password reset, profile settings, S3 presigned avatar flow, and automated E2E + integration test suites.

---

## 13. Deployment and Configuration

- Added optional `APP_BASE_URL`, `SMTP_*`, and `S3_*` validation in `backend/src/config/env.ts` (already documented in `.env.example`).
- Updated `.github/workflows/backend-ci.yml` (`test:unit`) and `.github/workflows/e2e-tests.yml` (Postgres service container + Playwright run).

---

## 14. Learning Summary

Documented in [docs/guides/phase-01-learning-guide.md](../../guides/phase-01-learning-guide.md) including stateful vs stateless session trade-offs, CSRF origin checks, and an independent **Change Password** exercise.

---

## 15. Phase Acceptance Criteria

- [x] User registration, login, logout, session expiration, multi-session management
- [x] Password reset with transactional session invalidation & Mailpit SMTP transport
- [x] Profile editing & S3 presigned avatar upload/confirm flow
- [x] TypeScript, ESLint, unit tests, PostgreSQL integration tests, Playwright E2E, production build, and `npm audit` all passed
- [x] GitHub PR #5 opened, all 5 CI checks green, and merged into `develop` (`fbe350b`)

---

## 16. Release Information

- **Version:** `0.2.0`
- **Branch:** `feature/authentication`
- **Pull Request:** [#5](https://github.com/prabhanjansp/workspace/pull/5) (`fbe350b`)
- **Related Issue:** `#4`
- **Release Date:** 2026-12-31
