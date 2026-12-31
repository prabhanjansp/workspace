import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

const capturedInvites: Array<{ inviteUrl: string }> = [];

const testMailer: Mailer = {
  sendPasswordResetEmail: async () => {},
  sendWorkspaceInvitationEmail: async (payload) => {
    capturedInvites.push({ inviteUrl: payload.inviteUrl });
  },
};

describe('Blocks & Tiptap Content Persistence integration (PostgreSQL)', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  const app = createApp({
    getPrisma: () => prisma,
    mailer: testMailer,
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

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    capturedInvites.length = 0;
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
  });

  afterAll(async () => {
    await prisma.block.deleteMany();
    await prisma.favorite.deleteMany();
    await prisma.activityLog.deleteMany();
    await prisma.page.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('persists 16 block types, enforces optimistic version concurrency, and reloads Tiptap JSON', async () => {
    const owner = await registerAndLogin('editor@workspace.dev', 'Editor');
    const viewer = await registerAndLogin('viewer@workspace.dev', 'Viewer');
    const outsider = await registerAndLogin('outsider@workspace.dev', 'Outsider');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Editorial' });
    const wsId = wsRes.body.data.workspace.id as string;

    const invRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/invitations`).send({
      email: 'viewer@workspace.dev',
      role: 'VIEWER',
    });
    expect(invRes.status).toBe(201);
    const viewerToken = new URL(capturedInvites[0]!.inviteUrl).pathname.split('/').pop()!;
    const acceptRes = await viewer.agent.post(`/api/v1/invitations/${viewerToken}/accept`);
    expect(acceptRes.status).toBe(200);

    const pageRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({
      title: 'Block Showcase',
    });
    const pageId = pageRes.body.data.page.id as string;

    // 16 distinct blocks
    const blocks = [
      { type: 'paragraph', content: [{ type: 'text', text: 'Intro text', marks: [{ type: 'bold' }] }] },
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Heading One' }] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Heading Two' }] },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Heading Three' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bullet' }] }] }] },
      { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Step 1' }] }] }] },
      { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Todo item' }] }] }] },
      { type: 'codeBlock', attrs: { language: 'typescript' }, content: [{ type: 'text', text: 'const ok = true;' }] },
      { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Notable quote' }] }] },
      { type: 'callout', attrs: { emoji: 'sparkles', tone: 'info' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tip block' }] }] },
      { type: 'horizontalRule' },
      { type: 'image', attrs: { src: 'https://example.com/chart.png', alt: 'Chart' } },
      { type: 'linkCard', attrs: { url: 'https://tiptap.dev', title: 'Tiptap Docs' } },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Col' }] }] }],
          },
          {
            type: 'tableRow',
            content: [{ type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Val' }] }] }],
          },
        ],
      },
      { type: 'toggle', attrs: { title: 'FAQ', open: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Answer' }] }] },
      { type: 'bookmark', attrs: { url: 'https://www.postgresql.org', title: 'Postgres', description: 'Database' } },
    ];

    // VIEWER cannot save document content
    const viewerSync = await viewer.agent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: 1,
      document: { type: 'doc', content: blocks },
    });
    expect(viewerSync.status).toBe(403);

    // Owner saves valid content -> version becomes 2
    const saveRes = await owner.agent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: 1,
      document: { type: 'doc', content: blocks },
    });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.version).toBe(2);
    expect(saveRes.body.data.blocks).toHaveLength(16);
    expect(saveRes.body.data.plainText).toContain('Heading One');
    expect(saveRes.body.data.plainText).toContain('Postgres');

    // Stale expectedVersion -> 409 CONFLICT without clobbering
    const staleRes = await owner.agent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: 1,
      document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stale' }] }] },
    });
    expect(staleRes.status).toBe(409);

    // Page detail endpoint loads persisted document & blocks; viewer can read
    const detailRes = await viewer.agent.get(`/api/v1/pages/${pageId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.page.version).toBe(2);
    expect(detailRes.body.data.page.blocks).toHaveLength(16);
    expect(detailRes.body.data.page.document.content).toHaveLength(16);

    // Duplicate blockId inside synced doc gets safely cloned into distinct DB rows
    const firstBlock = detailRes.body.data.page.document.content[0];
    const dupRes = await owner.agent.patch(`/api/v1/pages/${pageId}/content`).send({
      expectedVersion: 2,
      document: { type: 'doc', content: [firstBlock, firstBlock] },
    });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.blocks).toHaveLength(2);
    expect(dupRes.body.data.blocks[0].id).not.toBe(dupRes.body.data.blocks[1].id);

    // Outsider cannot read blocks
    const outsiderBlocks = await outsider.agent.get(`/api/v1/pages/${pageId}/blocks`);
    expect(outsiderBlocks.status).toBe(403);
  });

  it('supports single-block insert, update, delete with RBAC and rejects unsafe URLs', async () => {
    const owner = await registerAndLogin('block-owner@workspace.dev', 'Owner');
    const outsider = await registerAndLogin('block-outsider@workspace.dev', 'Outsider');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Lab' });
    const wsId = wsRes.body.data.workspace.id as string;
    const pageRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({ title: 'Notes' });
    const pageId = pageRes.body.data.page.id as string;

    const firstCreate = await owner.agent.post(`/api/v1/pages/${pageId}/blocks`).send({
      node: { type: 'paragraph', content: [{ type: 'text', text: 'First' }] },
    });
    expect(firstCreate.status).toBe(201);
    const firstId = firstCreate.body.data.block.id as string;

    const thirdCreate = await owner.agent.post(`/api/v1/pages/${pageId}/blocks`).send({
      node: { type: 'paragraph', content: [{ type: 'text', text: 'Third' }] },
    });
    expect(thirdCreate.status).toBe(201);

    // Insert midpoint after firstId
    const secondCreate = await owner.agent.post(`/api/v1/pages/${pageId}/blocks`).send({
      afterBlockId: firstId,
      node: { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Middle' }] },
    });
    expect(secondCreate.status).toBe(201);
    const secondId = secondCreate.body.data.block.id as string;
    expect(secondCreate.body.data.block.sortOrder).toBe(1500);

    // Update block content
    const updateRes = await owner.agent.patch(`/api/v1/blocks/${secondId}`).send({
      node: { type: 'callout', attrs: { emoji: 'bolt', tone: 'warning' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Updated Callout' }] }] },
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.block.type).toBe('CALLOUT');

    // Outsider cannot modify or delete block
    const outsiderPatch = await outsider.agent.patch(`/api/v1/blocks/${secondId}`).send({
      sortOrder: 500,
    });
    expect(outsiderPatch.status).toBe(403);

    // Reject javascript: link in content sync
    const unsafeSync = await owner.agent.patch(`/api/v1/pages/${pageId}/content`).send({
      document: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'xss', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
            ],
          },
        ],
      },
    });
    expect(unsafeSync.status).toBe(400);

    // Delete block
    const delRes = await owner.agent.delete(`/api/v1/blocks/${secondId}`);
    expect(delRes.status).toBe(200);

    const listRes = await owner.agent.get(`/api/v1/pages/${pageId}/blocks`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.blocks.map((b: { id: string }) => b.id)).toEqual([
      firstId,
      thirdCreate.body.data.block.id,
    ]);
  });
});
