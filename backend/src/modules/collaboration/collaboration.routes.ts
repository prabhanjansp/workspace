import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { noStoreSensitiveHeaders } from '../../middleware/security.js';
import {
  createRequireCommentRole,
  createRequirePageRole,
  createRequireWorkspaceRole,
} from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { pageIdParamsSchema } from '../pages/pages.schema.js';
import { workspaceIdParamsSchema } from '../workspaces/workspaces.schema.js';
import { CollaborationController } from './collaboration.controller.js';
import {
  activityQuerySchema,
  commentIdParamsSchema,
  createCommentSchema,
  notificationIdParamsSchema,
  notificationsQuerySchema,
  shareMemberParamsSchema,
  updateCommentSchema,
  updatePageShareSchema,
  upsertPageShareMemberSchema,
  versionIdParamsSchema,
} from './collaboration.schema.js';
import type { CollaborationService } from './collaboration.service.js';

export function createPageCollaborationRouter(
  collaborationService: CollaborationService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new CollaborationController(collaborationService);

  const requirePageViewer = createRequirePageRole(getPrisma, 'VIEWER');
  const requirePageEditor = createRequirePageRole(getPrisma, 'EDITOR');
  const requirePageAdmin = createRequirePageRole(getPrisma, 'ADMIN');

  router.use(requireAuth);

  // Sharing & Permissions
  router.get(
    '/share',
    noStoreSensitiveHeaders,
    validateRequest({ params: pageIdParamsSchema }),
    requirePageViewer,
    controller.getPageShareState,
  );
  router.patch(
    '/share',
    validateRequest({ params: pageIdParamsSchema, body: updatePageShareSchema }),
    requirePageAdmin,
    controller.updatePageVisibility,
  );
  router.post(
    '/share/members',
    validateRequest({ params: pageIdParamsSchema, body: upsertPageShareMemberSchema }),
    requirePageAdmin,
    controller.upsertShareMember,
  );
  router.delete(
    '/share/members/:userId',
    validateRequest({ params: shareMemberParamsSchema }),
    requirePageAdmin,
    controller.removeShareMember,
  );

  // Threaded Comments
  router.get(
    '/comments',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageViewer,
    controller.listComments,
  );
  router.post(
    '/comments',
    validateRequest({ params: pageIdParamsSchema, body: createCommentSchema }),
    requirePageViewer,
    controller.createComment,
  );

  // Version History & Snapshots
  router.get(
    '/versions',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageViewer,
    controller.listVersions,
  );
  router.post(
    '/versions',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageEditor,
    controller.saveVersion,
  );
  router.get(
    '/versions/:versionId',
    validateRequest({ params: versionIdParamsSchema }),
    requirePageViewer,
    controller.getVersionDetail,
  );
  router.post(
    '/versions/:versionId/restore',
    validateRequest({ params: versionIdParamsSchema }),
    requirePageEditor,
    controller.restoreVersion,
  );

  return router;
}

export function createCommentsRouter(
  collaborationService: CollaborationService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new CollaborationController(collaborationService);
  const requireCommentViewer = createRequireCommentRole(getPrisma, 'VIEWER');

  router.use(requireAuth);

  router.patch(
    '/:commentId',
    validateRequest({ params: commentIdParamsSchema, body: updateCommentSchema }),
    requireCommentViewer,
    controller.updateComment,
  );
  router.delete(
    '/:commentId',
    validateRequest({ params: commentIdParamsSchema }),
    requireCommentViewer,
    controller.deleteComment,
  );

  return router;
}

export function createNotificationsRouter(
  collaborationService: CollaborationService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const controller = new CollaborationController(collaborationService);

  router.use(requireAuth);

  router.get(
    '/',
    validateRequest({ query: notificationsQuerySchema }),
    controller.listNotifications,
  );
  router.post('/read-all', controller.markAllNotificationsRead);
  router.patch(
    '/:notificationId/read',
    validateRequest({ params: notificationIdParamsSchema }),
    controller.markNotificationRead,
  );

  return router;
}

export function createWorkspaceActivityRouter(
  collaborationService: CollaborationService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new CollaborationController(collaborationService);
  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');

  router.use(requireAuth);

  router.get(
    '/',
    validateRequest({ params: workspaceIdParamsSchema, query: activityQuerySchema }),
    requireViewer,
    controller.listWorkspaceActivity,
  );

  return router;
}

export function createPublicPagesRouter(collaborationService: CollaborationService): Router {
  const router = Router();
  const controller = new CollaborationController(collaborationService);

  router.get(
    '/:pageId',
    validateRequest({ params: pageIdParamsSchema }),
    controller.getPublicPage,
  );

  return router;
}
