import { z } from 'zod';
import type { TiptapNodeJson } from './blocks.types.js';

export const blockIdParamsSchema = z.object({
  blockId: z.string().uuid('Invalid block identifier'),
});

const tiptapMarkSchema = z
  .object({
    type: z.string().min(1).max(64),
    attrs: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const tiptapNodeSchema: z.ZodType<TiptapNodeJson> = z.lazy(() =>
  z
    .object({
      type: z.string().min(1).max(64),
      attrs: z.record(z.string(), z.unknown()).optional(),
      text: z.string().max(100000).optional(),
      marks: z.array(tiptapMarkSchema).max(32).optional(),
      content: z.array(tiptapNodeSchema).max(1000).optional(),
    })
    .strict(),
);

export const tiptapDocumentSchema = z
  .object({
    type: z.literal('doc'),
    content: z.array(tiptapNodeSchema).max(2000),
  })
  .strict();

export const syncPageContentSchema = z
  .object({
    expectedVersion: z.number().int().min(1).optional(),
    document: tiptapDocumentSchema.optional(),
    blocks: z.array(tiptapNodeSchema).max(2000).optional(),
  })
  .strict()
  .refine(
    (data) => data.document !== undefined || data.blocks !== undefined,
    'Either document or blocks array must be provided',
  );

export const createBlockSchema = z
  .object({
    node: tiptapNodeSchema,
    afterBlockId: z.string().uuid().optional(),
    sortOrder: z.number().finite().optional(),
  })
  .strict();

export const updateBlockSchema = z
  .object({
    node: tiptapNodeSchema.optional(),
    sortOrder: z.number().finite().optional(),
  })
  .strict()
  .refine(
    (data) => data.node !== undefined || data.sortOrder !== undefined,
    'At least one of node or sortOrder must be provided',
  );

export type SyncPageContentInput = z.infer<typeof syncPageContentSchema>;
export type CreateBlockInput = z.infer<typeof createBlockSchema>;
export type UpdateBlockInput = z.infer<typeof updateBlockSchema>;
