# WorkSpace — Live Project Status

**Last Updated:** 2026-12-31  
**Current Version:** `0.7.0`  
**Current Phase:** Phase 6 — Database & Kanban Views (Ready for PR Review & Merge)  
**Next Milestone:** Push `feature/database-views`, run PR #14 CI checks, and prepare Phase 7 Full-Text Search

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
| **Phase 6** | Database & Kanban Views | **Implemented & Tested (PR Pending)** | [phase-06 SPEC.md](docs/specifications/phase-06-database-management/SPEC.md) |
| **Phase 7** | Full-Text Search (`tsvector`) | Next | — |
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
- **Latest Database Changes:** Phase 5 leverages `attachments` (`PENDING -> READY`), `activity_logs` (`ATTACHMENT_UPLOADED`/`ATTACHMENT_DELETED`), and `pages.version` cleanly (`0` extra migrations).
- **Latest API Changes:** Implemented 5 S3/MinIO presigned attachment endpoints with `createRequireAttachmentRole` RBAC, filename sanitization, MIME allowlist, and 25 MB limit.
- **Latest UI Changes:** Added `maxWait` debounced autosave, `AbortController` cancellation, retry backoff, `UnsavedChangesPrompt` (`useBlocker` + `beforeunload`), `PageAttachmentsPanel`, and direct image file upload inside `ImageBlockNode`.
- **Last Completed PRs:** PR `#2` (`c5b5070`), PR `#3` (`f8ac240`), PR `#5` (`fbe350b`), PR `#7` (`12a060b`), PR `#9` (`2d127df`), and PR `#11` (`d01a550`).

## Pending Tasks
1. Push `feature/database-views`, open & merge Phase 6 PR (`Closes #14`) after all 5 CI checks pass.
2. Start Phase 7 PostgreSQL `tsvector` + GIN Workspace Search.
