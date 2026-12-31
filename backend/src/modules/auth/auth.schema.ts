import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
    message: 'Password must include at least one letter and one number',
  });

export const registerSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required').max(255),
    password: strongPasswordSchema,
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters')
      .max(120, 'Display name must be at most 120 characters'),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required').max(255),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const passwordResetRequestSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required').max(255),
  })
  .strict();

export const passwordResetConfirmSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    newPassword: strongPasswordSchema,
  })
  .strict();

export const revokeSessionParamsSchema = z.object({
  sessionId: z.string().uuid('Invalid session identifier'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;
