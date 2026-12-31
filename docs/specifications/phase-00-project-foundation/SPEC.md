# Phase 0 Specification — Project Foundation & Architecture Blueprint

**Phase Number:** 0  
**Phase Name:** Environment Setup & Project Foundation  
**Version:** `0.1.0`  
**Status:** Completed (`PR #2` & `PR #3` Merged into `develop`)

---

## 1. Phase Overview

- **Objective:** Establish WorkSpace's complete architectural blueprint, 17-table database design, product design system, GitHub CI/PR governance, modular Express/TypeScript backend foundation, and responsive React/Vite frontend featuring the public Landing Page with Animated Map Route Visualization.
- **Scope:** Repository workspace setup, core architecture/PRD/ADR/design documentation, PostgreSQL DDL + Prisma schema validation, `GET /api/v1/health` readiness endpoint, centralized error/middleware stack, UI design tokens/primitives, Landing Page (`/`) and Foundation Diagnostic (`/foundation`) views, and Phase 0 automated tests.
- **Expected Outcome:** A strictly typed, linted, tested, and build-verified monorepo foundation ready for Phase 1 (`Authentication & User Management`).
- **Dependencies:** None (initial phase).

---

## 2. Functional Requirements

### FR-0.1: System Health & Database Readiness Check
- **User Story:** As a developer or deployment orchestrator, I want `GET /api/v1/health` to verify Express liveness and PostgreSQL readiness so failures are caught immediately.
- **Expected Behavior:** Returns `200 OK` when PostgreSQL responds to `SELECT 1` or when `DATABASE_URL` is intentionally unconfigured during initial setup (`status: "ok"`, `database.status: "connected" | "not_configured"`); returns `503 Service Unavailable` when `DATABASE_URL` is configured but PostgreSQL fails (`status: "degraded"`, `database.status: "disconnected"`).
- **Input:** Optional `X-Request-Id` header matching `/^[a-zA-Z0-9_-]{8,64}$/`.
- **Output:** Standardized API response envelope `{ success: true, data: { status, service, environment, timestamp, uptimeSeconds, database }, message, meta: { requestId } }`.
- **Error Scenarios:** Unknown routes return `404` via `notFoundHandler` + `errorHandler` using `{ success: false, error: { code: "NOT_FOUND", message }, meta }`.
- **Acceptance Criteria:** Verified via unit tests (`HealthService`) and Supertest integration tests (`health.routes.test.ts`).

### FR-0.2: Public Landing Page & Animated Map Route Visualization
- **User Story:** As a visitor, I want a clear, calm, accessible overview of WorkSpace and an interactive map-route storytelling section explaining how workspaces, pages, databases, and collaboration connect.
- **Expected Behavior:** Renders 8 structured sections (`LandingHeader`, `HeroSection`, `AnimatedMapRoute`, `FeatureShowcase`, `InteractivePreview`, `HowItWorksSection`, Final CTA, and `LandingFooter`), supports Light/Dark theme switching persisted in `localStorage`, and respects `prefers-reduced-motion: reduce`.
- **Acceptance Criteria:** Verified via Vitest + React Testing Library (`AnimatedMapRoute.test.tsx`, `LandingPage.test.tsx`) and Vite production build.

---

## 3. Technical Architecture

- **Architectural Pattern:** Modular Monolith (`backend/`) + Feature-Based SPA (`frontend/`).
- **Request Lifecycle (Backend):** `requestIdMiddleware` -> `helmet()` -> `cors()` -> `express.json({ limit: '1mb' })` -> `cookieParser()` -> `apiRateLimiter` -> `/api/v1/health` (`HealthController` -> `HealthService` -> `Prisma`) -> `notFoundHandler` -> `errorHandler`.
- **Architecture Diagrams:** See [docs/02-system-architecture.md](../../02-system-architecture.md) and [docs/diagrams/](../../diagrams/01-system-architecture.mmd).

---

## 4. Database Specification

- **Schema Authored:** Complete 17-table relational + `JSONB` design in [docs/database/schema.sql](../../database/schema.sql) and [backend/prisma/schema.prisma](../../../backend/prisma/schema.prisma).
- **Tables Defined:** `users`, `sessions`, `workspaces`, `workspace_members`, `invitations`, `pages`, `blocks`, `comments`, `favorites`, `attachments`, `databases`, `database_properties`, `database_rows`, `database_cells`, `page_versions`, `activity_logs`, `notifications`.
- **Validation:** `npx prisma validate` and `npx prisma generate` succeeded against Prisma `v6.12.0`.
- **Migrations:** Initial Prisma migration `20261231085435_workspace` created and applied cleanly to local Docker PostgreSQL 16 (`pgvector/pgvector:pg16`).

---

## 5. API Specification

| Method | Endpoint | Auth | Status Codes | Reference |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | `200`, `503` | [docs/api/openapi.yaml](../../api/openapi.yaml) |

Example `200 OK` Response:
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "workspace-api",
    "environment": "development",
    "timestamp": "2026-12-31T08:00:00.000Z",
    "uptimeSeconds": 12.4,
    "database": {
      "status": "connected",
      "latencyMs": 1.8
    }
  },
  "message": "WorkSpace API is healthy",
  "meta": {
    "requestId": "test-req-12345"
  }
}
```

---

## 6. Frontend Specification

- **Routes:** `/` (`LandingPage`) and `/foundation` (`FoundationStatusPage`).
- **Design System:** Semantic CSS variables in `frontend/src/styles/tokens.css` mapped into Tailwind classes in `frontend/tailwind.config.ts`.
- **Reusable Primitives:** `Button`, `Badge`, `Card`, `ThemeToggle`, `Logo`, `ErrorBoundary`, `SystemStatusPill`.
- **State Management:** Zustand (`useThemeStore`) for theme state; TanStack Query (`useHealthQuery`) for `/api/v1/health` server polling.
- **Accessibility & Responsiveness:** Keyboard focus rings (`:focus-visible`), semantic landmarks, accessible `<ul><li><button>` milestone controls, and `prefers-reduced-motion: reduce` support.

---

## 7. Backend Specification

- **Config:** `src/config/env.ts` (Zod fail-fast validation), `src/config/logger.ts` (Pino redacting secrets/cookies), `src/config/prisma.ts`.
- **Middleware:** `requestIdMiddleware`, `validateRequest`, `apiRateLimiter`, `notFoundHandler`, `errorHandler`.
- **Shared:** `AppError` subclass hierarchy + `sendSuccess`, `sendCreated`, `asyncHandler`.
- **Module:** `src/modules/health/` (`health.types.ts`, `health.service.ts`, `health.controller.ts`, `health.routes.ts`).

---

## 8. Security Considerations

- Disabled `X-Powered-By`, applied `helmet()` headers, restricted `cors()` to explicit `env.CORS_ORIGIN` with `credentials: true`.
- Bounded JSON body size to `1mb`.
- Configured rate limiting (`300 req / 15 min` baseline) returning safe JSON envelopes.
- Redacted `authorization`, `cookie`, `password`, and `token` fields from Pino logs.
- Strictly ignored `.env` files in `.gitignore` and enforced CI checks against tracked `.env` files.

---

## 9. Testing Specification

- **Backend Unit Tests (Vitest):** `env.test.ts` (3 tests), `appError.test.ts` (1 test), `health.service.test.ts` (3 tests) -> **7/7 passed**.
- **Backend Integration Tests (Vitest + Supertest):** `health.routes.test.ts` (3 tests covering 200 healthy, 503 degraded, 404 envelope, headers, and request IDs) -> **3/3 passed**.
- **Frontend Component Tests (Vitest + Testing Library):** `AnimatedMapRoute.test.tsx` (2 tests), `LandingPage.test.tsx` (1 test) -> **3/3 passed**.
- **E2E Tests:** Scheduled starting Phase 1 once authentication browser workflows exist.

---

## 10. Performance Considerations

- Frontend production bundle builds cleanly (`index-*.js` 440.94 kB / 136.61 kB gzipped; CSS 17.85 kB / 4.40 kB gzipped).
- `AnimatedMapRoute` uses lightweight inline SVG + CSS stroke transitions rather than loading heavy WebGL/map libraries.

---

## 11. Dependencies

- **Backend:** `express`, `cors`, `helmet`, `cookie-parser`, `express-rate-limit`, `zod`, `pino`, `dotenv`, `@prisma/client`, `prisma`, `typescript`, `tsx`, `vitest`, `supertest`, `eslint`.
- **Frontend:** `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `zustand`, `zod`, `@radix-ui/react-slot`, `lucide-react`, `clsx`, `tailwind-merge`, `tailwindcss`, `vite`, `vitest`, `@testing-library/react`.

---

## 12. Implementation Summary

Created complete workspace monorepo (`/Users/prabhanjansp/.gemini/antigravity/scratch/workspace`), all 12 core engineering docs, 10 design system docs, 11 Mermaid diagrams, 6 ADRs, SQL DDL + examples, OpenAPI spec, GitHub templates/workflows, Docker Compose stack, backend foundation, and frontend landing page + diagnostics page.

---

## 13. Deployment and Configuration

- Environment template provided in `.env.example`.
- Docker Compose (`docker-compose.yml`) defines `pgvector/pgvector:pg16` (dev + test), `minio`, and `mailpit`.
- Multi-stage `backend/Dockerfile` and `frontend/Dockerfile` included.

---

## 14. Learning Summary

Documented in [docs/guides/phase-00-learning-guide.md](../../guides/phase-00-learning-guide.md) covering Node.js event loop, Express middleware layering, `createApp()` vs `server.ts` separation, Zod fail-fast config validation, and hands-on middleware exercises.

---

## 15. Phase Acceptance Criteria

- [x] Architecture, PRD, Security, Testing, Deployment, and Roadmap docs created
- [x] 17-table PostgreSQL DDL & Prisma schema validated (`prisma validate` + `prisma generate`)
- [x] Design system docs (`docs/design/`) and CSS tokens implemented
- [x] GitHub templates and 5 CI workflows configured
- [x] Backend foundation (`GET /api/v1/health`) implemented and passing unit + Supertest tests
- [x] Frontend landing page with Animated Map Route implemented and passing Vitest tests
- [x] `typecheck`, `lint`, `test`, and `build` pass cleanly across both workspaces
- [x] Live Docker PostgreSQL migration (`20261231085435_workspace`) executed via `npm run prisma:migrate`
- [x] GitHub remote pushes, PR #2 (`c5b5070`), PR #3 (`f8ac240`), and all CI checks passed & merged into `develop`

---

## 16. Release Information

- **Version:** `0.1.0`
- **Branches:** `main`, `develop`, `feature/project-foundation`, `bugfix/docker-minio-image`
- **Pull Requests:** PR `#2` (merged `c5b5070`), PR `#3` (merged `f8ac240`)
- **Release Date:** 2026-12-31
