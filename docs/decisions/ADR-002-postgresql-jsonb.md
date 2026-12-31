# ADR-002: Hybrid Relational + PostgreSQL JSONB Schema

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
WorkSpace stores structured multi-tenant data (users, workspace members, permissions) alongside semi-structured block documents (Tiptap AST nodes) and user-defined dynamic database columns.

## Problem
Purely relational EAV models make nested rich-text trees painful to query; purely document/JSONB models lose foreign-key referential integrity for permissions, comments, and cross-table references.

## Options Considered
1. Pure relational tables for every inline span/attribute.
2. Pure document store (single `content` JSONB column on `pages`, single `data` JSONB on `database_rows`).
3. **Hybrid Relational + JSONB:** Relational foreign keys & typed columns for identity, tenancy, permissions, hierarchy, and property definitions; `JSONB` for Tiptap block payloads (`blocks.content`), property config (`database_properties.options`), cell values (`database_cells.value`), and version snapshots (`page_versions.snapshot`).

## Decision
Use the **Hybrid Relational + JSONB** architecture.

## Advantages
- Enforces referential integrity (`ON DELETE CASCADE`, `FOREIGN KEY`) across users, workspaces, pages, and rows.
- Allows flexible rich-text block attributes and dynamic Notion database properties without running `ALTER TABLE` for every user-created column.
- Supports GIN indexing on JSONB where needed and native PostgreSQL `tsvector` full-text search.

## Disadvantages
- Requires Zod runtime validation before writing `JSONB` payloads since PostgreSQL does not enforce deep JSON schemas automatically.
