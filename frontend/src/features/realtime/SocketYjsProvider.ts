import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';
import * as Y from 'yjs';
import type { TiptapDocumentJson } from '../pages/pages.api';
import {
  normalizeBinaryPayload,
  type AwarenessUpdateBroadcast,
  type PageSavedBroadcast,
  type PresenceUser,
  type SocketClientLike,
  type YjsResetBroadcast,
  type YjsSyncStateBroadcast,
  type YjsUpdateBroadcast,
} from './realtime.types';

export interface SocketYjsProviderOptions {
  socket: SocketClientLike;
  pageId: string;
  doc: Y.Doc;
  getInitialDocument: () => TiptapDocumentJson;
  onSeedFromDocument: (doc: Y.Doc, initialDoc: TiptapDocumentJson) => void;
  onPresenceChange?: (users: PresenceUser[]) => void;
  onRemoteSaved?: (payload: PageSavedBroadcast) => void;
  onRoleUpdated?: (canEdit: boolean) => void;
  onRoomReset?: (payload: YjsResetBroadcast) => void;
  onAccessRevoked?: () => void;
}

/**
 * Custom Yjs CRDT + Awareness provider over Socket.IO.
 * Exposes `.awareness` and `.doc` for `@tiptap/extension-collaboration` and
 * `@tiptap/extension-collaboration-caret`, with React StrictMode safe connect/disconnect.
 */
export class SocketYjsProvider {
  readonly socket: SocketClientLike;
  readonly pageId: string;
  readonly doc: Y.Doc;
  readonly awareness: Awareness;

  private readonly options: SocketYjsProviderOptions;
  private joined = false;
  private canEdit = true;
  private editorReady = false;
  private pendingSeed = false;
  private initialSeedDone = false;
  private attached = false;

  constructor(options: SocketYjsProviderOptions) {
    this.options = options;
    this.socket = options.socket;
    this.pageId = options.pageId;
    this.doc = options.doc;
    this.awareness = new Awareness(options.doc);
  }

  private tryFlushSeed(): void {
    if (!this.editorReady || !this.pendingSeed || this.initialSeedDone || !this.canEdit) {
      return;
    }
    this.pendingSeed = false;
    this.initialSeedDone = true;

    const fragment = this.doc.getXmlFragment('default');
    if (fragment.length === 0) {
      this.options.onSeedFromDocument(this.doc, this.options.getInitialDocument());
    }
  }

  notifyEditorReady(): void {
    this.editorReady = true;
    this.tryFlushSeed();
  }

  private readonly handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === 'remote' || !this.joined || !this.canEdit) {
      return;
    }
    this.socket.emit('yjs:update', {
      pageId: this.pageId,
      update,
    });
  };

  private readonly handleAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === 'remote' || !this.joined) {
      return;
    }
    const changedClients = [...changes.added, ...changes.updated, ...changes.removed];
    if (changedClients.length === 0) {
      return;
    }
    const encoded = encodeAwarenessUpdate(this.awareness, changedClients);
    this.socket.emit('awareness:update', {
      pageId: this.pageId,
      update: encoded,
    });
  };

  private readonly handleSyncState = (payload: YjsSyncStateBroadcast): void => {
    if (payload.pageId !== this.pageId) return;

    this.canEdit = payload.canEdit;
    this.options.onRoleUpdated?.(payload.canEdit);

    const bytes = normalizeBinaryPayload(payload.state);
    const serverStateVector =
      bytes.byteLength > 2 ? Y.encodeStateVectorFromUpdate(bytes) : undefined;
    if (bytes.byteLength > 0) {
      Y.applyUpdate(this.doc, bytes, 'remote');
    }

    if (payload.serverSeeded) {
      this.initialSeedDone = true;
      this.pendingSeed = false;
    } else if (payload.shouldSeedFromDb && !this.initialSeedDone) {
      this.pendingSeed = true;
      this.tryFlushSeed();
    }

    this.joined = true;

    if (this.canEdit) {
      const unsentDiff = serverStateVector
        ? Y.encodeStateAsUpdate(this.doc, serverStateVector)
        : Y.encodeStateAsUpdate(this.doc);
      if (unsentDiff.byteLength > 2) {
        this.socket.emit('yjs:update', {
          pageId: this.pageId,
          update: unsentDiff,
        });
      }
    }

    this.options.onPresenceChange?.(payload.presence);

    // Announce current awareness state (cursor/user) immediately after join
    const localState = this.awareness.getLocalState();
    if (localState !== null) {
      const encoded = encodeAwarenessUpdate(this.awareness, [this.doc.clientID]);
      this.socket.emit('awareness:update', {
        pageId: this.pageId,
        update: encoded,
      });
    }
  };

  private readonly handleRemoteYjsUpdate = (payload: YjsUpdateBroadcast): void => {
    if (payload.pageId !== this.pageId) return;
    if (payload.originSocketId && payload.originSocketId === this.socket.id) return;

    const bytes = normalizeBinaryPayload(payload.update);
    if (bytes.byteLength > 0) {
      Y.applyUpdate(this.doc, bytes, 'remote');
    }
  };

  private readonly handleSeedRequest = (payload: { pageId: string }): void => {
    if (payload.pageId !== this.pageId) return;
    if (!this.initialSeedDone) {
      this.pendingSeed = true;
      this.tryFlushSeed();
    }
  };

  private readonly handleRemoteAwarenessUpdate = (payload: AwarenessUpdateBroadcast): void => {
    if (payload.pageId !== this.pageId) return;
    if (payload.originSocketId && payload.originSocketId === this.socket.id) return;

    const bytes = normalizeBinaryPayload(payload.update);
    if (bytes.byteLength > 0) {
      applyAwarenessUpdate(this.awareness, bytes, 'remote');
    }
  };

  private readonly handlePresenceUpdate = (payload: {
    pageId: string;
    users: PresenceUser[];
  }): void => {
    if (payload.pageId !== this.pageId) return;
    this.options.onPresenceChange?.(payload.users);
  };

  private readonly handlePageSaved = (payload: PageSavedBroadcast): void => {
    if (payload.pageId !== this.pageId) return;
    this.options.onRemoteSaved?.(payload);
  };

  private readonly handleRoleUpdated = (payload: { pageId: string; canEdit: boolean }): void => {
    if (payload.pageId !== this.pageId) return;
    this.canEdit = payload.canEdit;
    this.options.onRoleUpdated?.(payload.canEdit);
  };

  private readonly handleRoomReset = (payload: YjsResetBroadcast): void => {
    if (payload.pageId !== this.pageId) return;
    this.initialSeedDone = false;
    this.pendingSeed = false;
    this.options.onRoomReset?.(payload);
  };

  private readonly handleAccessRevoked = (payload: { pageId: string }): void => {
    if (payload.pageId !== this.pageId) return;
    this.joined = false;
    this.options.onAccessRevoked?.();
  };

  private readonly handleSocketConnect = (): void => {
    this.socket.emit('page:join', { pageId: this.pageId });
  };

  connect(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;

    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);

    this.socket.on('connect', this.handleSocketConnect as (...args: never[]) => void);
    this.socket.on('yjs:sync-state', this.handleSyncState as (...args: never[]) => void);
    this.socket.on('yjs:update', this.handleRemoteYjsUpdate as (...args: never[]) => void);
    this.socket.on('yjs:seed-request', this.handleSeedRequest as (...args: never[]) => void);
    this.socket.on(
      'awareness:update',
      this.handleRemoteAwarenessUpdate as (...args: never[]) => void,
    );
    this.socket.on('presence:update', this.handlePresenceUpdate as (...args: never[]) => void);
    this.socket.on('page:saved', this.handlePageSaved as (...args: never[]) => void);
    this.socket.on('page:role-updated', this.handleRoleUpdated as (...args: never[]) => void);
    this.socket.on('yjs:reset', this.handleRoomReset as (...args: never[]) => void);
    this.socket.on('page:access-revoked', this.handleAccessRevoked as (...args: never[]) => void);

    if (this.socket.connected) {
      this.socket.emit('page:join', { pageId: this.pageId });
    }
  }

  disconnect(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;

    if (this.joined && this.socket.connected) {
      removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
      this.socket.emit('page:leave', { pageId: this.pageId });
    }
    this.joined = false;

    this.doc.off('update', this.handleDocUpdate);
    this.awareness.off('update', this.handleAwarenessUpdate);

    this.socket.off('connect', this.handleSocketConnect as (...args: never[]) => void);
    this.socket.off('yjs:sync-state', this.handleSyncState as (...args: never[]) => void);
    this.socket.off('yjs:update', this.handleRemoteYjsUpdate as (...args: never[]) => void);
    this.socket.off('yjs:seed-request', this.handleSeedRequest as (...args: never[]) => void);
    this.socket.off(
      'awareness:update',
      this.handleRemoteAwarenessUpdate as (...args: never[]) => void,
    );
    this.socket.off('presence:update', this.handlePresenceUpdate as (...args: never[]) => void);
    this.socket.off('page:saved', this.handlePageSaved as (...args: never[]) => void);
    this.socket.off('page:role-updated', this.handleRoleUpdated as (...args: never[]) => void);
    this.socket.off('yjs:reset', this.handleRoomReset as (...args: never[]) => void);
    this.socket.off('page:access-revoked', this.handleAccessRevoked as (...args: never[]) => void);
  }
}
