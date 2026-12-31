import { ArrowRight, FolderPlus, Plus, Settings, Users } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import { useWorkspacesQuery } from './useWorkspaces';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspaceShell } from './WorkspaceShell';

export function WorkspaceDashboardPage() {
  const { workspaceId } = useParams<{ workspaceId?: string }>();
  const { data: workspaces = [], isLoading, isError } = useWorkspacesQuery();
  const { activeWorkspaceId, setActiveWorkspaceId, setCreateModalOpen } = useWorkspaceUiStore();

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

              <div className="flex items-center gap-2">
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
                  size="sm"
                  leftIcon={<Settings className="h-3.5 w-3.5" />}
                >
                  <Link to={`/workspace/${resolvedWorkspace.id}/settings`}>
                    Members &amp; Settings
                  </Link>
                </Button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Card variant="interactive" className="p-6">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <Users className="h-4 w-4 text-accent" aria-hidden="true" />
                    Workspace Team
                  </span>
                  <Badge variant="neutral">{resolvedWorkspace.memberCount} members</Badge>
                </div>
                <p className="mt-2 text-sm text-ink-secondary">
                  View teammates, manage OWNER/ADMIN/EDITOR/VIEWER permissions, or send email
                  invitations.
                </p>
                <div className="mt-4">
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

              <Card className="p-6">
                <Badge variant="route">Coming Next · Phase 3</Badge>
                <h2 className="mt-3 text-base font-semibold text-ink">
                  Nested Pages &amp; Sidebar Hierarchy
                </h2>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Phase 3 introduces self-referencing page trees, breadcrumbs, icons/covers,
                  favorites, and soft-archive recovery inside this workspace.
                </p>
              </Card>
            </div>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
