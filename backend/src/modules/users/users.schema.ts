import { z } from 'zod';

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Avatar URL must use http or https protocol');

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120).optional(),
    themePreference: z.enum(['light', 'dark', 'system']).optional(),
    avatarUrl: safeHttpUrlSchema.nullable().optional(),
  })
  .strict();

export const presignAvatarSchema = z
  .object({
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    sizeBytes: z.number().int().min(1).max(5 * 1024 * 1024),
  })
  .strict();

export const confirmAvatarSchema = z
  .object({
    objectKey: z.string().trim().min(1).max(512),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type PresignAvatarInput = z.infer<typeof presignAvatarSchema>;
export type ConfirmAvatarInput = z.infer<typeof confirmAvatarSchema>;
