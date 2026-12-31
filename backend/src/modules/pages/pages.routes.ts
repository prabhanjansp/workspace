import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import {
  createRequirePageRole,
  createRequireWorkspaceRole,
} from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { BlocksController } from '../blocks/blocks.controller.js';
import { createBlockSchema, syncPageContentSchema } from '../blocks/blocks.schema.js';
import type { BlocksService } from '../blocks/blocks.service.js';
import { workspaceIdParamsSchema } from '../workspaces/workspaces.schema.js';
import { PagesController } from './pages.controller.js';
import {
  createPageSchema,
  listPagesQuerySchema,
  pageIdParamsSchema,
  updatePageSchema,
} from './pages.schema.js';
import type { PagesService } from './pages.service.js';

export function createWorkspacePagesRouter(
  pagesService: PagesService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new PagesController(pagesService);

  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');
  const requireEditor = createRequireWorkspaceRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.get(
    '/',
    validateRequest({ params: workspaceIdParamsSchema, query: listPagesQuerySchema }),
    requireViewer,
    controller.listWorkspacePages,
  );
  router.post(
    '/',
    validateRequest({ params: workspaceIdParamsSchema, body: createPageSchema }),
    requireEditor,
    controller.createPage,
  );

  return router;
}

export function createPagesRouter(
  pagesService: PagesService,
  blocksService: BlocksService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new PagesController(pagesService);
  const blocksController = new BlocksController(blocksService);

  const requirePageViewer = createRequirePageRole(getPrisma, 'VIEWER');
  const requirePageEditor = createRequirePageRole(getPrisma, 'EDITOR');
  const requirePageAdmin = createRequirePageRole(getPrisma, 'ADMIN');

  router.use(requireAuth);

  router.get(
    '/:pageId',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageViewer,
    controller.getPage,
  );
  router.patch(
    '/:pageId',
    validateRequest({ params: pageIdParamsSchema, body: updatePageSchema }),
    requirePageEditor,
    controller.updatePage,
  );
  router.post(
    '/:pageId/archive',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageEditor,
    controller.archivePage,
  );
  router.post(
    '/:pageId/restore',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageEditor,
    controller.restorePage,
  );
  router.delete(
    '/:pageId',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageAdmin,
    controller.deletePage,
  );
  router.post(
    '/:pageId/favorite',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageViewer,
    controller.toggleFavorite,
  );
  router.get(
    '/:pageId/blocks',
    validateRequest({ params: pageIdParamsSchema }),
    requirePageViewer,
    blocksController.getPageBlocks,
  );
  router.patch(
    '/:pageId/content',
    validateRequest({ params: pageIdParamsSchema, body: syncPageContentSchema }),
    requirePageEditor,
    blocksController.syncPageContent,
  );
  router.post(
    '/:pageId/blocks',
    validateRequest({ params: pageIdParamsSchema, body: createBlockSchema }),
    requirePageEditor,
    blocksController.createBlock,
  );

  return router;
}
