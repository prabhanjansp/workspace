import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { PrismaClient } from '@prisma/client';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import * as Y from 'yjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { attachRealtimeGateway, type WorkSpaceRealtimeGateway } from '../../src/modules/realtime/realtime.gateway.js';
import {
  createRealtimeBridge,
  type PresenceUser,
  type SocketAckResponse,
  type YjsSyncStateBroadcast,
  type YjsUpdateBroadcast,
} from '../../src/modules/realtime/realtime.types.js';
import type { Mailer } from '../../src/shared/email/mailer.js';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

function extractSessionCookie(setCookieHeader: string | string[] | undefined): string {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  for (const raw of cookies) {
    const firstPart = raw.split(';')[0]?.trim();
    if (firstPart && firstPart.startsWith('ws_session=')) {
      return firstPart;
    }
  }
  throw new Error('Missing ws_session cookie in auth response');
}

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function connectAuthenticatedSocket(baseUrl: string, cookieHeader?: string, originHeader?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const client = createSocketClient(baseUrl, {
      transports: ['websocket'],
      autoConnect: false,
      reconnection: false,
      extraHeaders: {
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
        ...(originHeader ? { origin: originHeader } : {}),
      },
    });
    const timer = setTimeout(() => {
      client.close();
      reject(new Error('Timed out waiting for socket connection'));
    }, 4000);
    client.once('connect', () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once('connect_error', (err) => {
      clearTimeout(timer);
      client.close();
      reject(err);
    });
    client.connect();
  });
}

describe('Real-Time Socket.IO Gateway, RBAC, Yjs Relay & REST Broadcasts (PostgreSQL)', () => {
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
  const app = createApp({
    getPrisma: () => prisma,
    mailer,
    realtime: bridge.emitter,
  });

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
    const cookie = extractSessionCookie(res.headers['set-cookie']);
    return {
      agent,
      cookie,
      user: res.body.data.user as { id: string; email: string; displayName: string },
    };
  }

  async function acceptInviteToken(
    agent: ReturnType<typeof request.agent>,
    inviteUrl: string,
  ): Promise<void> {
    const token = new URL(inviteUrl).pathname.split('/').pop();
    expect(token).toBeTruthy();
    const res = await agent.post(`/api/v1/invitations/${token}/accept`).send({});
    expect(res.status).toBe(200);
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
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(async () => {
    while (openSockets.length > 0) {
      openSockets.pop()?.disconnect();
    }
    capturedInvites.length = 0;
    gateway.hub.destroyAll();
    await cleanDb();
  });

  afterAll(async () => {
    while (openSockets.length > 0) {
      openSockets.pop()?.disconnect();
    }
    await gateway.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await prisma.$disconnect();
  });

  it('rejects unauthenticated handshakes and mismatched cross-site origins', async () => {
    await expect(connectAuthenticatedSocket(baseUrl)).rejects.toThrow('UNAUTHORIZED');

    const { cookie } = await registerAndLogin('origin-check@workspace.dev', 'Origin User');
    await expect(
      connectAuthenticatedSocket(baseUrl, cookie, 'https://evil-attacker.example'),
    ).rejects.toThrow('FORBIDDEN_ORIGIN');
  });

  it('enforces RESTRICTED ACLs, blocks VIEWER writes, converges Yjs updates, and broadcasts presence', async () => {
    const owner = await registerAndLogin('owner-rt@workspace.dev', 'Owner');
    const editor = await registerAndLogin('editor-rt@workspace.dev', 'Editor');
    const viewer = await registerAndLogin('viewer-rt@workspace.dev', 'Viewer');

    const wsRes = await owner.agent.post('/api/v1/workspaces').send({ name: 'Realtime WS' });
    const wsId = wsRes.body.data.workspace.id as string;

    await owner.agent
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .send({ email: editor.user.email, role: 'EDITOR' });
    await acceptInviteToken(editor.agent, capturedInvites[0]!.inviteUrl);

    await owner.agent
      .post(`/api/v1/workspaces/${wsId}/invitations`)
      .send({ email: viewer.user.email, role: 'VIEWER' });
    await acceptInviteToken(viewer.agent, capturedInvites[1]!.inviteUrl);

    const pageRes = await owner.agent.post(`/api/v1/workspaces/${wsId}/pages`).send({
      title: 'Live Spec',
    });
    const pageId = pageRes.body.data.page.id as string;

    // Make page RESTRICTED -> uninvited Viewer cannot join Socket.IO room
    await owner.agent
      .patch(`/api/v1/pages/${pageId}/share`)
      .send({ visibility: 'RESTRICTED' });

    const ownerSocket = await connectAuthenticatedSocket(baseUrl, owner.cookie);
    const editorSocket = await connectAuthenticatedSocket(baseUrl, editor.cookie);
    const viewerSocket = await connectAuthenticatedSocket(baseUrl, viewer.cookie);
    openSockets.push(ownerSocket, editorSocket, viewerSocket);

    const viewerJoinDenied = await ownerSocket.emitWithAck('page:join', {
      pageId: 'not-a-uuid',
    });
    expect(viewerJoinDenied).toEqual({ ok: false, error: 'INVALID_PAGE_ID' });

    const viewerDenied = await viewerSocket.emitWithAck('page:join', { pageId });
    expect(viewerDenied).toEqual({ ok: false, error: 'FORBIDDEN' });

    // Share explicitly as VIEWER -> join succeeds with canEdit: false, but writes stay blocked
    await owner.agent
      .post(`/api/v1/pages/${pageId}/share/members`)
      .send({ userId: viewer.user.id, role: 'VIEWER' });

    const viewerSyncPromise = waitForEvent<YjsSyncStateBroadcast>(viewerSocket, 'yjs:sync-state');
    const viewerAck = (await viewerSocket.emitWithAck('page:join', { pageId })) as SocketAckResponse;
    expect(viewerAck).toEqual({ ok: true, canEdit: false });
    const viewerSync = await viewerSyncPromise;
    expect(viewerSync.shouldSeedFromDb).toBe(false);

    const viewerDoc = new Y.Doc();
    viewerDoc.getText('content').insert(0, 'Hacked by viewer');
    const writeBlocked = await viewerSocket.emitWithAck('yjs:update', {
      pageId,
      update: Y.encodeStateAsUpdate(viewerDoc),
    });
    expect(writeBlocked).toEqual({ ok: false, error: 'FORBIDDEN' });
    viewerDoc.destroy();

    // Share Editor on RESTRICTED page + Owner & Editor join -> concurrent CRDT sync
    await owner.agent
      .post(`/api/v1/pages/${pageId}/share/members`)
      .send({ userId: editor.user.id, role: 'EDITOR' });

    const ownerSyncPromise = waitForEvent<YjsSyncStateBroadcast>(ownerSocket, 'yjs:sync-state');
    const ownerAck = await ownerSocket.emitWithAck('page:join', { pageId });
    expect(ownerAck).toEqual({ ok: true, canEdit: true });
    const ownerSync = await ownerSyncPromise;
    expect(ownerSync.shouldSeedFromDb).toBe(true);

    const editorPresencePromise = waitForEvent<{ pageId: string; users: PresenceUser[] }>(
      ownerSocket,
      'presence:update',
    );
    const editorSyncPromise = waitForEvent<YjsSyncStateBroadcast>(editorSocket, 'yjs:sync-state');
    const editorAck = await editorSocket.emitWithAck('page:join', { pageId });
    expect(editorAck).toEqual({ ok: true, canEdit: true });

    const editorSync = await editorSyncPromise;
    expect(editorSync.shouldSeedFromDb).toBe(false);

    const presenceUpdate = await editorPresencePromise;
    expect(presenceUpdate.users.map((u) => u.displayName).sort()).toEqual([
      'Editor',
      'Owner',
      'Viewer',
    ]);

    // Owner emits Yjs update -> Editor receives binary CRDT update and converges
    const yOwner = new Y.Doc();
    const yEditor = new Y.Doc();
    yOwner.getText('content').insert(0, 'Realtime CRDT Draft');

    const incomingToEditorPromise = waitForEvent<YjsUpdateBroadcast>(editorSocket, 'yjs:update');
    const sendAck = await ownerSocket.emitWithAck('yjs:update', {
      pageId,
      update: Y.encodeStateAsUpdate(yOwner),
    });
    expect(sendAck).toEqual({ ok: true });

    const relayed = await incomingToEditorPromise;
    Y.applyUpdate(yEditor, new Uint8Array(relayed.update), 'remote');
    expect(yEditor.getText('content').toString()).toBe('Realtime CRDT Draft');

    yOwner.destroy();
    yEditor.destroy();

    // REST comments, mentions, version restore & access revocation push realtime events
    const commentBroadcastPromise = waitForEvent<{ pageId: string; commentId: string }>(
      editorSocket,
      'comment:created',
    );
    const mentionNotifPromise = waitForEvent<{ notificationCountDelta: number }>(
      editorSocket,
      'notification:new',
    );

    const commentRes = await owner.agent
      .post(`/api/v1/pages/${pageId}/comments`)
      .send({ body: 'Hey @Editor check paragraph 1' });
    expect(commentRes.status).toBe(201);

    const commentEvent = await commentBroadcastPromise;
    expect(commentEvent.commentId).toBe(commentRes.body.data.comment.id);
    expect(await mentionNotifPromise).toEqual({ notificationCountDelta: 1 });

    // Saving content broadcasts page:saved with new version; restoring snapshot resets Yjs room
    const pageSavedPromise = waitForEvent<{ pageId: string; version: number }>(
      editorSocket,
      'page:saved',
    );
    const saveRes = await owner.agent
      .patch(`/api/v1/pages/${pageId}/content`)
      .send({
        expectedVersion: 1,
        document: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Persisted v2' }] }],
        },
      });
    expect(saveRes.status).toBe(200);
    expect((await pageSavedPromise).version).toBe(2);

    const snapshotRes = await owner.agent.post(`/api/v1/pages/${pageId}/versions`).send({});
    expect(snapshotRes.status).toBe(201);
    const versionId = snapshotRes.body.data.version.id as string;

    const resetPromise = waitForEvent<{ pageId: string; version: number }>(
      editorSocket,
      'yjs:reset',
    );
    const restoreRes = await owner.agent
      .post(`/api/v1/pages/${pageId}/versions/${versionId}/restore`)
      .send({});
    expect(restoreRes.status).toBe(200);
    expect((await resetPromise).pageId).toBe(pageId);

    // Revoking Editor's RESTRICTED permission emits page:access-revoked & removes from room
    const revokedPromise = waitForEvent<{ pageId: string }>(editorSocket, 'page:access-revoked');
    await owner.agent.delete(`/api/v1/pages/${pageId}/share/members/${editor.user.id}`);
    expect(await revokedPromise).toEqual({ pageId });
  });
});
