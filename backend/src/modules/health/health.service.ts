import { env } from '../../config/env.js';
import { getPrismaClient } from '../../config/prisma.js';
import type { DatabaseCheckResult, DatabaseHealthChecker, HealthCheckPayload } from './health.types.js';

export const checkPrismaDatabase: DatabaseHealthChecker = async (): Promise<DatabaseCheckResult> => {
  const prisma = getPrismaClient();
  if (!prisma) {
    return { status: 'not_configured', latencyMs: null };
  }

  const started = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'connected',
      latencyMs: Math.round((performance.now() - started) * 100) / 100,
    };
  } catch {
    return {
      status: 'disconnected',
      latencyMs: null,
    };
  }
};

export class HealthService {
  constructor(private readonly dbChecker: DatabaseHealthChecker = checkPrismaDatabase) {}

  async getHealth(): Promise<{ statusCode: 200 | 503; payload: HealthCheckPayload }> {
    const database = await this.dbChecker();
    const isDegraded = database.status === 'disconnected';

    return {
      statusCode: isDegraded ? 503 : 200,
      payload: {
        status: isDegraded ? 'degraded' : 'ok',
        service: 'workspace-api',
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime() * 100) / 100,
        database,
      },
    };
  }
}
