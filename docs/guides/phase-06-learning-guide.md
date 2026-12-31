# Phase 6 Learning Guide — Hybrid Relational + JSONB Databases & Multi-View Projections

This guide explains how dynamic Notion-style databases work under the hood in **Phase 6**: modeling user-defined schemas in PostgreSQL without dynamic DDL, enforcing strict application validation, and projecting the same data as both a **Table** and a **Kanban Board**.

---

## Concept 1: Why Hybrid Relational + `jsonb` Beats EAV and Dynamic `ALTER TABLE`

When users click **`+ Property`** to add custom columns like *Story Points* or *Tags*, PostgreSQL backends have three architectural options:

1. **Dynamic DDL (`ALTER TABLE ... ADD COLUMN` per user table):** Dangerous in multi-tenant SaaS — triggers table locks, leaks schema limits across tenants, and breaks ORMs like Prisma.
2. **Pure Entity-Attribute-Value (EAV) with text-only strings:** Hard to store arrays (`MULTI_SELECT`), booleans (`CHECKBOX`), or numbers accurately without messy type-casting tables.
3. **Our Choice — Hybrid Relational + `jsonb` (`databases`, `database_properties`, `database_rows`, `database_cells`):**
   - **Structure is relational:** `Database`, `DatabaseProperty`, and `DatabaseRow` have real UUID primary keys, `NOT NULL`, `@@unique([databaseId, name])`, and cascading foreign keys.
   - **Values are typed `jsonb`:** Each `DatabaseCell` holds `[rowId, propertyId]` unique coordinates with a single `value` column storing native JSON strings, numbers, booleans, arrays, or `Prisma.JsonNull`.

```mermaid
erDiagram
    Database ||--o{ DatabaseProperty : defines
    Database ||--o{ DatabaseRow : contains
    DatabaseRow ||--o{ DatabaseCell : has
    DatabaseProperty ||--o{ DatabaseCell : types
```

---

## Concept 2: Same Rows, Multiple Projections (Table vs Kanban)

Notice that switching between **Table View** and **Kanban View** fetches the exact same `/api/v1/databases/:databaseId` payload (`properties` + `rows`)!

- **Table View:** Renders `rows` across every `property` column, delegating cell rendering & editing to `PropertyCellEditor`.
- **Kanban View:** Picks a `STATUS` (or `SELECT`) property, derives board columns from `property.options.choices`, and partitions the exact same `rows` array into bucket columns. Dragging a card to **Done** simply fires `PATCH /api/v1/database-rows/:rowId` updating `{ cells: { [statusPropId]: 'done' } }`!

---

## Concept 3: Gotchas & Production Security Controls

1. **`Prisma.JsonNull` vs JavaScript `null`:** On a non-nullable Prisma `Json` field (`value Json`), writing JS `null` fails TypeScript checks (`Prisma.InputJsonValue` excludes `null`). You explicitly pass `Prisma.JsonNull` to persist a JSON `null` in PostgreSQL `jsonb`.
2. **Entity-Level RBAC Without Redundancy:** Instead of copy-pasting auth/UUID/Prisma lookup logic across `/databases/:id`, `/database-properties/:id`, and `/database-rows/:id`, we parameterized one `createRequireEntityWorkspaceRole` factory in [rbac.ts](../../backend/src/middleware/rbac.ts) that resolves any child record back to `workspaceId` and verifies `WorkspaceMember.role`.
3. **XSS & Cross-Tenant Leaks in Cells:**
   - A `URL` cell must block `javascript:` / `data:` links before persisting *and* before rendering an `<a href>`.
   - A `PERSON` cell must verify the UUID actually exists inside `workspace_members` for *that* workspace so users cannot assign arbitrary user IDs from other tenants.

---

## Hands-On Exercise (Attempt Independently)

1. **Objective:** Add a `"Checkbox Progress"` summary footer row to [TableView.tsx](../../frontend/src/features/databases/TableView.tsx) that computes the percentage of checked items for every `CHECKBOX` column and sums total values for every `NUMBER` column, then add an assertion in [DatabasesFlows.test.tsx](../../frontend/src/__tests__/DatabasesFlows.test.tsx) verifying the computed aggregation updates when a checkbox is clicked.

---

## Conceptual Review Questions

1. Why do we validate every incoming `value` inside `DatabasesService` against `DatabaseProperty.type` even though PostgreSQL `jsonb` accepts any valid JSON?
2. Why does deleting the primary title column (`isPrimary: true`) return `400 ValidationError` instead of succeeding cleanly?
3. What makes Kanban drag-and-drop card movement automatically stay in sync with Table View without needing separate Kanban card tables?
