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
