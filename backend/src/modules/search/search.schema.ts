import { z } from 'zod';

export const searchCategorySchema = z.enum(['all', 'pages', 'databases', 'records', 'workspace']);

export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, 'Search query must not be empty')
    .max(120, 'Search query cannot exceed 120 characters'),
  type: searchCategorySchema.optional().default('all'),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  includeArchived: z.enum(['true', 'false']).optional().default('false'),
  recordHistory: z.enum(['true', 'false']).optional().default('false'),
});

export const searchSuggestionsQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
});

export const recordSearchHistorySchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, 'Search query is required')
    .max(120, 'Search query cannot exceed 120 characters'),
  type: searchCategorySchema.optional().default('all'),
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
export type SearchSuggestionsQueryInput = z.infer<typeof searchSuggestionsQuerySchema>;
export type RecordSearchHistoryInput = z.infer<typeof recordSearchHistorySchema>;
