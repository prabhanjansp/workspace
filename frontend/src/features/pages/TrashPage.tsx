import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ApiClientError } from '../../lib/api-client';
import { useWorkspacesQuery } from '../workspace/useWorkspaces';
import { WorkspaceShell } from '../workspace/WorkspaceShell';
import { PageIcon } from './PageIcon';
import {
  useArchivedPagesQuery,
  useDeletePageMutation,
  useRestorePageMutation,
} from './usePages';

export function TrashPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const { data: workspaces = [] } = useWorkspacesQuery();
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId) ?? null;

  const canRestore =
    activeWorkspace?.role === 'OWNER' ||
    activeWorkspace?.role === 'ADMIN' ||
    activeWorkspace?.role === 'EDITOR';
  const canDeleteForever =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  const archivedQuery = useArchivedPagesQuery(workspaceId);
  const restorePage = useRestorePageMutation(workspaceId);
  const deletePage = useDeletePageMutation(workspaceId);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRestore = async (pageId: string) => {
    setErrorMsg(null);
    try {
      const restored = await restorePage.mutateAsync(pageId);
      navigate(`/workspace/${workspaceId}/pages/${restored.id}`);
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to restore page');
    }
  };

  const handleDeleteForever = async (pageId: string) => {
    setErrorMsg(null);
    try {
      await deletePage.mutateAsync(pageId);
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to delete page');
    }
  };

  return (
    <WorkspaceShell
      workspaces={workspaces}
      activeWorkspace={activeWorkspace}
      pageTitle="Trash"
    >
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Trash</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Archived pages can be restored cleanly or permanently deleted by Admins and Owners.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-md border border-status-danger/30 bg-status-danger/10 px-4 py-2.5 text-sm text-status-danger"
          >
            {errorMsg}
          </div>
        )}

        <Card variant="elevated" className="divide-y divide-line-subtle p-0">
          {archivedQuery.isLoading ? (
            <p className="p-5 text-sm text-ink-tertiary">Loading archived pages...</p>
          ) : (archivedQuery.data?.length ?? 0) === 0 ? (
            <p className="p-6 text-center text-sm text-ink-tertiary">Trash is empty.</p>
          ) : (
            archivedQuery.data?.map((page) => (
              <div
                key={page.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PageIcon icon={page.icon} className="h-4 w-4 shrink-0 text-ink-secondary" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{page.title}</p>
                    <p className="text-xs text-ink-tertiary">
                      Archived{' '}
                      {page.archivedAt ? new Date(page.archivedAt).toLocaleString() : 'recently'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canRestore && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRestore(page.id)}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    >
                      Restore
                    </Button>
                  )}
                  {canDeleteForever && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDeleteForever(page.id)}
                      leftIcon={<Trash2 className="h-3.5 w-3.5 text-status-danger" />}
                    >
                      Delete forever
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </Card>
      </div>
    </WorkspaceShell>
  );
}
