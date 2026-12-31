# WorkSpace — Live Project Status

**Last Updated:** 2026-12-31  
**Current Version:** `0.8.0`  
**Current Phase:** Phase 8 — Sharing, Comments, Notifications & History (In Progress on `feature/collaboration`)  
**Next Milestone:** Implement Phase 8 sharing ACLs, threaded comments, notifications, activity feed & version restore (`feature/collaboration`)

---

## Phase Progress

| Phase | Name | Status | Spec Document |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Environment Setup & Project Foundation | **Completed** (`PR #2`, `PR #3`) | [phase-00 SPEC.md](docs/specifications/phase-00-project-foundation/SPEC.md) |
| **Phase 1** | Authentication & User Management | **Completed** (`PR #5`) | [phase-01 SPEC.md](docs/specifications/phase-01-authentication/SPEC.md) |
| **Phase 2** | Workspace Management & RBAC | **Completed** (`PR #7`) | [phase-02 SPEC.md](docs/specifications/phase-02-workspace-management/SPEC.md) |
| **Phase 3** | Page Management & Nested Navigation | **Completed** (`PR #9`) | [phase-03 SPEC.md](docs/specifications/phase-03-page-management/SPEC.md) |
| **Phase 4** | Block-Based Editor (Tiptap) | **Completed** (`PR #11`) | [phase-04 SPEC.md](docs/specifications/phase-04-block-editor/SPEC.md) |
| **Phase 5** | Autosave, Concurrency & Attachments | **Complete (`PR #13`, `a1bab3a`)** | [phase-05 SPEC.md](docs/specifications/phase-05-autosave-persistence/SPEC.md) |
| **Phase 6** | Database & Kanban Views | **Complete (`PR #15`, `14db4ca`)** | [phase-06 SPEC.md](docs/specifications/phase-06-database-management/SPEC.md) |
| **Phase 7** | Full-Text Search & Command Palette | **Complete (`PR #17`, `b196294`)** | [phase-07 SPEC.md](docs/specifications/phase-07-search/SPEC.md) |
| **Phase 8** | Sharing, Comments, Notifications & History | **In Progress** | — |
| **Phase 9** | Real-Time Collaboration | Pending | — |
| **Phase 10** | Security Hardening & Performance Tuning | Pending | — |
| **Phase 11** | Comprehensive Testing Suite | Pending | — |
| **Phase 12** | Docker, CI/CD & Production Deployment | Pending | — |
| **Phase 13** | AI Features & `pgvector` RAG | Pending | — |

---

## Current Architecture & Recent Changes
- **Architecture:** Modular monolith (`backend/`) + feature-based SPA (`frontend/`) backed by PostgreSQL 16 + Prisma ORM.
- **Latest Database Changes:** Added migration `20261231185800_add_fts_indexes_and_trigger` introducing `pages_search_vector_gin_idx`, `database_cells_value_gin_idx`, weighted `pages_search_vector_update` trigger, and concurrency-safe runtime bootstrap for ephemeral CI databases.
- **Latest API Changes:** Implemented `/api/v1/workspaces/:workspaceId/search` (`GET /`, `GET /suggestions`, `POST /history`, `DELETE /history`) querying pages (`websearch_to_tsquery` + `ts_rank_cd`), databases, database rows, and workspace members under strict `VIEWER+` RBAC.
- **Latest UI Changes:** Added global **`Cmd/Ctrl + K`** `CommandPalette` (debounced ranked results, safe highlighted snippets, recent searches, keyboard navigation) and dedicated `/workspace/:workspaceId/search` explorer.
- **Last Completed PRs:** PR `#2` (`c5b5070`), PR `#3` (`f8ac240`), PR `#5` (`fbe350b`), PR `#7` (`12a060b`), PR `#9` (`2d127df`), PR `#11` (`d01a550`), PR `#13` (`a1bab3a`), PR `#15` (`14db4ca`), and PR `#17` (`b196294`).

## Pending Tasks
1. Implement Phase 8 `page_permissions`, `comments`, `notifications`, `activity_logs` feed, and `page_versions` snapshot restore across backend and UI.
