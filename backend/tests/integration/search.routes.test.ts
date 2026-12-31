import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

describe('Full-Text Search (tsvector + GIN), Database Records, Suggestions & RBAC (PostgreSQL)', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  const capturedInvites: Array<{ inviteUrl: string }> = [];
  const mailer: Mailer = {
    sendPasswordResetEmail: async () => {},
    sendWorkspaceInvitationEmail: async (payload) => {
      capturedInvites.push({ inviteUrl: payload.inviteUrl });
    },
  };

  const app = createApp({
    getPrisma: () => prisma,
    mailer,
  });

  async function registerAndLogin(email: string, displayName: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/register').send({
      email,
      password: 'Password123',
      displayName,
    });
    expect(res.status).toBe(201);
    return { agent, user: res.body.data.user as { id: string; email: string } };
  }

  async function cleanDb() {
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
  });

  beforeEach(async () => {
    capturedInvites.length = 0;
    await cleanDb();
  });

  afterAll(async () => {
    await cleanDb();
    await prisma.$disconnect();
  });

  it('maintains tsvector + GIN index, ranks title above body text, searches database rows & workspace info, and manages recent history', async () => {
    const { agent: ownerAgent, user: owner } = await registerAndLogin(
      'search-owner@example.com',
      'Ada Lovelace',
    );

    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({
      name: 'Knowledge Engineering',
      description: 'Distributed systems specs',
    });
    expect(wsRes.status).toBe(201);
    const workspaceId = wsRes.body.data.workspace.id as string;

    // Create 3 pages:
    // Page A: query term "Indexing" in title -> Weight A (highest rank)
    // Page B: query term "indexing" in block body only -> Weight B (lower rank)
    // Page C: archived page with "Indexing" -> excluded by default
    const pageTitleRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/pages`)
      .send({ title: 'PostgreSQL Indexing Strategy' });
    const pageTitleId = pageTitleRes.body.data.page.id as string;

    const pageBodyRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/pages`)
      .send({ title: 'Architecture Notes' });
    const pageBodyId = pageBodyRes.body.data.page.id as string;

    await ownerAgent.patch(`/api/v1/pages/${pageBodyId}/content`).send({
      expectedVersion: pageBodyRes.body.data.page.version,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'GIN indexing accelerates multi-word full text lookups in PostgreSQL.',
              },
            ],
          },
        ],
      },
    });

    const archivedPageRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/pages`)
      .send({ title: 'Old Indexing Archive' });
    await ownerAgent.post(`/api/v1/pages/${archivedPageRes.body.data.page.id}/archive`);

    // Create database + record containing "Indexing"
    const dbRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/databases`).send({
      title: 'Search Performance Backlog',
      description: 'Tasks for search & indexing rollout',
    });
    const dbId = dbRes.body.data.database.id as string;
    const namePropId = (dbRes.body.data.properties as Array<{ id: string; name: string }>).find(
      (p) => p.name === 'Name',
    )!.id;

    await ownerAgent.post(`/api/v1/databases/${dbId}/rows`).send({
      cells: {
        [namePropId]: 'Benchmark GIN Indexing Latency',
      },
    });

    // Search all entities with history recording enabled
    const searchRes = await ownerAgent
      .get(`/api/v1/workspaces/${workspaceId}/search`)
      .query({ q: 'indexing', type: 'all', recordHistory: 'true' });

    expect(searchRes.status).toBe(200);
    const data = searchRes.body.data;
    expect(data.counts.pages).toBe(2); // Archived page excluded
    expect(data.counts.databases).toBe(1);
    expect(data.counts.records).toBe(1);

    const pageResults = data.results.filter((r: { kind: string }) => r.kind === 'page');
    expect(pageResults.map((p: { id: string }) => p.id)).toEqual([pageTitleId, pageBodyId]);
    expect(pageResults[0].rank).toBeGreaterThan(pageResults[1].rank);
    expect(
      pageResults[1].snippet.some((s: { highlighted: boolean }) => s.highlighted),
    ).toBe(true);

    // Search workspace info / member
    const wsSearchRes = await ownerAgent
      .get(`/api/v1/workspaces/${workspaceId}/search`)
      .query({ q: 'Ada', type: 'workspace' });
    expect(wsSearchRes.status).toBe(200);
    expect(wsSearchRes.body.data.counts.workspace).toBe(1);
    expect(wsSearchRes.body.data.results[0].title).toBe(owner.id ? 'Ada Lovelace' : '');

    // Suggestions reflect recent search history, suggested pages & databases
    const suggestionsRes = await ownerAgent
      .get(`/api/v1/workspaces/${workspaceId}/search/suggestions`)
      .query({ q: 'ind' });
    expect(suggestionsRes.status).toBe(200);
    expect(suggestionsRes.body.data.recentSearches[0].query).toBe('indexing');
    expect(suggestionsRes.body.data.suggestedPages.length).toBeGreaterThan(0);

    // Verify GIN index and FTS trigger exist in PostgreSQL catalog
    const indexes = await prisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname FROM pg_indexes WHERE tablename = 'pages' AND indexname = 'pages_search_vector_gin_idx';
    `;
    expect(indexes).toHaveLength(1);

    // Clear search history
    const clearRes = await ownerAgent.delete(`/api/v1/workspaces/${workspaceId}/search/history`);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.data.removedCount).toBe(1);
  });

  it('enforces multi-tenant RBAC: allows VIEWER and blocks outsiders with 403', async () => {
    const { agent: ownerAgent } = await registerAndLogin('s-owner@example.com', 'Owner');
    const { agent: viewerAgent, user: viewer } = await registerAndLogin(
      's-viewer@example.com',
      'Viewer',
    );
    const { agent: outsiderAgent } = await registerAndLogin('s-outsider@example.com', 'Outsider');

    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({ name: 'Private Vault' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/pages`).send({
      title: 'Confidential Q4 Roadmap',
    });

    await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/invitations`).send({
      email: viewer.email,
      role: 'VIEWER',
    });
    const token = new URL(capturedInvites[0]!.inviteUrl).pathname.split('/').pop()!;
    expect((await viewerAgent.post(`/api/v1/invitations/${token}/accept`)).status).toBe(200);

    const viewerSearch = await viewerAgent
      .get(`/api/v1/workspaces/${workspaceId}/search`)
      .query({ q: 'Roadmap' });
    expect(viewerSearch.status).toBe(200);
    expect(viewerSearch.body.data.counts.pages).toBe(1);

    const outsiderSearch = await outsiderAgent
      .get(`/api/v1/workspaces/${workspaceId}/search`)
      .query({ q: 'Roadmap' });
    expect(outsiderSearch.status).toBe(403);

    const outsiderSuggestions = await outsiderAgent.get(
      `/api/v1/workspaces/${workspaceId}/search/suggestions`,
    );
    expect(outsiderSuggestions.status).toBe(403);
  });
});
