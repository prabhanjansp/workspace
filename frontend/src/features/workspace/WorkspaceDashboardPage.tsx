import { Activity, ArrowRight, Clock, Database, FilePlus, FolderPlus, Plus, Settings, Star, Users } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import { useWorkspaceActivityQuery } from '../collaboration/useCollaboration';
import { useWorkspaceDatabasesQuery } from '../databases/useDatabases';
import { PageIcon } from '../pages/PageIcon';
import { useCreatePageMutation, useWorkspacePagesQuery } from '../pages/usePages';
import { useWorkspacesQuery } from './useWorkspaces';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspaceShell } from './WorkspaceShell';

export function WorkspaceDashboardPage() {
  const { workspaceId } = useParams<{ workspaceId?: string }>();
  const navigate = useNavigate();
  const { data: workspaces = [], isLoading, isError } = useWorkspacesQuery();
  const {
    activeWorkspaceId,
    setActiveWorkspaceId,
    setCreateModalOpen,
    setCreateDatabaseModalOpen,
  } = useWorkspaceUiStore();

  const resolvedWorkspace =
    workspaces.find((w) => w.id === workspaceId) ??
    workspaces.find((w) => w.id === activeWorkspaceId) ??
    workspaces[0] ??
    null;

  useEffect(() => {
    if (resolvedWorkspace && resolvedWorkspace.id !== activeWorkspaceId) {
      setActiveWorkspaceId(resolvedWorkspace.id);
    }
  }, [resolvedWorkspace, activeWorkspaceId, setActiveWorkspaceId]);

  const canEdit =
    resolvedWorkspace?.role === 'OWNER' ||
    resolvedWorkspace?.role === 'ADMIN' ||
    resolvedWorkspace?.role === 'EDITOR';

  const pagesQuery = useWorkspacePagesQuery(resolvedWorkspace?.id);
  const databasesQuery = useWorkspaceDatabasesQuery(resolvedWorkspace?.id);
  const activityQuery = useWorkspaceActivityQuery(resolvedWorkspace?.id);
  const createPageMutation = useCreatePageMutation(resolvedWorkspace?.id ?? '');

  const handleQuickCreatePage = async () => {
    if (!resolvedWorkspace) return;
    const created = await createPageMutation.mutateAsync({ title: 'Untitled' });
    navigate(`/workspace/${resolvedWorkspace.id}/pages/${created.id}`);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-secondary">
        Loading workspaces...
      </div>
    );
  }

  return (
    <WorkspaceShell
      workspaces={workspaces}
      activeWorkspace={resolvedWorkspace}
      pageTitle={resolvedWorkspace ? resolvedWorkspace.name : 'Get Started'}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {isError && (
          <div
            role="alert"
            className="rounded-md border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm text-status-danger"
          >
            Failed to load your workspaces. Refresh the page to try again.
          </div>
        )}

        {!resolvedWorkspace ? (
          <Card variant="elevated" className="p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <FolderPlus className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">
              Create your first workspace
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-secondary">
              Workspaces isolate your pages, team members, databases, and permissions. Create one
              to begin organizing your knowledge.
            </p>
            <div className="mt-6">
              <Button
                type="button"
                size="lg"
                onClick={() => setCreateModalOpen(true)}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                New workspace
              </Button>
            </div>
          </Card>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <WorkspaceIcon icon={resolvedWorkspace.icon} className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight text-ink">
                      {resolvedWorkspace.name}
                    </h1>
                    <Badge variant="accent">{resolvedWorkspace.role}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-ink-secondary">
                    {resolvedWorkspace.settings.description ||
                      `Slug: /${resolvedWorkspace.slug} · Role-protected multi-tenant workspace`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      isLoading={createPageMutation.isPending}
                      onClick={() => void handleQuickCreatePage()}
                      leftIcon={<FilePlus className="h-3.5 w-3.5" />}
                    >
                      New page
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCreateDatabaseModalOpen(true)}
                      leftIcon={<Database className="h-3.5 w-3.5" />}
                    >
                      New database
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCreateModalOpen(true)}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  New workspace
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  leftIcon={<Settings className="h-3.5 w-3.5" />}
                >
                  <Link to={`/workspace/${resolvedWorkspace.id}/settings`}>Settings</Link>
                </Button>
              </div>
            </div>

            {/* Favorites & Recent Pages */}
            <div className="grid gap-5 md:grid-cols-2">
              <Card variant="elevated" className="p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
                  Recently Visited
                </div>
                {(pagesQuery.data?.recentVisited.length ?? 0) === 0 ? (
                  <p className="mt-3 text-sm text-ink-tertiary">
                    Open any page to track your recently visited documents here.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {pagesQuery.data?.recentVisited.map((page) => (
                      <li key={page.id}>
                        <Link
                          to={`/workspace/${resolvedWorkspace.id}/pages/${page.id}`}
                          className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-ink hover:bg-sidebar"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <PageIcon icon={page.icon} className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                            <span className="truncate font-medium">{page.title}</span>
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card variant="elevated" className="p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Star className="h-4 w-4 text-accent-route" aria-hidden="true" />
                  Recently Modified &amp; Favorites
                </div>
                {(pagesQuery.data?.recentModified.length ?? 0) === 0 ? (
                  <p className="mt-3 text-sm text-ink-tertiary">
                    Pages created or updated in this workspace will appear here.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {pagesQuery.data?.recentModified.map((page) => (
                      <li key={page.id}>
                        <Link
                          to={`/workspace/${resolvedWorkspace.id}/pages/${page.id}`}
                          className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-ink hover:bg-sidebar"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <PageIcon icon={page.icon} className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                            <span className="truncate font-medium">{page.title}</span>
                          </span>
                          {page.isFavorite && <Badge variant="route">Starred</Badge>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            {/* Databases Card */}
            <Card variant="elevated" className="p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Database className="h-4 w-4 text-accent" aria-hidden="true" />
                  Databases &amp; Boards
                </div>
                {canEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCreateDatabaseModalOpen(true)}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Create database
                  </Button>
                )}
              </div>
              {(databasesQuery.data?.length ?? 0) === 0 ? (
                <p className="mt-3 text-sm text-ink-tertiary">
                  Track structured tasks, properties, and Kanban boards across this workspace.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {databasesQuery.data?.map((db) => (
                    <Link
                      key={db.id}
                      to={`/workspace/${resolvedWorkspace.id}/databases/${db.id}`}
                      className="flex items-center justify-between rounded-lg border border-line-subtle bg-canvas px-3 py-2 text-sm text-ink hover:border-accent"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Database className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <span className="truncate font-medium">{db.title}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge variant="neutral">{db.defaultView}</Badge>
                        <span className="text-xs text-ink-tertiary">{db.rowCount} rows</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            {/* Team Card */}
            <Card variant="interactive" className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span className="text-sm font-semibold text-ink">Workspace Team</span>
                    <Badge variant="neutral">{resolvedWorkspace.memberCount} members</Badge>
                  </div>
                  <p className="mt-1.5 text-sm text-ink-secondary">
                    Manage roles (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) and invite teammates.
                  </p>
                </div>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  <Link to={`/workspace/${resolvedWorkspace.id}/settings`}>
                    Open Members &amp; Roles
                  </Link>
                </Button>
              </div>
            </Card>

            {/* Activity Feed Card */}
            <Card variant="elevated" className="p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Activity className="h-4 w-4 text-accent" aria-hidden="true" />
                Recent Activity
              </div>
              {(activityQuery.data?.length ?? 0) === 0 ? (
                <p className="mt-3 text-sm text-ink-tertiary">
                  Edits, shares, comments, and restores will appear here.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {activityQuery.data?.slice(0, 6).map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-line-subtle bg-canvas px-3 py-2 text-xs"
                    >
                      <span className="min-w-0 truncate text-ink">
                        <strong className="font-medium">
                          {entry.actor?.displayName ?? 'System'}
                        </strong>{' '}
                        · {entry.action.toLowerCase().replace(/_/g, ' ')}
                        {entry.pageTitle ? ` — "${entry.pageTitle}"` : ''}
                      </span>
                      <span className="shrink-0 text-[11px] text-ink-tertiary">
                        {new Date(entry.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
