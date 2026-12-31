import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TiptapDocumentJson } from '../pages/pages.api';
import {
  askWorkspaceAiApi,
  extractPageTasksAiApi,
  getWorkspaceAiUsageApi,
  reindexWorkspaceAiApi,
  suggestOrganizationAiApi,
  summarizePageAiApi,
  writeAssistAiApi,
  type AiSummaryMode,
  type AiTone,
  type AiWriteMode,
  type ExtractedTask,
} from './ai.api';

export function aiUsageQueryKey(workspaceId: string) {
  return ['ai', 'usage', workspaceId] as const;
}

export function useAiUsageQuery(workspaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: aiUsageQueryKey(workspaceId ?? ''),
    queryFn: () => getWorkspaceAiUsageApi(workspaceId!),
    enabled: Boolean(workspaceId) && enabled,
  });
}

export function useAskWorkspaceAiMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { query: string; topK?: number }) =>
      askWorkspaceAiApi(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiUsageQueryKey(workspaceId) });
    },
  });
}

export function useReindexWorkspaceAiMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => reindexWorkspaceAiApi(workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiUsageQueryKey(workspaceId) });
    },
  });
}

export function useSummarizePageMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { mode: AiSummaryMode; maxPoints?: number }) =>
      summarizePageAiApi(pageId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiUsageQueryKey(workspaceId) });
    },
  });
}

export function useExtractTasksMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload?: { maxTasks?: number }) => extractPageTasksAiApi(pageId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiUsageQueryKey(workspaceId) });
    },
  });
}

export function useAiWriteMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      mode: AiWriteMode;
      tone?: AiTone;
      instruction?: string;
      selectedText?: string;
    }) => writeAssistAiApi(pageId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiUsageQueryKey(workspaceId) });
    },
  });
}

export function useSuggestOrganizationMutation(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload?: { maxSuggestions?: number }) =>
      suggestOrganizationAiApi(pageId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiUsageQueryKey(workspaceId) });
    },
  });
}

export function appendAiParagraphsToDocument(
  currentDoc: TiptapDocumentJson,
  paragraphs: string[],
): TiptapDocumentJson {
  const existingContent = Array.isArray(currentDoc.content) ? currentDoc.content : [];
  const nextNodes = paragraphs
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({
      type: 'paragraph',
      content: [{ type: 'text', text }],
    }));

  return {
    type: 'doc',
    content: [...existingContent, ...nextNodes],
  };
}

export function appendTasksChecklistToDocument(
  currentDoc: TiptapDocumentJson,
  tasks: ExtractedTask[],
): TiptapDocumentJson {
  const existingContent = Array.isArray(currentDoc.content) ? currentDoc.content : [];
  const taskItems = tasks.map((task) => ({
    type: 'taskItem',
    attrs: { checked: false },
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `[${task.priority}] ${task.title}${task.assigneeHint ? ` @${task.assigneeHint}` : ''}${task.dueHint ? ` (by ${task.dueHint})` : ''}`,
          },
        ],
      },
    ],
  }));

  return {
    type: 'doc',
    content: [
      ...existingContent,
      {
        type: 'taskList',
        content: taskItems,
      },
    ],
  };
}
