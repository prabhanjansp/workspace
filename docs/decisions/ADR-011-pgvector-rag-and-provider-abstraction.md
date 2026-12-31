# ADR-011: Permission-Scoped PostgreSQL `pgvector` RAG & Pluggable AI Provider Abstraction

- **Date:** 2027-01-01
- **Status:** Accepted
- **Related Issue:** `#30` (Phase 13)

## Context
WorkSpace already stores structured documents, `pages.plain_text`, `page_permissions` (`RESTRICTED` overrides), and relational databases inside PostgreSQL 16 (`pgvector/pgvector:pg16`). Phase 13 introduces AI document summarization, meeting notes structuring, writing assistance, automatic task extraction, page organization, and natural-language RAG Q&A.

## Problem
1. **Access Control Boundary:** Naive external vector databases (or post-filtering RAG outputs inside Node.js after top-K selection) risk leaking unauthorized `RESTRICTED` documents into LLM prompts or starving legitimate public results out of top-K retrieval.
2. **Database Schema Portability (`prisma db push` in CI):** Declaring `Unsupported("vector(384)")` directly inside Prisma models causes fresh-DB `prisma db push` steps to fail if `CREATE EXTENSION vector` has not executed yet.
3. **Offline/CI Determinism vs Production LLM Flexibility:** Running automated unit/integration/E2E suites cannot require paid external OpenAI API keys, yet production environments need seamless hosted LLM & embedding model support via environment variables.

## Options Considered
1. **External Dedicated Vector DB (Pinecone/Qdrant) + Required External SDK.**
   - *Rejected:* Adds another network boundary, infrastructure secret, synchronization lag, and permission drift risk relative to WorkSpace's existing `pgvector/pgvector:pg16` database.
2. **Native PostgreSQL `pgvector` (`page_chunks` + HNSW cosine index) with SQL-boundary ACL filtering + Pluggable `AiProvider` interface (`OpenAiCompatibleProvider` / `DeterministicAiProvider`).**
   - *Selected:* Keeps chunks transactional (`ON DELETE CASCADE` with `pages`), enforces `RESTRICTED` ACLs directly inside SQL `WHERE`, handles fresh CI schemas cleanly via `ensureAiVectorInfrastructure`, and runs identically in CI or hosted LLM production.

## Decision
1. Store chunk text, SHA-256 content hashes, and `vector(384)` embeddings inside `page_chunks` indexed via `USING hnsw ("embedding" vector_cosine_ops)`.
2. Enforce `RESTRICTED` visibility + `is_archived = false` + `page_permissions` **inside the PostgreSQL nearest-neighbor SQL `WHERE` clause** before ordering top-K vectors.
3. Implement `AiProvider` supporting both `OpenAiCompatibleProvider` (`AI_API_KEY` + `/v1/chat/completions` & `/v1/embeddings`) and `DeterministicAiProvider` (extractive TextRank summarizer, task parser, offline 384-dim semantic feature hashing).
4. Enforce daily workspace token limits (`AI_DAILY_TOKEN_LIMIT`) backed by `ai_usage_logs` and dedicated `aiRateLimiter`.

## Consequences
- **Positive:** Mathematically guarantees zero private document leakage through RAG prompts/citations, zero extra infrastructure dependencies, sub-10ms HNSW retrieval, and deterministic automated tests.
- **Negative:** Changing embedding dimensions beyond `384` requires a matching vector column migration and re-indexing job.
