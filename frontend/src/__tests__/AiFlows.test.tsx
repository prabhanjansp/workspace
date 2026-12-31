import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPageAssistantPanel } from '../features/ai/AiPageAssistantPanel';
import { SearchPage } from '../features/search/SearchPage';

function jsonResponse(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({ success: true, data, message: 'OK' }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('Phase 13 AI Assistant & pgvector RAG UI Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('runs page summarization, task extraction, and writing assistant insertions', async () => {
    const insertedParagraphs: string[] = [];
    const insertedTasks: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/ai/summarize')) {
        return jsonResponse({
          pageId: 'p1',
          mode: 'meeting_notes',
          summary: 'Meeting Notes for Sprint Review: Approved HNSW index.',
          keyPoints: ['Reviewed pgvector similarity latency'],
          decisions: ['Confirmed vector_cosine_ops HNSW index'],
          openQuestions: ['What is the daily quota cap?'],
          provider: 'deterministic',
          model: 'local-extractive-v1',
          tokensUsed: 95,
        });
      }
      if (url.includes('/ai/write')) {
        return jsonResponse({
          pageId: 'p1',
          mode: 'continue',
          generatedText: 'Automated rollout steps include healthcheck gates.',
          paragraphs: ['Automated rollout steps include healthcheck gates.'],
          provider: 'deterministic',
          model: 'local-extractive-v1',
          tokensUsed: 80,
        });
      }
      if (url.includes('/ai/extract-tasks')) {
        return jsonResponse({
          pageId: 'p1',
          tasks: [
            {
              title: 'Verify HNSW index latency',
              priority: 'High',
              assigneeHint: 'ada',
              dueHint: 'Friday',
              sourceExcerpt: '- [ ] Verify HNSW index latency',
            },
          ],
          provider: 'deterministic',
          model: 'local-extractive-v1',
          tokensUsed: 60,
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <AiPageAssistantPanel
          workspaceId="w1"
          pageId="p1"
          canEdit
          onInsertParagraphs={async (p) => {
            insertedParagraphs.push(...p);
          }}
          onInsertTasks={async (t) => {
            insertedTasks.push(...t);
          }}
        />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: /Meeting Notes/i }));
    await user.click(screen.getByRole('button', { name: /Summarize Meeting/i }));
    expect(await screen.findByText(/Approved HNSW index/i)).toBeInTheDocument();
    expect(screen.getByText(/Confirmed vector_cosine_ops/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Write$/i }));
    await user.click(screen.getByRole('button', { name: /Generate Draft/i }));
    expect(await screen.findByText(/Automated rollout steps/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Insert into Document/i }));
    await waitFor(() => expect(insertedParagraphs).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: /^Tasks$/i }));
    await user.click(screen.getByRole('button', { name: /Extract Action Tasks/i }));
    expect(await screen.findByText(/Verify HNSW index latency/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Insert as Checklist Block/i }));
    await waitFor(() => expect(insertedTasks).toHaveLength(1));
  });

  it('switches SearchPage to Ask AI (RAG) tab, queries pgvector, and renders cited answer', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/workspaces')) {
        return jsonResponse({
          workspaces: [
            {
              id: 'w1',
              name: 'Engineering HQ',
              slug: 'eng-hq',
              icon: null,
              role: 'OWNER',
              memberCount: 2,
              createdAt: new Date().toISOString(),
            },
          ],
        });
      }
      if (url.includes('/notifications')) {
        return jsonResponse({ notifications: [], unreadCount: 0 });
      }
      if (url.includes('/pages')) {
        return jsonResponse({ tree: [], favorites: [], recentVisited: [], recentModified: [] });
      }
      if (url.includes('/databases')) {
        return jsonResponse({ databases: [] });
      }
      if (url.includes('/ai/usage')) {
        return jsonResponse({
          dailyLimitTokens: 250000,
          tokensUsedToday: 420,
          remainingTokensToday: 249580,
          totalRequestsToday: 3,
          estimatedCostUsdToday: 0,
          provider: 'deterministic',
          model: 'local-extractive-v1',
        });
      }
      if (url.includes('/ai/ask')) {
        return jsonResponse({
          query: 'How does deployment work?',
          answer: 'Based on Deployment Guide [1], Docker migrator runs before backend boots.',
          citations: [
            {
              index: 1,
              pageId: 'p-deploy',
              pageTitle: 'Deployment Guide',
              chunkId: 'c1',
              excerpt: 'Docker migrator runs prisma migrate deploy before API pods shift.',
              similarity: 0.91,
            },
          ],
          groundingScore: 0.89,
          provider: 'deterministic',
          model: 'local-extractive-v1',
          tokensUsed: 140,
          tookMs: 12,
        });
      }
      return jsonResponse({ results: [], counts: { total: 0 }, recentSearches: [], suggestions: [] });
    });

    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/workspace/w1/search']}>
          <Routes>
            <Route path="/workspace/:workspaceId/search" element={<SearchPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('tab', { name: /Ask AI \(RAG\)/i }));
    const askInput = await screen.findByLabelText(/Ask AI question across workspace/i);
    await user.type(askInput, 'How does deployment work?');
    await user.click(screen.getByRole('button', { name: /^Ask AI$/i }));

    expect(
      await screen.findByText(/Docker migrator runs before backend boots/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Grounding: 89%/i)).toBeInTheDocument();
    expect(screen.getByText(/\[1\] Deployment Guide/i)).toBeInTheDocument();
  });
});
