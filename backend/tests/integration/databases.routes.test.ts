import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

describe('Databases, Properties, Rows & RBAC integration (PostgreSQL)', () => {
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

  it('creates databases with default properties, supports custom types, rows, filtering & sorting', async () => {
    const { agent: ownerAgent, user: owner } = await registerAndLogin(
      'db-owner@example.com',
      'DB Owner',
    );

    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({ name: 'Product Tracker' });
    expect(wsRes.status).toBe(201);
    const workspaceId = wsRes.body.data.workspace.id as string;

    const createDbRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/databases`)
      .send({
        title: 'Sprint Roadmap',
        description: 'Engineering tasks and release milestones',
        defaultView: 'kanban',
      });
    expect(createDbRes.status).toBe(201);

    const dbId = createDbRes.body.data.database.id as string;
    const defaultProps = createDbRes.body.data.properties as Array<{
      id: string;
      name: string;
      type: string;
      isPrimary: boolean;
    }>;
    expect(defaultProps.map((p) => p.name)).toEqual([
      'Name',
      'Status',
      'Priority',
      'Assignee',
      'Due Date',
    ]);
    const nameProp = defaultProps.find((p) => p.name === 'Name')!;
    const statusProp = defaultProps.find((p) => p.name === 'Status')!;
    const assigneeProp = defaultProps.find((p) => p.name === 'Assignee')!;
    const dueDateProp = defaultProps.find((p) => p.name === 'Due Date')!;

    // Cannot delete primary property
    const delPrimaryRes = await ownerAgent.delete(`/api/v1/database-properties/${nameProp.id}`);
    expect(delPrimaryRes.status).toBe(400);

    // Add NUMBER, CHECKBOX, URL, and MULTI_SELECT columns
    const pointsRes = await ownerAgent.post(`/api/v1/databases/${dbId}/properties`).send({
      name: 'Points',
      type: 'NUMBER',
    });
    expect(pointsRes.status).toBe(201);
    const pointsPropId = pointsRes.body.data.property.id as string;

    const shippedRes = await ownerAgent.post(`/api/v1/databases/${dbId}/properties`).send({
      name: 'Shipped',
      type: 'CHECKBOX',
    });
    expect(shippedRes.status).toBe(201);
    const shippedPropId = shippedRes.body.data.property.id as string;

    const specUrlRes = await ownerAgent.post(`/api/v1/databases/${dbId}/properties`).send({
      name: 'Spec URL',
      type: 'URL',
    });
    expect(specUrlRes.status).toBe(201);
    const specUrlPropId = specUrlRes.body.data.property.id as string;

    const tagsRes = await ownerAgent.post(`/api/v1/databases/${dbId}/properties`).send({
      name: 'Tags',
      type: 'MULTI_SELECT',
      options: {
        choices: [
          { id: 'backend', label: 'Backend', color: 'accent' },
          { id: 'ui', label: 'UI', color: 'success' },
        ],
      },
    });
    expect(tagsRes.status).toBe(201);
    const tagsPropId = tagsRes.body.data.property.id as string;

    // Reject duplicate column name
    const dupPropRes = await ownerAgent.post(`/api/v1/databases/${dbId}/properties`).send({
      name: 'Points',
      type: 'NUMBER',
    });
    expect(dupPropRes.status).toBe(409);

    // Add two rows across all 9 property types
    const row1Res = await ownerAgent.post(`/api/v1/databases/${dbId}/rows`).send({
      cells: {
        [nameProp.id]: 'Implement API Validation',
        [statusProp.id]: 'in-progress',
        [assigneeProp.id]: owner.id,
        [dueDateProp.id]: '2026-07-01',
        [pointsPropId]: 5,
        [shippedPropId]: false,
        [specUrlPropId]: 'https://workspace.local/docs/spec',
        [tagsPropId]: ['backend'],
      },
    });
    expect(row1Res.status).toBe(201);
    const row1Id = row1Res.body.data.row.id as string;

    const row2Res = await ownerAgent.post(`/api/v1/databases/${dbId}/rows`).send({
      cells: {
        [nameProp.id]: 'Build Kanban UI',
        [statusProp.id]: 'todo',
        [assigneeProp.id]: owner.id,
        [dueDateProp.id]: '2026-07-03',
        [pointsPropId]: 13,
        [shippedPropId]: false,
        [specUrlPropId]: 'https://workspace.local/docs/kanban',
        [tagsPropId]: ['ui', 'backend'],
      },
    });
    expect(row2Res.status).toBe(201);
    const row2Id = row2Res.body.data.row.id as string;

    // Move Row 1 status to done via Kanban transition PATCH
    const moveRes = await ownerAgent.patch(`/api/v1/database-rows/${row1Id}`).send({
      cells: {
        [statusProp.id]: 'done',
        [shippedPropId]: true,
      },
    });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.data.row.cells[statusProp.id]).toBe('done');
    expect(moveRes.body.data.row.cells[shippedPropId]).toBe(true);

    // Filter by status=done
    const filteredRes = await ownerAgent
      .get(`/api/v1/databases/${dbId}`)
      .query({ filterPropertyId: statusProp.id, filterOperator: 'eq', filterValue: 'done' });
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data.rows).toHaveLength(1);
    expect(filteredRes.body.data.rows[0].id).toBe(row1Id);
    expect(filteredRes.body.data.totalRows).toBe(2);
    expect(filteredRes.body.data.filteredRows).toBe(1);

    // Sort by Points DESC -> row2 (13) before row1 (5)
    const sortedRes = await ownerAgent
      .get(`/api/v1/databases/${dbId}`)
      .query({ sortBy: pointsPropId, sortOrder: 'desc' });
    expect(sortedRes.status).toBe(200);
    expect(sortedRes.body.data.rows.map((r: { id: string }) => r.id)).toEqual([row2Id, row1Id]);

    // List workspace databases shows live propertyCount & rowCount
    const listRes = await ownerAgent.get(`/api/v1/workspaces/${workspaceId}/databases`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.databases).toHaveLength(1);
    expect(listRes.body.data.databases[0].propertyCount).toBe(9);
    expect(listRes.body.data.databases[0].rowCount).toBe(2);
  });

  it('enforces RBAC, rejects non-member assignees and unsafe URLs, and guards 1:1 page links', async () => {
    const { agent: ownerAgent } = await registerAndLogin('rbac-owner@example.com', 'Owner');
    const { agent: viewerAgent, user: viewer } = await registerAndLogin(
      'rbac-viewer@example.com',
      'Viewer',
    );
    const { agent: editorAgent } = await registerAndLogin('rbac-editor@example.com', 'Editor');
    const { agent: outsiderAgent, user: outsider } = await registerAndLogin(
      'rbac-outsider@example.com',
      'Outsider',
    );

    const wsRes = await ownerAgent.post('/api/v1/workspaces').send({ name: 'RBAC Tracker' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    // Invite & accept viewer + editor
    for (const entry of [
      { email: viewer.email, role: 'VIEWER', agent: viewerAgent },
      { email: 'rbac-editor@example.com', role: 'EDITOR', agent: editorAgent },
    ]) {
      await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/invitations`).send({
        email: entry.email,
        role: entry.role,
      });
      const token = new URL(capturedInvites.at(-1)!.inviteUrl).pathname.split('/').pop()!;
      const acceptRes = await entry.agent.post(`/api/v1/invitations/${token}/accept`).send();
      expect(acceptRes.status).toBe(200);
    }

    const pageRes = await ownerAgent
      .post(`/api/v1/workspaces/${workspaceId}/pages`)
      .send({ title: 'Host Page' });
    const pageId = pageRes.body.data.page.id as string;

    const dbRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/databases`).send({
      title: 'Team Bugs',
      pageId,
    });
    expect(dbRes.status).toBe(201);
    const dbId = dbRes.body.data.database.id as string;
    const props = dbRes.body.data.properties as Array<{ id: string; name: string }>;
    const assigneeProp = props.find((p) => p.name === 'Assignee')!;

    // Duplicate database on same 1:1 page fails 409
    const dupPageDbRes = await ownerAgent.post(`/api/v1/workspaces/${workspaceId}/databases`).send({
      title: 'Second DB',
      pageId,
    });
    expect(dupPageDbRes.status).toBe(409);

    // Outsider cannot read or mutate
    expect((await outsiderAgent.get(`/api/v1/databases/${dbId}`)).status).toBe(403);
    expect(
      (await outsiderAgent.get(`/api/v1/workspaces/${workspaceId}/databases`)).status,
    ).toBe(403);

    // VIEWER can read, cannot create property/row or update DB
    expect((await viewerAgent.get(`/api/v1/databases/${dbId}`)).status).toBe(200);
    expect(
      (
        await viewerAgent.post(`/api/v1/databases/${dbId}/rows`).send({
          cells: {},
        })
      ).status,
    ).toBe(403);
    expect(
      (await viewerAgent.patch(`/api/v1/databases/${dbId}`).send({ title: 'Hacked' })).status,
    ).toBe(403);

    // Assigning outsider in PERSON column fails 400
    const badPersonRes = await editorAgent.post(`/api/v1/databases/${dbId}/rows`).send({
      cells: {
        [assigneeProp.id]: outsider.id,
      },
    });
    expect(badPersonRes.status).toBe(400);

    // Unsafe URL rejected with 400
    const urlPropRes = await editorAgent.post(`/api/v1/databases/${dbId}/properties`).send({
      name: 'Ref',
      type: 'URL',
    });
    const urlPropId = urlPropRes.body.data.property.id as string;
    const badUrlRes = await editorAgent.post(`/api/v1/databases/${dbId}/rows`).send({
      cells: {
        [urlPropId]: 'javascript:alert(1)',
      },
    });
    expect(badUrlRes.status).toBe(400);

    // EDITOR cannot delete database (ADMIN+ required) -> 403, OWNER -> 200
    expect((await editorAgent.delete(`/api/v1/databases/${dbId}`)).status).toBe(403);
    expect((await ownerAgent.delete(`/api/v1/databases/${dbId}`)).status).toBe(200);
  });
});
