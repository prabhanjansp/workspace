import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

describe('Page Sharing ACLs, Threaded Comments, Notifications, Activity Feed & Version Restore (PostgreSQL)', () => {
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
    return { agent, user: res.body.data.user as { id: string; email: string; displayName: string } };
  }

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
  });

  beforeEach(async () => {
    capturedInvites.length = 0;
    await cleanDb();
  });

  afterAll(async () => {
    await cleanDb();
    await prisma.$disconnect();
  });

  it('enforces RESTRICTED ACLs, PUBLIC_READ links, threaded comments, @mentions notifications & activity feed', async () => {
    const { agent: ownerAgent, user: owner } = await registerAndLogin(
      'collab-owner@example.com',
      'AliceOwner',
    );
    const { agent: editorAgent, user: editor } = await registerAndLogin(
      'collab-editor@example.com',
      'BobEditor',
    );
    const { agent: viewerAgent, user: viewer } = await registerAndLogin(
      'collab-viewer@example.com',
      'CharlieViewer',
    );

    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({ name: 'Collab Team' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    for (const member of [
      { email: editor.email, role: 'EDITOR', agent: editorAgent },
      { email: viewer.email, role: 'VIEWER', agent: viewerAgent },
    ]) {
      await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/invitations`).send({
        email: member.email,
        role: member.role,
      });
      const token = new URL(capturedInvites.at(-1)!.inviteUrl).pathname.split('/').pop()!;
      expect((await member.agent.post(`/api/v1/invitations/${token}/accept`)).status).toBe(200);
    }

    // Owner creates page and sets RESTRICTED
    const pageRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/pages`)
      .send({ title: 'Executive Confidential Plan' });
    const pageId = pageRes.body.data.page.id as string;

    const restrictRes = await ownerAgent
      .patch(`/api/v1/pages/${pageId}/share`)
      .send({ visibility: 'RESTRICTED' });
    expect(restrictRes.status).toBe(200);
    expect(restrictRes.body.data.share.visibility).toBe('RESTRICTED');

    // Uninvited editor & viewer cannot fetch RESTRICTED page directly, in tree, or via search
    expect((await editorAgent.get(`/api/v1/pages/${pageId}`)).status).toBe(403);
    expect((await viewerAgent.get(`/api/v1/pages/${pageId}`)).status).toBe(403);

    const editorTree = await editorAgent.get(`/api/v1/workspaces/${workspaceId}/pages`);
    expect(editorTree.body.data.tree).toHaveLength(0);

    const editorSearch = await editorAgent
      .get(`/api/v1/workspaces/${workspaceId}/search`)
      .query({ q: 'Confidential' });
    expect(editorSearch.body.data.counts.pages).toBe(0);

    // Owner explicitly shares restricted page with Editor -> creates PAGE_SHARED notification
    const shareRes = await ownerAgent
      .post(`/api/v1/pages/${pageId}/share/members`)
      .send({ userId: editor.id, role: 'EDITOR' });
    expect(shareRes.status).toBe(200);
    expect(shareRes.body.data.share.permissions).toHaveLength(1);

    expect((await editorAgent.get(`/api/v1/pages/${pageId}`)).status).toBe(200);
    expect((await viewerAgent.get(`/api/v1/pages/${pageId}`)).status).toBe(403);

    const editorNotifs = await editorAgent.get('/api/v1/notifications');
    expect(editorNotifs.status).toBe(200);
    expect(editorNotifs.body.data.unreadCount).toBe(1);
    expect(editorNotifs.body.data.notifications[0].type).toBe('PAGE_SHARED');

    // Public read mode exposes read-only endpoint without session cookie
    await ownerAgent.patch(`/api/v1/pages/${pageId}/share`).send({ visibility: 'PUBLIC_READ' });
    const anonClient = request.agent(app);
    const pubRes = await anonClient.get(`/api/v1/public/pages/${pageId}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.page.title).toBe('Executive Confidential Plan');

    // Switch back to WORKSPACE disables public read
    await ownerAgent.patch(`/api/v1/pages/${pageId}/share`).send({ visibility: 'WORKSPACE' });
    expect((await anonClient.get(`/api/v1/public/pages/${pageId}`)).status).toBe(404);

    // Threaded comments + @mention notification + resolve + delete authorization
    const rootCommentRes = await editorAgent
      .post(`/api/v1/pages/${pageId}/comments`)
      .send({ body: `Hey @${owner.displayName}, please review Q1 metrics!` });
    expect(rootCommentRes.status).toBe(201);
    const rootCommentId = rootCommentRes.body.data.comment.id as string;

    const ownerNotifs = await ownerAgent.get('/api/v1/notifications');
    expect(ownerNotifs.body.data.notifications.some((n: { type: string }) => n.type === 'MENTION')).toBe(
      true,
    );

    const replyRes = await viewerAgent.post(`/api/v1/pages/${pageId}/comments`).send({
      body: 'Looks solid from my side.',
      parentCommentId: rootCommentId,
    });
    expect(replyRes.status).toBe(201);

    const threadRes = await ownerAgent.get(`/api/v1/pages/${pageId}/comments`);
    expect(threadRes.status).toBe(200);
    expect(threadRes.body.data.comments).toHaveLength(1);
    expect(threadRes.body.data.comments[0].replies).toHaveLength(1);

    // Viewer cannot resolve another author's root comment
    expect(
      (await viewerAgent.patch(`/api/v1/comments/${rootCommentId}`).send({ isResolved: true })).status,
    ).toBe(403);
    // Editor (author) can resolve
    expect(
      (await editorAgent.patch(`/api/v1/comments/${rootCommentId}`).send({ isResolved: true })).status,
    ).toBe(200);

    // Mark all notifications read & read workspace activity feed
    const readAllRes = await ownerAgent.post('/api/v1/notifications/read-all');
    expect(readAllRes.status).toBe(200);

    const activityRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/activity`);
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.activity.length).toBeGreaterThanOrEqual(3);
  });

  it('saves page version snapshots, computes diffs, and atomically restores historical versions', async () => {
    const { agent: ownerAgent } = await registerAndLogin('ver-owner@example.com', 'Version Owner');
    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({ name: 'Version Hub' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    const pageRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/pages`)
      .send({ title: 'Release Checklist' });
    const pageId = pageRes.body.data.page.id as string;

    // Initial save (creates auto-checkpoint!)
    const save1Res = await ownerAgent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: 1,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Phase 8 draft checkpoint content.' }],
          },
        ],
      },
    });
    expect(save1Res.status).toBe(200);

    const list1 = await ownerAgent.get(`/api/v1/pages/${pageId}/versions`);
    expect(list1.status).toBe(200);
    expect(list1.body.data.versions.length).toBeGreaterThanOrEqual(1);
    const v1Id = list1.body.data.versions[0].id as string;

    // Update page title & content to create a second state
    await ownerAgent.patch(`/api/v1/pages/${pageId}`).send({ title: 'Overwritten Title' });
    await ownerAgent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: save1Res.body.data.version,
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Replaced content that should be rolled back.' }],
          },
        ],
      },
    });

    // Save explicit manual snapshot
    const manualSnapRes = await ownerAgent.post(`/api/v1/pages/${pageId}/versions`);
    expect(manualSnapRes.status).toBe(201);

    // Inspect v1 diff against current overwritten state
    const diffRes = await ownerAgent.get(`/api/v1/pages/${pageId}/versions/${v1Id}`);
    expect(diffRes.status).toBe(200);
    expect(diffRes.body.data.version.diffFromCurrent.stats.removed).toBeGreaterThan(0);
    expect(diffRes.body.data.version.diffFromCurrent.stats.added).toBeGreaterThan(0);

    // Restore v1 -> brings back 'Release Checklist' and original paragraph text!
    const restoreRes = await ownerAgent.post(`/api/v1/pages/${pageId}/versions/${v1Id}/restore`);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.title).toBe('Release Checklist');

    const refreshedPage = await ownerAgent.get(`/api/v1/pages/${pageId}`);
    expect(refreshedPage.status).toBe(200);
    expect(refreshedPage.body.data.page.title).toBe('Release Checklist');
    expect(JSON.stringify(refreshedPage.body.data.page.document)).toContain(
      'Phase 8 draft checkpoint content.',
    );
  });
});
