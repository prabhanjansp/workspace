import { PropertyType } from '@prisma/client';
import { z } from 'zod';

const propertyChoiceColorSchema = z.enum(['neutral', 'accent', 'success', 'warning', 'danger']);

export const propertyChoiceOptionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  color: propertyChoiceColorSchema.default('neutral'),
});

export const propertyOptionsSchema = z
  .object({
    choices: z.array(propertyChoiceOptionSchema).max(50).optional(),
  })
  .strict();

export const databaseIdParamsSchema = z.object({
  databaseId: z.string().uuid('Invalid database identifier'),
});

export const propertyIdParamsSchema = z.object({
  propertyId: z.string().uuid('Invalid property identifier'),
});

export const rowIdParamsSchema = z.object({
  rowId: z.string().uuid('Invalid row identifier'),
});

const databaseViewTypeSchema = z.enum(['table', 'kanban']);

export const createDatabaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Database title is required')
    .max(120, 'Database title cannot exceed 120 characters'),
  description: z.string().trim().max(500).optional(),
  pageId: z.string().uuid('Invalid page identifier').optional(),
  defaultView: databaseViewTypeSchema.optional().default('table'),
  properties: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        type: z.nativeEnum(PropertyType),
        isPrimary: z.boolean().optional(),
        options: propertyOptionsSchema.optional(),
      }),
    )
    .min(1)
    .max(30)
    .optional(),
});

export const updateDatabaseSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    defaultView: databaseViewTypeSchema.optional(),
    viewConfig: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one database field must be provided',
  });

export const createDatabasePropertySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Property name is required')
    .max(80, 'Property name cannot exceed 80 characters'),
  type: z.nativeEnum(PropertyType),
  options: propertyOptionsSchema.optional(),
  sortOrder: z.number().finite().min(0).max(1_000_000).optional(),
});

export const updateDatabasePropertySchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    type: z.nativeEnum(PropertyType).optional(),
    options: propertyOptionsSchema.optional(),
    sortOrder: z.number().finite().min(0).max(1_000_000).optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one property field must be provided',
  });

export const createDatabaseRowSchema = z.object({
  cells: z.record(z.string().uuid('Property ID must be a valid UUID'), z.unknown()).optional(),
  sortOrder: z.number().finite().min(0).max(1_000_000).optional(),
});

export const updateDatabaseRowSchema = z
  .object({
    cells: z.record(z.string().uuid('Property ID must be a valid UUID'), z.unknown()).optional(),
    sortOrder: z.number().finite().min(0).max(1_000_000).optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one row field must be provided',
  });

export const databaseDetailQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  sortBy: z.union([z.enum(['sortOrder', 'createdAt', 'updatedAt']), z.string().uuid()]).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
  filterPropertyId: z.string().uuid().optional(),
  filterOperator: z.enum(['eq', 'neq', 'contains', 'is_empty', 'is_not_empty']).optional(),
  filterValue: z.string().max(200).optional(),
  includeArchived: z.enum(['true', 'false']).optional(),
});

export type CreateDatabaseInput = z.infer<typeof createDatabaseSchema>;
export type UpdateDatabaseInput = z.infer<typeof updateDatabaseSchema>;
export type CreateDatabasePropertyInput = z.infer<typeof createDatabasePropertySchema>;
export type UpdateDatabasePropertyInput = z.infer<typeof updateDatabasePropertySchema>;
export type CreateDatabaseRowInput = z.infer<typeof createDatabaseRowSchema>;
export type UpdateDatabaseRowInput = z.infer<typeof updateDatabaseRowSchema>;
export type DatabaseDetailQuery = z.infer<typeof databaseDetailQuerySchema>;
