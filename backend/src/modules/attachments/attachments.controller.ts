import type { Request, Response } from 'express';
import { ForbiddenError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type { PresignAttachmentInput } from './attachments.schema.js';
import type { AttachmentsService } from './attachments.service.js';

export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  listWorkspaceAttachments = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const pageId = typeof req.query.pageId === 'string' ? req.query.pageId : undefined;
    const attachments = await this.attachmentsService.listWorkspaceAttachments(
      req.workspaceId,
      pageId,
    );
    sendSuccess(res, req, { attachments }, 'Attachments retrieved');
  });

  presignUpload = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const result = await this.attachmentsService.presignUpload(
      req.workspaceId,
      req.user.id,
      req.body as PresignAttachmentInput,
    );
    sendCreated(res, req, result, 'Presigned attachment upload URL generated');
  });

  confirmUpload = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.attachmentId || !req.workspaceId) throw new ForbiddenError();
    const attachment = await this.attachmentsService.confirmUpload(
      req.attachmentId,
      req.workspaceId,
      req.user.id,
    );
    sendSuccess(res, req, { attachment }, 'Attachment upload confirmed');
  });

  download = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.attachmentId || !req.workspaceId) throw new ForbiddenError();
    const result = await this.attachmentsService.getDownloadUrl(
      req.attachmentId,
      req.workspaceId,
    );
    if (req.query.redirect === 'true') {
      res.redirect(302, result.downloadUrl);
      return;
    }
    sendSuccess(res, req, result, 'Presigned download URL generated');
  });

  remove = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.attachmentId || !req.workspaceId) throw new ForbiddenError();
    await this.attachmentsService.deleteAttachment(
      req.attachmentId,
      req.workspaceId,
      req.user.id,
    );
    sendSuccess(
      res,
      req,
      { deletedAttachmentId: req.attachmentId },
      'Attachment deleted successfully',
    );
  });
}
