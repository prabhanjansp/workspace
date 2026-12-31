import { Clock, History, Search, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { WorkspaceRagPanel } from '../ai/WorkspaceRagPanel';
import { useWorkspacesQuery } from '../workspace/useWorkspaces';
import { WorkspaceShell } from '../workspace/WorkspaceShell';
import { resolveSearchItemHref, SearchResultIcon } from './CommandPalette';
import { HighlightedSnippet } from './HighlightedSnippet';
import type { SearchCategory } from './search.api';
import {
  useClearSearchHistoryMutation,
  useRecordSearchHistoryMutation,
  useSearchSuggestionsQuery,
  useWorkspaceSearchQuery,
} from './useSearch';

const CATEGORIES: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'All Results' },
  { id: 'pages', label: 'Pages' },
  { id: 'databases', label: 'Databases' },
  { id: 'records', label: 'Database Records' },
  { id: 'workspace', label: 'Workspace & Members' },
];

export function SearchPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const initialType = (searchParams.get('type') as SearchCategory) || 'all';

  const [draftInput, setDraftInput] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [category, setCategory] = useState<SearchCategory>(initialType);
  const [searchMode, setSearchMode] = useState<'keyword' | 'ai'>('keyword');

  const workspacesQuery = useWorkspacesQuery();
  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId) ?? null;
  const isAdmin =
    activeWorkspace?.role === 'OWNER' || activeWorkspace?.role === 'ADMIN';

  const searchQuery = useWorkspaceSearchQuery(workspaceId, submittedQuery, category, true);
  const suggestionsQuery = useSearchSuggestionsQuery(workspaceId, draftInput, true);
  const recordHistoryMutation = useRecordSearchHistoryMutation(workspaceId ?? '');
  const clearHistoryMutation = useClearSearchHistoryMutation(workspaceId ?? '');

  const runSearch = (query: string, nextCategory = category) => {
    const trimmed = query.trim();
    setDraftInput(query);
    setSubmittedQuery(trimmed);
    setCategory(nextCategory);

    const next = new URLSearchParams();
    if (trimmed) next.set('q', trimmed);
    if (nextCategory !== 'all') next.set('type', nextCategory);
    setSearchParams(next, { replace: true });

    if (trimmed && workspaceId) {
      recordHistoryMutation.mutate({ query: trimmed, type: nextCategory });
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(draftInput, category);
  };

  const data = searchQuery.data;
  const suggestions = suggestionsQuery.data;

  return (
    <WorkspaceShell
      workspaces={workspaces}
      activeWorkspace={activeWorkspace}
      pageTitle="Workspace Search"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">Search Workspace</h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Full-text PostgreSQL search (`tsvector` + GIN) and pgvector AI Q&amp;A scoped
              strictly by workspace &amp; page permissions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Search mode"
            className="inline-flex rounded-lg border border-line-subtle bg-sidebar p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={searchMode === 'keyword'}
              onClick={() => setSearchMode('keyword')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                searchMode === 'keyword'
                  ? 'bg-canvas text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Keyword Search
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={searchMode === 'ai'}
              onClick={() => setSearchMode('ai')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                searchMode === 'ai'
                  ? 'bg-accent text-accent-foreground shadow-xs'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Ask AI (RAG)
            </button>
          </div>
        </div>

        {searchMode === 'ai' && workspaceId ? (
          <WorkspaceRagPanel workspaceId={workspaceId} isAdmin={isAdmin} />
        ) : (
          <>
            <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Full workspace search query"
              value={draftInput}
              onChange={(e) => setDraftInput(e.target.value)}
              placeholder="Search titles, content, database rows, or members..."
              className="h-10 w-full rounded-lg border border-line-subtle bg-canvas pl-9 pr-3 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <Button type="submit">Search</Button>
        </form>

        {/* Recent Searches */}
        {suggestions && suggestions.recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-medium text-ink-tertiary">
              <History className="h-3.5 w-3.5" />
              Recent:
            </span>
            {suggestions.recentSearches.map((entry) => (
              <button
                key={entry.query}
                type="button"
                onClick={() => runSearch(entry.query)}
                className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-elevated px-2.5 py-1 text-xs text-ink hover:border-accent"
              >
                <Clock className="h-3 w-3 text-ink-tertiary" />
                {entry.query}
              </button>
            ))}
            <button
              type="button"
              onClick={() => clearHistoryMutation.mutate()}
              className="text-xs text-ink-tertiary hover:text-ink"
            >
              Clear history
            </button>
          </div>
        )}

        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line-subtle pb-3">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                if (submittedQuery) {
                  const next = new URLSearchParams();
                  next.set('q', submittedQuery);
                  if (cat.id !== 'all') next.set('type', cat.id);
                  setSearchParams(next, { replace: true });
                }
              }}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                category === cat.id
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-surface-elevated hover:text-ink',
              )}
            >
              {cat.label}
            </button>
          ))}

          {data && (
            <span className="ml-auto text-xs text-ink-tertiary">
              {data.counts.total} results ({data.tookMs}ms)
            </span>
          )}
        </div>

        {/* Results */}
        {!submittedQuery ? (
          <Card variant="elevated" className="p-8 text-center text-sm text-ink-secondary">
            Enter a keyword above (or press <kbd className="rounded border px-1.5 py-0.5 text-xs">Cmd/Ctrl + K</kbd> anywhere) to search across this workspace.
          </Card>
        ) : searchQuery.isLoading ? (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-xl bg-surface-elevated" />
            <div className="h-20 animate-pulse rounded-xl bg-surface-elevated" />
          </div>
        ) : data && data.results.length === 0 ? (
          <Card variant="elevated" className="p-8 text-center">
            <p className="text-sm font-medium text-ink">
              No results matched &ldquo;{submittedQuery}&rdquo;.
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Archived pages inside Trash are excluded from standard workspace search.
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {data?.results.map((item) => (
              <Link
                key={`${item.kind}-${item.kind === 'record' ? item.rowId : item.id}`}
                to={resolveSearchItemHref(item)}
                className="block rounded-xl border border-line-subtle bg-canvas p-4 transition-colors hover:border-accent"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5">
                      <SearchResultIcon kind={item.kind} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{item.title}</span>
                        {item.kind === 'record' && (
                          <Badge variant="neutral">
                            {item.databaseTitle} · {item.matchedProperty}
                          </Badge>
                        )}
                      </div>
                      <HighlightedSnippet parts={item.snippet} />
                    </div>
                  </div>
                  <Badge variant="neutral" className="shrink-0 uppercase">
                    {item.kind}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
