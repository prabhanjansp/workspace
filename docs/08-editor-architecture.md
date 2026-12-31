# WorkSpace — Block Editor & Persistence Architecture

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Why Tiptap (ProseMirror)?

Building a cross-browser `contenteditable` editor from scratch causes notorious cursor, IME composition, copy/paste, and selection bugs. **Tiptap** wraps **ProseMirror** with a clean TypeScript extension API:
- **Schema-Enforced Document Tree:** Every document is a validated JSON AST of **Nodes** (structural blocks like `paragraph`, `heading`, `taskList`, `callout`, `table`) and **Marks** (inline styles like `bold`, `italic`, `textStyle` color, `highlight`, `link`).
- **Immutable State & Transactions:** Edits dispatch `Transaction` objects (`tr`) against the current `EditorState`, enabling deterministic undo/redo, dirty tracking, and future Yjs CRDT synchronization.

---

## 2. Supported Block Types (16)

1. `paragraph` — Standard body text
2. `heading` (levels 1, 2, 3) — Section titles
3. `bulletList` — Unordered list
4. `orderedList` — Numbered list
5. `taskList` / `taskItem` — Interactive checklist
6. `codeBlock` — Syntax-highlighted code block
7. `blockquote` — Quoted excerpt
8. `callout` — Custom Tiptap Node with icon + semantic background
9. `horizontalRule` — Visual divider
10. `image` — Uploaded image block with caption & width
11. `link` (mark + preview card) — Inline links
12. `table` (`tableRow`, `tableCell`, `tableHeader`) — Structured tables
13. `toggle` — Custom collapsible details/summary block
14. `bookmark` — Custom rich link bookmark preview node

*(Counting Heading 1, 2, 3 separately as specified in Module 4 gives the full 16 supported block types.)*

---

## 3. Dual Storage Strategy (Tiptap JSON + Relational `blocks` + `tsvector`)

1. **Block Nodes (`blocks` table):** Each top-level block has an `id`, `page_id`, `parent_block_id`, `type`, `content` (`JSONB` storing inline ProseMirror content + attributes), `sort_order`, and `version`.
2. **Reconstruction:** Fetching a page returns its ordered block tree, assembled into a valid Tiptap `doc` JSON object (`{ type: "doc", content: [...] }`).
3. **Full-Text Search:** Whenever content saves, the backend extracts plain text from the JSON nodes and updates `pages.search_vector` (`to_tsvector`) inside the same transaction.

---

## 4. Autosave & Optimistic Concurrency Control

```mermaid
flowchart LR
    Keystroke["User Edits Document"] --> Debounce["800ms Debounce (3000ms maxWait)"]
    Debounce --> InFlight{"Previous Save Running?"}
    InFlight -->|Yes| Abort["Abort older request / queue latest snapshot"]
    InFlight -->|No| Save["PATCH /api/v1/pages/:id/content { version, blocks }"]
    Save --> ServerCheck{"DB version == expected?"}
    ServerCheck -->|Yes| Commit["Increment version, return 200 OK"]
    ServerCheck -->|No| Conflict["Return 409 CONFLICT (prevent silent overwrite)"]
```

- **Why `version` matters:** If a user leaves Tab A open on `version = 3`, edits in Tab B (`version = 4`), and then accidentally types in Tab A, Tab A sends `expectedVersion: 3`. PostgreSQL executes `WHERE id = $1 AND version = 3`, affects `0` rows, and returns `409 CONFLICT` instead of clobbering Tab B's work.
- **Navigation Protection:** When `saveStatus !== 'saved'`, React Router `useBlocker` and `window.beforeunload` warn the user before leaving.
