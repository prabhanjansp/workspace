import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { searchRateLimiter } from '../../middleware/rateLimit.js';
import { createRequireWorkspaceRole } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { workspaceIdParamsSchema } from '../workspaces/workspaces.schema.js';
import { SearchController } from './search.controller.js';
import {
  recordSearchHistorySchema,
  searchQuerySchema,
  searchSuggestionsQuerySchema,
} from './search.schema.js';
import type { SearchService } from './search.service.js';

export function createWorkspaceSearchRouter(
  searchService: SearchService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new SearchController(searchService);
  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');

  router.use(requireAuth);
  router.use(searchRateLimiter);

  router.get(
    '/',
    validateRequest({ params: workspaceIdParamsSchema, query: searchQuerySchema }),
    requireViewer,
    controller.searchWorkspace,
  );
  router.get(
    '/suggestions',
    validateRequest({ params: workspaceIdParamsSchema, query: searchSuggestionsQuerySchema }),
    requireViewer,
    controller.getSuggestions,
  );
  router.post(
    '/history',
    validateRequest({ params: workspaceIdParamsSchema, body: recordSearchHistorySchema }),
    requireViewer,
    controller.recordHistory,
  );
  router.delete(
    '/history',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireViewer,
    controller.clearHistory,
  );

  return router;
}
