import type { Server as HttpServer } from 'node:http';
import type { PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { assertPageRole } from '../../middleware/rbac.js';
import { hashToken } from '../../shared/security/crypto.js';
import { hasMinimumRole } from '../../shared/security/permissions.js';
import {
  parseCookieHeader,
  type CommentEventBroadcast,
  type NotificationNewBroadcast,
  type PageMetadataUpdatedBroadcast,
  type PageSavedBroadcast,
  type RealtimeEmitter,
  type ShareUpdatedBroadcast,
  type SocketAckResponse,
  type SocketDataState,
} from './realtime.types.js';
import { YjsHub } from './yjs.hub.js';

const MAX_BINARY_FRAME_BYTES = 2 * 1024 * 1024; // 2 MiB ceiling per Yjs frame
const uuidSchema = z.string().uuid();

const pageRoomPayloadSchema = z.object({
  pageId: uuidSchema,
});

const binaryFramePayloadSchema = z.object({
  pageId: uuidSchema,
  update: z.unknown(),
});

function toUint8Array(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) {
    return raw;
  }
  if (raw instanceof ArrayBuffer) {
    return new Uint8Array(raw);
  }
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw) && raw.every((n) => typeof n === 'number' && n >= 0 && n <= 255)) {
    return Uint8Array.from(raw);
  }
  return null;
}

export interface AttachRealtimeOptions {
  getPrisma: () => PrismaClient | null;
  logger?: Logger;
  bindBridge?: (emitter: RealtimeEmitter) => void;
  corsOrigin?: string;
}

export interface WorkSpaceRealtimeGateway {
  io: Server;
  hub: YjsHub;
  emitter: RealtimeEmitter;
  close: () => Promise<void>;
}

/**
 * Attaches the authenticated Socket.IO WebSocket gateway to the HTTP server.
 * Enforces session-cookie auth on handshake, CSWSH Origin matching, and PostgreSQL RBAC per page room.
 */
export function attachRealtimeGateway(
  httpServer: HttpServer,
  options: AttachRealtimeOptions,
): WorkSpaceRealtimeGateway {
  const allowedOrigin = options.corsOrigin ?? env.CORS_ORIGIN;
  const hub = new YjsHub();

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
    },
    maxHttpBufferSize: MAX_BINARY_FRAME_BYTES,
  });

  // Handshake Authentication + Cross-Site WebSocket Hijacking (CSWSH) protection
  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      if (origin && origin !== allowedOrigin) {
        next(new Error('FORBIDDEN_ORIGIN'));
        return;
      }

      const prisma = options.getPrisma();
      if (!prisma) {
        next(new Error('SERVICE_UNAVAILABLE'));
        return;
      }

      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const rawToken = cookies[env.SESSION_COOKIE_NAME];
      if (!rawToken) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      const session = await prisma.session.findUnique({
        where: { tokenHash: hashToken(rawToken) },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      const data = socket.data as SocketDataState;
      data.user = {
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        avatarUrl: session.user.avatarUrl,
      };
      data.pageRoles = new Map();

      next();
    } catch (err) {
      options.logger?.error({ err }, 'Socket handshake authentication error');
      next(new Error('UNAUTHORIZED'));
    }
  });

  function pageRoomName(pageId: string): string {
    return `page:${pageId}`;
  }

  function userRoomName(userId: string): string {
    return `user:${userId}`;
  }

  function emitSeedRequestToSocket(pageId: string, targetSocketId: string | null): void {
    if (!targetSocketId) return;
    io.to(targetSocketId).emit('yjs:seed-request', { pageId });
  }

  async function resolvePageMembershipForSocket(
    pageId: string,
    userId: string,
  ): Promise<{ canEdit: boolean; role: Awaited<ReturnType<typeof assertPageRole>> } | null> {
    const prisma = options.getPrisma();
    if (!prisma) return null;

    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        workspaceId: true,
        visibility: true,
        createdById: true,
        isArchived: true,
      },
    });
    if (!page || page.isArchived) {
      return null;
    }

    const role = await assertPageRole(
      prisma,
      page,
      userId,
      'VIEWER',
      'You do not have permission to view this page',
    );

    return {
      role,
      canEdit: hasMinimumRole(role, 'EDITOR'),
    };
  }

  async function handleSocketLeavePage(socket: Socket, pageId: string): Promise<void> {
    const data = socket.data as SocketDataState;
    data.pageRoles.delete(pageId);
    await socket.leave(pageRoomName(pageId));
    const { remainingPresence, nextSeederSocketId } = hub.leaveRoom(pageId, socket.id);
    if (remainingPresence.length > 0) {
      io.to(pageRoomName(pageId)).emit('presence:update', {
        pageId,
        users: remainingPresence,
      });
      emitSeedRequestToSocket(pageId, nextSeederSocketId);
    }
  }

  io.on('connection', (socket) => {
    const data = socket.data as SocketDataState;
    void socket.join(userRoomName(data.user.id));

    socket.on('page:join', async (rawPayload: unknown, ack?: (res: SocketAckResponse) => void) => {
      const parsed = pageRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_PAGE_ID' });
        return;
      }

      const { pageId } = parsed.data;
      try {
        const access = await resolvePageMembershipForSocket(pageId, data.user.id);
        if (!access) {
          ack?.({ ok: false, error: 'NOT_FOUND' });
          return;
        }

        data.pageRoles.set(pageId, access.role);
        await socket.join(pageRoomName(pageId));

        const joined = hub.joinRoom(pageId, socket.id, data.user, access.canEdit);

        socket.emit('yjs:sync-state', {
          pageId,
          state: Buffer.from(joined.state),
          shouldSeedFromDb: joined.shouldSeedFromDb,
          serverSeeded: joined.serverSeeded,
          canEdit: access.canEdit,
          presence: joined.presence,
        });

        io.to(pageRoomName(pageId)).emit('presence:update', {
          pageId,
          users: joined.presence,
        });

        ack?.({ ok: true, canEdit: access.canEdit });
      } catch (err) {
        options.logger?.debug({ err, pageId, userId: data.user.id }, 'Socket page:join rejected');
        ack?.({ ok: false, error: 'FORBIDDEN' });
      }
    });

    socket.on('page:leave', async (rawPayload: unknown, ack?: (res: SocketAckResponse) => void) => {
      const parsed = pageRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_PAGE_ID' });
        return;
      }
      await handleSocketLeavePage(socket, parsed.data.pageId);
      ack?.({ ok: true });
    });

    socket.on('yjs:update', (rawPayload: unknown, ack?: (res: SocketAckResponse) => void) => {
      const parsed = binaryFramePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
        return;
      }

      const { pageId, update } = parsed.data;
      const role = data.pageRoles.get(pageId);
      if (!role || !hasMinimumRole(role, 'EDITOR')) {
        ack?.({ ok: false, error: 'FORBIDDEN' });
        return;
      }

      const bytes = toUint8Array(update);
      if (!bytes || bytes.byteLength > MAX_BINARY_FRAME_BYTES) {
        ack?.({ ok: false, error: 'INVALID_FRAME' });
        return;
      }

      try {
        hub.applyUpdate(pageId, socket.id, bytes);
        socket.to(pageRoomName(pageId)).emit('yjs:update', {
          pageId,
          update: Buffer.from(bytes),
          originSocketId: socket.id,
        });
        ack?.({ ok: true });
      } catch (err) {
        options.logger?.warn({ err, pageId }, 'Rejected malformed Yjs binary update');
        ack?.({ ok: false, error: 'MALFORMED_YJS_UPDATE' });
      }
    });

    socket.on('awareness:update', (rawPayload: unknown) => {
      const parsed = binaryFramePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const { pageId, update } = parsed.data;
      if (!data.pageRoles.has(pageId)) {
        return;
      }

      const bytes = toUint8Array(update);
      if (!bytes || bytes.byteLength > 64 * 1024) {
        return;
      }

      socket.to(pageRoomName(pageId)).emit('awareness:update', {
        pageId,
        update: Buffer.from(bytes),
        originSocketId: socket.id,
      });
    });

    socket.on('disconnect', () => {
      const leftRooms = hub.leaveAllRooms(socket.id);
      for (const room of leftRooms) {
        if (room.remainingPresence.length > 0) {
          io.to(pageRoomName(room.pageId)).emit('presence:update', {
            pageId: room.pageId,
            users: room.remainingPresence,
          });
          emitSeedRequestToSocket(room.pageId, room.nextSeederSocketId);
        }
      }
    });
  });

  const emitter: RealtimeEmitter = {
    emitPageSaved(pageId: string, payload: PageSavedBroadcast): void {
      io.to(pageRoomName(pageId)).emit('page:saved', payload);
    },
    emitCommentEvent(
      pageId: string,
      event: 'comment:created' | 'comment:updated' | 'comment:deleted',
      payload: CommentEventBroadcast,
    ): void {
      io.to(pageRoomName(pageId)).emit(event, payload);
    },
    emitShareUpdated(pageId: string, payload: ShareUpdatedBroadcast): void {
      io.to(pageRoomName(pageId)).emit('share:updated', payload);
    },
    emitPageMetadataUpdated(pageId: string, payload: PageMetadataUpdatedBroadcast): void {
      io.to(pageRoomName(pageId)).emit('page:meta-updated', payload);
    },
    emitNotificationNew(userId: string, payload: NotificationNewBroadcast): void {
      io.to(userRoomName(userId)).emit('notification:new', payload);
    },
    resetPageRoom(pageId: string, newVersion: number): void {
      const { nextSeederSocketId } = hub.resetRoom(pageId);
      io.to(pageRoomName(pageId)).emit('yjs:reset', { pageId, version: newVersion });
      emitSeedRequestToSocket(pageId, nextSeederSocketId);
    },
    revalidatePageRoom(pageId: string): void {
      void (async () => {
        const sockets = await io.in(pageRoomName(pageId)).fetchSockets();
        for (const remoteSocket of sockets) {
          const data = remoteSocket.data as SocketDataState;
          try {
            const access = await resolvePageMembershipForSocket(pageId, data.user.id);
            if (!access) {
              throw new Error('ACCESS_REVOKED');
            }
            data.pageRoles.set(pageId, access.role);
            const { presence, nextSeederSocketId } = hub.updateSocketPermission(
              pageId,
              remoteSocket.id,
              access.canEdit,
            );
            remoteSocket.emit('page:role-updated', { pageId, canEdit: access.canEdit });
            if (presence.length > 0) {
              io.to(pageRoomName(pageId)).emit('presence:update', { pageId, users: presence });
            }
            emitSeedRequestToSocket(pageId, nextSeederSocketId);
          } catch {
            data.pageRoles.delete(pageId);
            await remoteSocket.leave(pageRoomName(pageId));
            const { remainingPresence, nextSeederSocketId } = hub.leaveRoom(pageId, remoteSocket.id);
            remoteSocket.emit('page:access-revoked', { pageId });
            if (remainingPresence.length > 0) {
              io.to(pageRoomName(pageId)).emit('presence:update', {
                pageId,
                users: remainingPresence,
              });
              emitSeedRequestToSocket(pageId, nextSeederSocketId);
            }
          }
        }
      })();
    },
  };

  options.bindBridge?.(emitter);

  return {
    io,
    hub,
    emitter,
    close: async () => {
      hub.destroyAll();
      await new Promise<void>((resolve) => {
        void io.close(() => resolve());
      });
    },
  };
}
