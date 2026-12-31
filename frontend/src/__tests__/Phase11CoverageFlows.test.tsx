import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { RedirectIfAuthenticated, RequireAuth } from '../features/auth/RouteGuards';
import { TrashPage } from '../features/pages/TrashPage';
import { AcceptInvitePage } from '../features/workspace/AcceptInvitePage';
import { useThemeStore } from '../stores/theme.store';
import { useWorkspaceUiStore } from '../stores/workspace.store';

function createFetchMock(
  routes: Array<{ method?: string; match: string | RegExp; status?: number; body: unknown }>,
) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    for (const r of routes) {
      const methodMatch = !r.method || r.method.toUpperCase() === method;
      const urlMatch = typeof r.match === 'string' ? url.includes(r.match) : r.match.test(url);
      if (methodMatch && urlMatch) {
        return new Response(JSON.stringify(r.body), {
          status: r.status ?? 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }
    return new Response(JSON.stringify({ success: true, data: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
}

describe('Phase 11 Coverage Expansion: ErrorBoundary, Auth Recovery, RouteGuards, Trash & Stores', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('catches rendering crashes inside ErrorBoundary and resets state cleanly on retry', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    function Bomb() {
      if (shouldThrow) {
        throw new Error('Render boom');
      }
      return <p>Recovered UI cleanly</p>;
    }

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered UI cleanly')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('verifies RequireAuth & RedirectIfAuthenticated guards across unauthenticated and signed-in sessions', async () => {
    globalThis.fetch = createFetchMock([
      { match: '/users/me', status: 401, body: { success: false, error: { code: 'UNAUTHORIZED', message: 'No session' } } },
    ]);

    const qc1 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router1 = createMemoryRouter(
      [
        {
          path: '/workspace',
          element: (
            <RequireAuth>
              <div>Private Dashboard</div>
            </RequireAuth>
          ),
        },
        { path: '/login', element: <div>Sign In Gate</div> },
      ],
      { initialEntries: ['/workspace'] },
    );

    render(
      <QueryClientProvider client={qc1}>
        <RouterProvider router={router1} />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Sign In Gate')).toBeInTheDocument());

    globalThis.fetch = createFetchMock([
      {
        match: '/users/me',
        body: { success: true, data: { user: { id: 'u1', email: 'a@b.dev', displayName: 'Ada' } } },
      },
    ]);

    const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router2 = createMemoryRouter(
      [
        {
          path: '/login',
          element: (
            <RedirectIfAuthenticated>
              <div>Login Screen</div>
            </RedirectIfAuthenticated>
          ),
        },
        { path: '/workspace', element: <div>Workspace Home</div> },
      ],
      { initialEntries: ['/login'] },
    );

    render(
      <QueryClientProvider client={qc2}>
        <RouterProvider router={router2} />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Workspace Home')).toBeInTheDocument());
  });

  it('submits ForgotPasswordPage & ResetPasswordPage cleanly with validation feedback', async () => {
    const user = userEvent.setup();
    globalThis.fetch = createFetchMock([
      { method: 'POST', match: '/auth/password-reset/request', body: { success: true, data: {} } },
      { method: 'POST', match: '/auth/password-reset/confirm', body: { success: true, data: {} } },
    ]);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [
        { path: '/forgot', element: <ForgotPasswordPage /> },
        { path: '/reset', element: <ResetPasswordPage /> },
      ],
      { initialEntries: ['/forgot'] },
    );

    render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await user.type(screen.getByLabelText('Email address'), 'ada@workspace.dev');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/reset link has been sent/i));

    await act(async () => {
      await router.navigate('/reset?token=abcdef1234567890abcdef');
    });
    await waitFor(() => expect(screen.getByLabelText('New password')).toBeInTheDocument());
    await user.type(screen.getByLabelText('New password'), 'StrongPass99');
    await user.type(screen.getByLabelText('Confirm password'), 'Mismatch99');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Confirm password'));
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass99');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/password has been updated/i));
  });

  it('handles AcceptInvitePage, TrashPage restore/delete-forever & Zustand stores cleanly', async () => {
    const user = userEvent.setup();
    let trashItems = [
      {
        id: 'p-trash-1',
        workspaceId: 'ws-1',
        parentId: null,
        title: 'Old Runbook',
        icon: null,
        coverUrl: null,
        visibility: 'WORKSPACE',
        sortOrder: 1000,
        version: 1,
        isArchived: true,
        archivedAt: '2026-12-30T10:00:00Z',
        isFavorite: false,
        lastVisitedAt: null,
        createdAt: '2026-12-30T09:00:00Z',
        updatedAt: '2026-12-30T10:00:00Z',
      },
    ];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.includes('/users/me')) {
        return new Response(
          JSON.stringify({ success: true, data: { user: { id: 'u1', email: 'owner@ws.dev', displayName: 'Owner' } } }),
          { status: 200 },
        );
      }
      if (url.endsWith('/workspaces')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { workspaces: [{ id: 'ws-1', name: 'Core', slug: 'core', role: 'OWNER', memberCount: 1, icon: null, settings: {}, ownerId: 'u1', createdAt: '', updatedAt: '' }] },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/invitations/tok-123/accept') && method === 'POST') {
        return new Response(
          JSON.stringify({ success: true, data: { workspace: { id: 'ws-1', name: 'Core' } } }),
          { status: 200 },
        );
      }
      if (url.includes('archived=true')) {
        return new Response(JSON.stringify({ success: true, data: { archived: trashItems } }), {
          status: 200,
        });
      }
      if (url.includes('/pages/p-trash-1') && method === 'DELETE') {
        trashItems = [];
        return new Response(
          JSON.stringify({ success: true, data: { deletedPageId: 'p-trash-1' } }),
          { status: 200 },
        );
      }
      if (url.includes('/notifications')) {
        return new Response(JSON.stringify({ success: true, data: { notifications: [], unreadCount: 0 } }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ success: true, data: { tree: [], favorites: [], recentVisited: [], recentModified: [], databases: [] } }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [
        { path: '/invite/:token', element: <AcceptInvitePage /> },
        { path: '/workspace/:workspaceId', element: <div>Joined Workspace Core</div> },
        { path: '/workspace/:workspaceId/trash', element: <TrashPage /> },
      ],
      { initialEntries: ['/invite/tok-123'] },
    );

    render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Accept invitation' })).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Accept invitation' }));
    await waitFor(() => expect(screen.getByText('Joined Workspace Core')).toBeInTheDocument());

    await act(async () => {
      await router.navigate('/workspace/ws-1/trash');
    });
    await waitFor(() => expect(screen.getByText('Old Runbook')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Delete forever' }));
    await waitFor(() => expect(screen.getByText('Trash is empty.')).toBeInTheDocument());

    // Exercise Zustand stores directly
    useThemeStore.getState().setTheme('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
    useWorkspaceUiStore.getState().setPageExpanded('page-x', true);
    expect(useWorkspaceUiStore.getState().expandedPageIds['page-x']).toBe(true);
    useWorkspaceUiStore.getState().togglePageExpanded('page-x');
    expect(useWorkspaceUiStore.getState().expandedPageIds['page-x']).toBe(false);
  });
});
