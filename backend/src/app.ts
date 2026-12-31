import type { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { getPrismaClient } from './config/prisma.js';
import { createRequireAuth } from './middleware/auth.js';
import { requireOriginCheck } from './middleware/csrf.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import {
  createAttachmentsRouter,
  createWorkspaceAttachmentsRouter,
} from './modules/attachments/attachments.routes.js';
import { AttachmentsService } from './modules/attachments/attachments.service.js';
import { createBlocksRouter } from './modules/blocks/blocks.routes.js';
import { BlocksService } from './modules/blocks/blocks.service.js';
import {
  createCommentsRouter,
  createNotificationsRouter,
  createPageCollaborationRouter,
  createPublicPagesRouter,
  createWorkspaceActivityRouter,
} from './modules/collaboration/collaboration.routes.js';
import { CollaborationService } from './modules/collaboration/collaboration.service.js';
import {
  createDatabasePropertiesRouter,
  createDatabaseRowsRouter,
  createDatabasesRouter,
  createWorkspaceDatabasesRouter,
} from './modules/databases/databases.routes.js';
import { DatabasesService } from './modules/databases/databases.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import type { DatabaseHealthChecker } from './modules/health/health.types.js';
import { createPagesRouter, createWorkspacePagesRouter } from './modules/pages/pages.routes.js';
import { PagesService } from './modules/pages/pages.service.js';
import { createWorkspaceSearchRouter } from './modules/search/search.routes.js';
import { SearchService } from './modules/search/search.service.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { UsersService } from './modules/users/users.service.js';
import {
  createInvitationsRouter,
  createWorkspacesRouter,
} from './modules/workspaces/workspaces.routes.js';
import { WorkspacesService } from './modules/workspaces/workspaces.service.js';
import { createDefaultMailer, type Mailer } from './shared/email/mailer.js';
import { S3StorageService, type StorageService } from './shared/storage/s3.js';
import { NOOP_REALTIME_EMITTER, type RealtimeEmitter } from './modules/realtime/realtime.types.js';

export interface AppDependencies {
  dbHealthChecker?: DatabaseHealthChecker;
  getPrisma?: () => PrismaClient | null;
  mailer?: Mailer;
  storage?: StorageService;
  realtime?: RealtimeEmitter;
}

/**
 * Builds and configures the Express application without binding a port,
 * enabling deterministic Supertest integration testing.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  const getPrisma = deps.getPrisma ?? getPrismaClient;
  const mailer = deps.mailer ?? createDefaultMailer();
  const storage = deps.storage ?? new S3StorageService();
  const realtime = deps.realtime ?? NOOP_REALTIME_EMITTER;

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(requireOriginCheck);

  const requireAuth = createRequireAuth(getPrisma);
  const authService = new AuthService(getPrisma, mailer);
  const usersService = new UsersService(getPrisma, storage);
  const workspacesService = new WorkspacesService(getPrisma, mailer);
  const pagesService = new PagesService(getPrisma, realtime);
  const blocksService = new BlocksService(getPrisma, realtime);
  const attachmentsService = new AttachmentsService(getPrisma, storage);
  const databasesService = new DatabasesService(getPrisma);
  const searchService = new SearchService(getPrisma);
  const collaborationService = new CollaborationService(getPrisma, realtime);

  const apiV1 = Router();
  apiV1.use(apiRateLimiter);
  apiV1.use('/health', createHealthRouter(deps.dbHealthChecker));
  apiV1.use('/auth', createAuthRouter(authService, requireAuth));
  apiV1.use('/users', createUsersRouter(usersService, requireAuth));
  apiV1.use(
    '/workspaces/:workspaceId/pages',
    createWorkspacePagesRouter(pagesService, requireAuth, getPrisma),
  );
  apiV1.use(
    '/workspaces/:workspaceId/attachments',
    createWorkspaceAttachmentsRouter(attachmentsService, requireAuth, getPrisma),
  );
  apiV1.use(
    '/workspaces/:workspaceId/databases',
    createWorkspaceDatabasesRouter(databasesService, requireAuth, getPrisma),
  );
  apiV1.use(
    '/workspaces/:workspaceId/search',
    createWorkspaceSearchRouter(searchService, requireAuth, getPrisma),
  );
  apiV1.use(
    '/workspaces/:workspaceId/activity',
    createWorkspaceActivityRouter(collaborationService, requireAuth, getPrisma),
  );
  apiV1.use('/workspaces', createWorkspacesRouter(workspacesService, requireAuth, getPrisma));
  apiV1.use(
    '/pages/:pageId',
    createPageCollaborationRouter(collaborationService, requireAuth, getPrisma),
  );
  apiV1.use('/pages', createPagesRouter(pagesService, blocksService, requireAuth, getPrisma));
  apiV1.use('/blocks', createBlocksRouter(blocksService, requireAuth, getPrisma));
  apiV1.use('/comments', createCommentsRouter(collaborationService, requireAuth, getPrisma));
  apiV1.use('/notifications', createNotificationsRouter(collaborationService, requireAuth));
  apiV1.use('/public/pages', createPublicPagesRouter(collaborationService));
  apiV1.use('/attachments', createAttachmentsRouter(attachmentsService, requireAuth, getPrisma));
  apiV1.use('/databases', createDatabasesRouter(databasesService, requireAuth, getPrisma));
  apiV1.use(
    '/database-properties',
    createDatabasePropertiesRouter(databasesService, requireAuth, getPrisma),
  );
  apiV1.use('/database-rows', createDatabaseRowsRouter(databasesService, requireAuth, getPrisma));
  apiV1.use('/invitations', createInvitationsRouter(workspacesService, requireAuth));

  app.use('/api/v1', apiV1);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
