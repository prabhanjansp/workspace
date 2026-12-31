export type AiOperation =
  | 'RAG_ASK'
  | 'SUMMARIZE'
  | 'EXTRACT_TASKS'
  | 'WRITE_ASSIST'
  | 'ORGANIZE'
  | 'EMBED_INDEX';

export type AiSummaryMode = 'document' | 'meeting_notes';

export type AiWriteMode =
  | 'continue'
  | 'rewrite'
  | 'expand'
  | 'shorten'
  | 'fix_grammar'
  | 'change_tone';

export type AiTone = 'professional' | 'concise' | 'technical' | 'friendly';

export interface AiCitationDto {
  index: number;
  pageId: string;
  pageTitle: string;
  chunkId: string;
  excerpt: string;
  similarity: number;
}

export interface AiRagAnswerDto {
  query: string;
  answer: string;
  citations: AiCitationDto[];
  groundingScore: number;
  provider: string;
  model: string;
  tokensUsed: number;
  tookMs: number;
}

export interface AiSummaryDto {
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

export interface ExtractedTaskDto {
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  assigneeHint: string | null;
  dueHint: string | null;
  sourceExcerpt: string;
}

export interface AiExtractTasksDto {
  pageId: string;
  tasks: ExtractedTaskDto[];
  provider: string;
  model: string;
  tokensUsed: number;
}

export interface AiWriteAssistDto {
  pageId: string;
  mode: AiWriteMode;
  generatedText: string;
  paragraphs: string[];
  provider: string;
  model: string;
  tokensUsed: number;
}

export interface AiOrganizationSuggestionDto {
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

export interface AiUsageSummaryDto {
  dailyLimitTokens: number;
  tokensUsedToday: number;
  remainingTokensToday: number;
  totalRequestsToday: number;
  estimatedCostUsdToday: number;
  provider: string;
  model: string;
}

export interface AiIndexPageResultDto {
  pageId: string;
  chunkCount: number;
  tokensUsed: number;
  skippedUnchanged: boolean;
}
