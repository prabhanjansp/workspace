import path from 'node:path';
import { z } from 'zod';

export const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

/**
 * Strict allowlist of safe document and image MIME types.
 * Active script-capable types such as image/svg+xml and text/html are intentionally excluded.
 */
export const ALLOWED_ATTACHMENT_MIMES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'application/json': 'json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
} as const;

export type AllowedAttachmentMime = keyof typeof ALLOWED_ATTACHMENT_MIMES;

const allowedMimeValues = Object.keys(ALLOWED_ATTACHMENT_MIMES) as [
  AllowedAttachmentMime,
  ...AllowedAttachmentMime[],
];

/**
 * Strips directory segments and control characters to keep stored display names safe.
 */
export function sanitizeAttachmentFileName(raw: string): string {
  const base = path.posix.basename(raw.replace(/\\/g, '/'));
  const printable = Array.from(base)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  const cleaned = printable
    .replace(/\.\.+/g, '.')
    .trim()
    .slice(0, 200);
  return cleaned || 'attachment';
}

export const attachmentIdParamsSchema = z.object({
  attachmentId: z.string().uuid('Invalid attachment identifier'),
});

export const listAttachmentsQuerySchema = z.object({
  pageId: z.string().uuid('Invalid page identifier').optional(),
});

export const downloadAttachmentQuerySchema = z.object({
  redirect: z.enum(['true', 'false']).optional(),
});

export const presignAttachmentSchema = z
  .object({
    fileName: z.string().trim().min(1, 'File name is required').max(255),
    mimeType: z.enum(allowedMimeValues, {
      message: 'Unsupported file type; allowed formats are PNG, JPEG, WEBP, GIF, PDF, TXT, MD, CSV, JSON, DOCX, and XLSX',
    }),
    sizeBytes: z
      .number()
      .int()
      .min(1, 'File cannot be empty')
      .max(MAX_ATTACHMENT_SIZE_BYTES, 'File exceeds maximum allowed size of 25 MB'),
    pageId: z.string().uuid('Invalid page identifier').nullable().optional(),
  })
  .strict();

export type PresignAttachmentInput = z.infer<typeof presignAttachmentSchema>;
