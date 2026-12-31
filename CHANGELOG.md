# Changelog

All notable changes to **WorkSpace** are documented in this file following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-31 — Phase 1: Authentication & User Management

### Added
- PostgreSQL `password_reset_tokens` model & Prisma migration (`20261231092641_add_password_reset_tokens`).
- Backend `auth` & `users` modules: Argon2id registration/login, `HttpOnly`/`SameSite=Lax` cookie sessions backed by SHA-256 `tokenHash`, multi-session listing/revocation, transactional password reset with Mailpit SMTP transport, profile editing, and S3/MinIO presigned avatar upload flow.
- Security middleware: `createRequireAuth`, `requireOriginCheck` CSRF protection, and `authRateLimiter`.
- Frontend screens: `/login`, `/register`, `/forgot-password`, `/reset-password`, protected `/workspace`, `/settings`, `RequireAuth`/`RedirectIfAuthenticated` guards, and `React.lazy()` route code-splitting.
- Automated tests: Argon2id/Zod/CSRF unit tests, PostgreSQL Supertest integration suite (`auth.routes.test.ts`), React auth/settings component tests (`AuthFlows.test.tsx`), and Playwright Chromium E2E test (`e2e/auth.spec.ts`).
- Phase 1 documentation: `docs/specifications/phase-01-authentication/SPEC.md`, `docs/releases/phase-01-completion-report.md`, `docs/guides/phase-01-learning-guide.md`, and expanded OpenAPI specs.

## [0.1.0] - 2026-12-31 — Phase 0: Project Foundation

### Added
- Complete Product Requirements, System Architecture, 10 Mermaid Diagrams, Security Guidelines, Testing Strategy, Deployment Guide, and 14-Phase Learning Roadmap (`docs/`).
- Complete 17-table PostgreSQL 16 DDL (`docs/database/schema.sql`), SQL reference exercises (`docs/database/sql-examples.sql`), and Prisma schema (`backend/prisma/schema.prisma`).
- 6 Architecture Decision Records (`docs/decisions/ADR-001` to `ADR-006`) and OpenAPI 3.1 contract (`docs/api/openapi.yaml`).
- Complete Product Design System (`docs/design/`) covering tokens, typography, spacing, components, accessibility, 18 application screens, and Landing Page Animated Map Route spec.
- GitHub Issue/PR templates and CI workflows (`frontend-ci`, `backend-ci`, `integration-tests`, `e2e-tests`, `security-checks`).
- Backend foundation (`backend/`) with strict TypeScript, Zod environment config, centralized error handling, security middleware (`helmet`, `cors`, rate limit), and `GET /api/v1/health`.
- Frontend foundation (`frontend/`) with React 19, Vite, Tailwind CSS, semantic light/dark design tokens, Zustand theme store, TanStack Query client, reusable UI primitives, and the responsive Landing Page with the custom SVG Animated Map Route Visualization.
- Local infrastructure definition (`docker-compose.yml`) for PostgreSQL 16 (`pgvector`), MinIO (S3), and Mailpit.
