import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import {
  createRequireDatabasePropertyRole,
  createRequireDatabaseRole,
  createRequireDatabaseRowRole,
  createRequireWorkspaceRole,
} from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import { workspaceIdParamsSchema } from '../workspaces/workspaces.schema.js';
import { DatabasesController } from './databases.controller.js';
import {
  createDatabasePropertySchema,
  createDatabaseRowSchema,
  createDatabaseSchema,
  databaseDetailQuerySchema,
  databaseIdParamsSchema,
  propertyIdParamsSchema,
  rowIdParamsSchema,
  updateDatabasePropertySchema,
  updateDatabaseRowSchema,
  updateDatabaseSchema,
} from './databases.schema.js';
import type { DatabasesService } from './databases.service.js';

export function createWorkspaceDatabasesRouter(
  databasesService: DatabasesService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new DatabasesController(databasesService);

  const requireViewer = createRequireWorkspaceRole(getPrisma, 'VIEWER');
  const requireEditor = createRequireWorkspaceRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.get(
    '/',
    validateRequest({ params: workspaceIdParamsSchema }),
    requireViewer,
    controller.listWorkspaceDatabases,
  );
  router.post(
    '/',
    validateRequest({ params: workspaceIdParamsSchema, body: createDatabaseSchema }),
    requireEditor,
    controller.createDatabase,
  );

  return router;
}

export function createDatabasesRouter(
  databasesService: DatabasesService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new DatabasesController(databasesService);

  const requireDbViewer = createRequireDatabaseRole(getPrisma, 'VIEWER');
  const requireDbEditor = createRequireDatabaseRole(getPrisma, 'EDITOR');
  const requireDbAdmin = createRequireDatabaseRole(getPrisma, 'ADMIN');

  router.use(requireAuth);

  router.get(
    '/:databaseId',
    validateRequest({ params: databaseIdParamsSchema, query: databaseDetailQuerySchema }),
    requireDbViewer,
    controller.getDatabase,
  );
  router.patch(
    '/:databaseId',
    validateRequest({ params: databaseIdParamsSchema, body: updateDatabaseSchema }),
    requireDbEditor,
    controller.updateDatabase,
  );
  router.delete(
    '/:databaseId',
    validateRequest({ params: databaseIdParamsSchema }),
    requireDbAdmin,
    controller.deleteDatabase,
  );
  router.post(
    '/:databaseId/properties',
    validateRequest({ params: databaseIdParamsSchema, body: createDatabasePropertySchema }),
    requireDbEditor,
    controller.addProperty,
  );
  router.post(
    '/:databaseId/rows',
    validateRequest({ params: databaseIdParamsSchema, body: createDatabaseRowSchema }),
    requireDbEditor,
    controller.addRow,
  );

  return router;
}

export function createDatabasePropertiesRouter(
  databasesService: DatabasesService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new DatabasesController(databasesService);
  const requirePropertyEditor = createRequireDatabasePropertyRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.patch(
    '/:propertyId',
    validateRequest({ params: propertyIdParamsSchema, body: updateDatabasePropertySchema }),
    requirePropertyEditor,
    controller.updateProperty,
  );
  router.delete(
    '/:propertyId',
    validateRequest({ params: propertyIdParamsSchema }),
    requirePropertyEditor,
    controller.deleteProperty,
  );

  return router;
}

export function createDatabaseRowsRouter(
  databasesService: DatabasesService,
  requireAuth: RequestHandler,
  getPrisma: () => PrismaClient | null,
): Router {
  const router = Router();
  const controller = new DatabasesController(databasesService);
  const requireRowEditor = createRequireDatabaseRowRole(getPrisma, 'EDITOR');

  router.use(requireAuth);

  router.patch(
    '/:rowId',
    validateRequest({ params: rowIdParamsSchema, body: updateDatabaseRowSchema }),
    requireRowEditor,
    controller.updateRow,
  );
  router.delete(
    '/:rowId',
    validateRequest({ params: rowIdParamsSchema }),
    requireRowEditor,
    controller.deleteRow,
  );

  return router;
}
