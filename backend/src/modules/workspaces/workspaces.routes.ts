import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { createRequireWorkspaceRole } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  acceptInvitationParamsSchema,
  createInvitationSchema,
  createWorkspaceSchema,
  invitationIdParamsSchema,
  memberIdParamsSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  workspaceIdParamsSchema,
} from './workspaces.schema.js';
import { WorkspacesController } from './workspaces.controller.js';
import type { WorkspacesService } from './workspaces.service.js';

export function createWorkspacesRouter(
  workspacesService: WorkspacesService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new WorkspacesController(workspacesService);

  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');
  const requireAdmin = createRequireWorkspaceRole(getPrisma, 'ADMIN');
  const requireOwner = createRequireWorkspaceRole(getPrisma, 'OWNER');

  router.use(requireAuth);

  router.get('/', controller.listMine);
  router.post('/', validateRequest({ body: createWorkspaceSchema }), controller.create);

  router.get(
    '/:workspaceId',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireViewer,
    controller.getOne,
  );
  router.patch(
    '/:workspaceId',
    validateRequest({ params: workspaceIdParamsSchema, body: updateWorkspaceSchema }),
    requireAdmin,
    controller.update,
  );
  router.delete(
    '/:workspaceId',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireOwner,
    controller.remove,
  );

  router.get(
    '/:workspaceId/members',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireViewer,
    controller.listMembers,
  );
  router.patch(
    '/:workspaceId/members/:memberId',
    validateRequest({ params: memberIdParamsSchema, body: updateMemberRoleSchema }),
    requireAdmin,
    controller.updateMemberRole,
  );
  // Uses requireViewer at route boundary so any member can leave; removing others requires ADMIN+ in service
  router.delete(
    '/:workspaceId/members/:memberId',
    validateRequest({ params: memberIdParamsSchema }),
    requireViewer,
    controller.removeMember,
  );

  router.get(
    '/:workspaceId/invitations',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireAdmin,
    controller.listInvitations,
  );
  router.post(
    '/:workspaceId/invitations',
    validateRequest({ params: workspaceIdParamsSchema, body: createInvitationSchema }),
    requireAdmin,
    controller.createInvitation,
  );
  router.delete(
    '/:workspaceId/invitations/:invitationId',
    validateRequest({ params: invitationIdParamsSchema }),
    requireAdmin,
    controller.revokeInvitation,
  );

  return router;
}

export function createInvitationsRouter(
  workspacesService: WorkspacesService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const controller = new WorkspacesController(workspacesService);

  router.use(requireAuth);
  router.post(
    '/:token/accept',
    validateRequest({ params: acceptInvitationParamsSchema }),
    controller.acceptInvitation,
  );

  return router;
}
