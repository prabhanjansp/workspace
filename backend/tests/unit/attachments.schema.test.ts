import { describe, expect, it } from 'vitest';
import {
  MAX_ATTACHMENT_SIZE_BYTES,
  presignAttachmentSchema,
  sanitizeAttachmentFileName,
} from '../../src/modules/attachments/attachments.schema.js';

describe('Attachments Schema & Filename Sanitizer', () => {
  it('accepts safe images/documents up to 25 MB and rejects SVG/HTML/oversize payloads', () => {
    const valid = presignAttachmentSchema.safeParse({
      fileName: 'architecture-diagram.png',
      mimeType: 'image/png',
      sizeBytes: 1024 * 512,
    });
    expect(valid.success).toBe(true);

    const svgRejected = presignAttachmentSchema.safeParse({
      fileName: 'xss.svg',
      mimeType: 'image/svg+xml',
      sizeBytes: 256,
    });
    expect(svgRejected.success).toBe(false);

    const htmlRejected = presignAttachmentSchema.safeParse({
      fileName: 'payload.html',
      mimeType: 'text/html',
      sizeBytes: 256,
    });
    expect(htmlRejected.success).toBe(false);

    const oversizeRejected = presignAttachmentSchema.safeParse({
      fileName: 'huge.pdf',
      mimeType: 'application/pdf',
      sizeBytes: MAX_ATTACHMENT_SIZE_BYTES + 1,
    });
    expect(oversizeRejected.success).toBe(false);
  });

  it('strips path traversal sequences and control characters from filenames', () => {
    expect(sanitizeAttachmentFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeAttachmentFileName('C:\\Users\\Ada\\notes..spec.md')).toBe('notes.spec.md');
    expect(sanitizeAttachmentFileName('\u0000\u0007')).toBe('attachment');
  });
});
