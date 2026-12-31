# Phase 4 Learning Guide — Block Editors, ProseMirror AST, Tiptap & JSONB Persistence

This guide breaks down how Notion-style block editors work internally and how WorkSpace persists **16 rich block types** cleanly into PostgreSQL.

---

## Concept 1: Why Tiptap (ProseMirror) Instead of Raw `contenteditable`

1. **Concept Introduction:** Rich text inside browsers relies on `contenteditable`, where users expect predictable cursor behavior, formatting, lists, tables, copy/paste, and undo/redo.
2. **Why It Exists:** Raw `contenteditable` mutates arbitrary HTML `<div>`/`<br>` trees differently across Chrome, Safari, and Firefox. **ProseMirror** (wrapped cleanly by **Tiptap**) enforces a **strict schema-driven AST** (`doc -> blocks -> inline nodes + marks`) instead of arbitrary HTML strings.
3. **Internal Working (Transactions & Immutable State):**
   - An editor never mutates the DOM directly and parses HTML afterward. Instead, user input dispatches an immutable **`Transaction` (`tr`)** transforming `EditorState -> new EditorState`.
   - Each block node (`paragraph`, `heading`, `callout`, `toggle`, `table`, etc.) and inline `Mark` (`bold`, `italic`, `underline`, `strike`, `textStyle`, `highlight`, `link`) is validated against the schema on every transaction.
   - Moving a top-level block in `moveTopLevelBlock()` (`frontend/src/features/editor/editor.utils.ts`) performs a single atomic `tr.delete(...).insert(...)`, preserving Undo/Redo (`Cmd+Z`) cleanly!

---

## Concept 2: Structuring 16 Block Types in PostgreSQL (`blocks` Table)

```mermaid
flowchart LR
    TiptapDoc["Tiptap doc JSON ({ type: 'doc', content: [...] })"] --> Mapper["blocks.mapper.ts (Validate & Sanitize)"]
    Mapper --> BlockRows["PostgreSQL blocks rows (id, page_id, type BlockType, content JSONB, sort_order)"]
    Mapper --> PlainText["pages.plain_text -> trigger -> search_vector (tsvector)"]
```

- **Why hybrid rows + JSONB instead of one giant blob on `pages`?**
  - Each top-level block is its own PostgreSQL row (`blocks.id`, `BlockType` enum, `sort_order`, `JSONB content`) preserving stable UUIDs (`attrs.blockId`).
  - Stable `block.id` rows let Phase 8 attach **block-level comments** (`comments.block_id REFERENCES blocks(id)`) and let SQL count block usage cleanly without parsing blobs!
  - Meanwhile, nested structures inside a single block (like rich formatted text inside a `callout`, `taskList`, or `table`) stay cleanly represented in `JSONB`.

---

## Concept 3: Security Validation of Rich Text ASTs

- Never trust client-submitted ProseMirror JSON blindly!
- `prepareIncomingBlock()` (`backend/src/modules/blocks/blocks.mapper.ts`):
  - Whitelists exact node and mark names (`ALLOWED_TOP_LEVEL_BLOCK_NODE_TYPES`, `ALLOWED_MARK_TYPES`), rejecting arbitrary node types (`<script>` / unknown embeds) and excessive nesting depth (`MAX_TREE_DEPTH = 16`).
  - Sanitizes every URL in `link` marks, `image.attrs.src`, `linkCard.attrs.url`, and `bookmark.attrs.url` so `javascript:` or `data:text/html` payloads throw `400 ValidationError`.
  - Guards `clientBlockId` ownership against `existingIds` belonging strictly to the target `pageId`, and deduplicates copy-pasted IDs (`claimedIds`) so pasting a block creates a new row instead of crashing or stealing another page's block!

---

## Common Mistakes

1. **Ignoring Duplicate `StarterKit` Extensions (Tiptap v3):** Installing standalone `Underline` or `Link` alongside Tiptap v3's `StarterKit` throws duplicate-extension warnings because v3 bundles them in `StarterKit`.
2. **ProseMirror Stealing Keyboard Events from React NodeView Inputs:** Forgetting `stopEvent` and `ignoreMutation` on custom NodeViews (`ToggleNode`, `BookmarkNode`, `ImageBlockNode`) causes Spacebar/Backspace inside inline `<input>` fields to jump or delete editor blocks.
3. **Mutating `Editor` Content with `emitUpdate: true` on Page Switch:** Switching from Page A to Page B triggers an `update` event and overwrites Page B unless you pass `{ emitUpdate: false }`.

---

## Hands-On Exercise (Attempt Independently)

1. **Objective:** Add a new Callout keyboard input rule (`> [!INFO] ` or `:::note `) or a new `/quote-card` variation in [SlashCommands.ts](file:///Users/prabhanjansp/.gemini/antigravity/scratch/workspace/frontend/src/features/editor/extensions/SlashCommands.ts) AND extend [blocksMapper.test.ts](file:///Users/prabhanjansp/.gemini/antigravity/scratch/workspace/backend/tests/unit/blocksMapper.test.ts) to test table cells containing bold + highlighted links.
2. **Validation Criteria:** Verify `npm run typecheck`, `npm run lint`, and `npm run test` stay 100% green and reload persists cleanly.

---

## Conceptual Review Questions

1. Why does storing every top-level block with a stable PostgreSQL `UUID` (`blockId`) inside `blocks` make Phase 8 threaded block comments cleaner than storing one single JSON blob on `pages`?
2. What happens inside `syncPageContent` if a user copies a Callout block (`blockId = X`) and pastes it right below on the same page, so the editor sends two nodes with `blockId = X`?
3. Why did we register `expectedVersion` checking inside `PATCH /api/v1/pages/:pageId/content` using a conditional `WHERE version = $1` update inside a transaction?

---

## Interview Preparation Questions

1. **Why do modern collaborative editors like Notion, Linear, and Google Docs use a structured tree/CRDT model instead of storing HTML strings?**
   - HTML allows unvalidated tags/scripts (XSS risk), differs across browsers' `contenteditable` implementations, and makes structured merging or programmatic block operations brittle compared to schema-enforced ASTs.
2. **How do you prevent stale tabs from overwriting newer edits without heavy database locks held across user think-time?**
   - Optimistic Concurrency Control (OCC): attach a monotonically increasing `version` integer (`WHERE id = $1 AND version = expectedVersion`), fail fast with `409 Conflict` if zero rows match, and let the UI prompt or merge cleanly.
