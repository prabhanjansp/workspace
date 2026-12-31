import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';
import { chunkPageContent, estimateTokenCount } from '../../src/modules/ai/ai.chunking.js';
import {
  computeDeterministicEmbedding,
  cosineSimilarity,
  EMBEDDING_DIM,
  formatPgVectorLiteral,
} from '../../src/modules/ai/ai.embeddings.js';
import {
  DeterministicAiProvider,
  estimateCostUsd,
  evaluateRagGrounding,
} from '../../src/modules/ai/ai.provider.js';

describe('Phase 13 AI Engine, Chunking, Embeddings & Evaluation', () => {
  it('chunks long markdown-like documents deterministically with SHA-256 hashes', () => {
    const body = Array.from(
      { length: 25 },
      (_, i) =>
        `Paragraph ${i + 1}: Architecture decisions cover PostgreSQL indexing, session security, and collaborative syncing.`,
    ).join('\n');

    const chunks = chunkPageContent('Architecture Handbook', body, 400, 80);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0]!.chunkIndex).toBe(0);
    expect(chunks[0]!.heading).toBe('Architecture Handbook');
    expect(chunks[0]!.tokenCount).toBe(estimateTokenCount(chunks[0]!.content));
    expect(chunks[0]!.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces L2-normalized 384-dim embeddings with meaningful cosine similarity', () => {
    const vAuth1 = computeDeterministicEmbedding('Cookie session revocation security token rotation');
    const vAuth2 = computeDeterministicEmbedding('Rotating HTTP cookie session tokens securely');
    const vRecipe = computeDeterministicEmbedding('Chocolate cake flour sugar oven baking recipe');

    expect(vAuth1).toHaveLength(EMBEDDING_DIM);
    expect(cosineSimilarity(vAuth1, vAuth1)).toBeCloseTo(1, 3);
    expect(cosineSimilarity(vAuth1, vAuth2)).toBeGreaterThan(cosineSimilarity(vAuth1, vRecipe));

    const vectorLiteral = formatPgVectorLiteral(vAuth1);
    expect(vectorLiteral.startsWith('[')).toBe(true);
    expect(vectorLiteral.endsWith(']')).toBe(true);
    expect(vectorLiteral.split(',')).toHaveLength(EMBEDDING_DIM);
  });

  it('summarizes documents and meeting notes while detecting decisions and open questions', async () => {
    const provider = new DeterministicAiProvider();
    const res = await provider.summarize({
      title: 'Q2 Architecture Sync',
      mode: 'meeting_notes',
      maxPoints: 4,
      content: [
        'We reviewed PostgreSQL pgvector indexing latency across workspaces.',
        'Decision: Confirmed HNSW index using vector_cosine_ops for retrieval.',
        'Can we keep daily workspace AI token budgets capped at 250k tokens?',
        'Implemented rate limiting and audit logging across endpoints.',
      ].join('\n'),
    });

    expect(res.data.summary).toContain('Q2 Architecture Sync');
    expect(res.data.keyPoints.length).toBeGreaterThan(0);
    expect(res.data.decisions.some((d) => d.includes('HNSW'))).toBe(true);
    expect(res.data.openQuestions.some((q) => q.includes('?'))).toBe(true);
    expect(res.totalTokens).toBeGreaterThan(0);
  });

  it('extracts deduplicated structured tasks with priority, assignee, and due hints', async () => {
    const provider = new DeterministicAiProvider();
    const extracted = await provider.extractTasks({
      title: 'Launch Readiness',
      maxTasks: 10,
      content: [
        '- [ ] Urgent: Finalize TLS proxy certificate rotation @ada by Friday',
        'TODO: Audit pgvector ACL query performance',
        '- [ ] Urgent: Finalize TLS proxy certificate rotation @ada by Friday',
        'Optional: Update theme screenshot banner later',
      ].join('\n'),
    });

    expect(extracted.data).toHaveLength(3);
    expect(extracted.data[0]!.priority).toBe('High');
    expect(extracted.data[0]!.assigneeHint).toBe('ada');
    expect(extracted.data[0]!.dueHint?.toLowerCase()).toBe('friday');
    expect(extracted.data[2]!.priority).toBe('Low');
  });

  it('supports writing assistant modes, page organization scoring, and RAG grounding checks', async () => {
    const provider = new DeterministicAiProvider();
    const write = await provider.writeAssist({
      title: 'Incident Runbook',
      mode: 'change_tone',
      tone: 'technical',
      content: 'Restart backend pods gracefully after verifying DB health.',
    });
    expect(write.data.generatedText).toContain('Engineering Specification:');

    const org = await provider.organizePage({
      pageId: 'p-target',
      title: 'PostgreSQL Backup Strategy',
      content: 'Automated pg_dump snapshots, WAL archiving, and PITR restore drills.',
      maxSuggestions: 3,
      candidates: [
        {
          id: 'p-infra',
          title: 'Infrastructure & PostgreSQL Operations',
          plainText: 'Docker compose, database backups, pg_dump restore verification, monitoring.',
        },
        {
          id: 'p-brand',
          title: 'Typography & Terracotta Palette',
          plainText: 'Inter font, Warm Stone colors, CSS spacing rules.',
        },
      ],
    });
    expect(org.data.suggestedParentId).toBe('p-infra');
    expect(org.data.suggestedTags.length).toBeGreaterThan(0);

    const rag = await provider.answerRag({
      query: 'How are backups verified?',
      citations: [
        {
          index: 1,
          pageId: 'p-infra',
          pageTitle: 'Infrastructure & PostgreSQL Operations',
          chunkId: 'c1',
          excerpt: 'Automated pg_dump snapshots and quarterly restore verification drills.',
          similarity: 0.88,
        },
      ],
    });
    const grounding = evaluateRagGrounding(rag.data, [
      {
        index: 1,
        pageId: 'p-infra',
        pageTitle: 'Infrastructure & PostgreSQL Operations',
        chunkId: 'c1',
        excerpt: 'Automated pg_dump snapshots and quarterly restore verification drills.',
        similarity: 0.88,
      },
    ]);
    expect(grounding).toBeGreaterThan(0.5);
    expect(estimateCostUsd('local-extractive-v1', 100, 50)).toBe(0);
    expect(estimateCostUsd('gpt-4o-mini', 1000, 500)).toBeGreaterThan(0);
  });

  it('validates AI provider and daily token quota settings in env schema', () => {
    const parsed = loadEnv({
      AI_PROVIDER: 'deterministic',
      AI_DAILY_TOKEN_LIMIT: '50000',
    });
    expect(parsed.AI_PROVIDER).toBe('deterministic');
    expect(parsed.AI_DAILY_TOKEN_LIMIT).toBe(50000);
  });

  it('extracts inline checklist and TODO tasks even from flattened single-line plainText', async () => {
    const provider = new DeterministicAiProvider();
    const extracted = await provider.extractTasks({
      title: 'Flattened Notes',
      maxTasks: 5,
      content:
        'Decision: Agreed on nightly snapshots. Can we schedule restore drills? - [ ] Critical: Automate pg_dump backup verification @devops by Friday TODO: Rotate standby keys @sre',
    });

    expect(extracted.data).toHaveLength(2);
    expect(extracted.data[0]!.priority).toBe('High');
    expect(extracted.data[0]!.assigneeHint).toBe('devops');
    expect(extracted.data[0]!.dueHint?.toLowerCase()).toBe('friday');
    expect(extracted.data[1]!.assigneeHint).toBe('sre');
  });
});
