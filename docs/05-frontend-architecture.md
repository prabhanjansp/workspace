# WorkSpace — Frontend Architecture

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Core Principles

1. **Feature-Based Organization:** Code is grouped by business feature (`landing`, `auth`, `workspaces`, `pages`, `editor`, `databases`, `search`, `collaboration`, `settings`) instead of giant global `components/` and `hooks/` dumping grounds.
2. **Strict State Separation:**
   - **Server State (TanStack Query):** Users, workspaces, page trees, document content, database rows, notifications. Handles caching, deduplication, background refetching, retries, and optimistic rollbacks.
   - **Client UI State (Zustand):** Active theme (`light` | `dark` | `system`), sidebar collapsed state/width, command palette open state, active modal IDs.
   - **Editor State (Tiptap / ProseMirror):** Rich document state, cursor selection, undo/redo history, dirty autosave status.
   - **Form State (React Hook Form + Zod):** Login, registration, workspace settings, database property editing.
3. **Never Duplicate Backend State:** Do not copy TanStack Query responses into Zustand. Components read server data directly from Query hooks.

---

## 2. Folder Structure

```text
frontend/
├── public/
│   └── screenshots/
├── src/
│   ├── app/                  # Root App shell, providers, router configuration
│   │   ├── App.tsx
│   │   └── router.tsx
│   ├── styles/               # Design tokens CSS variables and Tailwind entry
│   │   ├── tokens.css
│   │   └── globals.css
│   ├── lib/                  # Shared infrastructure (fetch client, query client, cn)
│   │   ├── api-client.ts
│   │   ├── query-client.ts
│   │   └── cn.ts
│   ├── stores/               # Zustand client-only UI stores
│   │   └── theme.store.ts
│   ├── components/
│   │   ├── ui/               # Reusable Design System primitives (Button, Card, Badge, Input, Modal)
│   │   └── common/           # Cross-feature UI (ErrorBoundary, Logo, SystemStatusPill)
│   ├── features/             # Domain feature modules
│   │   ├── landing/          # Public landing page + AnimatedMapRoute
│   │   ├── system/           # Phase 0 live system health panel
│   │   ├── auth/             # Phase 1: Login, Register, Reset Password
│   │   ├── workspaces/       # Phase 2: Switcher, Members, Settings
│   │   ├── pages/            # Phase 3: Nested sidebar tree, Breadcrumbs, Archive
│   │   ├── editor/           # Phase 4-5: Tiptap editor, Slash menu, Autosave indicator
│   │   ├── databases/        # Phase 6: Table & Kanban views, Filters, Sorts
│   │   ├── search/           # Phase 7: Command palette & full-text search
│   │   └── collaboration/    # Phase 8-9: Comments, Sharing, Notifications, Presence
│   └── __tests__/            # Component & integration tests (Vitest + Testing Library)
```

---

## 3. Data Flow & API Integration

```mermaid
flowchart LR
    UI["Feature Component"] -->|useQuery / useMutation| TQ["TanStack Query Cache"]
    TQ -->|apiFetch| Client["src/lib/api-client.ts"]
    Client -->|credentials: include| Express["/api/v1/*"]
    Express -->|"{ success, data, message }"| Client
    Client -->|Normalized Error or Data| TQ
    TQ -->|Reactive State| UI
```

### Error Handling & Loading Strategy
- **API Client (`api-client.ts`):** Unwraps `{ success: true, data }` automatically; converts `{ success: false, error }` into a typed `ApiClientError(status, code, message, details)`.
- **Error Boundaries:** Route-level and editor-level React Error Boundaries prevent a localized rendering bug from crashing the whole workspace.
- **Loading States:** Structural skeleton loaders matching page layouts rather than jarring layout-shifting spinners.
- **Optimistic Updates:** Used for starring favorites, toggling checklist items, and reordering Kanban cards—always rolling back cleanly if the backend returns an error.

---

## 4. Performance Optimization Plan

1. **Route-Level Code Splitting:** `React.lazy()` for heavy editor (Tiptap + highlight.js) and database Kanban modules so the public landing page stays ultra-light.
2. **Memoization Where Measured:** Virtualize large database tables/trees (`@tanstack/react-virtual` if rows exceed 200) and memoize nested `PageTreeItem` nodes so toggling one folder doesn't re-render unrelated editor blocks.
3. **Debounced Queries:** Search inputs and autosave payloads are debounced to minimize network chatter and database writes.
