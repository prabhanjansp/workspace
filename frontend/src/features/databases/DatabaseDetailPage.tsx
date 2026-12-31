import { Filter, Kanban, Search, Table2, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { WorkspaceShell } from '../workspace/WorkspaceShell';
import { useWorkspaceMembersQuery, useWorkspacesQuery } from '../workspace/useWorkspaces';
import type { CellScalarValue, DatabaseDetailQueryParams } from './databases.api';
import { KanbanView } from './KanbanView';
import { TableView } from './TableView';
import {
  useAddPropertyMutation,
  useAddRowMutation,
  useDatabaseDetailQuery,
  useDeleteDatabaseMutation,
  useDeletePropertyMutation,
  useDeleteRowMutation,
  useUpdateDatabaseMutation,
  useUpdateRowMutation,
} from './useDatabases';

type ViewMode = 'table' | 'kanban';
type FilterOperator = 'eq' | 'neq' | 'contains' | 'is_empty' | 'is_not_empty';

export function DatabaseDetailPage() {
  const { workspaceId, databaseId } = useParams<{
    workspaceId: string;
    databaseId: string;
  }>();
  const navigate = useNavigate();

  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [filterPropertyId, setFilterPropertyId] = useState('');
  const [filterOperator, setFilterOperator] = useState<FilterOperator>('eq');
  const [filterValue, setFilterValue] = useState('');
  const [activeView, setActiveView] = useState<ViewMode>('table');
  const [titleDraft, setTitleDraft] = useState('');

  const queryParams = useMemo<DatabaseDetailQueryParams>(
    () => ({
      ...(searchText.trim() ? { q: searchText.trim() } : {}),
      ...(sortBy ? { sortBy, sortOrder } : {}),
      ...(filterPropertyId
        ? {
            filterPropertyId,
            filterOperator,
            ...(filterOperator !== 'is_empty' && filterOperator !== 'is_not_empty'
              ? { filterValue }
              : {}),
          }
        : {}),
    }),
    [searchText, sortBy, sortOrder, filterPropertyId, filterOperator, filterValue],
  );

  const workspacesQuery = useWorkspacesQuery();
  const membersQuery = useWorkspaceMembersQuery(workspaceId);
  const detailQuery = useDatabaseDetailQuery(databaseId, queryParams);

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId) ?? null;

  const updateDbMutation = useUpdateDatabaseMutation(workspaceId ?? '', databaseId ?? '');
  const deleteDbMutation = useDeleteDatabaseMutation(workspaceId ?? '');
  const addPropMutation = useAddPropertyMutation(workspaceId ?? '', databaseId ?? '');
  const deletePropMutation = useDeletePropertyMutation(workspaceId ?? '', databaseId ?? '');
  const addRowMutation = useAddRowMutation(workspaceId ?? '', databaseId ?? '');
  const updateRowMutation = useUpdateRowMutation(workspaceId ?? '', databaseId ?? '');
  const deleteRowMutation = useDeleteRowMutation(workspaceId ?? '', databaseId ?? '');

  const workspaceRole = activeWorkspace?.role;
  const canEdit =
    workspaceRole === 'OWNER' || workspaceRole === 'ADMIN' || workspaceRole === 'EDITOR';
  const canDeleteDatabase = workspaceRole === 'OWNER' || workspaceRole === 'ADMIN';

  const detail = detailQuery.data;
  const db = detail?.database;
  const properties = detail?.properties ?? [];
  const rows = detail?.rows ?? [];

  useEffect(() => {
    if (!db) return;
    setTitleDraft(db.title);
    setActiveView(db.defaultView === 'kanban' ? 'kanban' : 'table');
  }, [db]);

  const handleTitleBlur = () => {
    if (!canEdit || !db) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== db.title) {
      updateDbMutation.mutate({ title: trimmed });
    } else if (!trimmed) {
      setTitleDraft(db.title);
    }
  };

  const handleSwitchView = (nextView: ViewMode) => {
    setActiveView(nextView);
    if (canEdit && db && db.defaultView !== nextView) {
      updateDbMutation.mutate({ defaultView: nextView });
    }
  };

  const handleSortChange = (propertyId: string) => {
    if (sortBy === propertyId) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(propertyId);
      setSortOrder('asc');
    }
  };

  const handleDeleteDatabase = async () => {
    if (!canDeleteDatabase || !databaseId || !workspaceId) return;
    if (!window.confirm('Delete this database and all rows permanently?')) return;
    await deleteDbMutation.mutateAsync(databaseId);
    navigate(`/workspace/${workspaceId}`);
  };

  const selectedFilterProp = properties.find((p) => p.id === filterPropertyId);
  const hasFilter = Boolean(searchText.trim() || filterPropertyId);

  return (
    <WorkspaceShell
      workspaces={workspaces}
      activeWorkspace={activeWorkspace}
      activeDatabaseId={databaseId}
      pageTitle={db ? db.title : 'Database'}
    >
      {detailQuery.isLoading ? (
        <div className="space-y-4">
          <div className="h-9 w-64 animate-pulse rounded bg-surface-elevated" />
          <div className="h-64 animate-pulse rounded-xl border border-line-subtle bg-surface-elevated" />
        </div>
      ) : detailQuery.isError || !detail || !db ? (
        <div className="rounded-xl border border-status-danger/30 bg-status-danger/10 p-6 text-sm text-status-danger">
          Could not load this database. It may have been deleted or you lack permission.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header & view switcher */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-4">
            <div className="min-w-[240px] flex-1 space-y-1">
              {canEdit ? (
                <input
                  type="text"
                  aria-label="Database title"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={handleTitleBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-full max-w-xl rounded bg-transparent text-2xl font-bold tracking-tight text-ink focus:bg-surface-elevated focus:px-2 focus:outline-none"
                />
              ) : (
                <h1 className="text-2xl font-bold tracking-tight text-ink">{db.title}</h1>
              )}
              {db.description && <p className="text-sm text-ink-secondary">{db.description}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Database views"
                className="inline-flex rounded-lg border border-line-subtle bg-surface-elevated p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'table'}
                  onClick={() => handleSwitchView('table')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    activeView === 'table'
                      ? 'bg-canvas text-ink shadow-xs'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'kanban'}
                  onClick={() => handleSwitchView('kanban')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    activeView === 'kanban'
                      ? 'bg-canvas text-ink shadow-xs'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  <Kanban className="h-3.5 w-3.5" />
                  Kanban
                </button>
              </div>

              {canDeleteDatabase && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleDeleteDatabase()}
                  aria-label="Delete database"
                  className="text-status-danger hover:bg-status-danger/10"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Filter & search toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line-subtle bg-surface-elevated p-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
              <input
                type="search"
                aria-label="Search rows"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search rows..."
                className="w-full rounded-md border border-line-subtle bg-canvas py-1.5 pl-8 pr-2.5 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-ink-tertiary" />
              <select
                aria-label="Filter property"
                value={filterPropertyId}
                onChange={(e) => {
                  setFilterPropertyId(e.target.value);
                  setFilterValue('');
                }}
                className="rounded-md border border-line-subtle bg-canvas px-2 py-1.5 text-xs text-ink"
              >
                <option value="">Filter by column...</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              {filterPropertyId && (
                <>
                  <select
                    aria-label="Filter operator"
                    value={filterOperator}
                    onChange={(e) => setFilterOperator(e.target.value as FilterOperator)}
                    className="rounded-md border border-line-subtle bg-canvas px-2 py-1.5 text-xs text-ink"
                  >
                    <option value="eq">Equals</option>
                    <option value="neq">Not equal</option>
                    <option value="contains">Contains</option>
                    <option value="is_empty">Is empty</option>
                    <option value="is_not_empty">Is not empty</option>
                  </select>

                  {filterOperator !== 'is_empty' && filterOperator !== 'is_not_empty' && (
                    selectedFilterProp?.options.choices &&
                    selectedFilterProp.options.choices.length > 0 &&
                    filterOperator !== 'contains' ? (
                      <select
                        aria-label="Filter value"
                        value={filterValue}
                        onChange={(e) => setFilterValue(e.target.value)}
                        className="rounded-md border border-line-subtle bg-canvas px-2 py-1.5 text-xs text-ink"
                      >
                        <option value="">Select value...</option>
                        {selectedFilterProp.options.choices.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label="Filter value"
                        value={filterValue}
                        onChange={(e) => setFilterValue(e.target.value)}
                        placeholder="Value..."
                        className="w-32 rounded-md border border-line-subtle bg-canvas px-2 py-1.5 text-xs text-ink"
                      />
                    )
                  )}
                </>
              )}

              {hasFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setFilterPropertyId('');
                    setFilterValue('');
                  }}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>

            <Badge variant="neutral" className="ml-auto text-[11px]">
              {detail.filteredRows === detail.totalRows
                ? `${detail.totalRows} rows`
                : `${detail.filteredRows} of ${detail.totalRows} rows`}
            </Badge>
          </div>

          {activeView === 'table' ? (
            <TableView
              properties={properties}
              rows={rows}
              members={membersQuery.data ?? []}
              canEdit={canEdit}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSortChange={handleSortChange}
              onCellChange={(rowId, propertyId, value: CellScalarValue) =>
                updateRowMutation.mutate({ rowId, cells: { [propertyId]: value } })
              }
              onAddRow={() => {
                const primaryProp = properties.find((p) => p.isPrimary) ?? properties[0];
                const statusProp = properties.find((p) => p.type === 'STATUS');
                const defaultStatusId = statusProp?.options.choices?.[0]?.id;
                const cells: Record<string, unknown> = {};
                if (primaryProp) cells[primaryProp.id] = 'New item';
                if (statusProp && defaultStatusId) cells[statusProp.id] = defaultStatusId;
                addRowMutation.mutate({ cells });
              }}
              onDeleteRow={(rowId) => deleteRowMutation.mutate(rowId)}
              onAddProperty={async (payload) => {
                await addPropMutation.mutateAsync(payload);
              }}
              onDeleteProperty={(propertyId) => deletePropMutation.mutate(propertyId)}
              addingRow={addRowMutation.isPending}
            />
          ) : (
            <KanbanView
              properties={properties}
              rows={rows}
              members={membersQuery.data ?? []}
              canEdit={canEdit}
              onMoveRow={(rowId, groupPropId, choiceId) =>
                updateRowMutation.mutate({ rowId, cells: { [groupPropId]: choiceId } })
              }
              onAddCard={async (groupPropId, choiceId, title) => {
                const primaryProp = properties.find((p) => p.isPrimary) ?? properties[0];
                const cells: Record<string, unknown> = {
                  [groupPropId]: choiceId,
                };
                if (primaryProp) {
                  cells[primaryProp.id] = title;
                }
                await addRowMutation.mutateAsync({ cells });
              }}
              onDeleteRow={(rowId) => deleteRowMutation.mutate(rowId)}
            />
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
