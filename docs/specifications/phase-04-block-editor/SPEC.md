# Phase 4 Specification — Block-Based Editor (Tiptap)

**Phase Number:** 4  
**Phase Name:** Block-Based Editor (Tiptap)  
**Version:** `0.5.0`  
**Status:** Completed (`PR #11` Merged)  
**GitHub Issue:** [#10](https://github.com/prabhanjansp/workspace/issues/10)  
**Branch:** `feature/block-editor`

---

## 1. Phase Overview

- **Objective:** Build WorkSpace's flagship Notion-inspired rich-text block editor using **Tiptap v3 (ProseMirror)** on the frontend and transactional JSON/block persistence on the backend backed by PostgreSQL `blocks` and `pages.plain_text`.
- **Scope:** All 16 block types, `/` slash commands, floating `BubbleMenu` & sticky toolbar inline formatting (bold, italic, underline, strikethrough, code, text color, background highlight, safe links), custom React NodeViews (`Callout`, `Toggle`, `Bookmark`, `LinkCard`, `Image`), drag-and-drop & keyboard block reordering, debounced save baseline with `expectedVersion` optimistic concurrency (`409 CONFLICT`), and `VIEWER` read-only mode.
- **Dependencies:** Phase 0 Foundation (`PR #2`, `PR #3`), Phase 1 Auth (`PR #5`), Phase 2 Workspaces & RBAC (`PR #7`), Phase 3 Pages & Hierarchy (`PR #9`).

---

## 2. Functional Requirements

### FR-4.1: 16 Supported Block Types
Users with `EDITOR`+ permission can create, edit, convert, and reorder all 16 block types:
1. Paragraph (`paragraph` -> `PARAGRAPH`)
2. Heading 1 (`heading` level 1 -> `HEADING_1`)
3. Heading 2 (`heading` level 2 -> `HEADING_2`)
4. Heading 3 (`heading` level 3 -> `HEADING_3`)
5. Bullet List (`bulletList` -> `BULLET_LIST`)
6. Numbered List (`orderedList` -> `NUMBERED_LIST`)
7. Checklist (`taskList` + `taskItem` -> `CHECKLIST`)
8. Code Block (`codeBlock` -> `CODE_BLOCK`)
9. Quote (`blockquote` -> `QUOTE`)
10. Callout (`callout` -> `CALLOUT`)
11. Divider (`horizontalRule` -> `DIVIDER`)
12. Image (`image` -> `IMAGE`)
13. Link Card + Inline Link (`linkCard` -> `LINK`)
14. Table (`table`, `tableRow`, `tableHeader`, `tableCell` -> `TABLE`)
15. Toggle Block (`toggle` -> `TOGGLE`)
16. Web Bookmark (`bookmark` -> `BOOKMARK`)

### FR-4.2: Slash Commands (`/`), Inline Formatting & Reordering
- Typing `/` opens [SlashCommandMenu.tsx](../../../frontend/src/features/editor/SlashCommandMenu.tsx) powered by `@tiptap/suggestion` (`allowSpaces: true`) with arrow-key navigation, Enter selection, and Escape dismissal.
- Inline selections show `@tiptap/react/menus` `BubbleMenu` alongside [InlineSelectionBar.tsx](../../../frontend/src/features/editor/InlineSelectionBar.tsx) for Bold, Italic, Underline, Strikethrough, Inline Code, Text Color, Background Highlight, and URL-validated links.
- Top-level blocks reorder via the left-gutter drag grip (`GripVertical`) or toolbar controls (`Move block up`, `Move block down`, `Duplicate block`, `Delete active block`) using atomic ProseMirror transactions preserving Undo/Redo (`Cmd/Ctrl+Z`).

### FR-4.3: Transactional Block Sync & Optimistic Concurrency
- `GET /api/v1/pages/:pageId` returns reconstructed Tiptap `document` JSON (`{ type: 'doc', content: [...] }`) alongside ordered `blocks` rows.
- `PATCH /api/v1/pages/:pageId/content` (`EDITOR+`) validates every block, sanitizes URLs, checks `expectedVersion === page.version` (`409 CONFLICT` on mismatch), updates `pages.plain_text` (triggering `pages.search_vector`), and preserves block UUIDs inside `blocks`.
- `POST /api/v1/pages/:pageId/blocks`, `PATCH /api/v1/blocks/:blockId`, and `DELETE /api/v1/blocks/:blockId` support single-block CRUD with independent RBAC (`createRequirePageRole` / `createRequireBlockRole`).

---

## 3. Technical Architecture

```mermaid
flowchart LR
    UI["WorkSpaceEditor (Tiptap v3 + NodeViews)"] -->|PATCH /pages/:id/content| API["BlocksController -> BlocksService"]
    API -->|Sanitize AST & extract plainText| Mapper["blocks.mapper.ts"]
    API -->|OCC version check + upsert/delete blocks| DB[("PostgreSQL blocks & pages")]
```

- **Global `blockId` Preservation:** [BlockIdExtension.ts](../../../frontend/src/features/editor/extensions/BlockIdExtension.ts) registers `blockId` across all top-level ProseMirror nodes so persisted DB UUIDs survive editing round-trips cleanly.
- **NodeView Event Isolation:** [nodeViewHelpers.ts](../../../frontend/src/features/editor/extensions/nodeViewHelpers.ts) configures `stopEvent` for embedded `<input>` / `<button>` controls while delegating `ignoreMutation` to Tiptap's default portal-safe implementation.

---

## 4. Database Specification

- Reuses `blocks` (`BlockType` enum with all 16 values, `JSONB content`, `sort_order`, `version`) and `pages` (`version`, `plain_text`, `search_vector` trigger) from [schema.sql](../../database/schema.sql) and [schema.prisma](../../../backend/prisma/schema.prisma) (`0` additional migrations required).

---

## 5. API Specification

Updated in [docs/04-api-documentation.md](../../04-api-documentation.md) and [docs/api/openapi.yaml](../../api/openapi.yaml):
- `GET /api/v1/pages/:pageId` (`VIEWER+`): Returns page metadata, breadcrumbs, children, `blocks[]`, and `document` JSON (`200`, `403`, `404`).
- `GET /api/v1/pages/:pageId/blocks` (`VIEWER+`): Lists ordered blocks and `document` JSON (`200`, `403`, `404`).
- `PATCH /api/v1/pages/:pageId/content` (`EDITOR+`): Atomically syncs document blocks with `expectedVersion` check (`200`, `400`, `403`, `409`).
- `POST /api/v1/pages/:pageId/blocks` (`EDITOR+`): Inserts single block (`afterBlockId` / `sortOrder`, `201`, `400`, `403`, `404`).
- `PATCH /api/v1/blocks/:blockId` (`EDITOR+`): Updates single block content or `sortOrder` (`200`, `400`, `403`, `404`).
- `DELETE /api/v1/blocks/:blockId` (`EDITOR+`): Deletes block and bumps `page.version` (`200`, `400`, `403`, `404`).

---

## 6. Frontend Specification

- **Editor Modules (`frontend/src/features/editor/`):** `WorkSpaceEditor.tsx`, `EditorToolbar.tsx`, `InlineSelectionBar.tsx`, `SlashCommandMenu.tsx`, `editor.types.ts`, `editor.utils.ts`.
- **Extensions (`extensions/`):** `BlockIdExtension.ts`, `CalloutNode.tsx`, `ToggleNode.tsx`, `BookmarkNode.tsx` (`BookmarkNode` + `LinkCardNode`), `ImageBlockNode.tsx`, `SlashCommands.ts`, `nodeViewHelpers.ts`.
- **Integration:** Embedded in [PageDetailPage.tsx](../../../frontend/src/features/pages/PageDetailPage.tsx) with read-only rendering when `canEdit === false` or `page.isArchived === true`.
- **Styling & A11y:** `.workspace-editor .ProseMirror` light/dark token styling in [globals.css](../../../frontend/src/styles/globals.css), keyboard-navigable menus, `aria-pressed` toolbar buttons, and `onMouseDown={(e) => e.preventDefault()}` focus retention.

---

## 7. Backend Specification

- **RBAC:** [rbac.ts](../../../backend/src/middleware/rbac.ts) extracts shared `assertWorkspaceRole` helper and adds `createRequireBlockRole(getPrisma, minimumRole)`.
- **Blocks Module (`backend/src/modules/blocks/`):** `blocks.types.ts`, `blocks.mapper.ts`, `blocks.schema.ts`, `blocks.service.ts`, `blocks.controller.ts`, `blocks.routes.ts`.
- **Wiring:** Mounted in [pages.routes.ts](../../../backend/src/modules/pages/pages.routes.ts) and [app.ts](../../../backend/src/app.ts); `getPageDetail` enriched in [pages.service.ts](../../../backend/src/modules/pages/pages.service.ts).

---

## 8. Security Considerations

- **XSS & URL Sanitization:** `blocks.mapper.ts` and frontend `isSafeEditorUrl` reject `javascript:`, `vbscript:`, `data:text/html`, and protocol-relative `//` URLs across `link` marks, `image`, `linkCard`, and `bookmark` blocks; `ImageBlockNode` sets `allowBase64: false`.
- **Tenant & Cross-Page Block Ownership:** `syncPageContent` checks incoming `blockId` values strictly against `existingIds` belonging to the authorized `pageId` and deduplicates copy-pasted IDs (`claimedIds`).
- **Independent RBAC:** `VIEWER` and outsider write attempts return `403 Forbidden`; archived pages reject block edits (`400`); rate-limit test threshold updated in `rateLimit.ts`.

---

## 9. Testing Specification

- **Backend Unit Tests:** `tests/unit/blocksMapper.test.ts` (3 tests) -> **9 files, 24 tests passed**.
- **Backend Integration Tests (Supertest + PostgreSQL):** `tests/integration/blocks.routes.test.ts` (2 tests covering 16-block save/reload, `409` conflict, duplicate ID cloning, RBAC, XSS URL rejection, and single-block CRUD) -> **14 files, 39 tests passed**.
- **Frontend Component Tests (Vitest + JSDOM):** `src/__tests__/EditorFlows.test.tsx` (2 tests covering 16-block menu, Callout/Toggle insertion, block reordering, save payload, `409` conflict recovery, and read-only mode) -> **6 files, 12 tests passed**.
- **Playwright E2E:** `e2e/editor.spec.ts` plus `auth.spec.ts`, `pages.spec.ts`, `workspaces.spec.ts` (isolated on ports `4100`/`5179` in `playwright.config.ts`) -> **4 Chromium workflows passed (`9.2s`)**.

---

## 10. Performance Considerations

- `PageDetailPage` lazy-loads `@tiptap/*` in a dedicated code-split Vite chunk (`PageDetailPage-*.js`, `185.72 kB` gzipped), leaving initial Landing/Auth entry bundle at `139.19 kB` gzipped.
- Synchronizing blocks inside one transaction batches deletions (`deleteMany`) and new creations (`createMany`).

---

## 11. Dependencies Added (`frontend/package.json`)

All installed at `^3.35.3` (React 19 compatible, `npm audit --audit-level=high`: `0` vulnerabilities):
`@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extensions`, `@tiptap/extension-highlight`, `@tiptap/extension-image`, `@tiptap/extension-table`, `@tiptap/extension-task-item`, `@tiptap/extension-task-list`, `@tiptap/extension-text-style`, `@tiptap/suggestion`.

---

## 12. Implementation Summary & 13. Deployment Notes

- `0` new environment variables or database migrations required.
- Playwright isolated onto ports `4100`/`5179` via `VITE_API_PROXY_TARGET` in [vite.config.ts](../../../frontend/vite.config.ts) and [playwright.config.ts](../../../playwright.config.ts).

---

## 14. Learning Summary

Documented in [docs/guides/phase-04-learning-guide.md](../../guides/phase-04-learning-guide.md).

---

## 15. Phase Acceptance Criteria

- [x] All 16 block types supported end-to-end in Tiptap and persisted to PostgreSQL `blocks`
- [x] Slash commands (`/`), inline formatting (`BubbleMenu` + toolbar), drag-and-drop & keyboard block reordering
- [x] Optimistic concurrency (`expectedVersion` -> `409`) and URL/RBAC security enforcement
- [x] Unit, PostgreSQL integration, React component, Playwright E2E, typecheck, lint, `npm audit`, and build checks passed
- [x] GitHub PR `#11` reviewed, all 5 CI checks passed, and merged into `develop` (`d01a550`)

---

## 16. Release Information

- **Version:** `0.5.0`
- **Branch:** `feature/block-editor`
- **Pull Request:** [#11](https://github.com/prabhanjansp/workspace/pull/11)
- **Merge Commit:** `d01a550`
- **Related Issue:** `#10`
- **Release Date:** 2026-12-31
