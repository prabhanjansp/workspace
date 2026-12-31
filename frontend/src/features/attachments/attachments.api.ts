import { apiFetch, ApiClientError } from '../../lib/api-client';

export const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024;

export const ALLOWED_IMAGE_UPLOAD_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_FILE_ACCEPT = [
  ...ALLOWED_IMAGE_UPLOAD_MIMES,
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  '.docx',
  '.xlsx',
].join(',');

export interface AttachmentDto {
  id: string;
  workspaceId: string;
  pageId: string | null;
  uploaderId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: 'PENDING' | 'READY' | 'DELETED';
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

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function fetchPageAttachments(
  workspaceId: string,
  pageId: string,
): Promise<AttachmentDto[]> {
  const data = await apiFetch<{ attachments?: AttachmentDto[] }>(
    `/workspaces/${workspaceId}/attachments?pageId=${encodeURIComponent(pageId)}`,
  );
  return data.attachments ?? [];
}

export async function presignAttachmentUpload(
  workspaceId: string,
  payload: { fileName: string; mimeType: string; sizeBytes: number; pageId?: string | null },
): Promise<PresignAttachmentResponse> {
  return apiFetch<PresignAttachmentResponse>(`/workspaces/${workspaceId}/attachments/presign`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmAttachmentUpload(attachmentId: string): Promise<AttachmentDto> {
  const data = await apiFetch<{ attachment: AttachmentDto }>(
    `/attachments/${attachmentId}/confirm`,
    { method: 'POST' },
  );
  return data.attachment;
}

export async function getAttachmentDownloadUrl(
  attachmentId: string,
): Promise<AttachmentDownloadResponse> {
  return apiFetch<AttachmentDownloadResponse>(`/attachments/${attachmentId}/download`);
}

export async function deleteAttachment(attachmentId: string): Promise<void> {
  await apiFetch<{ deletedAttachmentId: string }>(`/attachments/${attachmentId}`, {
    method: 'DELETE',
  });
}

export async function uploadWorkspaceAttachment(params: {
  workspaceId: string;
  pageId?: string | null;
  file: File;
}): Promise<{ attachment: AttachmentDto; stableUrl: string }> {
  const { workspaceId, pageId, file } = params;

  if (file.size <= 0) {
    throw new ApiClientError(400, 'VALIDATION_ERROR', 'File cannot be empty');
  }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new ApiClientError(400, 'VALIDATION_ERROR', 'File exceeds the 25 MB limit');
  }

  const mimeType = file.type || 'application/octet-stream';
  const presigned = await presignAttachmentUpload(workspaceId, {
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
    pageId: pageId ?? null,
  });

  const putResponse = await fetch(presigned.uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
    },
    body: file,
  });

  if (!putResponse.ok) {
    throw new ApiClientError(
      putResponse.status,
      'UPLOAD_FAILED',
      'Direct upload to object storage failed',
    );
  }

  const confirmed = await confirmAttachmentUpload(presigned.attachment.id);
  return {
    attachment: confirmed,
    stableUrl: `/api/v1/attachments/${confirmed.id}/download?redirect=true`,
  };
}
