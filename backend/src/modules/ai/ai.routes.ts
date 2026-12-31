import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { aiRateLimiter } from '../../middleware/rateLimit.js';
import { createRequirePageRole, createRequireWorkspaceRole } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { AiController } from './ai.controller.js';
import {
  extractTasksSchema,
  organizeSchema,
  pageIdParamsSchema,
  ragAskSchema,
  summarizeSchema,
  workspaceIdParamsSchema,
  writeAssistSchema,
} from './ai.schema.js';
import type { AiService } from './ai.service.js';

export function createWorkspaceAiRouter(
  aiService: AiService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new AiController(aiService);

  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');
  const requireAdmin = createRequireWorkspaceRole(getPrisma, 'ADMIN');

  router.use(requireAuth);

  router.get(
    '/usage',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireViewer,
    controller.getUsage,
  );
  router.post(
    '/ask',
    aiRateLimiter,
    validateRequest({ params: workspaceIdParamsSchema, body: ragAskSchema }),
    requireViewer,
    controller.askWorkspace,
  );
  router.post(
    '/reindex',
    aiRateLimiter,
    validateRequest({ params: workspaceIdParamsSchema }),
    requireAdmin,
    controller.reindexWorkspace,
  );

  return router;
}

export function createPageAiRouter(
  aiService: AiService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new AiController(aiService);

  const requirePageViewer = createRequirePageRole(getPrisma, 'VIEWER');
  const requirePageEditor = createRequirePageRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.post(
    '/index',
    aiRateLimiter,
    validateRequest({ params: pageIdParamsSchema }),
    requirePageEditor,
    controller.indexPage,
  );
  router.post(
    '/summarize',
    aiRateLimiter,
    validateRequest({ params: pageIdParamsSchema, body: summarizeSchema }),
    requirePageViewer,
    controller.summarizePage,
  );
  router.post(
    '/extract-tasks',
    aiRateLimiter,
    validateRequest({ params: pageIdParamsSchema, body: extractTasksSchema }),
    requirePageViewer,
    controller.extractTasks,
  );
  router.post(
    '/write',
    aiRateLimiter,
    validateRequest({ params: pageIdParamsSchema, body: writeAssistSchema }),
    requirePageEditor,
    controller.writeAssist,
  );
  router.post(
    '/organize',
    aiRateLimiter,
    validateRequest({ params: pageIdParamsSchema, body: organizeSchema }),
    requirePageViewer,
    controller.suggestOrganization,
  );

  return router;
}
