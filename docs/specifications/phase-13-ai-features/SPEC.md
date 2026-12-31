# Phase 13 Specification — AI Features & `pgvector` RAG

## 1. Phase Overview
- **Phase Name:** AI Features & `pgvector` Permission-Aware RAG
- **Phase Number:** Phase 13 (Final Implementation Milestone)
- **Objective:** Deliver native AI capabilities—document & meeting-note summarization, writing assistant, automatic task extraction, page organization suggestions, and ACL-enforced `pgvector` natural-language RAG search—backed by token quotas, rate limiting, grounding evaluation, and pluggable LLM providers.
- **Dependencies:** Built cleanly off `develop` (Phase 12 `35f8857`).

---

## 2. Functional Requirements
1. **Natural-Language Knowledge Search (`POST /workspaces/:id/ai/ask`):** Indexes active accessible pages into `vector(384)` chunks using PostgreSQL `pgvector`, filters strictly against `RESTRICTED` ACLs and archived pages inside SQL, synthesizes grounded cited answers (`[1]`, `[2]`), and returns `groundingScore`.
2. **Summarization & Meeting Notes (`POST /pages/:id/ai/summarize`):** Produces concise summary, key points, decisions, and open questions across `document` and `meeting_notes` modes.
3. **Automatic Task Extraction (`POST /pages/:id/ai/extract-tasks`):** Parses checklist items, TODO/ACTION directives, priority (`High`/`Medium`/`Low`), `@assignee` hints, and due hints, with one-click Tiptap checklist block insertion in UI.
4. **AI Writing Assistant (`POST /pages/:id/ai/write`):** Supports `continue`, `rewrite`, `expand`, `shorten`, `fix_grammar`, and `change_tone` (`EDITOR+` role enforced) with one-click insertion into the active page document.
5. **AI Page Organization (`POST /pages/:id/ai/organize`):** Recommends best cycle-safe accessible parent page, topic tags, and synopsis, with one-click move when `EDITOR+`.
6. **Token Budgeting & Quota Enforcement (`GET /workspaces/:id/ai/usage`):** Tracks `promptTokens`, `completionTokens`, `totalTokens`, `estimatedCostUsd`, and `latencyMs` in `ai_usage_logs` and enforces `AI_DAILY_TOKEN_LIMIT` (`429 RATE_LIMITED`).

---

## 3. Technical Architecture
- Follows [ADR-011](../decisions/ADR-011-pgvector-rag-and-provider-abstraction.md).
- Chunker (`ai.chunking.ts`) -> 384-dim Embedder (`ai.embeddings.ts`) -> PostgreSQL HNSW vector index (`ai.vector.ts`) -> Provider (`AiProvider`: `OpenAiCompatibleProvider` when `AI_API_KEY` is provided, deterministic extractive engine otherwise) -> Grounding Scorer (`evaluateRagGrounding`) & Audit Logger (`ai_usage_logs`).

---

## 4. Database Specification
- **`page_chunks`:** `id`, `workspace_id` (FK Cascade), `page_id` (FK Cascade), `chunk_index` (unique per page), `heading`, `content`, `token_count`, `content_hash`, `embedding vector(384)` (indexed via `HNSW vector_cosine_ops`).
- **`ai_usage_logs`:** `id`, `workspace_id` (FK Cascade), `user_id` (FK Cascade), `operation`, `provider`, `model`, `prompt_tokens`, `completion_tokens`, `total_tokens`, `estimated_cost_usd`, `latency_ms`, `created_at`.

---

## 5. API Specification
Synchronized in [docs/api/openapi.yaml](../../api/openapi.yaml):
- `POST /api/v1/workspaces/:workspaceId/ai/ask` (`VIEWER+`)
- `GET /api/v1/workspaces/:workspaceId/ai/usage` (`VIEWER+`)
- `POST /api/v1/workspaces/:workspaceId/ai/reindex` (`ADMIN+`)
- `POST /api/v1/pages/:pageId/ai/index` (`EDITOR+`)
- `POST /api/v1/pages/:pageId/ai/summarize` (`VIEWER+`)
- `POST /api/v1/pages/:pageId/ai/extract-tasks` (`VIEWER+`)
- `POST /api/v1/pages/:pageId/ai/write` (`EDITOR+`)
- `POST /api/v1/pages/:pageId/ai/organize` (`VIEWER+`)

---

## 6. Frontend Specification
- `frontend/src/features/ai/`: `ai.api.ts`, `useAi.ts`, `AiPageAssistantPanel.tsx`, `WorkspaceRagPanel.tsx`.
- Embedded seamlessly inside `PageCollaborationPanel.tsx` (`Comments | History | AI` tab + `AI Assistant` toolbar button in `PageDetailPage.tsx`) and `SearchPage.tsx` (`Keyword Search | Ask AI (RAG)` mode toggle).

---

## 7. Security & Privacy
- Vector search `WHERE` clause guarantees `p.is_archived = false` AND `(p.visibility <> 'RESTRICTED' OR creator OR OWNER OR explicit PagePermission)`.
- Page-scoped `write` and `index` require `EDITOR+` via `createRequirePageRole` (`VIEWER` receives `403 FORBIDDEN`).
- Protected by `aiRateLimiter` (`rateLimit.ts`) and daily workspace token quotas (`429 RATE_LIMITED`).

---

## 8. Testing Specification
- Unit tests: `backend/tests/unit/aiEngine.test.ts`
- PostgreSQL `pgvector` Integration & ACL Isolation tests: `backend/tests/integration/ai.routes.test.ts`
- Frontend Vitest UI flow tests: `frontend/src/__tests__/AiFlows.test.tsx`
- Multi-user Playwright E2E spec: `e2e/ai.spec.ts`

---

## 9. Release Information
- **Phase Version:** `1.0.0`
- **Git Branch:** `feature/ai-pgvector`
- **Related Issue:** `#30`
- **Target Branch:** `develop`
- **Pull Request:** `#31` (`https://github.com/prabhanjansp/workspace/pull/31`)
- **Merge Commit:** `3d76903b500bb2aed92467bbcc7fc76d469eb0bf` (`2026-12-31T18:59:44Z`)
