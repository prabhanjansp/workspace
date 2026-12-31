import { History, MessageSquare, Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import type { ExtractedTask } from '../ai/ai.api';
import { AiPageAssistantPanel } from '../ai/AiPageAssistantPanel';
import { CommentsPanel } from './CommentsPanel';
import { VersionHistoryPanel } from './VersionHistoryPanel';

export type CollaborationTab = 'comments' | 'history' | 'ai';

interface PageCollaborationPanelProps {
  workspaceId: string;
  pageId: string;
  activeTab: CollaborationTab;
  onTabChange: (tab: CollaborationTab) => void;
  onClose: () => void;
  canEdit: boolean;
  isAdmin: boolean;
  onAfterRestore?: () => Promise<void> | void;
  onInsertAiParagraphs?: (paragraphs: string[]) => Promise<void> | void;
  onInsertAiTasks?: (tasks: ExtractedTask[]) => Promise<void> | void;
  onMoveSuggestedParent?: (parentId: string | null) => Promise<void> | void;
}

export function PageCollaborationPanel({
  workspaceId,
  pageId,
  activeTab,
  onTabChange,
  onClose,
  canEdit,
  isAdmin,
  onAfterRestore,
  onInsertAiParagraphs,
  onInsertAiTasks,
  onMoveSuggestedParent,
}: PageCollaborationPanelProps) {
  return (
    <aside
      aria-label="Page collaboration drawer"
      className="w-full shrink-0 rounded-xl border border-line-subtle bg-elevated p-4 lg:w-80 xl:w-96"
    >
      <div className="mb-3 flex items-center justify-between border-b border-line-subtle pb-2.5">
        <div role="tablist" aria-label="Collaboration tabs" className="flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'comments'}
            onClick={() => onTabChange('comments')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              activeTab === 'comments'
                ? 'bg-canvas text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink',
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Comments
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => onTabChange('history')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              activeTab === 'history'
                ? 'bg-canvas text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink',
            )}
          >
            <History className="h-3.5 w-3.5" />
            History
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ai'}
            onClick={() => onTabChange('ai')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              activeTab === 'ai'
                ? 'bg-accent-soft text-accent-hover shadow-xs dark:text-accent'
                : 'text-ink-secondary hover:text-ink',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI
          </button>
        </div>

        <button
          type="button"
          aria-label="Close collaboration panel"
          onClick={onClose}
          className="rounded p-1 text-ink-tertiary hover:bg-muted hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {activeTab === 'comments' ? (
        <CommentsPanel
          workspaceId={workspaceId}
          pageId={pageId}
          canResolveOthers={canEdit}
          isAdmin={isAdmin}
        />
      ) : activeTab === 'history' ? (
        <VersionHistoryPanel
          workspaceId={workspaceId}
          pageId={pageId}
          canEdit={canEdit}
          onAfterRestore={onAfterRestore}
        />
      ) : (
        <AiPageAssistantPanel
          workspaceId={workspaceId}
          pageId={pageId}
          canEdit={canEdit}
          onInsertParagraphs={onInsertAiParagraphs}
          onInsertTasks={onInsertAiTasks}
          onApplyParentSuggestion={onMoveSuggestedParent}
        />
      )}
    </aside>
  );
}
