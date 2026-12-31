import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import type { DatabaseHealthChecker } from './modules/health/health.types.js';

export interface AppDependencies {
  dbHealthChecker?: DatabaseHealthChecker;
}

/**
 * Builds and configures the Express application without binding a port,
 * enabling deterministic Supertest integration testing.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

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

  const apiV1 = Router();
  apiV1.use(apiRateLimiter);
  apiV1.use('/health', createHealthRouter(deps.dbHealthChecker));

  app.use('/api/v1', apiV1);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
