import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { PrismaClient } from '@prisma/client';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import * as Y from 'yjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { attachRealtimeGateway, type WorkSpaceRealtimeGateway } from '../../src/modules/realtime/realtime.gateway.js';
import { createRealtimeBridge } from '../../src/modules/realtime/realtime.types.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

function extractCookie(setCookie: string | string[] | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const entry of list) {
    const token = entry.split(';')[0]?.trim();
    if (token?.startsWith('ws_session=')) return token;
  }
  throw new Error('Missing ws_session cookie');
}

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('Phase 11 Transactional Invariants, RBAC Edge Cases & Realtime Promotion (PostgreSQL)', () => {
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

  const bridge = createRealtimeBridge();
  const app = createApp({ getPrisma: () => prisma, mailer, realtime: bridge.emitter });

  let httpServer: http.Server;
  let gateway: WorkSpaceRealtimeGateway;
  let baseUrl = '';
  const openSockets: Socket[] = [];

  async function registerAndLogin(email: string, displayName: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/v1/auth/register').send({
      email,
      password: 'Password123',
      displayName,
    });
    expect(res.status).toBe(201);
    return {
      agent,
      cookie: extractCookie(res.headers['set-cookie']),
      user: res.body.data.user as { id: string; email: string; displayName: string },
    };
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
    httpServer = http.createServer(app);
    gateway = attachRealtimeGateway(httpServer, {
      getPrisma: () => prisma,
      bindBridge: bridge.bind,
      corsOrigin: 'http://localhost:5173',
    });
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(async () => {
    while (openSockets.length > 0) openSockets.pop()?.disconnect();
    capturedInvites.length = 0;
    gateway.hub.destroyAll();
    await cleanDb();
  });

  afterAll(async () => {
    while (openSockets.length > 0) openSockets.pop()?.disconnect();
    await gateway.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await cleanDb();
    await prisma.$disconnect();
  });

  it('enforces sole-OWNER transfer guards, invite email mismatch, cycle prevention, block CRUD & archive rules', async () => {
    const owner = await registerAndLogin('own11@workspace.dev', 'Owner11');
    const editor = await registerAndLogin('ed11@workspace.dev', 'Editor11');
    const stranger = await registerAndLogin('stranger11@workspace.dev', 'Stranger11');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Invariants WS' });
    const wsId = wsRes.body.data.workspace.id as string;

    const membersRes = await owner.agent.get(`/api/v1/workspaces/${wsId}/members`);
    const ownerMemberId = membersRes.body.data.members[0].id as string;

    // Sole OWNER cannot remove self or demote self without another OWNER
    const selfRemove = await owner.agent.delete(`/api/v1/workspaces/${wsId}/members/${ownerMemberId}`);
    expect(selfRemove.status).toBe(400);

    const selfDemote = await owner.agent
      .patch(`/api/v1/workspaces/${wsId}/members/${ownerMemberId}`)
      .send({ role: 'ADMIN' });
    expect(selfDemote.status).toBe(400);

    // Invite Editor -> stranger with mismatched email cannot accept invite
    await owner.agent
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .send({ email: editor.user.email, role: 'EDITOR' });
    const token = new URL(capturedInvites[0]!.inviteUrl).pathname.split('/').pop()!;

    const wrongEmailAccept = await stranger.agent.post(`/api/v1/invitations/${token}/accept`);
    expect(wrongEmailAccept.status).toBe(403);

    const validAccept = await editor.agent.post(`/api/v1/invitations/${token}/accept`);
    expect(validAccept.status).toBe(200);

    // Owner transfers OWNER role to Editor -> original Owner can now demote to ADMIN cleanly
    const updatedMembers = await owner.agent.get(`/api/v1/workspaces/${wsId}/members`);
    const editorMemberId = updatedMembers.body.data.members.find(
      (m: { userId: string }) => m.userId === editor.user.id,
    ).id as string;

    expect(
      (
        await owner.agent
          .patch(`/api/v1/workspaces/${wsId}/members/${editorMemberId}`)
          .send({ role: 'OWNER' })
      ).status,
    ).toBe(200);
    expect(
      (
        await owner.agent
          .patch(`/api/v1/workspaces/${wsId}/members/${ownerMemberId}`)
          .send({ role: 'ADMIN' })
      ).status,
    ).toBe(200);

    // Page hierarchy cycle prevention + Block CRUD + Archive/Trash lifecycle
    const parentRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Parent Page' });
    const parentId = parentRes.body.data.page.id as string;

    const childRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Child Page', parentId });
    const childId = childRes.body.data.page.id as string;

    // Moving Parent inside Child creates cycle -> rejected
    const cycleRes = await owner.agent
      .patch(`/api/v1/pages/${parentId}`)
      .send({ parentId: childId });
    expect(cycleRes.status).toBe(400);

    // Individual block create/update/delete CRUD
    const b1 = await owner.agent.post(`/api/v1/pages/${parentId}/blocks`).send({
      node: { type: 'paragraph', content: [{ type: 'text', text: 'Block One' }] },
    });
    expect(b1.status).toBe(201);
    const block1Id = b1.body.data.block.id as string;

    const b2 = await owner.agent.post(`/api/v1/pages/${parentId}/blocks`).send({
      afterBlockId: block1Id,
      node: { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'After One' }] },
    });
    expect(b2.status).toBe(201);

    const b1Upd = await owner.agent.patch(`/api/v1/blocks/${block1Id}`).send({
      node: { type: 'paragraph', content: [{ type: 'text', text: 'Block One Edited' }] },
    });
    expect(b1Upd.status).toBe(200);

    expect((await owner.agent.delete(`/api/v1/blocks/${block1Id}`)).status).toBe(200);

    // Permanent delete before archive fails -> Archive recursively -> Restore Child alone promotes to Root!
    expect((await owner.agent.delete(`/api/v1/pages/${parentId}`)).status).toBe(400);
    expect((await owner.agent.post(`/api/v1/pages/${parentId}/archive`)).status).toBe(200);

    const restoreChild = await owner.agent.post(`/api/v1/pages/${childId}/restore`);
    expect(restoreChild.status).toBe(200);
    expect(restoreChild.body.data.page.parentId).toBeNull();

    // Permanently delete still-archived Parent
    expect((await owner.agent.delete(`/api/v1/pages/${parentId}`)).status).toBe(200);
  });

  it('promotes live socket VIEWER -> EDITOR on permission grant and fails over Yjs seeder when leader drops', async () => {
    const owner = await registerAndLogin('own-rt11@workspace.dev', 'OwnerRT11');
    const peer = await registerAndLogin('peer-rt11@workspace.dev', 'PeerRT11');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'RT Promotion' });
    const wsId = wsRes.body.data.workspace.id as string;

    await owner.agent
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .send({ email: peer.user.email, role: 'VIEWER' });
    const token = new URL(capturedInvites[0]!.inviteUrl).pathname.split('/').pop()!;
    await peer.agent.post(`/api/v1/invitations/${token}/accept`);

    const pageRes = await owner.agent
      .post(`/api/v1/workspaces/${wsId}/pages`)
      .send({ title: 'Restricted Live Doc' });
    const pageId = pageRes.body.data.page.id as string;

    await owner.agent.patch(`/api/v1/pages/${pageId}/share`).send({ visibility: 'RESTRICTED' });
    await owner.agent
      .post(`/api/v1/pages/${pageId}/share/members`)
      .send({ userId: peer.user.id, role: 'VIEWER' });

    const connectSock = (cookie: string) =>
      new Promise<Socket>((resolve, reject) => {
        const s = createSocketClient(baseUrl, {
          transports: ['websocket'],
          extraHeaders: { cookie },
        });
        s.once('connect', () => resolve(s));
        s.once('connect_error', reject);
      });

    const ownerSock = await connectSock(owner.cookie);
    const peerSock = await connectSock(peer.cookie);
    openSockets.push(ownerSock, peerSock);

    // Owner joins first (gets shouldSeedFromDb: true, does NOT send yjs:update yet), Peer joins as VIEWER
    await ownerSock.emitWithAck('page:join', { pageId });
    await peerSock.emitWithAck('page:join', { pageId });

    // Promoting Peer from VIEWER -> EDITOR triggers page:role-updated { canEdit: true }
    const rolePromotedPromise = waitForEvent<{ pageId: string; canEdit: boolean }>(
      peerSock,
      'page:role-updated',
    );
    await owner.agent
      .post(`/api/v1/pages/${pageId}/share/members`)
      .send({ userId: peer.user.id, role: 'EDITOR' });

    expect(await rolePromotedPromise).toEqual({ pageId, canEdit: true });

    // Owner disconnects before seeding -> Peer automatically receives yjs:seed-request & can now write!
    const seedHandoffPromise = waitForEvent<{ pageId: string }>(peerSock, 'yjs:seed-request');
    ownerSock.disconnect();
    expect(await seedHandoffPromise).toEqual({ pageId });

    const yDoc = new Y.Doc();
    yDoc.getText('body').insert(0, 'Promoted editor seeded safely');
    const ack = await peerSock.emitWithAck('yjs:update', {
      pageId,
      update: Y.encodeStateAsUpdate(yDoc),
    });
    expect(ack).toEqual({ ok: true });
    yDoc.destroy();
  });
});
