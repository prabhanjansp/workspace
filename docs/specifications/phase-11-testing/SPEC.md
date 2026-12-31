# Phase 11 Specification: Comprehensive Testing Suite

**Version:** `0.12.0`  
**Status:** Implementation & Verification Complete (Pending PR Review & Merge)  
**GitHub Issue:** [#24](https://github.com/prabhanjansp/workspace/issues/24)  
**Feature Branch:** `feature/comprehensive-testing`

---

## 1. Phase Overview

- **Objective:** Establish systematic V8 code coverage reporting (`@vitest/coverage-v8`), close critical business-logic and error-path gaps across backend unit and PostgreSQL integration tests to achieve our 85–90% critical business-logic target, add coverage across untested frontend security guards/recovery/trash components, and verify RBAC restrictions end-to-end in Playwright Chromium.
- **Dependencies:** Completed Phases 0–10 (`v0.11.0`).

---

## 2. Functional & Quality Requirements

1. **Coverage Tooling (`QR-11.1`):**
   - Install `@vitest/coverage-v8@5.1.2`, configure `frontend/vitest.config.ts` coverage alongside `backend/vitest.config.ts`, and expose `test:coverage` scripts across root, `backend`, and `frontend`.
2. **Backend Infrastructure, Error Mapping & Transaction Edge Cases (`QR-11.2`):**
   - Cover `errorHandler.ts` (`AppError` details, `ZodError`, Prisma `P2002` `409` / `P2025` `404`, non-Error/unknown `500`), `HealthService` degraded checks, `SmtpMailer`/`LoggingMailer`, `S3StorageService` configured/unconfigured + bucket auto-create fallback, and `pages.schema.ts` preset/URL guards ([errorAndInfra.test.ts](../../../backend/tests/unit/errorAndInfra.test.ts)).
   - Cover PostgreSQL transactional invariants in [edgeCases.routes.test.ts](../../../backend/tests/integration/edgeCases.routes.test.ts): sole-`OWNER` self-delete/demotion blocks, `OWNER` transfer before demotion, email-mismatched invite denial (`403`), page cycle rejection (`400`), direct `POST/PATCH/DELETE /blocks` ordering, active-page delete rejection -> archive -> subpage root-promotion on restore -> permanent delete, plus live Socket.IO `VIEWER -> EDITOR` role promotion (`page:role-updated`) and mid-seed disconnect failover (`yjs:seed-request`).
3. **Frontend Component, Route Guard & Store Coverage (`QR-11.3`):**
   - Test `ErrorBoundary`, `RequireAuth`/`RedirectIfAuthenticated`, `ForgotPasswordPage`, `ResetPasswordPage`, `AcceptInvitePage`, `TrashPage`, `useThemeStore`, and `useWorkspaceUiStore` ([Phase11CoverageFlows.test.tsx](../../../frontend/src/__tests__/Phase11CoverageFlows.test.tsx)).
4. **Playwright E2E Permission Enforcement (`QR-11.4`):**
   - Verify browser-level enforcement in [permissions.spec.ts](../../../e2e/permissions.spec.ts): `VIEWER` sees neither `"New page"` nor `RESTRICTED` titles, receives access-denied fallback on direct URL visit, sees read-only workspace pages without `"Archive"` or editor toolbar controls, and unlocks read access cleanly once Owner grants explicit page permission.

---

## 3. Architecture & Testing Matrix

```mermaid
flowchart TB
    Unit["Unit Tests (Vitest)\nBackend: 16 files / 47 tests\nFrontend: 13 files / 30 tests"] --> Gate["Mandatory Quality Gate"]
    Integ["Integration Tests (Supertest + PostgreSQL 16 + Socket.IO)\n12 suites inside 28 backend files / 76 total backend tests"] --> Gate
    E2E["Playwright Chromium E2E\n10 specs covering Auth, Pages, Editor, DBs, Search, Realtime & RBAC"] --> Gate
    Cov["@vitest/coverage-v8\nBackend: 85.57% Lines / 87.72% Funcs\nFrontend: 63.83% Lines"] --> Gate
```

---

## 4–8. Verification Benchmarks (Measured Baseline -> Final)

| Metric | Phase 11 Baseline | Phase 11 Final |
| :--- | :--- | :--- |
| **Backend Overall Line Coverage (`src/`)** | `83.63%` | **`85.57%`** (`87.72%` Funcs) |
| **Backend `errorHandler.ts` Line Coverage** | `27.27%` | **`100.00%`** |
| **Backend `s3.ts` / `mailer.ts` Coverage** | `12.90%` / `25.00%` | **`93.54%` / `87.50%`** |
| **Backend `middleware/` Overall Lines** | `83.00%` | **`88.33%`** |
| **Frontend Overall Line Coverage (`src/`)** | `60.28%` | **`63.83%`** |
| **Frontend Untested Critical Flow Files** | `0%` (`ErrorBoundary`, `TrashPage`, `AcceptInvite`, `ResetPassword`) | Covered & verified (`30/30` tests pass) |
| **Playwright E2E Chromium Specs** | `9/9` | **`10/10` (`26.7s`)** |
| **`npm audit --audit-level=high`** | `0` vulnerabilities | **`0` vulnerabilities** |

---

## 9. Dependencies & Config Changes

- Added `@vitest/coverage-v8@5.1.2` (`backend` & `frontend` `devDependencies`).
- Updated [package.json](../../../package.json), [backend/package.json](../../../backend/package.json), [frontend/package.json](../../../frontend/package.json), and [frontend/vitest.config.ts](../../../frontend/vitest.config.ts).

---

## 10–16. Acceptance Criteria & Release Info

- [x] `test:coverage` enabled & green across root, `backend`, and `frontend`
- [x] Backend critical business logic coverage inside 85–90% target band (`85.57%` Lines / `87.72%` Funcs; `88–100%` on core modules & middleware)
- [x] Negative RBAC & permission-restriction Playwright E2E spec passes alongside full 10-spec E2E suite
- [x] TypeScript, ESLint, `vite build`, and `npm audit` pass cleanly (`0` errors)
- **Related Issue:** [#24](https://github.com/prabhanjansp/workspace/issues/24) · **Branch:** `feature/comprehensive-testing` · **PR:** Pending opening & CI review
