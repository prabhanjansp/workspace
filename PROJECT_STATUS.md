# WorkSpace — Live Project Status

**Last Updated:** 2026-12-31  
**Current Version:** `0.5.0`  
**Current Phase:** Phase 5 — Autosave Hardening & S3 Attachments (In Progress)  
**Next Milestone:** Phase 5 PR (`feature/autosave-attachments`, Issue `#12`)

---

## Phase Progress

| Phase | Name | Status | Spec Document |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Environment Setup & Project Foundation | **Completed** (`PR #2`, `PR #3`) | [phase-00 SPEC.md](docs/specifications/phase-00-project-foundation/SPEC.md) |
| **Phase 1** | Authentication & User Management | **Completed** (`PR #5`) | [phase-01 SPEC.md](docs/specifications/phase-01-authentication/SPEC.md) |
| **Phase 2** | Workspace Management & RBAC | **Completed** (`PR #7`) | [phase-02 SPEC.md](docs/specifications/phase-02-workspace-management/SPEC.md) |
| **Phase 3** | Page Management & Nested Navigation | **Completed** (`PR #9`) | [phase-03 SPEC.md](docs/specifications/phase-03-page-management/SPEC.md) |
| **Phase 4** | Block-Based Editor (Tiptap) | **Completed** (`PR #11`) | [phase-04 SPEC.md](docs/specifications/phase-04-block-editor/SPEC.md) |
| **Phase 5** | Autosave, Concurrency & Attachments | **In Progress** (`Issue #12`) | — |
| **Phase 6** | Database & Kanban Views | Pending | — |
| **Phase 7** | Full-Text Search & Command Palette | Pending | — |
| **Phase 8** | Sharing, Comments, Notifications & History | Pending | — |
| **Phase 9** | Real-Time Collaboration | Pending | — |
| **Phase 10** | Security Hardening & Performance Tuning | Pending | — |
| **Phase 11** | Comprehensive Testing Suite | Pending | — |
| **Phase 12** | Docker, CI/CD & Production Deployment | Pending | — |
| **Phase 13** | AI Features & `pgvector` RAG | Pending | — |

---

## Current Architecture & Recent Changes
- **Architecture:** Modular monolith (`backend/`) + feature-based SPA (`frontend/`) backed by PostgreSQL 16 + Prisma ORM.
- **Latest Database Changes:** Phase 4 persists ordered Tiptap blocks directly to `blocks`, maintains `pages.plain_text` + `search_vector`, and increments `pages.version` cleanly (`0` additional migrations needed).
- **Latest API Changes:** Implemented `GET /pages/:pageId/blocks`, `PATCH /pages/:pageId/content`, `POST /pages/:pageId/blocks`, `PATCH /blocks/:blockId`, `DELETE /blocks/:blockId`, and enriched `GET /pages/:pageId`.
- **Latest UI Changes:** Implemented `WorkSpaceEditor` with Tiptap v3 (`3.35.3`), 16 block types, `/` slash commands, floating `BubbleMenu`, drag-and-drop block reordering, inline formatting, debounced autosave, and `409` conflict recovery inside `PageDetailPage`.
- **Last Completed PRs:** PR `#2` (`c5b5070`), PR `#3` (`f8ac240`), PR `#5` (`fbe350b`), PR `#7` (`12a060b`), PR `#9` (`2d127df`), and PR `#11` (`d01a550`).

## Pending Tasks
1. Harden frontend/backend autosave lifecycle (`AbortController`, `maxWait`, backoff retry, `useBlocker`).
2. Implement backend & frontend S3/MinIO attachments module (`Issue #12`, `feature/autosave-attachments`).
