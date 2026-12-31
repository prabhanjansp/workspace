import type { WorkspaceRole } from '@prisma/client';

export interface SocketUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface PresenceUser {
  socketId: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  color: string;
  canEdit: boolean;
  joinedAt: string;
}

export interface PageSavedBroadcast {
  pageId: string;
  version: number;
  savedByUserId: string;
  updatedAt: string;
}

export interface CommentEventBroadcast {
  pageId: string;
  commentId: string;
}

export interface ShareUpdatedBroadcast {
  pageId: string;
  visibility: string;
}

export interface PageMetadataUpdatedBroadcast {
  pageId: string;
  workspaceId: string;
  title: string;
}

export interface NotificationNewBroadcast {
  notificationCountDelta: number;
}

export interface YjsSyncStateBroadcast {
  pageId: string;
  state: Uint8Array;
  shouldSeedFromDb: boolean;
  serverSeeded: boolean;
  canEdit: boolean;
  presence: PresenceUser[];
}

export interface YjsUpdateBroadcast {
  pageId: string;
  update: Uint8Array;
  originSocketId: string;
}

export interface AwarenessUpdateBroadcast {
  pageId: string;
  update: Uint8Array;
  originSocketId: string;
}

export interface YjsResetBroadcast {
  pageId: string;
  version: number;
}

export interface SocketAckResponse {
  ok: boolean;
  canEdit?: boolean;
  error?: string;
}

export interface RealtimeEmitter {
  emitPageSaved(pageId: string, payload: PageSavedBroadcast): void;
  emitCommentEvent(
    pageId: string,
    event: 'comment:created' | 'comment:updated' | 'comment:deleted',
    payload: CommentEventBroadcast,
  ): void;
  emitShareUpdated(pageId: string, payload: ShareUpdatedBroadcast): void;
  emitPageMetadataUpdated(pageId: string, payload: PageMetadataUpdatedBroadcast): void;
  emitNotificationNew(userId: string, payload: NotificationNewBroadcast): void;
  resetPageRoom(pageId: string, newVersion: number): void;
  revalidatePageRoom(pageId: string): void;
}

export const NOOP_REALTIME_EMITTER: RealtimeEmitter = {
  emitPageSaved: () => {},
  emitCommentEvent: () => {},
  emitShareUpdated: () => {},
  emitPageMetadataUpdated: () => {},
  emitNotificationNew: () => {},
  resetPageRoom: () => {},
  revalidatePageRoom: () => {},
};

/**
 * Mutable delegating bridge so `createApp` can inject `RealtimeEmitter` before the HTTP
 * server binds to `Socket.IO` via `attachRealtimeGateway`.
 */
export function createRealtimeBridge(): {
  emitter: RealtimeEmitter;
  bind: (target: RealtimeEmitter) => void;
} {
  let delegate: RealtimeEmitter = NOOP_REALTIME_EMITTER;

  const emitter: RealtimeEmitter = {
    emitPageSaved: (pageId, payload) => delegate.emitPageSaved(pageId, payload),
    emitCommentEvent: (pageId, event, payload) => delegate.emitCommentEvent(pageId, event, payload),
    emitShareUpdated: (pageId, payload) => delegate.emitShareUpdated(pageId, payload),
    emitPageMetadataUpdated: (pageId, payload) =>
      delegate.emitPageMetadataUpdated(pageId, payload),
    emitNotificationNew: (userId, payload) => delegate.emitNotificationNew(userId, payload),
    resetPageRoom: (pageId, newVersion) => delegate.resetPageRoom(pageId, newVersion),
    revalidatePageRoom: (pageId) => delegate.revalidatePageRoom(pageId),
  };

  return {
    emitter,
    bind: (target) => {
      delegate = target;
    },
  };
}

export interface SocketDataState {
  user: SocketUser;
  pageRoles: Map<string, WorkspaceRole>;
}

const PRESENCE_HEX_PALETTE = [
  '#2563EB', // blue
  '#059669', // emerald
  '#D97706', // amber
  '#7C3AED', // violet
  '#DB2777', // pink
  '#0891B2', // cyan
  '#DC2626', // red
  '#4F46E5', // indigo
] as const;

/**
 * Maps a user UUID deterministically to a 6-digit hex color accepted by Tiptap `CollaborationCaret`.
 */
export function getPresenceColorForUserId(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return PRESENCE_HEX_PALETTE[hash % PRESENCE_HEX_PALETTE.length] ?? '#2563EB';
}

/**
 * Parses a raw `Cookie` request header into decoded key-value pairs.
 */
export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!name) {
      continue;
    }
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }
  return cookies;
}
