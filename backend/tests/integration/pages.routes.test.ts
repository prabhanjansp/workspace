import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

const noopMailer: Mailer = {
  sendPasswordResetEmail: async () => {},
  sendWorkspaceInvitationEmail: async () => {},
};

describe('Pages, Hierarchy, Breadcrumbs, Favorites & Archive integration (PostgreSQL)', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  const app = createApp({
    getPrisma: () => prisma,
    mailer: noopMailer,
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
    await prisma.favorite.deleteMany();
    await prisma.activityLog.deleteMany();
    await prisma.page.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('creates nested pages, returns tree & breadcrumbs, prevents cycles, and tracks favorites/recent visits', async () => {
    const owner = await registerAndLogin('owner@workspace.dev', 'Owner');
    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Knowledge HQ' });
    const wsId = wsRes.body.data.workspace.id as string;

    const rootRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({
      title: 'Engineering',
      icon: 'code',
    });
    expect(rootRes.status).toBe(201);
    const rootId = rootRes.body.data.page.id as string;

    const childRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({
      title: 'Backend',
      parentId: rootId,
    });
    expect(childRes.status).toBe(201);
    const childId = childRes.body.data.page.id as string;

    const grandRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({
      title: 'PostgreSQL Indexing',
      parentId: childId,
      coverUrl: 'preset:indigo',
    });
    expect(grandRes.status).toBe(201);
    const grandId = grandRes.body.data.page.id as string;

    // Fetch detail & verify breadcrumbs + visit timestamp
    const detailRes = await owner.agent.get(`/api/v1/pages/${grandId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.page.breadcrumbs.map((b: { title: string }) => b.title)).toEqual([
      'Engineering',
      'Backend',
      'PostgreSQL Indexing',
    ]);

    // Toggle favorite
    const favOn = await owner.agent.post(`/api/v1/pages/${grandId}/favorite`);
    expect(favOn.status).toBe(200);
    expect(favOn.body.data.isFavorite).toBe(true);

    // Fetch workspace tree + favorites + recentVisited
    const treeRes = await owner.agent.get(`/api/v1/workspaces/${wsId}/pages`);
    expect(treeRes.status).toBe(200);
    expect(treeRes.body.data.tree).toHaveLength(1);
    expect(treeRes.body.data.tree[0].children[0].children[0].id).toBe(grandId);
    expect(treeRes.body.data.favorites).toHaveLength(1);
    expect(treeRes.body.data.recentVisited[0].id).toBe(grandId);

    // Moving root inside its own grandchild must fail (cycle prevention)
    const cycleRes = await owner.agent
      .patch(`/api/v1/pages/${rootId}`)
      .send({ parentId: grandId });
    expect(cycleRes.status).toBe(400);

    // Move grandchild to workspace root
    const moveRes = await owner.agent
      .patch(`/api/v1/pages/${grandId}`)
      .send({ parentId: null, sortOrder: 500 });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.data.page.parentId).toBeNull();

    const movedTree = await owner.agent.get(`/api/v1/workspaces/${wsId}/pages`);
    expect(movedTree.body.data.tree.map((n: { id: string }) => n.id)).toEqual([grandId, rootId]);
  });

  it('enforces page RBAC, recursive archive, safe root promotion on restore, and archive-gated deletion', async () => {
    const owner = await registerAndLogin('owner@workspace.dev', 'Owner');
    const viewer = await registerAndLogin('viewer@workspace.dev', 'Viewer');
    const outsider = await registerAndLogin('outsider@workspace.dev', 'Outsider');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Team Space' });
    const wsId = wsRes.body.data.workspace.id as string;

    // Add viewer directly via membership for quick RBAC test
    await prisma.workspaceMember.create({
      data: { workspaceId: wsId, userId: viewer.user.id, role: 'VIEWER' },
    });

    // Viewer cannot create page
    const viewerCreate = await viewer.agent
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Blocked' });
    expect(viewerCreate.status).toBe(403);

    const parentRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Folder' });
    const parentId = parentRes.body.data.page.id as string;

    const childRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Note', parentId });
    const childId = childRes.body.data.page.id as string;

    // Outsider cannot read page
    const outsiderGet = await outsider.agent.get(`/api/v1/pages/${childId}`);
    expect(outsiderGet.status).toBe(403);

    // Viewer can read and star, cannot edit or archive
    expect((await viewer.agent.get(`/api/v1/pages/${childId}`)).status).toBe(200);
    expect((await viewer.agent.post(`/api/v1/pages/${childId}/favorite`)).status).toBe(200);
    expect(
      (await viewer.agent.patch(`/api/v1/pages/${childId}`).send({ title: 'Nope' })).status,
    ).toBe(403);
    expect((await viewer.agent.post(`/api/v1/pages/${childId}/archive`)).status).toBe(403);

    // Cannot permanently delete an active (non-archived) page
    const prematureDelete = await owner.agent.delete(`/api/v1/pages/${childId}`);
    expect(prematureDelete.status).toBe(400);

    // Archiving parent archives both parent and child
    const archiveRes = await owner.agent.post(`/api/v1/pages/${parentId}/archive`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.archivedCount).toBe(2);

    const trashRes = await owner.agent.get(`/api/v1/workspaces/${wsId}/pages?archived=true`);
    expect(trashRes.status).toBe(200);
    expect(trashRes.body.data.archived).toHaveLength(2);

    // Restoring child alone while parent stays archived promotes child to root
    const restoreChild = await owner.agent.post(`/api/v1/pages/${childId}/restore`);
    expect(restoreChild.status).toBe(200);
    expect(restoreChild.body.data.page.parentId).toBeNull();
    expect(restoreChild.body.data.page.isArchived).toBe(false);

    // Permanent delete works on archived parent
    const deleteArchived = await owner.agent.delete(`/api/v1/pages/${parentId}`);
    expect(deleteArchived.status).toBe(200);
  });
});
