import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_QUERY_KEY } from '../features/auth/useAuth';
import { DatabaseDetailPage } from '../features/databases/DatabaseDetailPage';
import type { DatabasePropertyDto, DatabaseRowDto } from '../features/databases/databases.api';

function buildProperties(): DatabasePropertyDto[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'p-name',
      databaseId: 'db-1',
      name: 'Name',
      type: 'TEXT',
      options: {},
      sortOrder: 0,
      isPrimary: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-status',
      databaseId: 'db-1',
      name: 'Status',
      type: 'STATUS',
      options: {
        choices: [
          { id: 'todo', label: 'To Do', color: 'neutral' },
          { id: 'in-progress', label: 'In Progress', color: 'accent' },
          { id: 'done', label: 'Done', color: 'success' },
        ],
      },
      sortOrder: 1,
      isPrimary: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-assignee',
      databaseId: 'db-1',
      name: 'Assignee',
      type: 'PERSON',
      options: {},
      sortOrder: 2,
      isPrimary: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-done',
      databaseId: 'db-1',
      name: 'Shipped',
      type: 'CHECKBOX',
      options: {},
      sortOrder: 3,
      isPrimary: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-url',
      databaseId: 'db-1',
      name: 'Spec URL',
      type: 'URL',
      options: {},
      sortOrder: 4,
      isPrimary: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-tags',
      databaseId: 'db-1',
      name: 'Tags',
      type: 'MULTI_SELECT',
      options: {
        choices: [
          { id: 'api', label: 'API', color: 'accent' },
          { id: 'ui', label: 'UI', color: 'success' },
        ],
      },
      sortOrder: 5,
      isPrimary: false,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function setupMockFetch(role: 'OWNER' | 'VIEWER' = 'OWNER') {
  const now = new Date().toISOString();
  let defaultView: 'table' | 'kanban' = 'table';
  const properties = buildProperties();
  let rows: DatabaseRowDto[] = [
    {
      id: 'row-1',
      databaseId: 'db-1',
      createdById: 'u-1',
      sortOrder: 0,
      isArchived: false,
      cells: {
        'p-name': 'Build Auth API',
        'p-status': 'todo',
        'p-assignee': 'u-1',
        'p-done': false,
        'p-url': 'https://workspace.dev/spec',
        'p-tags': ['api'],
      },
      createdAt: now,
      updatedAt: now,
    },
  ];

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify({ success: true, data: body }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input.toString();
    const url = new URL(rawUrl, 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.pathname.endsWith('/users/me')) {
      return jsonResponse({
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
      return jsonResponse({
        workspaces: [
          {
            id: 'ws-1',
            name: 'Engineering',
            slug: 'engineering',
            icon: 'compass',
            ownerId: 'u-1',
            settings: {},
            role,
            memberCount: 1,
            createdAt: now,
            updatedAt: now,
          },
        ],
      });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/members')) {
      return jsonResponse({
        members: [
          {
            id: 'm-1',
            userId: 'u-1',
            email: 'ada@workspace.dev',
            displayName: 'Ada Lovelace',
            avatarUrl: null,
            role,
            joinedAt: now,
          },
        ],
      });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/pages')) {
      return jsonResponse({
        tree: [],
        favorites: [],
        recentVisited: [],
        recentModified: [],
      });
    }

    if (url.pathname.endsWith('/workspaces/ws-1/databases')) {
      return jsonResponse({
        databases: [
          {
            id: 'db-1',
            workspaceId: 'ws-1',
            pageId: null,
            title: 'Sprint Board',
            description: 'Release milestones',
            defaultView,
            viewConfig: {},
            propertyCount: properties.length,
            rowCount: rows.length,
            createdAt: now,
            updatedAt: now,
          },
        ],
      });
    }

    if (url.pathname.endsWith('/databases/db-1') && method === 'GET') {
      return jsonResponse({
        database: {
          id: 'db-1',
          workspaceId: 'ws-1',
          pageId: null,
          title: 'Sprint Board',
          description: 'Release milestones',
          defaultView,
          viewConfig: {},
          createdAt: now,
          updatedAt: now,
        },
        properties,
        rows,
        totalRows: rows.length,
        filteredRows: rows.length,
      });
    }

    if (url.pathname.endsWith('/databases/db-1') && method === 'PATCH') {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { defaultView?: 'table' | 'kanban' };
      if (parsed.defaultView) defaultView = parsed.defaultView;
      return jsonResponse({
        database: {
          id: 'db-1',
          workspaceId: 'ws-1',
          pageId: null,
          title: 'Sprint Board',
          description: 'Release milestones',
          defaultView,
          viewConfig: {},
          propertyCount: properties.length,
          rowCount: rows.length,
          createdAt: now,
          updatedAt: now,
        },
      });
    }

    if (url.pathname.endsWith('/databases/db-1/properties') && method === 'POST') {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { name: string; type: DatabasePropertyDto['type'] };
      const createdProp: DatabasePropertyDto = {
        id: `p-${properties.length + 1}`,
        databaseId: 'db-1',
        name: parsed.name,
        type: parsed.type,
        options: {},
        sortOrder: properties.length,
        isPrimary: false,
        createdAt: now,
        updatedAt: now,
      };
      properties.push(createdProp);
      return jsonResponse({ property: createdProp }, 201);
    }

    if (url.pathname.endsWith('/databases/db-1/rows') && method === 'POST') {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { cells?: Record<string, unknown> };
      const newRow: DatabaseRowDto = {
        id: `row-${rows.length + 1}`,
        databaseId: 'db-1',
        createdById: 'u-1',
        sortOrder: rows.length,
        isArchived: false,
        cells: (parsed.cells ?? {}) as DatabaseRowDto['cells'],
        createdAt: now,
        updatedAt: now,
      };
      rows = [...rows, newRow];
      return jsonResponse({ row: newRow }, 201);
    }

    if (url.pathname.includes('/database-rows/') && method === 'PATCH') {
      const rowId = url.pathname.split('/').pop()!;
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { cells?: Record<string, unknown> };
      rows = rows.map((row) =>
        row.id === rowId
          ? {
              ...row,
              cells: { ...row.cells, ...(parsed.cells ?? {}) } as DatabaseRowDto['cells'],
            }
          : row,
      );
      return jsonResponse({ row: rows.find((r) => r.id === rowId)! });
    }

    return jsonResponse({}, 404);
  });
}

function renderDatabaseRoute() {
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
      <MemoryRouter initialEntries={['/workspace/ws-1/databases/db-1']}>
        <Routes>
          <Route path="/workspace/:workspaceId/databases/:databaseId" element={<DatabaseDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 6 Databases Table & Kanban UI flows', () => {
  it('renders Table view, adds custom property, toggles cells, and moves cards in Kanban view', async () => {
    const user = userEvent.setup();
    setupMockFetch('OWNER');
    renderDatabaseRoute();

    const titleInput = await screen.findByLabelText('Database title');
    expect(titleInput).toHaveValue('Sprint Board');
    expect(screen.getByDisplayValue('Build Auth API')).toBeInTheDocument();

    // Toggle checkbox property
    const checkbox = screen.getByLabelText('Shipped (row-1)') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    await user.click(checkbox);
    await waitFor(() => expect(checkbox.checked).toBe(true));

    // Add NUMBER property column
    await user.click(screen.getByRole('button', { name: 'Property' }));
    await user.type(screen.getByLabelText('Property name'), 'Story Points');
    await user.selectOptions(screen.getByLabelText('Type'), 'NUMBER');
    await user.click(screen.getByRole('button', { name: 'Add column' }));
    await waitFor(() =>
      expect(screen.getByRole('columnheader', { name: /Story Points/i })).toBeInTheDocument(),
    );

    // Switch to Kanban tab and move card to Done column
    await user.click(screen.getByRole('tab', { name: 'Kanban' }));
    const todoCol = await screen.findByLabelText('Kanban column To Do');
    expect(within(todoCol).getByText('Build Auth API')).toBeInTheDocument();

    const moveSelect = within(todoCol).getByLabelText('Move Build Auth API column');
    await user.selectOptions(moveSelect, 'done');

    await waitFor(() => {
      const doneCol = screen.getByLabelText('Kanban column Done');
      expect(within(doneCol).getByText('Build Auth API')).toBeInTheDocument();
    });

    // Add a card directly in To Do column
    await user.click(within(screen.getByLabelText('Kanban column To Do')).getByRole('button', { name: 'Add card in To Do' }));
    await user.type(screen.getByLabelText('New card title in To Do'), 'Write E2E Suite');
    await user.click(screen.getByRole('button', { name: /^Add$/ }));
    await waitFor(() => {
      expect(within(screen.getByLabelText('Kanban column To Do')).getByText('Write E2E Suite')).toBeInTheDocument();
    });
  });

  it('enforces read-only mode when workspace member has VIEWER role', async () => {
    setupMockFetch('VIEWER');
    renderDatabaseRoute();

    expect(await screen.findByRole('heading', { name: 'Sprint Board' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Property' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New row' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Delete database')).not.toBeInTheDocument();
  });
});
