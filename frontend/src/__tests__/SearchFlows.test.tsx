import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_QUERY_KEY } from '../features/auth/useAuth';
import { SearchPage } from '../features/search/SearchPage';
import { WorkspaceDashboardPage } from '../features/workspace/WorkspaceDashboardPage';

function setupMockSearchFetch() {
  const now = new Date().toISOString();
  let recentSearches = [{ query: 'architecture', searchedAt: now }];

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify({ success: true, data }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input.toString();
    const url = new URL(rawUrl, 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.pathname.endsWith('/users/me')) {
      return json({
        user: {
          id: 'u-1',
          email: 'ada@workspace.dev',
          displayName: 'Ada Lovelace',
          avatarUrl: null,
          themePreference: 'light',
          createdAt: now,
        },
      });
    }

    if (url.pathname.endsWith('/workspaces')) {
      return json({
        workspaces: [
          {
            id: 'ws-1',
            name: 'Engineering',
            slug: 'engineering',
            icon: 'compass',
            ownerId: 'u-1',
            settings: {},
            role: 'OWNER',
            memberCount: 1,
            createdAt: now,
            updatedAt: now,
          },
        ],
      });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/pages')) {
      return json({ tree: [], favorites: [], recentVisited: [], recentModified: [] });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/databases')) {
      return json({ databases: [] });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/search/suggestions')) {
      return json({
        recentSearches,
        suggestedPages: [{ id: 'p-1', title: 'GIN Indexing Guide', icon: null, updatedAt: now }],
        suggestedDatabases: [
          { id: 'db-1', title: 'Release Board', defaultView: 'kanban', rowCount: 3 },
        ],
      });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/search/history')) {
      if (method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { query: string };
        recentSearches = [{ query: body.query, searchedAt: now }, ...recentSearches];
        return json({ entry: recentSearches[0] }, 201);
      }
      if (method === 'DELETE') {
        recentSearches = [];
        return json({ removedCount: 1 });
      }
    }

    if (url.pathname.endsWith('/workspaces/ws-1/search')) {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const type = url.searchParams.get('type') ?? 'all';
      const allResults = [
        {
          kind: 'page' as const,
          id: 'p-1',
          workspaceId: 'ws-1',
          title: 'GIN Indexing Guide',
          icon: null,
          snippet: [
            { text: 'PostgreSQL ', highlighted: false },
            { text: 'indexing', highlighted: true },
            { text: ' speeds up document search', highlighted: false },
          ],
          rank: 0.92,
          isArchived: false,
          updatedAt: now,
        },
        {
          kind: 'record' as const,
          rowId: 'r-1',
          databaseId: 'db-1',
          databaseTitle: 'Release Board',
          workspaceId: 'ws-1',
          title: 'Optimize Search Ranking',
          matchedProperty: 'Name',
          snippet: [
            { text: 'Name: Optimize Search ', highlighted: false },
            { text: 'Ranking', highlighted: true },
          ],
          rank: 0.65,
          updatedAt: now,
        },
      ].filter((item) => {
        const typeMatches =
          type === 'all' ||
          (type === 'pages' && item.kind === 'page') ||
          (type === 'records' && item.kind === 'record');
        const textMatches =
          item.title.toLowerCase().includes(q) ||
          item.snippet.some((s) => s.text.toLowerCase().includes(q));
        return typeMatches && textMatches;
      });

      return json({
        query: q,
        type,
        results: allResults,
        counts: {
          total: allResults.length,
          pages: allResults.filter((r) => r.kind === 'page').length,
          databases: 0,
          records: allResults.filter((r) => r.kind === 'record').length,
          workspace: 0,
        },
        tookMs: 4,
      });
    }

    return json({}, 404);
  });
}

function renderWithQuery(initialEntry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(AUTH_QUERY_KEY, {
    id: 'u-1',
    email: 'ada@workspace.dev',
    displayName: 'Ada Lovelace',
    avatarUrl: null,
    themePreference: 'light',
    createdAt: new Date().toISOString(),
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/workspace/:workspaceId" element={<WorkspaceDashboardPage />} />
          <Route path="/workspace/:workspaceId/search" element={<SearchPage />} />
          <Route
            path="/workspace/:workspaceId/pages/:pageId"
            element={<div>Navigated to Page p-1</div>}
          />
          <Route
            path="/workspace/:workspaceId/databases/:databaseId"
            element={<div>Navigated to Database db-1</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 7 Command Palette & Search Page UI', () => {
  it('opens Command Palette with Ctrl/Cmd+K, shows suggestions & recent searches, searches ranked matches, and navigates on Enter', async () => {
    const user = userEvent.setup();
    setupMockSearchFetch();
    renderWithQuery('/workspace/ws-1');

    await screen.findByRole('heading', { name: 'Engineering' });

    // Open palette via Ctrl+K
    await user.keyboard('{Control>}k{/Control}');
    const searchInput = await screen.findByLabelText('Search workspace');

    expect(screen.getByText('architecture')).toBeInTheDocument();
    expect(screen.getByText('Release Board')).toBeInTheDocument();

    // Type search query & verify highlighted snippet + Enter navigation
    await user.type(searchInput, 'indexing');
    await waitFor(() =>
      expect(screen.getByText('PostgreSQL', { exact: false })).toBeInTheDocument(),
    );

    await user.keyboard('{Enter}');
    expect(await screen.findByText('Navigated to Page p-1')).toBeInTheDocument();
  });

  it('supports SearchPage category filtering and clearing recent searches', async () => {
    const user = userEvent.setup();
    setupMockSearchFetch();
    renderWithQuery('/workspace/ws-1/search?q=ranking');

    await screen.findByText('Optimize Search Ranking');
    await user.click(screen.getByRole('button', { name: 'Pages' }));
    expect(screen.queryByText('Optimize Search Ranking')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Database Records' }));
    expect(await screen.findByText('Optimize Search Ranking')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear history' }));
    await waitFor(() => expect(screen.queryByText('architecture')).not.toBeInTheDocument());
  });
});
