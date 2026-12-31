import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pageDetailKey, workspacePagesKey } from '../pages/usePages';
import {
  createPageComment,
  deleteComment,
  fetchNotifications,
  fetchPageComments,
  fetchPageShareState,
  fetchPageVersionDetail,
  fetchPageVersions,
  fetchPublicPage,
  fetchWorkspaceActivity,
  markAllNotificationsRead,
  markNotificationRead,
  type PageVisibility,
  removePageShareMember,
  restorePageVersion,
  savePageSnapshot,
  updateComment,
  updatePageVisibility,
  upsertPageShareMember,
} from './collaboration.api';

export function pageShareKey(pageId: string | undefined) {
  return ['pages', pageId, 'share'] as const;
}

export function pageCommentsKey(pageId: string | undefined) {
  return ['pages', pageId, 'comments'] as const;
}

export function pageVersionsKey(pageId: string | undefined) {
  return ['pages', pageId, 'versions'] as const;
}

export function pageVersionDetailKey(pageId: string | undefined, versionId: string | undefined) {
  return ['pages', pageId, 'versions', versionId] as const;
}

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const;

export function workspaceActivityKey(workspaceId: string | undefined) {
  return ['workspaces', workspaceId, 'activity'] as const;
}

export function usePageShareQuery(pageId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: pageShareKey(pageId),
    queryFn: () => fetchPageShareState(pageId!),
    enabled: Boolean(pageId && enabled),
  });
}

export function useUpdatePageVisibilityMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (visibility: PageVisibility) => updatePageVisibility(pageId, visibility),
    onSuccess: (share) => {
      queryClient.setQueryData(pageShareKey(pageId), share);
      void queryClient.invalidateQueries({ queryKey: pageDetailKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function useUpsertPageShareMemberMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { userId: string; role: 'VIEWER' | 'EDITOR' | 'ADMIN' }) =>
      upsertPageShareMember(pageId, payload),
    onSuccess: (share) => {
      queryClient.setQueryData(pageShareKey(pageId), share);
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function useRemovePageShareMemberMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => removePageShareMember(pageId, userId),
    onSuccess: (share) => {
      queryClient.setQueryData(pageShareKey(pageId), share);
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function usePublicPageQuery(pageId: string | undefined) {
  return useQuery({
    queryKey: ['public-pages', pageId],
    queryFn: () => fetchPublicPage(pageId!),
    enabled: Boolean(pageId),
    retry: false,
  });
}

export function usePageCommentsQuery(pageId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: pageCommentsKey(pageId),
    queryFn: () => fetchPageComments(pageId!),
    enabled: Boolean(pageId && enabled),
  });
}

export function useCreateCommentMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { body: string; parentCommentId?: string | null }) =>
      createPageComment(pageId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageCommentsKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}

export function useUpdateCommentMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      commentId,
      body,
      isResolved,
    }: {
      commentId: string;
      body?: string;
      isResolved?: boolean;
    }) => updateComment(commentId, { body, isResolved }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageCommentsKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function useDeleteCommentMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => deleteComment(commentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageCommentsKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function usePageVersionsQuery(pageId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: pageVersionsKey(pageId),
    queryFn: () => fetchPageVersions(pageId!),
    enabled: Boolean(pageId && enabled),
  });
}

export function usePageVersionDetailQuery(
  pageId: string | undefined,
  versionId: string | undefined,
) {
  return useQuery({
    queryKey: pageVersionDetailKey(pageId, versionId),
    queryFn: () => fetchPageVersionDetail(pageId!, versionId!),
    enabled: Boolean(pageId && versionId),
  });
}

export function useSavePageSnapshotMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => savePageSnapshot(pageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageVersionsKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function useRestorePageVersionMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => restorePageVersion(pageId, versionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageDetailKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: pageVersionsKey(pageId) });
      void queryClient.invalidateQueries({ queryKey: workspacePagesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: workspaceActivityKey(workspaceId) });
    },
  });
}

export function useNotificationsQuery(enabled = true) {
  return useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: () => fetchNotifications(false),
    enabled,
    refetchInterval: 30_000,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}

export function useWorkspaceActivityQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: workspaceActivityKey(workspaceId),
    queryFn: () => fetchWorkspaceActivity(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}
