import { apiFetch } from '../../lib/api-client';

export type AiSummaryMode = 'document' | 'meeting_notes';
export type AiWriteMode =
  | 'continue'
  | 'rewrite'
  | 'expand'
  | 'shorten'
  | 'fix_grammar'
  | 'change_tone';
export type AiTone = 'professional' | 'concise' | 'technical' | 'friendly';

export interface AiCitation {
  index: number;
  pageId: string;
  pageTitle: string;
  chunkId: string;
  excerpt: string;
  similarity: number;
}

export interface AiRagAnswer {
  query: string;
  answer: string;
  citations: AiCitation[];
  groundingScore: number;
  provider: string;
  model: string;
  tokensUsed: number;
  tookMs: number;
}

export interface AiSummaryResult {
  pageId: string;
  mode: AiSummaryMode;
  summary: string;
  keyPoints: string[];
  decisions: string[];
  openQuestions: string[];
  provider: string;
  model: string;
  tokensUsed: number;
}

export interface ExtractedTask {
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  assigneeHint: string | null;
  dueHint: string | null;
  sourceExcerpt: string;
}

export interface AiExtractTasksResult {
  pageId: string;
  tasks: ExtractedTask[];
  provider: string;
  model: string;
  tokensUsed: number;
}

export interface AiWriteAssistResult {
  pageId: string;
  mode: AiWriteMode;
  generatedText: string;
  paragraphs: string[];
  provider: string;
  model: string;
  tokensUsed: number;
}

export interface AiOrganizationSuggestion {
  pageId: string;
  suggestedParentId: string | null;
  suggestedParentTitle: string | null;
  suggestedTags: string[];
  synopsis: string;
  confidence: number;
  rationale: string;
  candidateParents: Array<{ id: string; title: string; similarity: number }>;
  provider: string;
  model: string;
  tokensUsed: number;
}

export interface AiUsageSummary {
  dailyLimitTokens: number;
  tokensUsedToday: number;
  remainingTokensToday: number;
  totalRequestsToday: number;
  estimatedCostUsdToday: number;
  provider: string;
  model: string;
}

export function askWorkspaceAiApi(
  workspaceId: string,
  payload: { query: string; topK?: number },
): Promise<AiRagAnswer> {
  return apiFetch<AiRagAnswer>(`/workspaces/${workspaceId}/ai/ask`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getWorkspaceAiUsageApi(workspaceId: string): Promise<AiUsageSummary> {
  return apiFetch<AiUsageSummary>(`/workspaces/${workspaceId}/ai/usage`);
}

export function reindexWorkspaceAiApi(workspaceId: string): Promise<{ indexedPages: number }> {
  return apiFetch<{ indexedPages: number }>(`/workspaces/${workspaceId}/ai/reindex`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function summarizePageAiApi(
  pageId: string,
  payload: { mode: AiSummaryMode; maxPoints?: number },
): Promise<AiSummaryResult> {
  return apiFetch<AiSummaryResult>(`/pages/${pageId}/ai/summarize`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function extractPageTasksAiApi(
  pageId: string,
  payload?: { maxTasks?: number },
): Promise<AiExtractTasksResult> {
  return apiFetch<AiExtractTasksResult>(`/pages/${pageId}/ai/extract-tasks`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });
}

export function writeAssistAiApi(
  pageId: string,
  payload: {
    mode: AiWriteMode;
    tone?: AiTone;
    instruction?: string;
    selectedText?: string;
  },
): Promise<AiWriteAssistResult> {
  return apiFetch<AiWriteAssistResult>(`/pages/${pageId}/ai/write`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function suggestOrganizationAiApi(
  pageId: string,
  payload?: { maxSuggestions?: number },
): Promise<AiOrganizationSuggestion> {
  return apiFetch<AiOrganizationSuggestion>(`/pages/${pageId}/ai/organize`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });
}
