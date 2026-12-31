import {
  CheckSquare,
  FileText,
  FolderTree,
  PenLine,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import type {
  AiExtractTasksResult,
  AiOrganizationSuggestion,
  AiSummaryMode,
  AiSummaryResult,
  AiTone,
  AiWriteAssistResult,
  AiWriteMode,
  ExtractedTask,
} from './ai.api';
import {
  useAiWriteMutation,
  useExtractTasksMutation,
  useSuggestOrganizationMutation,
  useSummarizePageMutation,
} from './useAi';

type AiToolTab = 'summarize' | 'write' | 'tasks' | 'organize';

interface AiPageAssistantPanelProps {
  workspaceId: string;
  pageId: string;
  canEdit: boolean;
  onInsertParagraphs?: (paragraphs: string[]) => Promise<void> | void;
  onInsertTasks?: (tasks: ExtractedTask[]) => Promise<void> | void;
  onApplyParentSuggestion?: (parentId: string | null) => Promise<void> | void;
}

const TOOL_TABS: Array<{ id: AiToolTab; label: string; icon: typeof Sparkles }> = [
  { id: 'summarize', label: 'Summary', icon: FileText },
  { id: 'write', label: 'Write', icon: PenLine },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'organize', label: 'Organize', icon: FolderTree },
];

export function AiPageAssistantPanel({
  workspaceId,
  pageId,
  canEdit,
  onInsertParagraphs,
  onInsertTasks,
  onApplyParentSuggestion,
}: AiPageAssistantPanelProps) {
  const [tool, setTool] = useState<AiToolTab>('summarize');
  const [summaryMode, setSummaryMode] = useState<AiSummaryMode>('document');
  const [summaryResult, setSummaryResult] = useState<AiSummaryResult | null>(null);

  const [writeMode, setWriteMode] = useState<AiWriteMode>('continue');
  const [writeTone, setWriteTone] = useState<AiTone>('professional');
  const [writeInstruction, setWriteInstruction] = useState('');
  const [writeResult, setWriteResult] = useState<AiWriteAssistResult | null>(null);

  const [tasksResult, setTasksResult] = useState<AiExtractTasksResult | null>(null);
  const [orgResult, setOrgResult] = useState<AiOrganizationSuggestion | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const summarizeMut = useSummarizePageMutation(workspaceId, pageId);
  const writeMut = useAiWriteMutation(workspaceId, pageId);
  const extractTasksMut = useExtractTasksMutation(workspaceId, pageId);
  const organizeMut = useSuggestOrganizationMutation(workspaceId, pageId);

  const handleSummarize = async () => {
    setActionNotice(null);
    const res = await summarizeMut.mutateAsync({ mode: summaryMode, maxPoints: 5 });
    setSummaryResult(res);
  };

  const handleWrite = async () => {
    setActionNotice(null);
    const res = await writeMut.mutateAsync({
      mode: writeMode,
      tone: writeTone,
      instruction: writeInstruction.trim() || undefined,
    });
    setWriteResult(res);
  };

  const handleInsertDraft = async () => {
    if (!writeResult || !onInsertParagraphs) return;
    await onInsertParagraphs(writeResult.paragraphs);
    setActionNotice('Inserted generated draft into page.');
  };

  const handleExtractTasks = async () => {
    setActionNotice(null);
    const res = await extractTasksMut.mutateAsync({ maxTasks: 12 });
    setTasksResult(res);
  };

  const handleInsertChecklist = async () => {
    if (!tasksResult?.tasks.length || !onInsertTasks) return;
    await onInsertTasks(tasksResult.tasks);
    setActionNotice(`Added ${tasksResult.tasks.length} checklist items to page.`);
  };

  const handleOrganize = async () => {
    setActionNotice(null);
    const res = await organizeMut.mutateAsync({ maxSuggestions: 3 });
    setOrgResult(res);
  };

  const handleMoveToSuggestedParent = async () => {
    if (!orgResult || !onApplyParentSuggestion) return;
    await onApplyParentSuggestion(orgResult.suggestedParentId);
    setActionNotice(
      orgResult.suggestedParentTitle
        ? `Moved page under "${orgResult.suggestedParentTitle}".`
        : 'Kept page at Workspace Root.',
    );
  };

  const activeError =
    summarizeMut.error || writeMut.error || extractTasksMut.error || organizeMut.error;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1 rounded-lg border border-line-subtle bg-sidebar/70 p-1">
        {TOOL_TABS.map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors',
                active
                  ? 'bg-accent text-accent-foreground shadow-xs'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeError && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger"
        >
          {activeError instanceof Error ? activeError.message : 'AI request failed'}
        </div>
      )}

      {actionNotice && (
        <div className="rounded-lg border border-status-success/30 bg-status-success/10 px-3 py-2 text-xs text-status-success">
          {actionNotice}
        </div>
      )}

      {tool === 'summarize' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            {(['document', 'meeting_notes'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSummaryMode(m)}
                className={cn(
                  'flex-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                  summaryMode === m
                    ? 'border-accent bg-accent-soft text-accent-hover dark:text-accent'
                    : 'border-line-subtle bg-canvas text-ink-secondary hover:text-ink',
                )}
              >
                {m === 'document' ? 'Document' : 'Meeting Notes'}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            className="w-full"
            isLoading={summarizeMut.isPending}
            onClick={() => void handleSummarize()}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          >
            {summaryMode === 'meeting_notes' ? 'Summarize Meeting' : 'Summarize Page'}
          </Button>

          {summaryResult && (
            <div className="space-y-3 rounded-lg border border-line-subtle bg-canvas p-3 text-xs">
              <div className="flex items-center justify-between text-[11px] text-ink-tertiary">
                <span>{summaryResult.provider}</span>
                <span className="font-mono">{summaryResult.tokensUsed} tok</span>
              </div>
              <p className="leading-relaxed text-ink">{summaryResult.summary}</p>
              {summaryResult.keyPoints.length > 0 && (
                <div>
                  <p className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-ink-tertiary">
                    Key Points
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-ink-secondary">
                    {summaryResult.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}
              {summaryResult.decisions.length > 0 && (
                <div>
                  <p className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-accent-route">
                    Decisions
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-ink-secondary">
                    {summaryResult.decisions.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {summaryResult.openQuestions.length > 0 && (
                <div>
                  <p className="mb-1 font-semibold uppercase tracking-wide text-[10px] text-status-warning">
                    Open Questions
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-ink-secondary">
                    {summaryResult.openQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tool === 'write' && (
        <div className="space-y-3">
          {!canEdit ? (
            <p className="rounded-lg border border-line-subtle bg-sidebar/60 p-3 text-xs text-ink-secondary">
              Editor access is required to generate AI writing insertions on this page.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-ink-secondary">
                  Action
                  <select
                    aria-label="Writing mode"
                    value={writeMode}
                    onChange={(e) => setWriteMode(e.target.value as AiWriteMode)}
                    className="mt-1 h-8 w-full rounded-md border border-line-subtle bg-canvas px-2 text-xs text-ink"
                  >
                    <option value="continue">Continue Writing</option>
                    <option value="rewrite">Rewrite</option>
                    <option value="expand">Expand Section</option>
                    <option value="shorten">Make Concise</option>
                    <option value="fix_grammar">Fix Grammar</option>
                    <option value="change_tone">Change Tone</option>
                  </select>
                </label>

                <label className="text-xs text-ink-secondary">
                  Tone
                  <select
                    aria-label="Writing tone"
                    value={writeTone}
                    onChange={(e) => setWriteTone(e.target.value as AiTone)}
                    className="mt-1 h-8 w-full rounded-md border border-line-subtle bg-canvas px-2 text-xs text-ink"
                  >
                    <option value="professional">Professional</option>
                    <option value="technical">Technical</option>
                    <option value="concise">Concise</option>
                    <option value="friendly">Friendly</option>
                  </select>
                </label>
              </div>

              <textarea
                aria-label="AI writing instruction"
                rows={3}
                value={writeInstruction}
                onChange={(e) => setWriteInstruction(e.target.value)}
                placeholder="Optional topic or instruction (e.g., draft rollout acceptance criteria)..."
                className="w-full rounded-md border border-line-subtle bg-canvas p-2.5 text-xs text-ink focus:border-accent focus:outline-none"
              />

              <Button
                type="button"
                size="sm"
                className="w-full"
                isLoading={writeMut.isPending}
                onClick={() => void handleWrite()}
                leftIcon={<PenLine className="h-3.5 w-3.5" />}
              >
                Generate Draft
              </Button>

              {writeResult && (
                <div className="space-y-2.5 rounded-lg border border-line-subtle bg-canvas p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-ink-tertiary">
                    <span>{writeResult.mode}</span>
                    <span className="font-mono">{writeResult.tokensUsed} tok</span>
                  </div>
                  <p className="whitespace-pre-line leading-relaxed text-ink">
                    {writeResult.generatedText}
                  </p>
                  {onInsertParagraphs && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => void handleInsertDraft()}
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Insert into Document
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tool === 'tasks' && (
        <div className="space-y-3">
          <Button
            type="button"
            size="sm"
            className="w-full"
            isLoading={extractTasksMut.isPending}
            onClick={() => void handleExtractTasks()}
            leftIcon={<CheckSquare className="h-3.5 w-3.5" />}
          >
            Extract Action Tasks
          </Button>

          {tasksResult && (
            <div className="space-y-2.5">
              {tasksResult.tasks.length === 0 ? (
                <p className="rounded-lg border border-line-subtle bg-canvas p-3 text-xs text-ink-secondary">
                  No clear action items or checklist tasks found in this page yet.
                </p>
              ) : (
                <>
                  <ul className="space-y-2">
                    {tasksResult.tasks.map((task, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-line-subtle bg-canvas p-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-ink">{task.title}</span>
                          <Badge
                            variant={
                              task.priority === 'High'
                                ? 'warning'
                                : task.priority === 'Low'
                                  ? 'neutral'
                                  : 'accent'
                            }
                          >
                            {task.priority}
                          </Badge>
                        </div>
                        {(task.assigneeHint || task.dueHint) && (
                          <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-ink-tertiary">
                            {task.assigneeHint && <span>@{task.assigneeHint}</span>}
                            {task.dueHint && <span>Due: {task.dueHint}</span>}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canEdit && onInsertTasks && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => void handleInsertChecklist()}
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Insert as Checklist Block
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {tool === 'organize' && (
        <div className="space-y-3">
          <Button
            type="button"
            size="sm"
            className="w-full"
            isLoading={organizeMut.isPending}
            onClick={() => void handleOrganize()}
            leftIcon={<FolderTree className="h-3.5 w-3.5" />}
          >
            Suggest Organization
          </Button>

          {orgResult && (
            <div className="space-y-3 rounded-lg border border-line-subtle bg-canvas p-3 text-xs">
              <div>
                <p className="font-semibold uppercase tracking-wide text-[10px] text-ink-tertiary">
                  Suggested Parent
                </p>
                <p className="mt-1 font-medium text-ink">
                  {orgResult.suggestedParentTitle ?? 'Workspace Root (Top-Level)'}
                </p>
                <p className="mt-1 text-[11px] text-ink-secondary">{orgResult.rationale}</p>
              </div>

              {orgResult.suggestedTags.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold uppercase tracking-wide text-[10px] text-ink-tertiary">
                    Suggested Topics
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {orgResult.suggestedTags.map((tag) => (
                      <Badge key={tag} variant="neutral">
                        #{tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="font-semibold uppercase tracking-wide text-[10px] text-ink-tertiary">
                  Synopsis
                </p>
                <p className="mt-1 text-ink-secondary">{orgResult.synopsis}</p>
              </div>

              {canEdit && orgResult.suggestedParentId && onApplyParentSuggestion && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => void handleMoveToSuggestedParent()}
                >
                  Move under &ldquo;{orgResult.suggestedParentTitle}&rdquo;
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
