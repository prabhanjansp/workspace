import { describe, expect, it } from 'vitest';
import { HealthService } from '../../src/modules/health/health.service.js';

describe('HealthService', () => {
  it('returns status 200 and ok when database is connected', async () => {
    const service = new HealthService(async () => ({
      status: 'connected',
      latencyMs: 1.4,
    }));

    const result = await service.getHealth();
    expect(result.statusCode).toBe(200);
    expect(result.payload.status).toBe('ok');
    expect(result.payload.database.status).toBe('connected');
    expect(result.payload.database.latencyMs).toBe(1.4);
  });

  it('returns status 200 when database is not yet configured in Phase 0', async () => {
    const service = new HealthService(async () => ({
      status: 'not_configured',
      latencyMs: null,
    }));

    const result = await service.getHealth();
    expect(result.statusCode).toBe(200);
    expect(result.payload.status).toBe('ok');
    expect(result.payload.database.status).toBe('not_configured');
  });

  it('returns status 503 and degraded when database check fails', async () => {
    const service = new HealthService(async () => ({
      status: 'disconnected',
      latencyMs: null,
    }));

    const result = await service.getHealth();
    expect(result.statusCode).toBe(503);
    expect(result.payload.status).toBe('degraded');
  });
});
