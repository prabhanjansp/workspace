import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archivePage,
  createPage,
  deletePagePermanently,
  fetchArchivedPages,
  fetchPageDetail,
  fetchWorkspacePages,
  type PageDetailDto,
  restorePage,
  syncPageContent,
  type TiptapDocumentJson,
  togglePageFavorite,
  updatePage,
} from './pages.api';

export function workspacePagesKey(workspaceId: string | undefined) {
  return ['workspaces', workspaceId, 'pages'] as const;
}

export function archivedPagesKey(workspaceId: string | undefined) {
  return ['workspaces', workspaceId, 'pages', 'archived'] as const;
}

export function pageDetailKey(pageId: string | undefined) {
  return ['pages', pageId] as const;
}

export function useWorkspacePagesQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: workspacePagesKey(workspaceId),
    queryFn: () => fetchWorkspacePages(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useArchivedPagesQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: archivedPagesKey(workspaceId),
    queryFn: () => fetchArchivedPages(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function usePageDetailQuery(pageId: string | undefined) {
  return useQuery({
    queryKey: pageDetailKey(pageId),
    queryFn: () => fetchPageDetail(pageId!),
    enabled: Boolean(pageId),
  });
}

export function useCreatePageMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof createPage>[1]) => createPage(workspaceId, payload),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      if (created.parentId) {
        void queryClient.invalidateQueries({ queryKey: pageDetailKey(created.parentId) });
      }
    },
  });
}

export function useUpdatePageMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof updatePage>[1]) => updatePage(pageId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: pageDetailKey(pageId) });
    },
  });
}

export function useArchivePageMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: archivePage,
    onSuccess: (_data, pageId) => {
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: archivedPagesKey(workspaceId) });
      void queryClient.removeQueries({ queryKey: pageDetailKey(pageId) });
    },
  });
}

export function useRestorePageMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: restorePage,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: archivedPagesKey(workspaceId) });
    },
  });
}

export function useDeletePageMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deletePagePermanently,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: archivedPagesKey(workspaceId) });
    },
  });
}

export function useToggleFavoriteMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: togglePageFavorite,
    onSuccess: (_res, pageId) => {
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: pageDetailKey(pageId) });
    },
  });
}

export function useSavePageContentMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      expectedVersion?: number;
      document: TiptapDocumentJson;
      signal?: AbortSignal;
    }) =>
      syncPageContent(
        pageId,
        { expectedVersion: payload.expectedVersion, document: payload.document },
        { signal: payload.signal },
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData<PageDetailDto | undefined>(pageDetailKey(pageId), (prev) =>
        prev
          ? {
              ...prev,
              version: saved.version,
              updatedAt: saved.updatedAt,
              blocks: saved.blocks,
              document: saved.document,
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
    },
  });
}
