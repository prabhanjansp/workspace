import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type {
  Mailer,
  PasswordResetEmailPayload,
  WorkspaceInvitationEmailPayload,
} from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

class CaptureMailer implements Mailer {
  public invitations: WorkspaceInvitationEmailPayload[] = [];

  async sendPasswordResetEmail(_payload: PasswordResetEmailPayload): Promise<void> {}

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationEmailPayload): Promise<void> {
    this.invitations.push(payload);
  }
}

describe('Workspaces, Invitations & RBAC integration (PostgreSQL)', () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
  const mailer = new CaptureMailer();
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

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    mailer.invitations = [];
    await prisma.activityLog.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.activityLog.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.workspaceMember.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('creates a workspace atomically with OWNER membership and handles explicit slug conflicts', async () => {
    const { agent, user } = await registerAndLogin('owner@workspace.dev', 'Owner User');

    const createRes = await agent.post('/api/v1/workspaces').send({
      name: 'Engineering HQ',
      slug: 'engineering-hq',
      icon: 'compass',
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.workspace.role).toBe('OWNER');
    expect(createRes.body.data.workspace.slug).toBe('engineering-hq');

    const duplicateSlug = await agent.post('/api/v1/workspaces').send({
      name: 'Another Eng',
      slug: 'engineering-hq',
    });
    expect(duplicateSlug.status).toBe(409);

    const listRes = await agent.get('/api/v1/workspaces');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.workspaces).toHaveLength(1);

    const logs = await prisma.activityLog.findMany({
      where: { workspaceId: createRes.body.data.workspace.id },
    });
    expect(logs.some((l) => l.action === 'WORKSPACE_CREATED' && l.actorId === user.id)).toBe(true);
  });

  it('enforces invitation email verification and RBAC across OWNER, ADMIN, EDITOR, VIEWER, and outsiders', async () => {
    const owner = await registerAndLogin('owner@workspace.dev', 'Owner');
    const admin = await registerAndLogin('admin@workspace.dev', 'Admin');
    const viewer = await registerAndLogin('viewer@workspace.dev', 'Viewer');
    const outsider = await registerAndLogin('outsider@workspace.dev', 'Outsider');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Product Hub' });
    const wsId = wsRes.body.data.workspace.id as string;

    // Invite Admin & Viewer
    const inviteAdmin = await owner.agent.post(`/api/v1/workspaces/${wsId}/invitations`).send({
      email: 'admin@workspace.dev',
      role: 'ADMIN',
    });
    expect(inviteAdmin.status).toBe(201);

    await owner.agent.post(`/api/v1/workspaces/${wsId}/invitations`).send({
      email: 'viewer@workspace.dev',
      role: 'VIEWER',
    });

    const adminToken = new URL(mailer.invitations[0]!.inviteUrl).pathname.split('/').pop()!;
    const viewerToken = new URL(mailer.invitations[1]!.inviteUrl).pathname.split('/').pop()!;

    // Security check: outsider cannot hijack admin's invitation token
    const hijackRes = await outsider.agent.post(`/api/v1/invitations/${adminToken}/accept`);
    expect(hijackRes.status).toBe(403);

    // Intended recipients accept
    const acceptAdmin = await admin.agent.post(`/api/v1/invitations/${adminToken}/accept`);
    expect(acceptAdmin.status).toBe(200);
    expect(acceptAdmin.body.data.workspace.role).toBe('ADMIN');

    const acceptViewer = await viewer.agent.post(`/api/v1/invitations/${viewerToken}/accept`);
    expect(acceptViewer.status).toBe(200);
    expect(acceptViewer.body.data.workspace.role).toBe('VIEWER');

    // Outsider cannot read workspace
    const outsiderRead = await outsider.agent.get(`/api/v1/workspaces/${wsId}`);
    expect(outsiderRead.status).toBe(403);

    // Viewer can read members, cannot update settings or invite
    const viewerMembers = await viewer.agent.get(`/api/v1/workspaces/${wsId}/members`);
    expect(viewerMembers.status).toBe(200);
    expect(viewerMembers.body.data.members).toHaveLength(3);

    const viewerUpdate = await viewer.agent
      .patch(`/api/v1/workspaces/${wsId}`)
      .send({ name: 'Hacked' });
    expect(viewerUpdate.status).toBe(403);

    const viewerInvite = await viewer.agent
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .send({ email: 'other@workspace.dev', role: 'EDITOR' });
    expect(viewerInvite.status).toBe(403);

    // Admin can update workspace settings & promote Viewer -> Editor
    const adminUpdate = await admin.agent
      .patch(`/api/v1/workspaces/${wsId}`)
      .send({ name: 'Product Hub v2' });
    expect(adminUpdate.status).toBe(200);
    expect(adminUpdate.body.data.workspace.name).toBe('Product Hub v2');

    const members = viewerMembers.body.data.members as Array<{ id: string; userId: string }>;
    const ownerMember = members.find((m) => m.userId === owner.user.id)!;
    const viewerMember = members.find((m) => m.userId === viewer.user.id)!;

    // Admin cannot demote Owner or promote Viewer to Owner
    const adminDemoteOwner = await admin.agent
      .patch(`/api/v1/workspaces/${wsId}/members/${ownerMember.id}`)
      .send({ role: 'VIEWER' });
    expect(adminDemoteOwner.status).toBe(403);

    const adminPromoteOwner = await admin.agent
      .patch(`/api/v1/workspaces/${wsId}/members/${viewerMember.id}`)
      .send({ role: 'OWNER' });
    expect(adminPromoteOwner.status).toBe(403);

    const adminPromoteEditor = await admin.agent
      .patch(`/api/v1/workspaces/${wsId}/members/${viewerMember.id}`)
      .send({ role: 'EDITOR' });
    expect(adminPromoteEditor.status).toBe(200);
    expect(adminPromoteEditor.body.data.member.role).toBe('EDITOR');

    // Admin cannot delete workspace
    const adminDeleteWs = await admin.agent.delete(`/api/v1/workspaces/${wsId}`);
    expect(adminDeleteWs.status).toBe(403);

    // Sole owner cannot downgrade themselves
    const soleOwnerDowngrade = await owner.agent
      .patch(`/api/v1/workspaces/${wsId}/members/${ownerMember.id}`)
      .send({ role: 'ADMIN' });
    expect(soleOwnerDowngrade.status).toBe(400);

    // Editor can leave workspace (self-remove)
    const selfLeave = await viewer.agent.delete(
      `/api/v1/workspaces/${wsId}/members/${viewerMember.id}`,
    );
    expect(selfLeave.status).toBe(200);

    // Owner deletes workspace cleanly
    const ownerDelete = await owner.agent.delete(`/api/v1/workspaces/${wsId}`);
    expect(ownerDelete.status).toBe(200);

    const afterDelete = await owner.agent.get(`/api/v1/workspaces/${wsId}`);
    expect(afterDelete.status).toBe(403);
  });
});
