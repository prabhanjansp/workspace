# Phase 13 Learning Guide — AI Features, Embeddings & Permission-Aware `pgvector` RAG

This final module covers how production SaaS platforms build Retrieval-Augmented Generation (RAG), semantic vector search inside PostgreSQL `pgvector`, prompt engineering, grounding evaluation, token quotas, and ACL isolation.

---

## Step 1: Concept Introduction
Keyword full-text search (`tsvector` from Phase 7) excels at exact words and technical stems, whereas natural-language questions (*"How do we handle database failover?"*) often use different phrasing from the underlying notes (*"pg_restore disaster recovery drill"*). **Embeddings** map text into numeric vectors capturing topical similarity, and **RAG (Retrieval-Augmented Generation)** retrieves relevant authorized snippets first so answers remain grounded in workspace facts rather than hallucinating.

## Step 2: Why It Exists
- Reduces hallucinations by forcing synthesis over concrete `[1]` / `[2]` source excerpts.
- Enables summarization, structured meeting notes, writing drafts, task extraction, and semantic filing without manual copy-paste into external chatbots.
- Respects enterprise privacy by keeping vectors inside the same transactional database as RBAC rules.

## Step 3: Internal Working
1. **Chunking & Deduplication (`ai.chunking.ts`):** Pages are split into overlapping ~850-character windows tagged with SHA-256 `contentHash` digests so unchanged chunks skip redundant re-embedding.
2. **Vector Generation & `pgvector` (`ai.embeddings.ts`, `ai.vector.ts`):** Text becomes a normalized 384-dimensional vector stored in PostgreSQL `vector(384)` with an **HNSW (`vector_cosine_ops`)** graph index.
3. **Permission-Scoped SQL Retrieval (`ai.service.ts`):** `askWorkspace` queries `c.embedding <=> queryVec::vector` *only across rows* passing the `RESTRICTED` ACL + non-archived `WHERE` filter, then applies hybrid lexical weighting (`0.7 * vectorSim + 0.3 * lexicalRatio`) and computes `evaluateRagGrounding`.
4. **Provider Abstraction & Token Budgets (`ai.provider.ts`, `AiUsageLog`):** Routes cleanly to `OpenAiCompatibleProvider` when configured via `AI_API_KEY` or falls back deterministically to `DeterministicAiProvider` while enforcing `AI_DAILY_TOKEN_LIMIT`.

## Step 4: Architecture Diagram
```mermaid
flowchart LR
    Q["User Question / Page Action"] --> API["AI Controller + RBAC + aiRateLimiter"]
    API --> Quota{"Daily Token Quota Check\n(ai_usage_logs)"}
    Quota -->|OK| Embed["Embedder (384-dim Vector)"]
    Embed --> PG[("PostgreSQL pgvector HNSW\nSTRICT SQL WHERE ACL Filter")]
    PG -->|Top-K Authorized Chunks| LLM["AiProvider (OpenAI / Deterministic)"]
    LLM -->|Grounded Answer + Citations| User["Client + Usage Audit Log"]
```

## Step 5: Real-World Example in WorkSpace
Look at `Ask AI (RAG)` inside [SearchPage.tsx](../../frontend/src/features/search/SearchPage.tsx): an unshared `VIEWER` cannot retrieve chunks from a `RESTRICTED` compensation page because `page_chunks` joins `pages` and checks `page_permissions` inside SQL before ordering by `<=>`. Meanwhile, the Workspace `OWNER` sees cited snippets immediately, and every request logs token metrics to `ai_usage_logs`.

## Step 6 & 7: Code & Implementation Files
- Chunker & Token Counter: [backend/src/modules/ai/ai.chunking.ts](../../backend/src/modules/ai/ai.chunking.ts)
- Vector Embedder: [backend/src/modules/ai/ai.embeddings.ts](../../backend/src/modules/ai/ai.embeddings.ts)
- `pgvector` HNSW Initializer: [backend/src/modules/ai/ai.vector.ts](../../backend/src/modules/ai/ai.vector.ts)
- LLM Provider Abstraction & Grounding Scorer: [backend/src/modules/ai/ai.provider.ts](../../backend/src/modules/ai/ai.provider.ts)
- ACL Service, Routes & Frontend Panels: `backend/src/modules/ai/ai.service.ts`, `frontend/src/features/ai/`.

## Step 8: Testing
- Unit suite (`backend/tests/unit/aiEngine.test.ts`): chunking overlaps, unit-norm cosine similarity, task heuristics, writing/organization modes, and grounding metrics.
- PostgreSQL integration suite (`backend/tests/integration/ai.routes.test.ts`): live `<=>` `pgvector` indexing, `RESTRICTED` exclusion -> `PagePermission` unlock, archived exclusion, `VIEWER` `403` on `/write`, and `429` quota enforcement.
- Browser & Component checks (`frontend/src/__tests__/AiFlows.test.tsx`, `e2e/ai.spec.ts`).

## Step 9: Common Mistakes
1. **Post-filtering ACLs in JavaScript after `LIMIT 5`:** If the 5 closest semantic vectors belong to restricted pages and you filter in JS afterward, the user gets `0` results even though authorized pages #6–#10 match! Always filter inside SQL `WHERE`.
2. **Storing unindexed raw `JSONB` arrays instead of `vector` + HNSW:** Forces linear scan over every vector row at query time.
3. **Unbounded AI calls without rate limits or token quotas:** Exposes API keys to runaway retry storms or unexpected billing spikes.

## Step 10: Hands-On Exercises
1. **Chunk Overlap Experiment:** Adjust `maxChars` in `chunkPageContent` from `850` to `300` in a scratch Vitest case and inspect how chunk boundaries & token counts shift across multi-paragraph specs.
2. **Custom Writing Prompt Mode:** Trace how `OpenAiCompatibleProvider.writeAssist` formats temperature and system prompts vs `DeterministicAiProvider`, and verify what happens when `VIEWER` calls `POST /pages/:id/ai/write`.
3. **`EXPLAIN ANALYZE` Vector Plan:** Insert 1,000 test `page_chunks` locally with `SET enable_seqscan = off;` and inspect PostgreSQL's `Index Scan using page_chunks_embedding_hnsw_idx`.

## Step 11: Comprehension Review Questions
1. Why must `RESTRICTED` visibility checks live inside the SQL `WHERE` clause rather than filtering chunks in TypeScript after `LIMIT k`?
2. Why does `page_chunks` store `content_hash` alongside `token_count`?
3. What trade-offs exist between HNSW (`vector_cosine_ops`) and IVFFlat indexes in PostgreSQL `pgvector`?

## Step 12: Interview Preparation Q&A
- **Q: How do you prevent multi-tenant data leaks in a shared RAG vector index?**  
  *A:* Store tenant (`workspace_id`) and resource (`page_id`) foreign keys alongside permissions inside relational/SQL metadata and push authorization predicates (`WHERE workspace_id = ... AND (visibility <> 'RESTRICTED' OR ...)`) directly into the vector scan/filter before ranking top-K candidates.
- **Q: Why combine vector similarity with lexical matching (`hybrid search`)?**  
  *A:* Pure dense embeddings occasionally miss exact error codes, identifiers, or proper nouns (`ERR_CONFLICT`, `pg_dump`), while pure keyword matching misses synonyms—combining cosine similarity with lexical hit ratios improves both precision and recall.
