import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteAttachment,
  fetchPageAttachments,
  uploadWorkspaceAttachment,
} from './attachments.api';

export function pageAttachmentsKey(workspaceId: string | undefined, pageId: string | undefined) {
  return ['workspaces', workspaceId, 'pages', pageId, 'attachments'] as const;
}

export function usePageAttachmentsQuery(
  workspaceId: string | undefined,
  pageId: string | undefined,
) {
  return useQuery({
    queryKey: pageAttachmentsKey(workspaceId, pageId),
    queryFn: () => fetchPageAttachments(workspaceId!, pageId!),
    enabled: Boolean(workspaceId && pageId),
  });
}

export function useUploadAttachmentMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) =>
      uploadWorkspaceAttachment({ workspaceId, pageId, file }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageAttachmentsKey(workspaceId, pageId) });
    },
  });
}

export function useDeleteAttachmentMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAttachment,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pageAttachmentsKey(workspaceId, pageId) });
    },
  });
}
