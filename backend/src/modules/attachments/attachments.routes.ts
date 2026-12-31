import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { uploadRateLimiter } from '../../middleware/rateLimit.js';
import {
  createRequireAttachmentRole,
  createRequireWorkspaceRole,
} from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { workspaceIdParamsSchema } from '../workspaces/workspaces.schema.js';
import { AttachmentsController } from './attachments.controller.js';
import {
  attachmentIdParamsSchema,
  downloadAttachmentQuerySchema,
  listAttachmentsQuerySchema,
  presignAttachmentSchema,
} from './attachments.schema.js';
import type { AttachmentsService } from './attachments.service.js';

export function createWorkspaceAttachmentsRouter(
  attachmentsService: AttachmentsService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new AttachmentsController(attachmentsService);

  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');
  const requireEditor = createRequireWorkspaceRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.get(
    '/',
    validateRequest({ params: workspaceIdParamsSchema, query: listAttachmentsQuerySchema }),
    requireViewer,
    controller.listWorkspaceAttachments,
  );
  router.post(
    '/presign',
    uploadRateLimiter,
    validateRequest({ params: workspaceIdParamsSchema, body: presignAttachmentSchema }),
    requireEditor,
    controller.presignUpload,
  );

  return router;
}

export function createAttachmentsRouter(
  attachmentsService: AttachmentsService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new AttachmentsController(attachmentsService);

  const requireAttachmentViewer = createRequireAttachmentRole(getPrisma, 'VIEWER');
  const requireAttachmentEditor = createRequireAttachmentRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.post(
    '/:attachmentId/confirm',
    validateRequest({ params: attachmentIdParamsSchema }),
    requireAttachmentEditor,
    controller.confirmUpload,
  );
  router.get(
    '/:attachmentId/download',
    validateRequest({ params: attachmentIdParamsSchema, query: downloadAttachmentQuerySchema }),
    requireAttachmentViewer,
    controller.download,
  );
  router.delete(
    '/:attachmentId',
    validateRequest({ params: attachmentIdParamsSchema }),
    requireAttachmentEditor,
    controller.remove,
  );

  return router;
}
