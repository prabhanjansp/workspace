import { apiFetch } from '../../lib/api-client';

export type SearchCategory = 'all' | 'pages' | 'databases' | 'records' | 'workspace';

export interface SnippetPart {
  text: string;
  highlighted: boolean;
}

export interface PageSearchResultDto {
  kind: 'page';
  id: string;
  workspaceId: string;
  title: string;
  icon: string | null;
  snippet: SnippetPart[];
  rank: number;
  isArchived: boolean;
  updatedAt: string;
}

export interface DatabaseSearchResultDto {
  kind: 'database';
  id: string;
  workspaceId: string;
  title: string;
  description: string | null;
  defaultView: string;
  snippet: SnippetPart[];
  rank: number;
  updatedAt: string;
}

export interface DatabaseRowSearchResultDto {
  kind: 'record';
  rowId: string;
  databaseId: string;
  databaseTitle: string;
  workspaceId: string;
  title: string;
  matchedProperty: string;
  snippet: SnippetPart[];
  rank: number;
  updatedAt: string;
}

export interface WorkspaceSearchResultDto {
  kind: 'workspace';
  id: string;
  workspaceId: string;
  title: string;
  subtitle: string;
  href: string;
  snippet: SnippetPart[];
  rank: number;
}

export type SearchResultItemDto =
  | PageSearchResultDto
  | DatabaseSearchResultDto
  | DatabaseRowSearchResultDto
  | WorkspaceSearchResultDto;

export interface SearchResponseDto {
  query: string;
  type: SearchCategory;
  results: SearchResultItemDto[];
  counts: {
    total: number;
    pages: number;
    databases: number;
    records: number;
    workspace: number;
  };
  tookMs: number;
}

export interface SearchSuggestionsResponseDto {
  recentSearches: Array<{ query: string; searchedAt: string }>;
  suggestedPages: Array<{ id: string; title: string; icon: string | null; updatedAt: string }>;
  suggestedDatabases: Array<{
    id: string;
    title: string;
    defaultView: string;
    rowCount: number;
  }>;
}

export async function searchWorkspace(
  workspaceId: string,
  params: {
    q: string;
    type?: SearchCategory;
    limit?: number;
    recordHistory?: boolean;
  },
): Promise<SearchResponseDto> {
  const qs = new URLSearchParams();
  qs.set('q', params.q);
  if (params.type) qs.set('type', params.type);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.recordHistory) qs.set('recordHistory', 'true');
  return apiFetch<SearchResponseDto>(`/workspaces/${workspaceId}/search?${qs.toString()}`);
}

export async function fetchSearchSuggestions(
  workspaceId: string,
  q = '',
): Promise<SearchSuggestionsResponseDto> {
  const qs = new URLSearchParams();
  if (q.trim()) qs.set('q', q.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<SearchSuggestionsResponseDto>(
    `/workspaces/${workspaceId}/search/suggestions${suffix}`,
  );
}

export async function recordSearchHistory(
  workspaceId: string,
  payload: { query: string; type?: SearchCategory },
): Promise<void> {
  await apiFetch(`/workspaces/${workspaceId}/search/history`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function clearSearchHistory(workspaceId: string): Promise<void> {
  await apiFetch(`/workspaces/${workspaceId}/search/history`, {
    method: 'DELETE',
  });
}
