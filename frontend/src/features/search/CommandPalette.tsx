import {
  ArrowRight,
  Clock,
  Database,
  FileText,
  History,
  Search,
  Table2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { cn } from '../../lib/cn';
import { HighlightedSnippet } from './HighlightedSnippet';
import type { SearchCategory, SearchResultItemDto } from './search.api';
import {
  useClearSearchHistoryMutation,
  useRecordSearchHistoryMutation,
  useSearchSuggestionsQuery,
  useWorkspaceSearchQuery,
} from './useSearch';

interface CommandPaletteProps {
  workspaceId: string;
  workspaceName: string;
  isOpen: boolean;
  onClose: () => void;
}

const FILTER_TABS: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pages', label: 'Pages' },
  { id: 'databases', label: 'Databases' },
  { id: 'records', label: 'Records' },
  { id: 'workspace', label: 'Workspace' },
];

export function resolveSearchItemHref(item: SearchResultItemDto): string {
  switch (item.kind) {
    case 'page':
      return `/workspace/${item.workspaceId}/pages/${item.id}`;
    case 'database':
      return `/workspace/${item.workspaceId}/databases/${item.id}`;
    case 'record':
      return `/workspace/${item.workspaceId}/databases/${item.databaseId}`;
    case 'workspace':
      return item.href;
  }
}

export function SearchResultIcon({ kind }: { kind: SearchResultItemDto['kind'] }) {
  switch (kind) {
    case 'page':
      return <FileText className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />;
    case 'database':
      return <Database className="h-4 w-4 shrink-0 text-accent-route" aria-hidden="true" />;
    case 'record':
      return <Table2 className="h-4 w-4 shrink-0 text-status-success" aria-hidden="true" />;
    case 'workspace':
      return <Users className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
  }
}

export function CommandPalette({
  workspaceId,
  workspaceName,
  isOpen,
  onClose,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const [inputValue, setInputValue] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(inputValue.trim());
    }, 160);
    return () => window.clearTimeout(timer);
  }, [inputValue]);

  useEffect(() => {
    if (!isOpen) {
      setInputValue('');
      setDebouncedQuery('');
      setCategory('all');
      setActiveIndex(0);
    }
  }, [isOpen]);

  const searchQuery = useWorkspaceSearchQuery(workspaceId, debouncedQuery, category, isOpen);
  const suggestionsQuery = useSearchSuggestionsQuery(workspaceId, debouncedQuery, isOpen);
  const recordHistoryMutation = useRecordSearchHistoryMutation(workspaceId);
  const clearHistoryMutation = useClearSearchHistoryMutation(workspaceId);

  const results = searchQuery.data?.results ?? [];

  useEffect(() => {
    setActiveIndex(0);
  }, [debouncedQuery, category, results.length]);

  if (!isOpen) return null;

  const navigateToResult = (item: SearchResultItemDto) => {
    if (debouncedQuery) {
      recordHistoryMutation.mutate({ query: debouncedQuery, type: category });
    }
    onClose();
    navigate(resolveSearchItemHref(item));
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[activeIndex];
      if (target) {
        navigateToResult(target);
      }
    }
  };

  const suggestions = suggestionsQuery.data;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Search ${workspaceName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/45 px-4 pt-[10vh] backdrop-blur-xs"
    >
      <div className="flex max-h-[78vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line-subtle bg-canvas shadow-xl">
        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 border-b border-line-subtle px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-ink-tertiary" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            aria-label="Search workspace"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={`Search pages, databases, records, or members in ${workspaceName}...`}
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-tertiary focus:outline-none"
          />
          {inputValue && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => setInputValue('')}
              className="rounded p-1 text-ink-tertiary hover:bg-surface-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Close search palette"
            onClick={onClose}
            className="rounded border border-line-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-tertiary hover:text-ink"
          >
            Esc
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 border-b border-line-subtle bg-surface-elevated px-4 py-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                category === tab.id
                  ? 'bg-canvas text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3">
          {!debouncedQuery ? (
            <div className="space-y-4 p-1">
              {/* Recent Searches */}
              {suggestions && suggestions.recentSearches.length > 0 && (
                <section aria-label="Recent searches">
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                      <History className="h-3 w-3" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => clearHistoryMutation.mutate()}
                      className="text-[11px] text-ink-tertiary hover:text-ink"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {suggestions.recentSearches.map((item) => (
                      <button
                        key={item.query}
                        type="button"
                        onClick={() => setInputValue(item.query)}
                        className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-elevated px-2.5 py-1 text-xs text-ink hover:border-accent"
                      >
                        <Clock className="h-3 w-3 text-ink-tertiary" />
                        {item.query}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Suggested Pages */}
              <section aria-label="Suggested pages">
                <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                  Quick Jump — Pages
                </p>
                {suggestions && suggestions.suggestedPages.length > 0 ? (
                  <ul className="space-y-1">
                    {suggestions.suggestedPages.map((page) => (
                      <li key={page.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate(`/workspace/${workspaceId}/pages/${page.id}`);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-elevated"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <FileText className="h-4 w-4 shrink-0 text-accent" />
                            <span className="truncate font-medium">{page.title}</span>
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-2 text-xs text-ink-tertiary">
                    No active pages yet. Start typing above to search everything.
                  </p>
                )}
              </section>

              {/* Suggested Databases */}
              {suggestions && suggestions.suggestedDatabases.length > 0 && (
                <section aria-label="Suggested databases">
                  <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">
                    Databases &amp; Boards
                  </p>
                  <ul className="space-y-1">
                    {suggestions.suggestedDatabases.map((db) => (
                      <li key={db.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate(`/workspace/${workspaceId}/databases/${db.id}`);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-elevated"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Database className="h-4 w-4 shrink-0 text-accent-route" />
                            <span className="truncate font-medium">{db.title}</span>
                          </span>
                          <Badge variant="neutral">{db.rowCount} rows</Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ) : searchQuery.isLoading ? (
            <div className="space-y-2 p-2">
              <div className="h-12 animate-pulse rounded-lg bg-surface-elevated" />
              <div className="h-12 animate-pulse rounded-lg bg-surface-elevated" />
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-ink">
                No matches found for &ldquo;{debouncedQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Try another keyword or switch category filter tabs above.
              </p>
            </div>
          ) : (
            <ul role="listbox" aria-label="Search results" className="space-y-1">
              {results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <li key={`${item.kind}-${item.kind === 'record' ? item.rowId : item.id}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => navigateToResult(item)}
                      className={cn(
                        'flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                        isSelected ? 'bg-accent-soft/60' : 'hover:bg-surface-elevated',
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="mt-0.5">
                          <SearchResultIcon kind={item.kind} />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-ink">
                              {item.title}
                            </span>
                            {item.kind === 'record' && (
                              <Badge variant="neutral">
                                {item.databaseTitle} · {item.matchedProperty}
                              </Badge>
                            )}
                            {item.kind === 'workspace' && (
                              <Badge variant="neutral">{item.subtitle}</Badge>
                            )}
                          </div>
                          <div>
                            <HighlightedSnippet parts={item.snippet} />
                          </div>
                        </div>
                      </div>

                      <Badge variant="neutral" className="shrink-0 text-[10px] uppercase">
                        {item.kind}
                      </Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-line-subtle bg-surface-elevated px-4 py-2 text-[11px] text-ink-tertiary">
          <span>
            Navigate with ↑↓ · Open with ↵
            {searchQuery.data ? ` · ${searchQuery.data.tookMs}ms` : ''}
          </span>
          <Link
            to={`/workspace/${workspaceId}/search${debouncedQuery ? `?q=${encodeURIComponent(debouncedQuery)}` : ''}`}
            onClick={onClose}
            className="font-medium text-accent hover:underline"
          >
            Open full search view →
          </Link>
        </div>
      </div>
    </div>
  );
}
