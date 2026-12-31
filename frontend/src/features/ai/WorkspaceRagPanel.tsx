import { FileText, RefreshCw, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import type { AiRagAnswer } from './ai.api';
import {
  useAiUsageQuery,
  useAskWorkspaceAiMutation,
  useReindexWorkspaceAiMutation,
} from './useAi';

interface WorkspaceRagPanelProps {
  workspaceId: string;
  isAdmin?: boolean;
}

export function WorkspaceRagPanel({ workspaceId, isAdmin = false }: WorkspaceRagPanelProps) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<AiRagAnswer | null>(null);

  const usageQuery = useAiUsageQuery(workspaceId, Boolean(workspaceId));
  const askMut = useAskWorkspaceAiMutation(workspaceId);
  const reindexMut = useReindexWorkspaceAiMutation(workspaceId);

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 2) return;
    const data = await askMut.mutateAsync({ query: trimmed, topK: 5 });
    setResult(data);
  };

  const usage = usageQuery.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-sidebar/60 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            pgvector ACL-Safe RAG
          </Badge>
          {usage && (
            <span className="text-ink-secondary">
              Daily budget: <strong className="font-mono text-ink">{usage.tokensUsedToday.toLocaleString()}</strong> /{' '}
              <span className="font-mono">{usage.dailyLimitTokens.toLocaleString()}</span> tokens
            </span>
          )}
        </div>

        {isAdmin && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={reindexMut.isPending}
            onClick={() => void reindexMut.mutateAsync()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Re-index Workspace Vectors
          </Button>
        )}
      </div>

      <form onSubmit={(e) => void handleAsk(e)} className="flex flex-wrap gap-2">
        <input
          type="text"
          aria-label="Ask AI question across workspace"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a natural-language question across your authorized pages..."
          className="h-10 min-w-[240px] flex-1 rounded-lg border border-line-subtle bg-canvas px-3.5 text-sm text-ink focus:border-accent focus:outline-none"
        />
        <Button
          type="submit"
          isLoading={askMut.isPending}
          leftIcon={<Sparkles className="h-4 w-4" />}
        >
          Ask AI
        </Button>
      </form>

      {askMut.error && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger/30 bg-status-danger/10 px-4 py-2.5 text-xs text-status-danger"
        >
          {askMut.error instanceof Error ? askMut.error.message : 'Unable to run AI query'}
        </div>
      )}

      {reindexMut.data && (
        <p className="text-xs text-status-success">
          Indexed {reindexMut.data.indexedPages} accessible pages into pgvector.
        </p>
      )}

      {!result ? (
        <Card variant="elevated" className="p-7 text-center text-sm text-ink-secondary">
          Ask anything grounded in this workspace&rsquo;s documents. Vector search respects every
          RESTRICTED page ACL and never retrieves unauthorized content.
        </Card>
      ) : (
        <div className="space-y-4">
          <Card variant="elevated" className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Badge variant="route">
                  Grounding: {Math.round(result.groundingScore * 100)}%
                </Badge>
                <span className="font-mono text-ink-tertiary">
                  {result.provider} · {result.model}
                </span>
              </div>
              <span className="font-mono text-ink-tertiary">
                {result.tokensUsed} tok · {result.tookMs}ms
              </span>
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
              {result.answer}
            </p>
          </Card>

          {result.citations.length > 0 && (
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                Authorized Source Citations ({result.citations.length})
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {result.citations.map((citation) => (
                  <Link
                    key={citation.chunkId}
                    to={`/workspace/${workspaceId}/pages/${citation.pageId}`}
                    className="surface-card block p-3.5 transition-colors hover:border-accent"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <FileText className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        [{citation.index}] {citation.pageTitle}
                      </span>
                      <Badge variant="neutral">
                        {Math.round(citation.similarity * 100)}% match
                      </Badge>
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink-secondary">
                      {citation.excerpt}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
