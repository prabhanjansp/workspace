# Phase 7 Learning Guide — PostgreSQL Full-Text Search (`tsvector`, `GIN`, Ranking & Safe Snippets)

This guide explains how **Phase 7** replaces slow substring scans with indexed PostgreSQL Full-Text Search (`tsvector`), weights titles above body content, and keeps snippets completely free of XSS vulnerabilities.

---

## Concept 1: Why `LIKE '%term%'` Breaks at Scale — And How `GIN` + `tsvector` Fix It

Running `WHERE plain_text ILIKE '%indexing%'` forces PostgreSQL to run a **Sequential Scan**: reading every single page row from disk and scanning every character because B-Tree indexes only optimize left-anchored prefixes (`LIKE 'index%'`).

PostgreSQL Full-Text Search flips that with an **Inverted Index (`GIN`)**:

1. **`to_tsvector('english', text)`:** Breaks prose into stemmed lexemes (normalization + stop-word removal):
   - `"PostgreSQL Indexing Strategies"` → `'index':2A 'postgresql':1A 'strategi':3A`
   - Notice `"Indexing"` and `"indexed"` both stem to `'index'`!
2. **`setweight(..., 'A' | 'B')`:** Tags title words with Priority `'A'` (`1.0` default weight in `ts_rank_cd`) and block body words with Priority `'B'` (`0.4` weight) so a keyword in the **page title** always ranks higher than the same word buried inside a paragraph.
3. **`GIN` Index (`pages_search_vector_gin_idx`):** Maps each stemmed lexeme (`'index'`) directly to matching row pointers in logarithmic time — **just like the index at the back of a textbook**.
4. **`websearch_to_tsquery('english', q)`:** Safely parses user search box input (`"optimistic concurrency" -draft`) into a valid `tsquery` without throwing syntax errors on quotes or stray punctuation.

---

## Concept 2: Practical PostgreSQL `EXPLAIN ANALYZE` Exercise

Once local Docker PostgreSQL has sample pages populated, inspect how the planner chooses between a Sequential Scan and a Bitmap Index Scan on `pages_search_vector_gin_idx`:

```sql
EXPLAIN ANALYZE
SELECT id, title, ts_rank_cd(search_vector, websearch_to_tsquery('english', 'postgresql indexing')) AS rank
FROM pages
WHERE workspace_id = '00000000-0000-0000-0000-000000000000'::uuid
  AND is_archived = false
  AND search_vector @@ websearch_to_tsquery('english', 'postgresql indexing')
ORDER BY rank DESC
LIMIT 20;
```

- With `< 50` tiny rows, Postgres *may* intentionally pick a cheap `Seq Scan` (because reading 1 memory page beats reading an index page + heap page). Try `SET enable_seqscan = off;` temporarily inside `psql` to watch Postgres switch cleanly to `Bitmap Index Scan on pages_search_vector_gin_idx`!

---

## Concept 3: XSS-Safe Snippet Highlighting & `ILIKE` Escaping

1. **Zero HTML Snippets:** Instead of requesting `<mark>...</mark>` from `ts_headline` and rendering `dangerouslySetInnerHTML`, we configure `StartSel=[[WS_MARK]], StopSel=[[/WS_MARK]]` and parse segments into structured `{ text, highlighted }[]` arrays inside [search.ranking.ts](../../backend/src/modules/search/search.ranking.ts). Even if a document contains `<script>alert(1)</script>`, React renders it harmlessly as literal text!
2. **Escaping `ILIKE` Prefix Fallbacks:** When a user is halfway through typing `"50%_off"` inside `Cmd+K`, `%` and `_` act as wildcards in SQL `LIKE`/`ILIKE`. Escaping `\`, `%`, and `_` via `escapeSqlLikePattern` paired with `ESCAPE '\'` treats every character as a literal.

---

## Hands-On Exercise (Attempt Independently)

1. **Objective:** Add keyboard shortcut cycling (`Tab` inside `CommandPalette.tsx` or `Alt+1..5`) to jump rapidly between filter tabs (`All`, `Pages`, `Databases`, `Records`, `Workspace`) and write a React Testing Library assertion in [SearchFlows.test.tsx](../../frontend/src/__tests__/SearchFlows.test.tsx) confirming tab switching updates `aria-selected` results.

---

## Conceptual Review Questions

1. Why do we store `search_vector` updates inside a PostgreSQL trigger (`pages_search_vector_update`) rather than trusting every backend service route to remember updating `search_vector`?
2. What advantage does `websearch_to_tsquery` have over `to_tsquery` for end-user search boxes?
3. Why did we write an `ESCAPE '\'` helper for the `ILIKE` fallback query even when using Prisma tagged template SQL queries (`$queryRaw`)?
