# ADR-004: Tiptap (ProseMirror) for Block-Based Rich Text Editing

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Module 4 requires 16 block types, slash commands, inline marks, drag-and-drop reordering, undo/redo, JSON persistence, and a Phase 9 path to Yjs CRDT collaborative editing.

## Options Considered
1. Custom `contenteditable` editor from scratch.
2. Slate.js or Lexical.
3. **Tiptap v2 (built on ProseMirror).**

## Decision
Use **Tiptap** with custom extensions for Callout, Toggle, Bookmark, and Slash Commands.

## Advantages
- Battle-tested ProseMirror schema validation, transactions, and IME/selection handling.
- Official `@tiptap/extension-collaboration` integration for Yjs CRDTs in Phase 9.
- Clean JSON AST serialization matching PostgreSQL `JSONB`.
