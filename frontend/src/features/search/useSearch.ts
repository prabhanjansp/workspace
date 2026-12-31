import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearSearchHistory,
  fetchSearchSuggestions,
  recordSearchHistory,
  type SearchCategory,
  searchWorkspace,
} from './search.api';

export function searchResultsKey(
  workspaceId: string | undefined,
  q: string,
  type: SearchCategory,
) {
  return ['workspaces', workspaceId, 'search', q, type] as const;
}

export function searchSuggestionsKey(workspaceId: string | undefined, q: string) {
  return ['workspaces', workspaceId, 'search', 'suggestions', q] as const;
}

export function useWorkspaceSearchQuery(
  workspaceId: string | undefined,
  q: string,
  type: SearchCategory = 'all',
  enabled = true,
) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: searchResultsKey(workspaceId, trimmed, type),
    queryFn: () => searchWorkspace(workspaceId!, { q: trimmed, type, limit: 25 }),
    enabled: Boolean(workspaceId && trimmed.length > 0 && enabled),
  });
}

export function useSearchSuggestionsQuery(
  workspaceId: string | undefined,
  q = '',
  enabled = true,
) {
  const trimmed = q.trim();
  return useQuery({
    queryKey: searchSuggestionsKey(workspaceId, trimmed),
    queryFn: () => fetchSearchSuggestions(workspaceId!, trimmed),
    enabled: Boolean(workspaceId && enabled),
  });
}

export function useRecordSearchHistoryMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { query: string; type?: SearchCategory }) =>
      recordSearchHistory(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['workspaces', workspaceId, 'search', 'suggestions'],
      });
    },
  });
}

export function useClearSearchHistoryMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => clearSearchHistory(workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['workspaces', workspaceId, 'search', 'suggestions'],
      });
    },
  });
}
