# WorkSpace — Testing Strategy

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Testing Pyramid & Tooling

| Layer | Tooling | Scope | Target Speed |
| :--- | :--- | :--- | :--- |
| **Unit Tests** | Vitest + Testing Library | Zod validators, RBAC helpers, `AppError`, tree builders, React UI primitives, autosave hooks | < 5 seconds |
| **Integration Tests** | Vitest + Supertest + Test PostgreSQL | Full Express routes -> Middleware -> Services -> Prisma -> PostgreSQL transactions & constraints | < 30 seconds |
| **End-to-End (E2E) Tests** | Playwright | Real browser flows: register, login, workspace creation, nested pages, Tiptap autosave + refresh, search, sharing | 1–3 minutes |

**Coverage Goal:** 85–90% line/branch coverage across critical business logic (`services/`, `middleware/`, permissions, concurrency checks, validators). We prioritize meaningful behavioral invariants and security edge cases over artificially inflating coverage numbers.

---

## 2. Database Isolation for Integration Tests

- Integration tests target a dedicated `DATABASE_URL_TEST` database (never the developer's manual dev DB).
- Before each test suite/case, tables are truncated in dependency order or wrapped cleanly so tests are deterministic and order-independent.
- Critical database invariants tested explicitly:
  - `pages` optimistic concurrency `version` conflict (`409 CONFLICT`)
  - Cross-workspace IDOR denial (`403 FORBIDDEN`)
  - Cascading deletes & non-null foreign key protections

---

## 3. Mandatory Regression Gate

Before closing any phase or merging a PR into `develop`:
1. `npm run typecheck` passes (backend & frontend)
2. `npm run lint` passes with zero errors
3. `npm run test` (or `npm run test:coverage` using `@vitest/coverage-v8`) passes with zero skipped assertions
4. `npm run build` succeeds for production bundles
5. E2E Playwright smoke/phase flows pass (`10/10` specs in Chromium)

---

## 4. Phase 11 Measured Coverage & Verification Summary

- **Commands:** `npm run test:coverage` (root) · `npm run test:coverage --workspace=backend` · `npm run test:coverage --workspace=frontend`
- **Backend Coverage (`28` files / `76` tests):** `85.57%` Lines · `87.72%` Functions · `83.31%` Statements across `src/` (`88–100%` across `app.ts`, `middleware/`, `shared/`, `blocks`, `pages`, `attachments`, `search`, `users`, `auth`).
- **Frontend Coverage (`13` files / `30` tests):** `63.83%` Lines (`100%` across UI primitives, `PageTree`, `PresenceAvatars`, `LandingPage`, `AuthLayout`, `api-client`, plus `ErrorBoundary`, `RouteGuards`, `ForgotPasswordPage`, `ResetPasswordPage`, `AcceptInvitePage`, and `TrashPage`).
- **Playwright Chromium E2E (`10/10` specs):** Auth, Workspaces, Nested Pages, Tiptap Editor, Autosave & Navigation Guard, Databases Table/Kanban, Search & `Cmd+K`, Sharing/Comments/History, 2-Browser Real-Time Yjs Collaboration, and UI RBAC / `RESTRICTED` Page Enforcement (`permissions.spec.ts`).
