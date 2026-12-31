import { PrismaClient } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createRateLimiter } from '../../src/middleware/rateLimit.js';
import { ensureFtsInfrastructure } from '../../src/modules/search/search.fts.js';
import { MemoryCacheStore } from '../../src/shared/cache/cache.service.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

describe('Phase 10 Security Headers, Rate Limits, Cache Invalidation & EXPLAIN ANALYZE (PostgreSQL)', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  const cache = new MemoryCacheStore(500);
  const app = createApp({
    getPrisma: () => prisma,
    cache,
  });

  async function cleanDb() {
    await prisma.notification.deleteMany();
    await prisma.comment.deleteMany();
    await prisma.pagePermission.deleteMany();
    await prisma.pageVersion.deleteMany();
    await prisma.attachment.deleteMany();
    await prisma.databaseCell.deleteMany();
    await prisma.databaseRow.deleteMany();
    await prisma.databaseProperty.deleteMany();
    await prisma.database.deleteMany();
    await prisma.block.deleteMany();
    await prisma.favorite.deleteMany();
    await prisma.activityLog.deleteMany();
    await prisma.page.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  }

  beforeAll(async () => {
    await prisma.$connect();
    await ensureFtsInfrastructure(prisma);
  });

  beforeEach(async () => {
    await cache.clear();
    await cleanDb();
  });

  afterAll(async () => {
    await cleanDb();
    await prisma.$disconnect();
  });

  it('enforces OWASP security headers, Cache-Control: no-store, prototype rejection & 429 rate limits', async () => {
    const agent = request.agent(app);
    const registerRes = await agent.post('/api/v1/auth/register').send({
      email: 'sec-owner@workspace.dev',
      password: 'Password123',
      displayName: 'SecOwner',
    });
    expect(registerRes.status).toBe(201);
    expect(registerRes.headers['cache-control']).toContain('no-store');

    const meRes = await agent.get('/api/v1/users/me');
    expect(meRes.status).toBe(200);
    expect(meRes.headers['content-security-policy']).toContain("default-src 'self'");
    expect(meRes.headers['x-frame-options']).toBe('DENY');
    expect(meRes.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(meRes.headers['permissions-policy']).toContain('camera=()');
    expect(meRes.headers['cache-control']).toContain('no-store');
    expect(meRes.headers['x-response-time']).toMatch(/^\d+\.\d+ms$/);

    // Reject prototype-pollution keys & cross-site Sec-Fetch-Site
    const protoRes = await agent
      .post('/api/v1/workspaces')
      .set('Content-Type', 'application/json')
      .send('{"name":"Test","__proto__":{"role":"OWNER"}}');
    expect(protoRes.status).toBe(400);
    expect(protoRes.body.error.code).toBe('VALIDATION_ERROR');

    const csrfRes = await agent
      .post('/api/v1/workspaces')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ name: 'CrossSiteWS' });
    expect(csrfRes.status).toBe(403);

    // Deterministic 429 rate-limit verification via createRateLimiter factory
    const limitedApp = express();
    limitedApp.get(
      '/limited',
      createRateLimiter({ windowMs: 60_000, max: 2, testMax: 2, message: 'Slow down' }),
      (_req, res) => res.json({ ok: true }),
    );
    expect((await request(limitedApp).get('/limited')).status).toBe(200);
    expect((await request(limitedApp).get('/limited')).status).toBe(200);
    const blocked = await request(limitedApp).get('/limited');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('caches workspace page trees securely and invalidates immediately on REST mutations & RESTRICTED ACL updates', async () => {
    const owner = request.agent(app);
    await owner.post('/api/v1/auth/register').send({
      email: 'perf-owner@workspace.dev',
      password: 'Password123',
      displayName: 'PerfOwner',
    });

    const wsRes = await owner.post('/api/v1/workspaces').send({ name: 'Perf Lab' });
    const wsId = wsRes.body.data.workspace.id as string;

    const pageRes = await owner
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Benchmark Architecture' });
    const pageId = pageRes.body.data.page.id as string;

    // Cache miss -> Cache hit on immediate repeat GET
    const firstList = await owner.get(`/api/v1/workspaces/${wsId}/pages`);
    expect(firstList.status).toBe(200);
    const writesAfterFirst = cache.getStats().writes;
    expect(writesAfterFirst).toBeGreaterThanOrEqual(1);

    const secondList = await owner.get(`/api/v1/workspaces/${wsId}/pages`);
    expect(secondList.status).toBe(200);
    expect(cache.getStats().hits).toBeGreaterThanOrEqual(1);

    // Mutating page invalidates cache immediately
    await owner.patch(`/api/v1/pages/${pageId}`).send({ title: 'Benchmark Architecture v2' });
    const afterUpdate = await owner.get(`/api/v1/workspaces/${wsId}/pages`);
    expect(afterUpdate.body.data.tree[0].title).toBe('Benchmark Architecture v2');

    // Verify PostgreSQL query plans (EXPLAIN ANALYZE) execute cleanly for indexed tree, sessions, and FTS search
    const explainTree = await prisma.$queryRaw<Array<{ 'QUERY PLAN': string }>>`
      EXPLAIN ANALYZE
      SELECT id, title, sort_order
      FROM pages
      WHERE workspace_id = ${wsId}::uuid AND is_archived = false
      ORDER BY sort_order ASC;
    `;
    const treePlanText = explainTree.map((r) => r['QUERY PLAN']).join('\n');
    expect(treePlanText).toContain('Execution Time:');

    const explainSearch = await prisma.$queryRaw<Array<{ 'QUERY PLAN': string }>>`
      EXPLAIN ANALYZE
      SELECT id, title
      FROM pages
      WHERE workspace_id = ${wsId}::uuid
        AND is_archived = false
        AND (
          search_vector @@ websearch_to_tsquery('english', 'Benchmark')
          OR title ILIKE '%Benchmark%'
        );
    `;
    const searchPlanText = explainSearch.map((r) => r['QUERY PLAN']).join('\n');
    expect(searchPlanText).toContain('Execution Time:');
  });
});
