import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_QUERY_KEY } from '../features/auth/useAuth';
import { WorkspaceDashboardPage } from '../features/workspace/WorkspaceDashboardPage';
import { WorkspaceSettingsPage } from '../features/workspace/WorkspaceSettingsPage';

function renderWorkspace(initialRoute: string) {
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
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/workspace" element={<WorkspaceDashboardPage />} />
          <Route path="/workspace/:workspaceId" element={<WorkspaceDashboardPage />} />
          <Route path="/workspace/:workspaceId/settings" element={<WorkspaceSettingsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 2 Workspace Dashboard, Switcher & Settings UI', () => {
  it('renders onboarding prompt when user has no workspaces and creates one via modal', async () => {
    const user = userEvent.setup();
    let workspacesList: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/workspaces') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({ success: true, message: 'ok', data: { workspaces: workspacesList } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/workspaces') && init?.method === 'POST') {
        const created = {
          id: 'ws-1',
          name: 'Product Ops',
          slug: 'product-ops',
          icon: 'rocket',
          ownerId: 'u-1',
          settings: { defaultRole: 'EDITOR' },
          role: 'OWNER',
          memberCount: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        workspacesList = [created];
        return new Response(
          JSON.stringify({ success: true, message: 'created', data: { workspace: created } }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/pages')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { tree: [], favorites: [], recentVisited: [], recentModified: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/users/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'u-1',
                email: 'ada@workspace.dev',
                displayName: 'Ada Lovelace',
                avatarUrl: null,
                themePreference: 'light',
                createdAt: new Date().toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWorkspace('/workspace');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Create your first workspace/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /New workspace/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Workspace name/i), 'Product Ops');
    await user.click(screen.getByRole('button', { name: /Create workspace/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Product Ops' })).toBeInTheDocument();
    });
  });

  it('shows read-only workspace settings notice for VIEWER role and hides invite form', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/workspaces')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              workspaces: [
                {
                  id: 'ws-view',
                  name: 'Read Only Hub',
                  slug: 'read-only-hub',
                  icon: 'book',
                  ownerId: 'u-owner',
                  settings: { defaultRole: 'VIEWER' },
                  role: 'VIEWER',
                  memberCount: 2,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/pages')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { tree: [], favorites: [], recentVisited: [], recentModified: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/members')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              members: [
                {
                  id: 'm-1',
                  userId: 'u-1',
                  email: 'ada@workspace.dev',
                  displayName: 'Ada Lovelace',
                  avatarUrl: null,
                  role: 'VIEWER',
                  joinedAt: new Date().toISOString(),
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/pages')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { tree: [], favorites: [], recentVisited: [], recentModified: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/users/me')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: 'u-1',
                email: 'ada@workspace.dev',
                displayName: 'Ada Lovelace',
                avatarUrl: null,
                themePreference: 'light',
                createdAt: new Date().toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    renderWorkspace('/workspace/ws-view/settings');

    await waitFor(() => {
      expect(screen.getByText(/Read-only view/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: /Invite Members/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Danger Zone/i })).not.toBeInTheDocument();
  });
});
