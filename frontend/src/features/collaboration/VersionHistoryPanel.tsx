import { History, RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import {
  usePageVersionDetailQuery,
  usePageVersionsQuery,
  useRestorePageVersionMutation,
  useSavePageSnapshotMutation,
} from './useCollaboration';

interface VersionHistoryPanelProps {
  workspaceId: string;
  pageId: string;
  canEdit: boolean;
  onAfterRestore?: () => Promise<void> | void;
}

export function VersionHistoryPanel({
  workspaceId,
  pageId,
  canEdit,
  onAfterRestore,
}: VersionHistoryPanelProps) {
  const [selectedVersionId, setSelectedVersionId] = useState<string | undefined>(undefined);
  const versionsQuery = usePageVersionsQuery(pageId, true);
  const detailQuery = usePageVersionDetailQuery(pageId, selectedVersionId);
  const saveSnapshot = useSavePageSnapshotMutation(workspaceId, pageId);
  const restoreVersion = useRestorePageVersionMutation(workspaceId, pageId);

  const versions = versionsQuery.data ?? [];
  const detail = detailQuery.data;

  const handleRestore = async (versionId: string) => {
    await restoreVersion.mutateAsync(versionId);
    setSelectedVersionId(undefined);
    await onAfterRestore?.();
  };

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-ink-secondary">
            Auto-checkpoints &amp; manual snapshots
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={saveSnapshot.isPending}
            onClick={() => saveSnapshot.mutate()}
            leftIcon={<Save className="h-3.5 w-3.5" />}
          >
            Save version
          </Button>
        </div>
      )}

      {versionsQuery.isLoading ? (
        <p className="text-xs text-ink-tertiary">Loading version history...</p>
      ) : versions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-subtle p-5 text-center">
          <History className="mx-auto h-5 w-5 text-ink-tertiary" aria-hidden="true" />
          <p className="mt-2 text-xs text-ink-secondary">
            No version checkpoints yet. Edits or clicking Save version create restorable snapshots.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {versions.map((ver) => {
            const active = selectedVersionId === ver.id;
            return (
              <li
                key={ver.id}
                className={cn(
                  'rounded-lg border p-3 transition-colors',
                  active ? 'border-accent bg-accent-soft/20' : 'border-line-subtle bg-canvas',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="neutral">v{ver.versionNumber}</Badge>
                      <span className="truncate text-xs font-medium text-ink">{ver.title}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-ink-tertiary">
                      {ver.createdBy ? `${ver.createdBy.displayName} · ` : ''}
                      {new Date(ver.createdAt).toLocaleString()} · {ver.blockCount} blocks
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setSelectedVersionId(active ? undefined : ver.id)
                    }
                  >
                    {active ? 'Hide' : 'Compare'}
                  </Button>
                </div>

                {active && detail && (
                  <div className="mt-3 space-y-2.5 border-t border-line-subtle pt-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink-secondary">
                        Diff vs current: +{detail.diffFromCurrent.stats.added} / -
                        {detail.diffFromCurrent.stats.removed}
                      </span>
                      {canEdit && (
                        <Button
                          type="button"
                          size="sm"
                          isLoading={restoreVersion.isPending}
                          onClick={() => void handleRestore(ver.id)}
                          leftIcon={<RotateCcw className="h-3 w-3" />}
                        >
                          Restore version
                        </Button>
                      )}
                    </div>

                    <div className="max-h-48 overflow-y-auto rounded border border-line-subtle bg-surface-elevated p-2 font-mono text-[11px]">
                      {detail.diffFromCurrent.hunks.length === 0 ? (
                        <p className="text-ink-tertiary">Identical to current content.</p>
                      ) : (
                        detail.diffFromCurrent.hunks.map((hunk, i) => (
                          <div
                            key={i}
                            className={cn(
                              'rounded px-1.5 py-0.5',
                              hunk.kind === 'added' && 'bg-status-success/15 text-status-success',
                              hunk.kind === 'removed' && 'bg-status-danger/15 text-status-danger line-through',
                              hunk.kind === 'same' && 'text-ink-secondary',
                            )}
                          >
                            {hunk.kind === 'added' ? '+ ' : hunk.kind === 'removed' ? '- ' : '  '}
                            {hunk.text}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
