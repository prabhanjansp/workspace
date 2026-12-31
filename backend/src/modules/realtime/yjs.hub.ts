import * as Y from 'yjs';
import {
  getPresenceColorForUserId,
  type PresenceUser,
  type SocketUser,
} from './realtime.types.js';

interface YjsRoomState {
  doc: Y.Doc;
  seeded: boolean;
  seedingSocketId: string | null;
  presence: Map<string, PresenceUser>;
}

export interface JoinRoomResult {
  state: Uint8Array;
  shouldSeedFromDb: boolean;
  serverSeeded: boolean;
  presence: PresenceUser[];
}

export interface LeaveRoomResult {
  remainingPresence: PresenceUser[];
  nextSeederSocketId: string | null;
}

/**
 * Coordinates in-memory CRDT (`Y.Doc`) room state, leader-guarded initial seeding,
 * and active user presence per page without leaking memory when rooms empty out.
 */
export class YjsHub {
  private readonly rooms = new Map<string, YjsRoomState>();
  private readonly socketRooms = new Map<string, Set<string>>();

  private getOrCreateRoom(pageId: string): YjsRoomState {
    const existing = this.rooms.get(pageId);
    if (existing) {
      return existing;
    }
    const created: YjsRoomState = {
      doc: new Y.Doc(),
      seeded: false,
      seedingSocketId: null,
      presence: new Map(),
    };
    this.rooms.set(pageId, created);
    return created;
  }

  private findFirstEditorSocketId(room: YjsRoomState): string | null {
    for (const member of room.presence.values()) {
      if (member.canEdit) {
        return member.socketId;
      }
    }
    return null;
  }

  joinRoom(
    pageId: string,
    socketId: string,
    user: SocketUser,
    canEdit: boolean,
  ): JoinRoomResult {
    const room = this.getOrCreateRoom(pageId);

    const existingPresence = room.presence.get(socketId);
    room.presence.set(socketId, {
      socketId,
      userId: user.id,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      color: getPresenceColorForUserId(user.id),
      canEdit,
      joinedAt: existingPresence?.joinedAt ?? new Date().toISOString(),
    });

    let joinedSet = this.socketRooms.get(socketId);
    if (!joinedSet) {
      joinedSet = new Set();
      this.socketRooms.set(socketId, joinedSet);
    }
    joinedSet.add(pageId);

    let shouldSeedFromDb = false;
    if (!room.seeded && room.seedingSocketId === null && canEdit) {
      room.seedingSocketId = socketId;
      shouldSeedFromDb = true;
    } else if (room.seedingSocketId === socketId && !room.seeded && canEdit) {
      shouldSeedFromDb = true;
    }

    return {
      state: Y.encodeStateAsUpdate(room.doc),
      shouldSeedFromDb,
      serverSeeded: room.seeded,
      presence: Array.from(room.presence.values()),
    };
  }

  applyUpdate(pageId: string, socketId: string, update: Uint8Array): void {
    if (update.byteLength === 0) {
      return;
    }
    const room = this.getOrCreateRoom(pageId);
    Y.applyUpdate(room.doc, update, socketId);
    room.seeded = true;
    room.seedingSocketId = null;
  }

  leaveRoom(pageId: string, socketId: string): LeaveRoomResult {
    const room = this.rooms.get(pageId);
    const joinedSet = this.socketRooms.get(socketId);
    if (joinedSet) {
      joinedSet.delete(pageId);
      if (joinedSet.size === 0) {
        this.socketRooms.delete(socketId);
      }
    }

    if (!room) {
      return { remainingPresence: [], nextSeederSocketId: null };
    }

    room.presence.delete(socketId);

    if (room.presence.size === 0) {
      room.doc.destroy();
      this.rooms.delete(pageId);
      return { remainingPresence: [], nextSeederSocketId: null };
    }

    let nextSeederSocketId: string | null = null;
    if (room.seedingSocketId === socketId) {
      room.seedingSocketId = null;
      if (!room.seeded) {
        nextSeederSocketId = this.findFirstEditorSocketId(room);
        room.seedingSocketId = nextSeederSocketId;
      }
    }

    return {
      remainingPresence: Array.from(room.presence.values()),
      nextSeederSocketId,
    };
  }

  leaveAllRooms(
    socketId: string,
  ): Array<{ pageId: string } & LeaveRoomResult> {
    const pageIds = Array.from(this.socketRooms.get(socketId) ?? []);
    return pageIds.map((pageId) => ({
      pageId,
      ...this.leaveRoom(pageId, socketId),
    }));
  }

  updateSocketPermission(
    pageId: string,
    socketId: string,
    canEdit: boolean,
  ): { presence: PresenceUser[]; nextSeederSocketId: string | null } {
    const room = this.rooms.get(pageId);
    if (!room) {
      return { presence: [], nextSeederSocketId: null };
    }
    const existing = room.presence.get(socketId);
    if (existing) {
      existing.canEdit = canEdit;
    }

    let nextSeederSocketId: string | null = null;
    if (!room.seeded) {
      if (!canEdit && room.seedingSocketId === socketId) {
        room.seedingSocketId = null;
      }
      if (room.seedingSocketId === null) {
        nextSeederSocketId = this.findFirstEditorSocketId(room);
        room.seedingSocketId = nextSeederSocketId;
      }
    }

    return {
      presence: Array.from(room.presence.values()),
      nextSeederSocketId,
    };
  }

  /**
   * Resets a room's Yjs document state cleanly (e.g. after restoring a page version).
   */
  resetRoom(pageId: string): { nextSeederSocketId: string | null } {
    const room = this.rooms.get(pageId);
    if (!room) {
      return { nextSeederSocketId: null };
    }
    room.doc.destroy();
    room.doc = new Y.Doc();
    room.seeded = false;
    room.seedingSocketId = this.findFirstEditorSocketId(room);
    return { nextSeederSocketId: room.seedingSocketId };
  }

  getRoomState(pageId: string): Uint8Array | null {
    const room = this.rooms.get(pageId);
    return room ? Y.encodeStateAsUpdate(room.doc) : null;
  }

  getPresence(pageId: string): PresenceUser[] {
    const room = this.rooms.get(pageId);
    return room ? Array.from(room.presence.values()) : [];
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  destroyAll(): void {
    for (const room of this.rooms.values()) {
      room.doc.destroy();
    }
    this.rooms.clear();
    this.socketRooms.clear();
  }
}
