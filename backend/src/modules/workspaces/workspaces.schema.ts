import { z } from 'zod';

const slugSchema = z
  .string()
  .trim()
  .min(2, 'Slug must be at least 2 characters')
  .max(120, 'Slug must be at most 120 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers, and hyphens');

const workspaceSettingsSchema = z
  .object({
    defaultRole: z.enum(['EDITOR', 'VIEWER']).optional(),
    description: z.string().trim().max(300).optional(),
  })
  .strict();

export const workspaceIdParamsSchema = z.object({
  workspaceId: z.string().uuid('Invalid workspace identifier'),
});

export const memberIdParamsSchema = z.object({
  workspaceId: z.string().uuid('Invalid workspace identifier'),
  memberId: z.string().uuid('Invalid member identifier'),
});

export const invitationIdParamsSchema = z.object({
  workspaceId: z.string().uuid('Invalid workspace identifier'),
  invitationId: z.string().uuid('Invalid invitation identifier'),
});

export const acceptInvitationParamsSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token').max(256),
});

export const createWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Workspace name must be at least 2 characters')
      .max(120, 'Workspace name must be at most 120 characters'),
    slug: slugSchema.optional(),
    icon: z.string().trim().min(1).max(32).nullable().optional(),
    description: z.string().trim().max(300).optional(),
  })
  .strict();

export const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    icon: z.string().trim().min(1).max(32).nullable().optional(),
    settings: workspaceSettingsSchema.optional(),
  })
  .strict();

export const createInvitationSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required').max(255),
    role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).default('EDITOR'),
  })
  .strict();

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(['OWNER', 'ADMIN', 'EDITOR', 'VIEWER']),
  })
  .strict();

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
