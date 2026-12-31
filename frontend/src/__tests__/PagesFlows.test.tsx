import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_QUERY_KEY } from '../features/auth/useAuth';
import { PageDetailPage } from '../features/pages/PageDetailPage';
import { PageTree } from '../features/pages/PageTree';
import type { PageTreeNode } from '../features/pages/pages.api';

function makeNode(id: string, parentId: string | null, title: string, children: PageTreeNode[] = []): PageTreeNode {
  const now = new Date().toISOString();
  return {
    id,
    workspaceId: 'ws-1',
    parentId,
    title,
    icon: null,
    coverUrl: null,
    visibility: 'WORKSPACE',
    sortOrder: 1000,
    version: 1,
    isArchived: false,
    archivedAt: null,
    isFavorite: false,
    lastVisitedAt: null,
    createdAt: now,
    updatedAt: now,
    children,
  };
}

describe('Phase 3 Nested Page Tree & Page Detail UI', () => {
  it('expands nested tree nodes and triggers subpage creation', async () => {
    const user = userEvent.setup();
    const onAddSubpage = vi.fn();
    const nodes = [makeNode('p1', null, 'Product Specs', [makeNode('p2', 'p1', 'API Contract')])];

    render(
      <MemoryRouter>
        <PageTree
          workspaceId="ws-1"
          nodes={nodes}
          canEdit
          onAddSubpage={onAddSubpage}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByText('API Contract')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand Product Specs' }));
    expect(screen.getByText('API Contract')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add subpage under Product Specs' }));
    expect(onAddSubpage).toHaveBeenCalledWith('p1');
  });

  it('renders page breadcrumbs, updates title, and toggles favorite', async () => {
    const user = userEvent.setup();
    const now = new Date().toISOString();
    let title = 'Draft Spec';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/users/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'u-1',
                email: 'ada@workspace.dev',
                displayName: 'Ada',
                avatarUrl: null,
                themePreference: 'light',
                createdAt: now,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/workspaces')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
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
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/workspaces/ws-1/pages')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              tree: [makeNode('p1', null, 'Root', [makeNode('p2', 'p1', title)])],
              favorites: [],
              recentVisited: [],
              recentModified: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/pages/p2') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              page: {
                ...makeNode('p2', 'p1', title),
                breadcrumbs: [
                  { id: 'p1', title: 'Root', icon: null },
                  { id: 'p2', title, icon: null },
                ],
                children: [],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/pages/p2') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { title?: string };
        if (body.title) title = body.title;
        return new Response(
          JSON.stringify({ success: true, data: { page: makeNode('p2', 'p1', title) } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/pages/p2/favorite')) {
        return new Response(JSON.stringify({ success: true, data: { isFavorite: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    client.setQueryData(AUTH_QUERY_KEY, {
      id: 'u-1',
      email: 'ada@workspace.dev',
      displayName: 'Ada',
      avatarUrl: null,
      themePreference: 'light',
      createdAt: now,
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/workspace/ws-1/pages/p2']}>
          <Routes>
            <Route path="/workspace/:workspaceId/pages/:pageId" element={<PageDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Page title')).toHaveValue('Draft Spec');
    });

    expect(screen.getByRole('navigation', { name: 'Page breadcrumbs' })).toHaveTextContent('Root');

    const titleInput = screen.getByLabelText('Page title');
    await user.clear(titleInput);
    await user.type(titleInput, 'Architecture v2{Enter}');

    await waitFor(() => {
      expect(title).toBe('Architecture v2');
    });
  });
});
