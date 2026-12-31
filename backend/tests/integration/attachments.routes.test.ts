import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Mailer } from '../../src/shared/email/mailer.js';
import { ServiceUnavailableError } from '../../src/shared/errors/AppError.js';
import type { StorageService } from '../../src/shared/storage/s3.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

class StubAttachmentStorage implements StorageService {
  public existingKeys = new Set<string>();
  public configured = true;

  isConfigured(): boolean {
    return this.configured;
  }

  async createPresignedPutUrl(objectKey: string): Promise<string> {
    if (!this.configured) {
      throw new ServiceUnavailableError('Object storage is not configured');
    }
    return `http://localhost:9000/workspace-attachments/${objectKey}?sig=put`;
  }

  async createPresignedGetUrl(objectKey: string): Promise<string> {
    if (!this.configured) {
      throw new ServiceUnavailableError('Object storage is not configured');
    }
    return `http://localhost:9000/workspace-attachments/${objectKey}?sig=get`;
  }

  async verifyObjectExists(objectKey: string): Promise<boolean> {
    return this.existingKeys.has(objectKey);
  }

  async deleteObject(objectKey: string): Promise<void> {
    this.existingKeys.delete(objectKey);
  }
}

describe('Attachments S3 Presign, Confirm, Download & Delete integration (PostgreSQL)', () => {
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
  const storage = new StubAttachmentStorage();
  const app = createApp({
    getPrisma: () => prisma,
    mailer,
    storage,
  });

  async function registerAndLogin(email: string, displayName: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/register').send({
      email,
      password: 'Password123',
      displayName,
    });
    expect(res.status).toBe(201);
    return { agent, user: res.body.data.user as { id: string } };
  }

  async function cleanDb() {
    await prisma.attachment.deleteMany();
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
    storage.existingKeys.clear();
    storage.configured = true;
    await cleanDb();
  });

  afterAll(async () => {
    await cleanDb();
    await prisma.$disconnect();
  });

  it('completes presign -> confirm -> list -> download -> delete flow while enforcing RBAC & validation', async () => {
    const owner = await registerAndLogin('att-owner@workspace.dev', 'Owner');
    const viewer = await registerAndLogin('att-viewer@workspace.dev', 'Viewer');
    const outsider = await registerAndLogin('att-outsider@workspace.dev', 'Outsider');

    const wsA = await owner.agent.post('/api/v1/workspaces').send({ name: 'Media Lab' });
    const wsId = wsA.body.data.workspace.id as string;

    const wsB = await outsider.agent.post('/api/v1/workspaces').send({ name: 'Other Org' });
    const wsBId = wsB.body.data.workspace.id as string;
    const otherPage = await outsider.agent.post(`/api/v1/workspaces/${wsBId}/pages`).send({
      title: 'Foreign Page',
    });
    const otherPageId = otherPage.body.data.page.id as string;

    await owner.agent.post(`/api/v1/workspaces/${wsId}/invitations`).send({
      email: 'att-viewer@workspace.dev',
      role: 'VIEWER',
    });
    const viewerToken = new URL(capturedInvites[0]!.inviteUrl).pathname.split('/').pop()!;
    await viewer.agent.post(`/api/v1/invitations/${viewerToken}/accept`);

    const pageRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({
      title: 'Spec Assets',
    });
    const pageId = pageRes.body.data.page.id as string;

    // Cross-workspace page linkage rejected (404)
    const crossPageRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/attachments/presign`)
      .send({
        fileName: 'diagram.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
        pageId: otherPageId,
      });
    expect(crossPageRes.status).toBe(404);

    // VIEWER cannot presign upload (403)
    const viewerPresign = await viewer.agent
      .post(`/api/v1/workspaces/${wsId}/attachments/presign`)
      .send({
        fileName: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        pageId,
      });
    expect(viewerPresign.status).toBe(403);

    // EDITOR+ presigns upload cleanly
    const presignRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/attachments/presign`)
      .send({
        fileName: '../../diagram.png',
        mimeType: 'image/png',
        sizeBytes: 4096,
        pageId,
      });
    expect(presignRes.status).toBe(201);
    const attachmentId = presignRes.body.data.attachment.id as string;
    expect(presignRes.body.data.attachment.fileName).toBe('diagram.png');
    expect(presignRes.body.data.attachment.status).toBe('PENDING');

    // Confirm before S3 upload fails with 400
    const missingObjRes = await owner.agent.post(`/api/v1/attachments/${attachmentId}/confirm`);
    expect(missingObjRes.status).toBe(400);

    // Download before confirmation fails with 400
    const pendingDlRes = await owner.agent.get(`/api/v1/attachments/${attachmentId}/download`);
    expect(pendingDlRes.status).toBe(400);

    // Simulate direct PUT to S3/MinIO object key
    const dbRow = await prisma.attachment.findUniqueOrThrow({ where: { id: attachmentId } });
    storage.existingKeys.add(dbRow.objectKey);

    const confirmRes = await owner.agent.post(`/api/v1/attachments/${attachmentId}/confirm`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.attachment.status).toBe('READY');

    // VIEWER can list and download (JSON and 302 redirect)
    const listRes = await viewer.agent.get(
      `/api/v1/workspaces/${wsId}/attachments?pageId=${pageId}`,
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.attachments).toHaveLength(1);
    expect(listRes.body.data.attachments[0].sizeBytes).toBe(4096);

    const dlJson = await viewer.agent.get(`/api/v1/attachments/${attachmentId}/download`);
    expect(dlJson.status).toBe(200);
    expect(dlJson.body.data.downloadUrl).toContain(dbRow.objectKey);

    const dlRedirect = await viewer.agent.get(
      `/api/v1/attachments/${attachmentId}/download?redirect=true`,
    );
    expect(dlRedirect.status).toBe(302);
    expect(dlRedirect.headers.location).toContain(dbRow.objectKey);

    // Outsider blocked on download and delete (403)
    const outsiderDl = await outsider.agent.get(`/api/v1/attachments/${attachmentId}/download`);
    expect(outsiderDl.status).toBe(403);

    const viewerDel = await viewer.agent.delete(`/api/v1/attachments/${attachmentId}`);
    expect(viewerDel.status).toBe(403);

    // Owner deletes attachment -> removes S3 key and DB row
    const delRes = await owner.agent.delete(`/api/v1/attachments/${attachmentId}`);
    expect(delRes.status).toBe(200);
    expect(storage.existingKeys.has(dbRow.objectKey)).toBe(false);

    const afterList = await viewer.agent.get(`/api/v1/workspaces/${wsId}/attachments`);
    expect(afterList.body.data.attachments).toHaveLength(0);
  });

  it('returns 503 cleanly without creating orphan attachment rows when object storage is unconfigured', async () => {
    const owner = await registerAndLogin('att-nos3@workspace.dev', 'Owner');
    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'No S3' });
    const wsId = wsRes.body.data.workspace.id as string;

    storage.configured = false;

    const res = await owner.agent.post(`/api/v1/workspaces/${wsId}/attachments/presign`).send({
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    });
    expect(res.status).toBe(503);

    const count = await prisma.attachment.count({ where: { workspaceId: wsId } });
    expect(count).toBe(0);
  });
});
