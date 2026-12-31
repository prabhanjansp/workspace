# WorkSpace — Product Requirements Document (PRD)

**Version:** 1.0.0  
**Status:** Active Blueprint  
**Last Updated:** 2026-12-31

---

## 1. Executive Summary

**WorkSpace** is a production-ready, multi-tenant SaaS productivity and knowledge management platform inspired by Notion. It enables individuals and teams to organize nested documents, edit structured content with a block-based rich text editor, manage projects with relational tables and Kanban boards, upload attachments, search across knowledge bases, and collaborate in real time.

This project serves two equal objectives:
1. **Mastery Through Engineering:** Teaching full-stack software engineering from foundational HTTP/SQL concepts to production observability, security, testing, and AI retrieval.
2. **Production Architecture:** Delivering a clean, secure, testable, well-documented SaaS codebase without taking educational shortcuts that compromise reliability.

---

## 2. Target Users & Personas

| Persona | Needs | Key Workflows |
| :--- | :--- | :--- |
| **Individual Knowledge Worker** | Fast personal notes, nested pages, offline-resilient autosave, dark/light mode, command palette | Daily notes, personal task databases, quick search |
| **Product / Engineering Team** | Shared workspaces, role-based access control, collaborative specs, Kanban sprint boards, comments | Writing PRDs, linking pages, managing tasks, reviewing version history |
| **Workspace Administrator / Owner** | Member invitations, role management, audit visibility, safe deletion/archiving, storage governance | Onboarding teammates, revoking access, managing workspace settings |

---

## 3. Functional Requirements (By Module)

### Module 1: Authentication & User Management
- **FR-1.1:** Users can register with email, display name, and strong password (hashed with Argon2id; minimum 8 chars, breach/complexity checks).
- **FR-1.2:** Users can log in and receive an `HttpOnly`, `Secure`, `SameSite=Lax` session cookie backed by a database session record.
- **FR-1.3:** Users can log out of the current session or revoke any/all active sessions (multi-session management).
- **FR-1.4:** Users can view and edit their profile (name, bio/preferences, avatar image stored in S3-compatible object storage).
- **FR-1.5:** Users can request a time-limited, single-use password reset token and reset their password, which invalidates existing sessions.
- **FR-1.6:** Sessions expire automatically (`expires_at`) and support sliding renewal within configured bounds.

### Module 2: Workspace Management
- **FR-2.1:** Authenticated users can create personal or team workspaces (automatically assigned `OWNER`).
- **FR-2.2:** Users can switch active workspaces via the workspace switcher and update workspace name, slug, icon, and settings.
- **FR-2.3:** Owners can delete a workspace (with explicit confirmation and cascading cleanup).
- **FR-2.4:** Owners and Admins can invite members by email, assign roles (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`), change roles, and remove members (enforcing at least one `OWNER`).
- **FR-2.5:** Every workspace endpoint independently enforces workspace membership and role authorization on the backend.

### Module 3: Page Management & Hierarchy
- **FR-3.1:** Editors+ can create, rename, update icon/cover image, reorder, and move pages within a workspace.
- **FR-3.2:** Pages support arbitrary nesting via a self-referencing `parent_id` foreign key and ordered siblings via fractional or integer `sort_order`.
- **FR-3.3:** Deleting a page moves it to archive (`is_archived = true`, `archived_at` set); archived pages can be restored or permanently deleted.
- **FR-3.4:** Users can star pages as favorites, view recently visited/modified pages, and navigate via breadcrumbs.

### Module 4: Block-Based Editor (Tiptap)
- **FR-4.1:** Supported block types (16): Paragraph, Heading 1, Heading 2, Heading 3, Bullet list, Numbered list, Checklist, Code block, Quote, Callout, Divider, Image, Link, Table, Toggle block, Bookmark.
- **FR-4.2:** Slash command menu (`/`), keyboard shortcuts (Markdown triggers & Cmd/Ctrl hotkeys), inline formatting (bold, italic, underline, strikethrough, text color, background color, links).
- **FR-4.3:** Drag-and-drop block reordering, block selection, copy/paste, undo/redo, and inline image upload via presigned object storage URLs.
- **FR-4.4:** Editor state is persisted both as structured Tiptap JSON (`blocks` / document payload) and searchable plain text.

### Module 5: Autosave & Document Persistence
- **FR-5.1:** Content edits trigger debounced autosave (default 800 ms idle, max-wait 3000 ms) with visible save status (`Saved`, `Saving...`, `Unsaved`, `Error — Retrying`).
- **FR-5.2:** Failed saves retry with exponential backoff; unsaved edits trigger `beforeunload` / router navigation guards.
- **FR-5.3:** Optimistic concurrency control (`version` integer on `pages`): stale `PATCH` requests carrying an outdated `version` are rejected with `409 CONFLICT` so older tabs cannot silently overwrite newer edits.

### Module 6: Databases, Table & Kanban Views
- **FR-6.1:** Users can create structured databases (standalone or linked to a page), define typed properties, and add/edit/delete rows.
- **FR-6.2:** Supported property types (9): Text, Number, Select, Multi-select, Date, Checkbox, URL, Person, Status.
- **FR-6.3:** Views: Table view and Kanban board view (grouped by Select or Status property), with multi-column sorting and property filtering.

### Module 7: Search
- **FR-7.1:** Full-text search across page titles, page content, and database records scoped strictly to workspaces the user has permission to access.
- **FR-7.2:** Uses PostgreSQL `tsvector` + GIN indexes and `ts_rank` relevance scoring, plus search suggestions and recent searches.

### Module 8: Collaboration & Sharing
- **FR-8.1:** Workspace invitations, per-page sharing/visibility overrides (`WORKSPACE`, `RESTRICTED`, `PUBLIC_READ`), and page-level permission enforcement.
- **FR-8.2:** Threaded page comments (`comments` table) and workspace/page activity feed (`activity_logs`).
- **FR-8.3:** Real-time notifications (`notifications` table + Socket.IO push), live presence indicators (who is viewing a page), and real-time collaborative editing via Yjs + Tiptap + Socket.IO rooms.

### Module 9: Attachments & File Management
- **FR-9.1:** Upload images and documents directly to S3-compatible object storage using backend-authorized presigned URLs after MIME type and size validation.
- **FR-9.2:** Store file metadata (`attachments` table) in PostgreSQL with uploader, workspace, and page ownership; enforce permission checks before issuing download/preview URLs.

### Module 10: Productivity Features
- **FR-10.1:** Favorites, recent pages, notification center, global Command Palette (`Cmd/Ctrl + K`), keyboard shortcuts, user settings, and persistent Light/Dark themes.

### Module 11: Version History
- **FR-11.1:** Periodic and manual document snapshots stored in `page_versions` with author and timestamp.
- **FR-11.2:** Users can browse versions, inspect diffs/comparisons, and restore a previous snapshot (creating a new incremented version rather than erasing history).

### Module 12: Public Landing Page & Product Design System
- **FR-12.1:** A responsive, accessible, SEO-friendly landing page introducing WorkSpace with Hero, **Animated Map Route Visualization**, Feature Showcase, Interactive Product Preview, How It Works, Why WorkSpace, Final CTA, and Footer.

### Module 13: AI Features (Post-Core Stabilization)
- **FR-13.1:** Document summarization, AI writing assistant, natural-language RAG search (`pgvector`), meeting-note summarization, automatic task extraction, and AI page organization—all strictly enforcing workspace/page ACL filtering before retrieval.

---

## 4. Non-Functional Requirements

| Category | Requirement | Target / Standard |
| :--- | :--- | :--- |
| **Security** | Password storage, session security, RBAC, XSS/CSRF/SQLi defense | Argon2id hashing, `HttpOnly`/`SameSite=Lax` cookies, CSRF origin/token checks, Zod validation, Prisma parameterized queries, backend RBAC on every request |
| **Performance** | API latency & UI responsiveness | P95 read API < 150 ms; autosave debounce 800 ms; page tree query < 50 ms for 1,000 pages; frontend code-splitting |
| **Reliability** | Zero silent data loss | Optimistic concurrency (`version`), DB transactions for multi-step mutations, automated PostgreSQL backups |
| **Scalability** | Growth path without premature complexity | Modular monolith with stateless API instances (once sessions/Socket.IO adapter use Redis when horizontally scaled), connection pooling |
| **Accessibility** | Inclusive UI | WCAG 2.1 AA contrast, full keyboard navigation, `prefers-reduced-motion` support, Radix UI primitives |
| **Maintainability** | Clean codebase & docs | Strict TypeScript (no unnecessary `any`), ESLint/Prettier, 85–90% unit/integration coverage on critical business logic, phase `SPEC.md` governance |

---

## 5. Feature Prioritization (MoSCoW & Phase Mapping)

| Priority | Capability | Phase |
| :--- | :--- | :--- |
| **Must Have (P0)** | Project setup, CI/CD, design system, DB schema, landing page foundation | Phase 0 |
| **Must Have (P0)** | Cookie session auth, registration, login, password reset, profile | Phase 1 |
| **Must Have (P0)** | Workspaces, members, RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) | Phase 2 |
| **Must Have (P0)** | Nested pages, tree navigation, breadcrumbs, archive/restore | Phase 3 |
| **Must Have (P0)** | Tiptap block editor (16 block types), slash commands, formatting | Phase 4 |
| **Must Have (P0)** | Debounced autosave, optimistic concurrency (`version`), attachments | Phase 5 |
| **Should Have (P1)** | Relational databases, 9 property types, Table & Kanban views, sorting/filtering | Phase 6 |
| **Should Have (P1)** | PostgreSQL full-text search (`tsvector`/GIN) & command palette | Phase 7 |
| **Should Have (P1)** | Sharing, comments, notifications, activity feed, version history | Phase 8 |
| **Could Have (P2)** | Socket.IO presence & Yjs CRDT real-time collaborative editing | Phase 9 |
| **Must Have (P0 for Prod)** | Hardening, EXPLAIN ANALYZE optimization, full test suite, Docker & deployment | Phases 10–12 |
| **Future / Differentiation (P3)** | `pgvector` RAG search, summarization, task extraction | Phase 13 |
