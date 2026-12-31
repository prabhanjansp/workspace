import type { AttachmentStatus } from '@prisma/client';

export interface AttachmentDto {
  id: string;
  workspaceId: string;
  pageId: string | null;
  uploaderId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: AttachmentStatus;
  createdAt: string;
}

export interface PresignAttachmentResponse {
  attachment: AttachmentDto;
  uploadUrl: string;
  expiresInSeconds: number;
}

export interface AttachmentDownloadResponse {
  attachment: AttachmentDto;
  downloadUrl: string;
  expiresInSeconds: number;
}
