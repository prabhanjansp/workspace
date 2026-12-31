import crypto from 'node:crypto';
import { AttachmentStatus, type Attachment, type PrismaClient } from '@prisma/client';
import {
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import type { StorageService } from '../../shared/storage/s3.js';
import {
  ALLOWED_ATTACHMENT_MIMES,
  sanitizeAttachmentFileName,
  type PresignAttachmentInput,
} from './attachments.schema.js';
import type {
  AttachmentDownloadResponse,
  AttachmentDto,
  PresignAttachmentResponse,
} from './attachments.types.js';

export function toAttachmentDto(row: Attachment): AttachmentDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    pageId: row.pageId,
    uploaderId: row.uploaderId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: Number(row.sizeBytes),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export class AttachmentsService {
  constructor(
    private readonly getPrisma: () => PrismaClient | null,
    private readonly storage: StorageService,
  ) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required');
    }
    return prisma;
  }

  async presignUpload(
    workspaceId: string,
    userId: string,
    input: PresignAttachmentInput,
  ): Promise<PresignAttachmentResponse> {
    const prisma = this.requireDb();
    const targetPageId = input.pageId ?? null;

    if (targetPageId) {
      const page = await prisma.page.findFirst({
        where: { id: targetPageId, workspaceId },
        select: { id: true, isArchived: true },
      });
      if (!page) {
        throw new NotFoundError('Page was not found in this workspace');
      }
      if (page.isArchived) {
        throw new ValidationError('Cannot attach files to an archived page');
      }
    }

    const attachmentId = crypto.randomUUID();
    const ext = ALLOWED_ATTACHMENT_MIMES[input.mimeType];
    const objectKey = `workspaces/${workspaceId}/attachments/${attachmentId}.${ext}`;
    const safeName = sanitizeAttachmentFileName(input.fileName);

    // Presign BEFORE creating DB row so an unconfigured/down object store leaves zero orphan records
    const uploadUrl = await this.storage.createPresignedPutUrl(objectKey, input.mimeType);

    const attachment = await prisma.attachment.create({
      data: {
        id: attachmentId,
        workspaceId,
        pageId: targetPageId,
        uploaderId: userId,
        objectKey,
        fileName: safeName,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
        status: AttachmentStatus.PENDING,
      },
    });

    return {
      attachment: toAttachmentDto(attachment),
      uploadUrl,
      expiresInSeconds: 300,
    };
  }

  async confirmUpload(
    attachmentId: string,
    workspaceId: string,
    userId: string,
  ): Promise<AttachmentDto> {
    const prisma = this.requireDb();

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, workspaceId },
    });
    if (!attachment) {
      throw new NotFoundError('Attachment not found');
    }
    if (attachment.status === AttachmentStatus.DELETED) {
      throw new ValidationError('Deleted attachment cannot be confirmed');
    }

    const exists = await this.storage.verifyObjectExists(attachment.objectKey);
    if (!exists) {
      throw new ValidationError('Uploaded object was not found in object storage');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.attachment.update({
        where: { id: attachmentId },
        data: { status: AttachmentStatus.READY },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId: attachment.pageId,
          action: 'ATTACHMENT_UPLOADED',
          entityType: 'attachment',
          entityId: attachmentId,
          metadata: {
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: Number(attachment.sizeBytes),
          },
        },
      });

      return saved;
    });

    return toAttachmentDto(updated);
  }

  async listWorkspaceAttachments(workspaceId: string, pageId?: string): Promise<AttachmentDto[]> {
    const prisma = this.requireDb();
    const rows = await prisma.attachment.findMany({
      where: {
        workspaceId,
        status: AttachmentStatus.READY,
        ...(pageId ? { pageId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map(toAttachmentDto);
  }

  async getDownloadUrl(
    attachmentId: string,
    workspaceId: string,
  ): Promise<AttachmentDownloadResponse> {
    const prisma = this.requireDb();
    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, workspaceId },
    });

    if (!attachment || attachment.status === AttachmentStatus.DELETED) {
      throw new NotFoundError('Attachment not found');
    }
    if (attachment.status !== AttachmentStatus.READY) {
      throw new ValidationError('Attachment upload has not been confirmed yet');
    }

    const downloadUrl = await this.storage.createPresignedGetUrl(attachment.objectKey);
    return {
      attachment: toAttachmentDto(attachment),
      downloadUrl,
      expiresInSeconds: 3600,
    };
  }

  async deleteAttachment(
    attachmentId: string,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const prisma = this.requireDb();
    const existing = await prisma.attachment.findFirst({
      where: { id: attachmentId, workspaceId },
    });
    if (!existing) {
      throw new NotFoundError('Attachment not found');
    }

    await this.storage.deleteObject(existing.objectKey);

    await prisma.$transaction(async (tx) => {
      await tx.attachment.delete({ where: { id: existing.id } });
      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId: existing.pageId,
          action: 'ATTACHMENT_DELETED',
          entityType: 'attachment',
          entityId: existing.id,
          metadata: { fileName: existing.fileName },
        },
      });
    });
  }
}
