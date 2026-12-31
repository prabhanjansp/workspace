import { PageVisibility, WorkspaceRole } from '@prisma/client';
import { z } from 'zod';

export const commentIdParamsSchema = z.object({
  commentId: z.string().uuid('Invalid comment identifier'),
});

export const versionIdParamsSchema = z.object({
  pageId: z.string().uuid('Invalid page identifier'),
  versionId: z.string().uuid('Invalid version identifier'),
});

export const shareMemberParamsSchema = z.object({
  pageId: z.string().uuid('Invalid page identifier'),
  userId: z.string().uuid('Invalid user identifier'),
});

export const notificationIdParamsSchema = z.object({
  notificationId: z.string().uuid('Invalid notification identifier'),
});

export const updatePageShareSchema = z.object({
  visibility: z.nativeEnum(PageVisibility),
});

export const upsertPageShareMemberSchema = z.object({
  userId: z.string().uuid('Invalid workspace member identifier'),
  role: z.enum([WorkspaceRole.VIEWER, WorkspaceRole.EDITOR, WorkspaceRole.ADMIN]),
});

export const createCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(2000, 'Comment cannot exceed 2000 characters'),
  parentCommentId: z.string().uuid('Invalid parent comment identifier').nullable().optional(),
  blockId: z.string().uuid('Invalid block identifier').nullable().optional(),
});

export const updateCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(2000).optional(),
    isResolved: z.boolean().optional(),
  })
  .refine((v) => v.body !== undefined || v.isResolved !== undefined, {
    message: 'Comment body or resolution status is required',
  });

export const notificationsQuerySchema = z.object({
  unreadOnly: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(25),
});

export const activityQuerySchema = z.object({
  pageId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(30),
});

export type UpdatePageShareInput = z.infer<typeof updatePageShareSchema>;
export type UpsertPageShareMemberInput = z.infer<typeof upsertPageShareMemberSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type NotificationsQueryInput = z.infer<typeof notificationsQuerySchema>;
export type ActivityQueryInput = z.infer<typeof activityQuerySchema>;
