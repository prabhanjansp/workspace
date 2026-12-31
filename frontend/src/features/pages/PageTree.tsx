import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import type { PageTreeNode } from './pages.api';
import { PageIcon } from './PageIcon';

interface PageTreeProps {
  workspaceId: string;
  nodes: PageTreeNode[];
  activePageId?: string;
  canEdit: boolean;
  onAddSubpage: (parentId: string) => void;
  depth?: number;
}

export const PageTree = memo(function PageTree({
  workspaceId,
  nodes,
  activePageId,
  canEdit,
  onAddSubpage,
  depth = 0,
}: PageTreeProps) {
  const expandedPageIds = useWorkspaceUiStore((s) => s.expandedPageIds);
  const togglePageExpanded = useWorkspaceUiStore((s) => s.togglePageExpanded);
  const setPageExpanded = useWorkspaceUiStore((s) => s.setPageExpanded);

  if (nodes.length === 0 && depth === 0) {
    return (
      <p className="px-2.5 py-2 text-xs text-ink-tertiary">
        No pages yet.{canEdit ? ' Create one above to get started.' : ''}
      </p>
    );
  }

  return (
    <ul className="space-y-0.5" role={depth === 0 ? 'tree' : 'group'}>
      {nodes.map((node) => {
        const hasChildren = node.children.length > 0;
        const isExpanded = Boolean(expandedPageIds[node.id]);
        const isActive = node.id === activePageId;

        return (
          <li key={node.id} role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined}>
            <div
              className={cn(
                'group flex items-center gap-1 rounded-md py-1 pr-1.5 text-sm transition-colors',
                isActive
                  ? 'bg-accent-soft font-medium text-accent'
                  : 'text-ink-secondary hover:bg-muted hover:text-ink',
              )}
              style={{ paddingLeft: `${depth * 14 + 6}px` }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={isExpanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
                  onClick={() => togglePageExpanded(node.id)}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-line-subtle/60"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <span className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}

              <Link
                to={`/workspace/${workspaceId}/pages/${node.id}`}
                className="flex min-w-0 flex-1 items-center gap-2 py-0.5"
              >
                <PageIcon icon={node.icon} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{node.title}</span>
              </Link>

              {canEdit && (
                <button
                  type="button"
                  aria-label={`Add subpage under ${node.title}`}
                  title="Add subpage"
                  onClick={() => {
                    setPageExpanded(node.id, true);
                    onAddSubpage(node.id);
                  }}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity hover:bg-line-subtle group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {hasChildren && isExpanded && (
              <PageTree
                workspaceId={workspaceId}
                nodes={node.children}
                activePageId={activePageId}
                canEdit={canEdit}
                onAddSubpage={onAddSubpage}
                depth={depth + 1}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
});
