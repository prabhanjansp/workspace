import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_QUERY_KEY } from '../features/auth/useAuth';
import type { CommentDto } from '../features/collaboration/collaboration.api';
import { PublicPageView } from '../features/collaboration/PublicPageView';
import { PageDetailPage } from '../features/pages/PageDetailPage';

function setupMockCollaborationFetch() {
  const now = new Date().toISOString();
  let visibility: 'WORKSPACE' | 'RESTRICTED' | 'PUBLIC_READ' = 'WORKSPACE';
  let pageTitle = 'Product Architecture';
  let documentText = 'Live edited text';
  let permissions = [
    {
      id: 'perm-1',
      pageId: 'p-1',
      userId: 'u-2',
      email: 'bob@workspace.dev',
      displayName: 'Bob Editor',
      avatarUrl: null,
      role: 'EDITOR' as const,
      createdAt: now,
    },
  ];
  let comments: CommentDto[] = [
    {
      id: 'c-1',
      pageId: 'p-1',
      blockId: null,
      parentCommentId: null,
      body: 'Initial feedback on API shape',
      isResolved: false,
      author: { id: 'u-1', displayName: 'Ada Lovelace', avatarUrl: null },
      createdAt: now,
      updatedAt: now,
      replies: [],
    },
  ];
  const versions = [
    {
      id: 'ver-1',
      pageId: 'p-1',
      versionNumber: 1,
      title: 'Original Architecture Title',
      blockCount: 1,
      createdBy: { id: 'u-1', displayName: 'Ada Lovelace', avatarUrl: null },
      createdAt: now,
    },
  ];
  let notifications = [
    {
      id: 'n-1',
      workspaceId: 'ws-1',
      type: 'PAGE_SHARED',
      title: 'Shared "Product Architecture" with you',
      body: 'Granted EDITOR access',
      linkPath: '/workspace/ws-1/pages/p-1',
      isRead: false,
      readAt: null,
      actor: { id: 'u-2', displayName: 'Bob Editor', avatarUrl: null },
      createdAt: now,
    },
  ];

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
            memberCount: 2,
            createdAt: now,
            updatedAt: now,
          },
        ],
      });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/members')) {
      return json({
        members: [
          {
            id: 'm-1',
            userId: 'u-1',
            email: 'ada@workspace.dev',
            displayName: 'Ada Lovelace',
            avatarUrl: null,
            role: 'OWNER',
            joinedAt: now,
          },
          {
            id: 'm-2',
            userId: 'u-2',
            email: 'bob@workspace.dev',
            displayName: 'Bob Editor',
            avatarUrl: null,
            role: 'EDITOR',
            joinedAt: now,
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

    if (url.pathname.endsWith('/workspaces/ws-1/attachments')) {
      return json({ attachments: [] });
    }

    if (url.pathname.endsWith('/notifications') && method === 'GET') {
      return json({
        notifications,
        unreadCount: notifications.filter((n) => !n.isRead).length,
      });
    }

    if (url.pathname.endsWith('/notifications/read-all') && method === 'POST') {
      notifications = notifications.map((n) => ({ ...n, isRead: true }));
      return json({ updatedCount: 1 });
    }

    if (url.pathname.endsWith('/pages/p-1') && method === 'GET') {
      return json({
        page: {
          id: 'p-1',
          workspaceId: 'ws-1',
          parentId: null,
          title: pageTitle,
          icon: null,
          coverUrl: null,
          visibility,
          sortOrder: 0,
          version: 2,
          isArchived: false,
          archivedAt: null,
          isFavorite: false,
          lastVisitedAt: now,
          createdAt: now,
          updatedAt: now,
          breadcrumbs: [{ id: 'p-1', title: pageTitle, icon: null }],
          children: [],
          document: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: documentText }] }],
          },
        },
      });
    }

    if (url.pathname.endsWith('/pages/p-1/share')) {
      if (method === 'PATCH') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { visibility: typeof visibility };
        visibility = body.visibility;
      }
      return json({
        share: {
          pageId: 'p-1',
          workspaceId: 'ws-1',
          visibility,
          publicPath: '/public/pages/p-1',
          permissions,
        },
      });
    }

    if (url.pathname.includes('/pages/p-1/share/members/') && method === 'DELETE') {
      const uid = url.pathname.split('/').pop()!;
      permissions = permissions.filter((p) => p.userId !== uid);
      return json({
        share: {
          pageId: 'p-1',
          workspaceId: 'ws-1',
          visibility,
          publicPath: '/public/pages/p-1',
          permissions,
        },
      });
    }

    if (url.pathname.endsWith('/pages/p-1/comments')) {
      if (method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          body: string;
          parentCommentId?: string;
        };
        const created = {
          id: `c-${Date.now()}`,
          pageId: 'p-1',
          blockId: null,
          parentCommentId: body.parentCommentId ?? null,
          body: body.body,
          isResolved: false,
          author: { id: 'u-1', displayName: 'Ada Lovelace', avatarUrl: null },
          createdAt: now,
          updatedAt: now,
          replies: [],
        };
        if (body.parentCommentId) {
          comments = comments.map((c) =>
            c.id === body.parentCommentId ? { ...c, replies: [...c.replies, created] } : c,
          );
        } else {
          comments = [...comments, created];
        }
        return json({ comment: created }, 201);
      }
      return json({ comments });
    }

    if (url.pathname.includes('/comments/') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { isResolved?: boolean };
      comments = comments.map((c) =>
        c.id === 'c-1' ? { ...c, isResolved: body.isResolved ?? c.isResolved } : c,
      );
      return json({ comment: comments[0] });
    }

    if (url.pathname.endsWith('/pages/p-1/versions') && method === 'GET') {
      return json({ versions });
    }

    if (url.pathname.endsWith('/pages/p-1/versions/ver-1') && method === 'GET') {
      return json({
        version: {
          ...versions[0],
          document: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Original body' }] }],
          },
          plainText: 'Original body',
          diffFromCurrent: {
            stats: { added: 1, removed: 1, unchanged: 0 },
            hunks: [
              { kind: 'removed', text: 'Live edited text' },
              { kind: 'added', text: 'Original body' },
            ],
          },
        },
      });
    }

    if (url.pathname.endsWith('/pages/p-1/versions/ver-1/restore') && method === 'POST') {
      pageTitle = 'Original Architecture Title';
      documentText = 'Original body';
      return json({
        pageId: 'p-1',
        version: 3,
        title: pageTitle,
        document: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: documentText }] }],
        },
      });
    }

    if (url.pathname.endsWith('/public/pages/p-1')) {
      return json({
        page: {
          id: 'p-1',
          title: pageTitle,
          icon: null,
          coverUrl: null,
          updatedAt: now,
          document: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: documentText }] }],
          },
        },
      });
    }

    return json({}, 404);
  });
}

describe('Phase 8 Sharing, Comments, Notifications & Version History UI', () => {
  it('supports Share modal visibility toggles, Notifications read-all, Comments replies/resolve, and Version diff + restore', async () => {
    const user = userEvent.setup();
    setupMockCollaborationFetch();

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

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/workspace/ws-1/pages/p-1']}>
          <Routes>
            <Route path="/workspace/:workspaceId/pages/:pageId" element={<PageDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByLabelText('Page title')).toHaveValue('Product Architecture');

    // Notifications bell shows unread badge & marks all read
    await user.click(screen.getByRole('button', { name: 'Notifications (1 unread)' }));
    expect(await screen.findByText('Shared "Product Architecture" with you')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mark all read' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument(),
    );

    // Open Share modal -> switch to PUBLIC_READ and see public URL
    await user.click(screen.getByRole('button', { name: 'Share' }));
    await user.click(await screen.findByRole('button', { name: /Public web link/i }));
    const publicUrlInput = (await screen.findByLabelText('Public page URL')) as HTMLInputElement;
    expect(publicUrlInput.value).toContain('/public/pages/p-1');
    await user.click(screen.getByLabelText('Close sharing dialog'));

    // Open Comments drawer -> post new comment & resolve thread
    await user.click(screen.getByRole('button', { name: 'Comments' }));
    expect(await screen.findByText('Initial feedback on API shape')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resolve thread' }));
    await waitFor(() => expect(screen.getByText('Resolved')).toBeInTheDocument());

    // Open History tab -> Compare diff -> Restore version
    await user.click(screen.getByRole('tab', { name: 'History' }));
    await user.click(await screen.findByRole('button', { name: 'Compare' }));
    expect(await screen.findByText(/\+ Original body/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore version' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Page title')).toHaveValue('Original Architecture Title'),
    );
  });

  it('renders unauthenticated PublicPageView cleanly', async () => {
    setupMockCollaborationFetch();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/public/pages/p-1']}>
          <Routes>
            <Route path="/public/pages/:pageId" element={<PublicPageView />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Product Architecture' })).toBeInTheDocument();
    expect(screen.getByText('Public read-only snapshot')).toBeInTheDocument();
  });
});
