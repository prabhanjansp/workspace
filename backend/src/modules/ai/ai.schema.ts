import { z } from 'zod';
import { workspaceIdParamsSchema } from '../workspaces/workspaces.schema.js';
import { pageIdParamsSchema } from '../pages/pages.schema.js';

export { workspaceIdParamsSchema, pageIdParamsSchema };

export const ragAskSchema = z.object({
  query: z.string().trim().min(2, 'Ask a question with at least 2 characters').max(1000),
  topK: z.coerce.number().int().min(1).max(10).default(5),
});

export const summarizeSchema = z.object({
  mode: z.enum(['document', 'meeting_notes']).default('document'),
  maxPoints: z.coerce.number().int().min(2).max(10).default(5),
});

export const extractTasksSchema = z.object({
  maxTasks: z.coerce.number().int().min(1).max(25).default(12),
});

export const writeAssistSchema = z.object({
  mode: z.enum(['continue', 'rewrite', 'expand', 'shorten', 'fix_grammar', 'change_tone']),
  instruction: z.string().trim().max(1000).optional(),
  selectedText: z.string().trim().max(8000).optional(),
  tone: z.enum(['professional', 'concise', 'technical', 'friendly']).default('professional'),
});

export const organizeSchema = z.object({
  maxSuggestions: z.coerce.number().int().min(1).max(5).default(3),
});

export type RagAskInput = z.infer<typeof ragAskSchema>;
export type SummarizeInput = z.infer<typeof summarizeSchema>;
export type ExtractTasksInput = z.infer<typeof extractTasksSchema>;
export type WriteAssistInput = z.infer<typeof writeAssistSchema>;
export type OrganizeInput = z.infer<typeof organizeSchema>;
