import {
  ArrowDown,
  ArrowUp,
  FolderInput,
  History,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Share2,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ApiClientError } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import { useCurrentUser } from '../auth/useAuth';
import { PageAttachmentsPanel } from '../attachments/PageAttachmentsPanel';
import { pageAttachmentsKey } from '../attachments/useAttachments';
import type { ExtractedTask } from '../ai/ai.api';
import { appendAiParagraphsToDocument, appendTasksChecklistToDocument } from '../ai/useAi';
import {
  PageCollaborationPanel,
  type CollaborationTab,
} from '../collaboration/PageCollaborationPanel';
import { SharePageModal } from '../collaboration/SharePageModal';
import {
  pageCommentsKey,
  pageShareKey,
  workspaceActivityKey,
} from '../collaboration/useCollaboration';
import { PresenceAvatars } from '../realtime/PresenceAvatars';
import {
  getPresenceColorForUserId,
  type PresenceUser,
} from '../realtime/realtime.types';
import { useSocket } from '../realtime/SocketContext';

const LazyWorkSpaceEditor = lazy(() =>
  import('../editor/WorkSpaceEditor').then((m) => ({ default: m.WorkSpaceEditor })),
);
import { useWorkspacesQuery } from '../workspace/useWorkspaces';
import { WorkspaceShell } from '../workspace/WorkspaceShell';
import type { PageTreeNode, TiptapDocumentJson } from './pages.api';
import { COVER_PRESETS, PAGE_ICONS, PageIcon } from './PageIcon';
import {
  pageDetailKey,
  useArchivePageMutation,
  useCreatePageMutation,
  usePageDetailQuery,
  useSavePageContentMutation,
  useToggleFavoriteMutation,
  useUpdatePageMutation,
  useWorkspacePagesQuery,
  workspacePagesKey,
} from './usePages';

function flattenExcludingSubtree(
  nodes: PageTreeNode[],
  excludeId: string,
): Array<{ id: string; title: string; depth: number }> {
  const result: Array<{ id: string; title: string; depth: number }> = [];
  const walk = (items: PageTreeNode[], depth: number) => {
    for (const item of items) {
      if (item.id === excludeId) continue;
      result.push({ id: item.id, title: item.title, depth });
      walk(item.children, depth + 1);
    }
  };
  walk(nodes, 0);
  return result;
}

function findSiblings(nodes: PageTreeNode[], parentId: string | null): PageTreeNode[] {
  if (parentId === null) {
    return nodes;
  }
  const queue = [...nodes];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.id === parentId) {
      return current.children;
    }
    queue.push(...current.children);
  }
  return [];
}

export function PageDetailPage() {
  const { workspaceId = '', pageId = '' } = useParams<{ workspaceId: string; pageId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setPageExpanded = useWorkspaceUiStore((s) => s.setPageExpanded);

  const { data: workspaces = [] } = useWorkspacesQuery();
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId) ?? null;
  const canEdit =
    activeWorkspace?.role === 'OWNER' ||
    activeWorkspace?.role === 'ADMIN' ||
    activeWorkspace?.role === 'EDITOR';

  const pagesQuery = useWorkspacePagesQuery(workspaceId);
  const pageQuery = usePageDetailQuery(pageId);
  const updatePage = useUpdatePageMutation(workspaceId, pageId);
  const saveContent = useSavePageContentMutation(workspaceId, pageId);
  const createPage = useCreatePageMutation(workspaceId);
  const archivePage = useArchivePageMutation(workspaceId);
  const toggleFavorite = useToggleFavoriteMutation(workspaceId);

  const [titleDraft, setTitleDraft] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [showMovePanel, setShowMovePanel] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [collabTab, setCollabTab] = useState<CollaborationTab | null>(null);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [presenceUsers, setPresenceUsers] = useState<PresenceUser[]>([]);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const handledResetVersionRef = useRef<number>(0);

  const { data: currentUser } = useCurrentUser();
  const { socket, isConnected } = useSocket();

  const collaborativeUser = useMemo(
    () =>
      currentUser
        ? {
            id: currentUser.id,
            name: currentUser.displayName,
            color: getPresenceColorForUserId(currentUser.id),
          }
        : undefined,
    [currentUser],
  );

  useEffect(() => {
    setPresenceUsers([]);
    setAccessRevoked(false);
    handledResetVersionRef.current = 0;
  }, [pageId]);

  useEffect(() => {
    if (!socket || !pageId || !workspaceId) return;

    const handleCommentEvent = (payload: { pageId: string }) => {
      if (payload.pageId !== pageId) return;
      void queryClient.invalidateQueries({ queryKey: pageCommentsKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    };

    const handleShareUpdated = (payload: { pageId: string }) => {
      if (payload.pageId !== pageId) return;
      void queryClient.invalidateQueries({ queryKey: pageShareKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: pageDetailKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
    };

    const handleMetaUpdated = (payload: { pageId: string }) => {
      if (payload.pageId !== pageId) return;
      void queryClient.invalidateQueries({ queryKey: pageDetailKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
    };

    socket.on('comment:created', handleCommentEvent as (...args: never[]) => void);
    socket.on('comment:updated', handleCommentEvent as (...args: never[]) => void);
    socket.on('comment:deleted', handleCommentEvent as (...args: never[]) => void);
    socket.on('share:updated', handleShareUpdated as (...args: never[]) => void);
    socket.on('page:meta-updated', handleMetaUpdated as (...args: never[]) => void);

    return () => {
      socket.off('comment:created', handleCommentEvent as (...args: never[]) => void);
      socket.off('comment:updated', handleCommentEvent as (...args: never[]) => void);
      socket.off('comment:deleted', handleCommentEvent as (...args: never[]) => void);
      socket.off('share:updated', handleShareUpdated as (...args: never[]) => void);
      socket.off('page:meta-updated', handleMetaUpdated as (...args: never[]) => void);
    };
  }, [pageId, queryClient, socket, workspaceId]);

  const handleResolveConflictVersion = useCallback(async () => {
    const refetched = await pageQuery.refetch();
    return refetched.data?.version ?? null;
  }, [pageQuery]);

  const handleRoomReset = useCallback(
    (newVersion: number) => {
      if (handledResetVersionRef.current >= newVersion) {
        return;
      }
      handledResetVersionRef.current = newVersion;
      void pageQuery.refetch().then(() => setEditorEpoch((n) => n + 1));
    },
    [pageQuery],
  );

  const isAdmin =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  const page = pageQuery.data;

  useEffect(() => {
    if (page) {
      setTitleDraft(page.title);
    }
  }, [page]);

  const handleSaveTitle = async () => {
    if (!page || !canEdit) return;
    const trimmed = titleDraft.trim() || 'Untitled';
    if (trimmed === page.title) {
      setTitleDraft(page.title);
      return;
    }
    setActionError(null);
    try {
      await updatePage.mutateAsync({ title: trimmed });
    } catch (error) {
      setActionError(error instanceof ApiClientError ? error.message : 'Unable to save title');
    }
  };

  const handleSelectIcon = async (iconId: string | null) => {
    setShowIconPicker(false);
    await updatePage.mutateAsync({ icon: iconId });
  };

  const handleSelectCover = async (coverUrl: string | null) => {
    setShowCoverPicker(false);
    await updatePage.mutateAsync({ coverUrl });
  };

  const handleMoveParent = async (nextParentId: string | null) => {
    setActionError(null);
    try {
      await updatePage.mutateAsync({ parentId: nextParentId });
      if (nextParentId) {
        setPageExpanded(nextParentId, true);
      }
      setShowMovePanel(false);
    } catch (error) {
      setActionError(error instanceof ApiClientError ? error.message : 'Unable to move page');
    }
  };

  const siblings = page ? findSiblings(pagesQuery.data?.tree ?? [], page.parentId) : [];
  const siblingIndex = siblings.findIndex((s) => s.id === pageId);

  const handleReorderSibling = async (direction: 'up' | 'down') => {
    if (!page || siblingIndex < 0) return;
    const targetIdx = direction === 'up' ? siblingIndex - 1 : siblingIndex + 1;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;

    let newSortOrder: number;
    if (direction === 'up') {
      const prev = siblings[targetIdx - 1];
      const next = siblings[targetIdx]!;
      newSortOrder = prev ? (prev.sortOrder + next.sortOrder) / 2 : next.sortOrder - 500;
    } else {
      const prev = siblings[targetIdx]!;
      const next = siblings[targetIdx + 1];
      newSortOrder = next ? (prev.sortOrder + next.sortOrder) / 2 : prev.sortOrder + 500;
    }

    await updatePage.mutateAsync({ sortOrder: newSortOrder });
  };

  const handleAddSubpage = async () => {
    if (!page) return;
    const child = await createPage.mutateAsync({ title: 'Untitled', parentId: page.id });
    setPageExpanded(page.id, true);
    navigate(`/workspace/${workspaceId}/pages/${child.id}`);
  };

  const handleArchive = async () => {
    if (!page) return;
    await archivePage.mutateAsync(page.id);
    navigate(`/workspace/${workspaceId}`, { replace: true });
  };

  const applyAiDocumentUpdate = async (
    updater: (doc: TiptapDocumentJson) => TiptapDocumentJson,
  ) => {
    if (!page) return;
    const baseDoc: TiptapDocumentJson =
      (page.document as TiptapDocumentJson | undefined) ?? {
        type: 'doc',
        content: [{ type: 'paragraph' }],
      };
    const nextDoc = updater(baseDoc);
    const saved = await saveContent.mutateAsync({
      expectedVersion: page.version,
      document: nextDoc,
    });
    if (saved.version) {
      handledResetVersionRef.current = saved.version;
    }
    await pageQuery.refetch();
    setEditorEpoch((n) => n + 1);
  };

  const handleInsertAiParagraphs = (paragraphs: string[]) =>
    applyAiDocumentUpdate((doc) => appendAiParagraphsToDocument(doc, paragraphs));

  const handleInsertAiTasks = (tasks: ExtractedTask[]) =>
    applyAiDocumentUpdate((doc) => appendTasksChecklistToDocument(doc, tasks));

  const coverPreset = COVER_PRESETS.find((p) => p.id === page?.coverUrl);
  const validDestinations = page
    ? flattenExcludingSubtree(pagesQuery.data?.tree ?? [], page.id)
    : [];

  return (
    <WorkspaceShell
      workspaces={workspaces}
      activeWorkspace={activeWorkspace}
      activePageId={pageId}
      breadcrumbs={page?.breadcrumbs}
      pageTitle={page?.title ?? 'Page'}
      headerActions={
        page && (
          <>
            <PresenceAvatars
              users={presenceUsers}
              currentUserId={currentUser?.id}
              isConnected={isConnected}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowShareModal(true)}
              leftIcon={<Share2 className="h-3.5 w-3.5" />}
            >
              Share
            </Button>
            <Button
              type="button"
              variant={collabTab === 'comments' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setCollabTab((prev) => (prev === 'comments' ? null : 'comments'))}
              leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
            >
              Comments
            </Button>
            <Button
              type="button"
              variant={collabTab === 'history' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setCollabTab((prev) => (prev === 'history' ? null : 'history'))}
              leftIcon={<History className="h-3.5 w-3.5" />}
            >
              History
            </Button>
            <Button
              type="button"
              variant={collabTab === 'ai' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setCollabTab((prev) => (prev === 'ai' ? null : 'ai'))}
              leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
            >
              AI Assistant
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={page.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={() => void toggleFavorite.mutateAsync(page.id)}
            >
              <Star
                className={cn(
                  'h-4 w-4',
                  page.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-ink-secondary',
                )}
              />
            </Button>
            {canEdit && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowMovePanel((prev) => !prev)}
                  leftIcon={<FolderInput className="h-3.5 w-3.5" />}
                >
                  Move
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Move page to Trash"
                  onClick={() => void handleArchive()}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                >
                  Archive
                </Button>
              </>
            )}
          </>
        )
      }
    >
      {pageQuery.isLoading ? (
        <div className="mx-auto max-w-3xl py-12 text-sm text-ink-secondary">Loading page...</div>
      ) : pageQuery.isError || !page ? (
        <Card className="mx-auto max-w-2xl p-6 text-sm text-ink-secondary">
          Page not found or you do not have permission to view it.
        </Card>
      ) : (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:flex-row lg:items-start">
          <div className="min-w-0 w-full flex-1 space-y-6">
          {actionError && (
            <div
              role="alert"
              className="rounded-md border border-status-danger/30 bg-status-danger/10 px-4 py-2.5 text-sm text-status-danger"
            >
              {actionError}
            </div>
          )}

          {/* Cover Image Banner */}
          {page.coverUrl && (
            <div
              className={cn(
                'relative h-36 w-full overflow-hidden rounded-xl border border-line-subtle',
                coverPreset?.className,
              )}
            >
              {!coverPreset && (
                <img
                  src={page.coverUrl}
                  alt="Page cover"
                  className="h-full w-full object-cover"
                />
              )}
              {canEdit && (
                <div className="absolute bottom-3 right-3 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowCoverPicker((prev) => !prev)}
                  >
                    Change cover
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleSelectCover(null)}
                  >
                    Remove
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Page Header Controls & Editable Title */}
          <div>
            {canEdit && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowIconPicker((prev) => !prev)}
                  leftIcon={<PageIcon icon={page.icon} className="h-3.5 w-3.5" />}
                >
                  {page.icon ? 'Change icon' : 'Add icon'}
                </Button>
                {!page.coverUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCoverPicker((prev) => !prev)}
                    leftIcon={<ImageIcon className="h-3.5 w-3.5" />}
                  >
                    Add cover
                  </Button>
                )}
              </div>
            )}

            {showIconPicker && canEdit && (
              <Card className="mb-4 flex flex-wrap gap-2 p-3">
                {PAGE_ICONS.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={label}
                    onClick={() => void handleSelectIcon(id)}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-md border',
                      page.icon === id
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-line-subtle hover:border-line-strong',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
                {page.icon && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleSelectIcon(null)}
                  >
                    Clear
                  </Button>
                )}
              </Card>
            )}

            {showCoverPicker && canEdit && (
              <Card className="mb-4 space-y-2 p-3">
                <p className="text-xs font-medium text-ink-secondary">Choose a cover theme</p>
                <div className="flex flex-wrap gap-2">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void handleSelectCover(preset.id)}
                      className={cn(
                        'h-9 w-24 rounded-md border border-line-subtle text-xs font-medium text-ink',
                        preset.className,
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </Card>
            )}

            {showMovePanel && canEdit && (
              <Card variant="elevated" className="mb-5 space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">Move or Reorder Page</h2>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={siblingIndex <= 0}
                      onClick={() => void handleReorderSibling('up')}
                      leftIcon={<ArrowUp className="h-3.5 w-3.5" />}
                    >
                      Move up
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={siblingIndex < 0 || siblingIndex >= siblings.length - 1}
                      onClick={() => void handleReorderSibling('down')}
                      leftIcon={<ArrowDown className="h-3.5 w-3.5" />}
                    >
                      Move down
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label htmlFor="move-parent-select" className="text-xs font-medium text-ink-secondary">
                    Destination parent:
                  </label>
                  <select
                    id="move-parent-select"
                    value={page.parentId ?? ''}
                    onChange={(e) => void handleMoveParent(e.target.value || null)}
                    className="h-9 flex-1 rounded-md border border-line-subtle bg-canvas px-3 text-sm text-ink"
                  >
                    <option value="">Workspace Root</option>
                    {validDestinations.map((dest) => (
                      <option key={dest.id} value={dest.id}>
                        {'— '.repeat(dest.depth)}
                        {dest.title}
                      </option>
                    ))}
                  </select>
                </div>
              </Card>
            )}

            <div className="flex items-center gap-3">
              {page.icon && (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <PageIcon icon={page.icon} className="h-5 w-5" />
                </div>
              )}
              {canEdit ? (
                <input
                  aria-label="Page title"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => void handleSaveTitle()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full bg-transparent text-3xl font-bold tracking-tight text-ink focus:outline-none sm:text-4xl"
                  placeholder="Untitled"
                />
              ) : (
                <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                  {page.title}
                </h1>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-tertiary">
              <span>Version {page.version}</span>
              <span>·</span>
              <span>Updated {new Date(page.updatedAt).toLocaleString()}</span>
              {page.isArchived && <Badge variant="warning">Archived</Badge>}
            </div>
          </div>

          {/* Direct Subpages */}
          <div className="border-t border-line-subtle pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                Subpages
              </h2>
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={createPage.isPending}
                  onClick={() => void handleAddSubpage()}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add subpage
                </Button>
              )}
            </div>

            {page.children.length === 0 ? (
              <p className="text-sm text-ink-tertiary">No nested subpages yet.</p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {page.children.map((child) => (
                  <Link
                    key={child.id}
                    to={`/workspace/${workspaceId}/pages/${child.id}`}
                    className="flex items-center gap-2.5 rounded-lg border border-line-subtle bg-sidebar/50 px-3.5 py-2.5 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-sidebar"
                  >
                    <PageIcon icon={child.icon} className="h-4 w-4 shrink-0 text-ink-secondary" />
                    <span className="truncate">{child.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Block-Based Tiptap Document Editor */}
          <div className="border-t border-line-subtle pt-5">
            {accessRevoked && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs text-ink"
              >
                Your access to this page was updated or revoked by an administrator.
              </div>
            )}
            <Suspense
              fallback={
                <div className="rounded-xl border border-line-subtle p-6 text-sm text-ink-secondary">
                  Loading editor...
                </div>
              }
            >
              <LazyWorkSpaceEditor
                key={`${page.id}-${editorEpoch}-${socket ? 'rt' : 'local'}`}
                workspaceId={workspaceId}
                pageId={page.id}
                initialVersion={page.version}
                initialDocument={
                  (page.document as TiptapDocumentJson | undefined) ?? {
                    type: 'doc',
                    content: [{ type: 'paragraph' }],
                  }
                }
                canEdit={canEdit && !page.isArchived && !accessRevoked}
                socket={socket}
                collaborativeUser={collaborativeUser}
                onPresenceChange={setPresenceUsers}
                onRoomReset={handleRoomReset}
                onAccessRevoked={() => {
                  setAccessRevoked(true);
                  void pageQuery.refetch();
                }}
                onResolveConflictVersion={handleResolveConflictVersion}
                onSaveDocument={(payload) => saveContent.mutateAsync(payload)}
                onReloadLatest={() => {
                  void pageQuery.refetch().then(() => setEditorEpoch((n) => n + 1));
                }}
                onAttachmentUploaded={() => {
                  void queryClient.invalidateQueries({
                    queryKey: pageAttachmentsKey(workspaceId, pageId),
                  });
                }}
              />
            </Suspense>
          </div>

          {!page.isArchived && (
            <PageAttachmentsPanel
              workspaceId={workspaceId}
              pageId={page.id}
              canEdit={canEdit}
            />
          )}
          </div>

          {collabTab && (
            <PageCollaborationPanel
              workspaceId={workspaceId}
              pageId={page.id}
              activeTab={collabTab}
              onTabChange={setCollabTab}
              onClose={() => setCollabTab(null)}
              canEdit={canEdit && !page.isArchived}
              isAdmin={isAdmin}
              onAfterRestore={async () => {
                const res = await pageQuery.refetch();
                if (res.data?.version) {
                  handledResetVersionRef.current = res.data.version;
                }
                setEditorEpoch((n) => n + 1);
              }}
              onInsertAiParagraphs={handleInsertAiParagraphs}
              onInsertAiTasks={handleInsertAiTasks}
              onMoveSuggestedParent={handleMoveParent}
            />
          )}

          <SharePageModal
            workspaceId={workspaceId}
            pageId={page.id}
            canManageShare={isAdmin || canEdit}
            isOpen={showShareModal}
            onClose={() => setShowShareModal(false)}
          />
        </div>
      )}
    </WorkspaceShell>
  );
}
