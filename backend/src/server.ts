import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { disconnectPrisma, getPrismaClient } from './config/prisma.js';

async function bootstrap(): Promise<void> {
  const prisma = getPrismaClient();
  if (prisma) {
    try {
      await prisma.$connect();
      logger.info('Connected to PostgreSQL via Prisma');
    } catch (error) {
      logger.warn({ err: error }, 'PostgreSQL unreachable at startup; health route will report degraded');
    }
  } else {
    logger.info('DATABASE_URL not set; starting API in Phase 0 foundation mode');
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'WorkSpace API listening');
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    server.close(async () => {
      await disconnectPrisma();
      logger.info('HTTP server and database connections closed cleanly');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
