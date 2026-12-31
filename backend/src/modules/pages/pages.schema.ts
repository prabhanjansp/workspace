import { z } from 'zod';

const safeCoverUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((val) => {
    if (/^preset:[a-z0-9-]{2,32}$/.test(val)) {
      return true;
    }
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Cover URL must be a valid preset or http/https URL');

export const pageIdParamsSchema = z.object({
  pageId: z.string().uuid('Invalid page identifier'),
});

export const listPagesQuerySchema = z.object({
  archived: z.enum(['true', 'false']).optional(),
});

export const createPageSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(255).optional(),
    parentId: z.string().uuid('Invalid parent page identifier').nullable().optional(),
    icon: z.string().trim().min(1).max(64).nullable().optional(),
    coverUrl: safeCoverUrlSchema.nullable().optional(),
  })
  .strict();

export const updatePageSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(255).optional(),
    icon: z.string().trim().min(1).max(64).nullable().optional(),
    coverUrl: safeCoverUrlSchema.nullable().optional(),
    parentId: z.string().uuid('Invalid parent page identifier').nullable().optional(),
    sortOrder: z.number().finite().optional(),
  })
  .strict();

export type CreatePageInput = z.infer<typeof createPageSchema>;
export type UpdatePageInput = z.infer<typeof updatePageSchema>;
