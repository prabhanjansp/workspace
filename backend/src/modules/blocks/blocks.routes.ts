import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { createRequireBlockRole } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { BlocksController } from './blocks.controller.js';
import { blockIdParamsSchema, updateBlockSchema } from './blocks.schema.js';
import type { BlocksService } from './blocks.service.js';

export function createBlocksRouter(
  blocksService: BlocksService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new BlocksController(blocksService);
  const requireBlockEditor = createRequireBlockRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.patch(
    '/:blockId',
    validateRequest({ params: blockIdParamsSchema, body: updateBlockSchema }),
    requireBlockEditor,
    controller.updateBlock,
  );
  router.delete(
    '/:blockId',
    validateRequest({ params: blockIdParamsSchema }),
    requireBlockEditor,
    controller.deleteBlock,
  );

  return router;
}
