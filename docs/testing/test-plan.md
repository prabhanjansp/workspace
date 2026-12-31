# WorkSpace Test Plan

See [10-testing-strategy.md](../10-testing-strategy.md) for full details.

## Phase 0 Test Scope
- Backend Unit Tests: Env validation, `AppError` hierarchy, standardized response envelope, health service states (`connected`, `degraded`, `not_configured`).
- Backend Integration Tests: Supertest HTTP tests against `createApp()` covering `/api/v1/health`, 404 JSON fallback, security headers, and request ID propagation.
- Frontend Component Tests: Vitest + React Testing Library verifying ThemeToggle store & DOM attributes, Landing Page sections, and `AnimatedMapRoute` accessibility & reduced-motion state.
