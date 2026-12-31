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
  state: ArrayBuffer | Uint8Array | number[];
  shouldSeedFromDb: boolean;
  serverSeeded: boolean;
  canEdit: boolean;
  presence: PresenceUser[];
}

export interface YjsUpdateBroadcast {
  pageId: string;
  update: ArrayBuffer | Uint8Array | number[];
  originSocketId: string;
}

export interface AwarenessUpdateBroadcast {
  pageId: string;
  update: ArrayBuffer | Uint8Array | number[];
  originSocketId: string;
}

export interface YjsResetBroadcast {
  pageId: string;
  version: number;
}

export interface SocketClientLike {
  readonly id?: string;
  readonly connected: boolean;
  on(event: string, listener: (...args: never[]) => void): this;
  off(event: string, listener?: (...args: never[]) => void): this;
  emit(event: string, ...args: unknown[]): this;
  disconnect(): this;
}

const PRESENCE_HEX_PALETTE = [
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#DC2626',
  '#4F46E5',
] as const;

export function getPresenceColorForUserId(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return PRESENCE_HEX_PALETTE[hash % PRESENCE_HEX_PALETTE.length] ?? '#2563EB';
}

export function normalizeBinaryPayload(raw: ArrayBuffer | Uint8Array | number[]): Uint8Array {
  if (raw instanceof Uint8Array) {
    return raw;
  }
  if (raw instanceof ArrayBuffer) {
    return new Uint8Array(raw);
  }
  return Uint8Array.from(raw);
}
