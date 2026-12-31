import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

describe('Phase 13 AI Features & pgvector ACL-Enforced RAG (PostgreSQL)', () => {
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
    await prisma.aiUsageLog.deleteMany();
    await prisma.pageChunk.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.comment.deleteMany();
    await prisma.pageVersion.deleteMany();
    await prisma.pagePermission.deleteMany();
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

  it('indexes pages into pgvector, enforces strict RESTRICTED ACLs on RAG ask, and tracks token usage', async () => {
    const owner = await registerAndLogin('owner-ai@workspace.dev', 'Owner AI');
    const viewer = await registerAndLogin('viewer-ai@workspace.dev', 'Viewer AI');

    const wsRes = await owner.agent
      .post('/api/v1/workspaces')
      .send({ name: 'AI Engineering Lab' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    // Invite viewer as VIEWER
    await owner.agent.post(`/api/v1/workspaces/${workspaceId}/invitations`).send({
      email: 'viewer-ai@workspace.dev',
      role: 'VIEWER',
    });
    const inviteToken = new URL(capturedInvites.at(-1)!.inviteUrl).pathname.split('/').pop()!;
    const acceptRes = await viewer.agent.post(`/api/v1/invitations/${inviteToken}/accept`);
    expect(acceptRes.status).toBe(200);

    // Create public workspace page, restricted secret page, and archived page
    const pubPageRes = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/pages`).send({
      title: 'Kubernetes Rollout Architecture',
    });
    expect(pubPageRes.status).toBe(201);
    const pubPageId = pubPageRes.body.data.page.id as string;
    const pubSaveRes = await owner.agent.patch(`/api/v1/pages/${pubPageId}/content`).send({
      expectedVersion: 1,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Decision: Kubernetes rollout executes pre-deploy Prisma migrations before API pods shift traffic.',
              },
            ],
          },
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: '- [ ] Urgent: Verify TLS termination behind Caddy @owner by Friday',
              },
            ],
          },
        ],
      },
    });
    expect(pubSaveRes.status).toBe(200);

    const restrictedRes = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/pages`).send({
      title: 'Confidential Acquisition Compensation Plan',
    });
    const restrictedId = restrictedRes.body.data.page.id as string;
    await owner.agent.patch(`/api/v1/pages/${restrictedId}/content`).send({
      expectedVersion: 1,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Confidential executive compensation pool includes SecretProjectOrion multiplier.',
              },
            ],
          },
        ],
      },
    });
    await owner.agent.patch(`/api/v1/pages/${restrictedId}/share`).send({
      visibility: 'RESTRICTED',
    });

    const archivedRes = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/pages`).send({
      title: 'Archived Old Legacy Spec',
    });
    const archivedId = archivedRes.body.data.page.id as string;
    await owner.agent.patch(`/api/v1/pages/${archivedId}/content`).send({
      expectedVersion: 1,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'ArchivedLegacyToken should never appear in RAG.' }],
          },
        ],
      },
    });
    await owner.agent.post(`/api/v1/pages/${archivedId}/archive`);

    // Explicit page index verifies pgvector table populated cleanly
    const idxRes = await owner.agent.post(`/api/v1/pages/${pubPageId}/ai/index`);
    expect(idxRes.status).toBe(200);
    expect(idxRes.body.data.chunkCount).toBeGreaterThanOrEqual(1);

    // Viewer asks about Kubernetes rollout -> retrieves public page cleanly
    const viewerAskPublic = await viewer.agent.post(`/api/v1/workspaces/${workspaceId}/ai/ask`).send({
      query: 'How does Kubernetes rollout handle Prisma migrations?',
      topK: 3,
    });
    expect(viewerAskPublic.status).toBe(200);
    expect(viewerAskPublic.body.data.citations.length).toBeGreaterThanOrEqual(1);
    expect(viewerAskPublic.body.data.citations[0].pageId).toBe(pubPageId);
    expect(viewerAskPublic.body.data.answer).toContain('Prisma migrations');
    expect(viewerAskPublic.body.data.groundingScore).toBeGreaterThan(0.4);

    // CRITICAL SECURITY CHECK: Unshared Viewer MUST NOT receive RESTRICTED page chunks in RAG
    const viewerAskSecret = await viewer.agent.post(`/api/v1/workspaces/${workspaceId}/ai/ask`).send({
      query: 'Tell me about SecretProjectOrion acquisition compensation plan',
      topK: 5,
    });
    expect(viewerAskSecret.status).toBe(200);
    expect(viewerAskSecret.body.data.answer).not.toContain('SecretProjectOrion');
    expect(
      (viewerAskSecret.body.data.citations as Array<{ pageId: string }>).some(
        (c) => c.pageId === restrictedId,
      ),
    ).toBe(false);

    // CRITICAL SECURITY CHECK: Archived page MUST NOT appear in RAG
    const ownerAskArchived = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/ai/ask`).send({
      query: 'ArchivedLegacyToken',
      topK: 5,
    });
    expect(ownerAskArchived.status).toBe(200);
    expect(ownerAskArchived.body.data.answer).not.toContain('ArchivedLegacyToken');

    // Grant viewer explicit access to restricted page -> now RAG retrieves it for viewer!
    await owner.agent.post(`/api/v1/pages/${restrictedId}/share/members`).send({
      userId: viewer.user.id,
      role: 'VIEWER',
    });
    const viewerAskUnlocked = await viewer.agent
      .post(`/api/v1/workspaces/${workspaceId}/ai/ask`)
      .send({
        query: 'SecretProjectOrion acquisition compensation',
        topK: 5,
      });
    expect(viewerAskUnlocked.status).toBe(200);
    expect(viewerAskUnlocked.body.data.answer).toContain('SecretProjectOrion');

    // Check daily usage summary logged tokens across operations
    const usageRes = await viewer.agent.get(`/api/v1/workspaces/${workspaceId}/ai/usage`);
    expect(usageRes.status).toBe(200);
    expect(usageRes.body.data.tokensUsedToday).toBeGreaterThan(0);
    expect(usageRes.body.data.totalRequestsToday).toBeGreaterThanOrEqual(3);
  });

  it('supports summarize, extract-tasks, write assist (EDITOR+ only), and smart organization', async () => {
    const owner = await registerAndLogin('owner-tools@workspace.dev', 'Owner Tools');
    const viewer = await registerAndLogin('viewer-tools@workspace.dev', 'Viewer Tools');

    const wsRes = await owner.agent
      .post('/api/v1/workspaces')
      .send({ name: 'Product Knowledge Base' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    await owner.agent.post(`/api/v1/workspaces/${workspaceId}/invitations`).send({
      email: 'viewer-tools@workspace.dev',
      role: 'VIEWER',
    });
    const inviteToken = new URL(capturedInvites.at(-1)!.inviteUrl).pathname.split('/').pop()!;
    const acceptRes = await viewer.agent.post(`/api/v1/invitations/${inviteToken}/accept`);
    expect(acceptRes.status).toBe(200);

    const infraParent = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/pages`).send({
      title: 'Infrastructure & Deployment Operations',
    });
    expect(infraParent.status).toBe(201);
    const infraId = infraParent.body.data.page.id as string;
    const infraSaveRes = await owner.agent.patch(`/api/v1/pages/${infraId}/content`).send({
      expectedVersion: 1,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'PostgreSQL backups, Docker builds, and CI monitoring.' }],
          },
        ],
      },
    });
    expect(infraSaveRes.status).toBe(200);

    const targetPage = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/pages`).send({
      title: 'Database Backup Meeting Notes',
    });
    expect(targetPage.status).toBe(201);
    const pageId = targetPage.body.data.page.id as string;
    const targetSaveRes = await owner.agent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: 1,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Decision: Agreed to run automated PostgreSQL backup scripts nightly.',
              },
            ],
          },
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Can we validate pg_restore drills on staging?',
              },
            ],
          },
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: '- [ ] Critical: Automate pg_dump backup verification @devops by Friday',
              },
            ],
          },
        ],
      },
    });
    expect(targetSaveRes.status).toBe(200);

    // Summarize (meeting_notes)
    const sumRes = await viewer.agent.post(`/api/v1/pages/${pageId}/ai/summarize`).send({
      mode: 'meeting_notes',
      maxPoints: 4,
    });
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.decisions.length).toBeGreaterThanOrEqual(1);
    expect(sumRes.body.data.openQuestions.length).toBeGreaterThanOrEqual(1);

    // Extract tasks
    const taskRes = await viewer.agent.post(`/api/v1/pages/${pageId}/ai/extract-tasks`).send({
      maxTasks: 5,
    });
    expect(taskRes.status).toBe(200);
    expect(taskRes.body.data.tasks.length).toBeGreaterThanOrEqual(1);
    expect(taskRes.body.data.tasks[0].priority).toBe('High');
    expect(taskRes.body.data.tasks[0].assigneeHint).toBe('devops');

    // Write assist: VIEWER blocked with 403, OWNER/EDITOR succeeds
    const viewerWriteRes = await viewer.agent.post(`/api/v1/pages/${pageId}/ai/write`).send({
      mode: 'continue',
      tone: 'technical',
      instruction: 'Add restore checklist guidance',
    });
    expect(viewerWriteRes.status).toBe(403);

    const ownerWriteRes = await owner.agent.post(`/api/v1/pages/${pageId}/ai/write`).send({
      mode: 'continue',
      tone: 'technical',
      instruction: 'Add restore checklist guidance',
    });
    expect(ownerWriteRes.status).toBe(200);
    expect(ownerWriteRes.body.data.generatedText).toContain('restore checklist');

    // Smart organize suggests Infrastructure parent page
    const orgRes = await owner.agent.post(`/api/v1/pages/${pageId}/ai/organize`).send({
      maxSuggestions: 3,
    });
    expect(orgRes.status).toBe(200);
    expect(orgRes.body.data.suggestedParentId).toBe(infraId);
    expect(orgRes.body.data.suggestedTags.length).toBeGreaterThan(0);

    // Exceeded daily token quota check (simulating exhausted workspace usage)
    await prisma.aiUsageLog.create({
      data: {
        workspaceId,
        userId: owner.user.id,
        operation: 'RAG_ASK',
        provider: 'deterministic',
        model: 'local-extractive-v1',
        promptTokens: 300_000,
        completionTokens: 1000,
        totalTokens: 301_000,
        estimatedCostUsd: 0,
        latencyMs: 5,
      },
    });
    const overLimitRes = await owner.agent.post(`/api/v1/workspaces/${workspaceId}/ai/ask`).send({
      query: 'Should trigger daily token quota exceeded',
    });
    expect(overLimitRes.status).toBe(429);
    expect(overLimitRes.body.error.code).toBe('RATE_LIMITED');
  });
});
