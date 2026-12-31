# Phase 11 Learning Guide — Comprehensive Testing Strategy & Coverage Governance

This guide covers testing architecture, risk-driven coverage, isolation, and anti-patterns following WorkSpace's 12-step methodology.

---

## Module A: The Testing Pyramid in Practice

### Steps 1–3: Unit vs. Integration vs. E2E Tests
Every test layer answers a different question and runs at a different cost:
1. **Unit Tests (`backend/tests/unit/`, `frontend/src/__tests__/`):**
   - *Question:* Does this pure function, validator, error formatter, tree helper, or UI component handle normal and adversarial inputs correctly in `< 10 ms`?
   - *Examples:* [securityHardening.test.ts](../../backend/tests/unit/securityHardening.test.ts), [errorAndInfra.test.ts](../../backend/tests/unit/errorAndInfra.test.ts), [Phase11CoverageFlows.test.tsx](../../frontend/src/__tests__/Phase11CoverageFlows.test.tsx).
2. **Integration Tests (`backend/tests/integration/` with Supertest + PostgreSQL 16 + Live Socket.IO):**
   - *Question:* Do Express routes, Zod validation, `requireAuth`, `assertPageRole`, Prisma transactions, PostgreSQL constraints, and WebSocket rooms work together against real SQL and sockets?
   - *Examples:* [edgeCases.routes.test.ts](../../backend/tests/integration/edgeCases.routes.test.ts) verifies sole-`OWNER` protection, page cycle rejection, partial Trash restores, and live Socket.IO promotion/failover against real Postgres.
3. **End-to-End Tests (`e2e/*.spec.ts` with Playwright Chromium):**
   - *Question:* Can real users complete full journeys across compiled Vite UI + Node backend + PostgreSQL + WebSockets?
   - *Examples:* [realtime.spec.ts](../../e2e/realtime.spec.ts) (2 collaborative browsers) and [permissions.spec.ts](../../e2e/permissions.spec.ts) (`VIEWER` restrictions & `RESTRICTED` denial in real UI).

---

## Module B: Meaningful Coverage vs. Chasing Percentages

### Step 5–9: Reading V8 Coverage Reports & Common Mistakes
- Using `@vitest/coverage-v8` (`npm run test:coverage`), Vitest instruments V8 bytecode execution across statements, branches, functions, and lines.
- **Golden Rule:** Never write fake tests that merely execute getters (`*.types.ts` has 0 runtime code) or skip assertions to pump coverage percentages! Instead, sort modules by lowest coverage **weighted by failure impact**:
  - In WorkSpace, our baseline audit immediately caught `errorHandler.ts` (`26.08%`), `health.service.ts` (`38.46%`), `s3.ts` (`12.9%`), `mailer.ts` (`25%`), plus frontend `ErrorBoundary`, `ForgotPasswordPage`/`ResetPasswordPage`, `RouteGuards`, `AcceptInvitePage`, and `TrashPage` (`0%`).
  - Adding real behavioral tests for Prisma `P2002`/`P2025` error mapping, sole-`OWNER` transfer constraints, Trash restore promotion, and UI error boundaries raised critical business logic coverage while exposing and verifying concrete failure modes!

### Common Beginner Testing Mistakes
1. **Mocking your own database inside API integration tests:** Hides SQL syntax bugs, `ON DELETE CASCADE` mistakes, unique constraint errors (`P2002`), and `tsvector`/GIN query failures!
2. **Testing private helpers directly instead of behavior:** Couples tests tightly to implementation details so simple refactors break 30 tests needlessly.
3. **Environment-dependent tests:** Leaving local `.env` `S3_ENDPOINT` assumed `undefined` passes in CI while failing locally; always save/override/restore `env` deterministically inside unit tests.

---

## Step 10: Independent Hands-On Exercises

1. **Exercise 11.1 — Mutation-Safe Coverage Hunt:** Run `npm run test:coverage --workspace=backend`, open `backend/coverage/index.html` in your browser, inspect remaining uncovered error branches in `databases.service.ts`, and write a unit/integration case verifying what happens if a user tries to delete a database's sole `isPrimary` property.
2. **Exercise 11.2 — Frontend API Error Recovery Test:** Add a test inside `Phase11CoverageFlows.test.tsx` simulating a `500` server error when clicking `Restore` in `TrashPage` and verifying the `role="alert"` banner renders without navigating away.
3. **Exercise 11.3 — Cross-Tab Auth Expiry E2E:** Extend an E2E spec where User A revokes *"Other Sessions"* from Settings (`/settings`), forcing User B's second context to redirect cleanly back to `/login`.

## Step 11: Conceptual Review Questions

1. Why do integration tests catch bugs that unit tests with mocked Prisma clients cannot?
2. Why did `RouteGuards.tsx`, `TrashPage.tsx`, and `ErrorBoundary.tsx` show `0%` frontend coverage before Phase 11 even though the app already worked in Playwright?
3. When should you mock an external dependency (`nodemailer`, `@aws-sdk/client-s3`) vs run the real service (`PostgreSQL`) in automated CI tests?

## Step 12: Interview Preparation (Q&A)

**Q1: How do you decide what belongs in a Unit Test vs. an Integration Test vs. an E2E Test?**  
**A:** Test combinatorial edge cases and pure transformations (parsers, diff engines, RBAC matrices, schemas) in fast millisecond unit tests; test HTTP routing, validation, SQL constraints, transactions, and multi-user permissions in integration tests against a real ephemeral database; keep slow browser E2E tests focused on critical cross-layer user workflows (auth cookies, editor UX, WebSocket streaming, RBAC visibility).

**Q2: What is flaky test syndrome in Playwright, and how do you eliminate it?**  
**A:** Flakiness comes from shared mutable state, fixed `sleep(500)` delays, and missing server readiness checks. Eliminate it via unique per-test users/timestamps, isolated PostgreSQL test DBs, deterministic state transitions, auto-retrying web-first assertions (`await expect(locator).toBeVisible()`), and explicit `webServer` health checks.
