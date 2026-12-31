import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

describe('GET /api/v1/health & global middleware', () => {
  it('returns 200 with standard API success envelope and security headers', async () => {
    const app = createApp({
      dbHealthChecker: async () => ({ status: 'connected', latencyMs: 2.1 }),
    });

    const response = await request(app).get('/api/v1/health').set('X-Request-Id', 'test-req-12345');

    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBe('test-req-12345');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.body).toMatchObject({
      success: true,
      message: 'WorkSpace API is healthy',
      meta: { requestId: 'test-req-12345' },
      data: {
        status: 'ok',
        service: 'workspace-api',
        database: { status: 'connected', latencyMs: 2.1 },
      },
    });
  });

  it('returns 503 degraded when PostgreSQL is disconnected', async () => {
    const app = createApp({
      dbHealthChecker: async () => ({ status: 'disconnected', latencyMs: null }),
    });

    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('degraded');
  });

  it('returns 404 with standard API error envelope for unknown routes', async () => {
    const app = createApp({
      dbHealthChecker: async () => ({ status: 'not_configured', latencyMs: null }),
    });

    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'NOT_FOUND',
      },
    });
    expect(typeof response.body.meta?.requestId).toBe('string');
  });
});
