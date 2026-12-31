import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { WorkSpaceEditor } from '../features/editor/WorkSpaceEditor';
import type { TiptapDocumentJson } from '../features/pages/pages.api';
import { PresenceAvatars } from '../features/realtime/PresenceAvatars';
import type {
  PresenceUser,
  SocketClientLike,
  YjsUpdateBroadcast,
} from '../features/realtime/realtime.types';
import { SocketProvider, useSocket } from '../features/realtime/SocketContext';
import { SocketYjsProvider } from '../features/realtime/SocketYjsProvider';
import { NOTIFICATIONS_QUERY_KEY } from '../features/collaboration/useCollaboration';

class InMemorySocketClient implements SocketClientLike {
  readonly id: string;
  connected = true;
  private readonly listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  readonly emitted: Array<{ event: string; payload: unknown }> = [];
  peer?: InMemorySocketClient;
  serverRoomHandler?: (sender: InMemorySocketClient, event: string, payload: unknown) => void;

  constructor(id: string) {
    this.id = id;
  }

  on(event: string, listener: (...args: never[]) => void): this {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as (...args: unknown[]) => void);
    return this;
  }

  off(event: string, listener?: (...args: never[]) => void): this {
    if (!listener) {
      this.listeners.delete(event);
      return this;
    }
    this.listeners.get(event)?.delete(listener as (...args: unknown[]) => void);
    return this;
  }

  emit(event: string, ...args: unknown[]): this {
    const payload = args[0];
    this.emitted.push({ event, payload });
    this.serverRoomHandler?.(this, event, payload);
    return this;
  }

  triggerLocal(event: string, payload: unknown): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const fn of handlers) {
      fn(payload);
    }
  }

  disconnect(): this {
    this.connected = false;
    this.triggerLocal('disconnect', undefined);
    return this;
  }
}

describe('Phase 9 Real-Time Collaboration Flows', () => {
  it('renders PresenceAvatars deduplicated with roles and overflow badge cleanly', () => {
    const users: PresenceUser[] = [
      {
        socketId: 's1',
        userId: 'u1',
        displayName: 'Alice Owner',
        avatarUrl: null,
        color: '#2563EB',
        canEdit: true,
        joinedAt: '2026-01-01T00:00:00Z',
      },
      {
        // Second browser tab of same user should deduplicate to single avatar
        socketId: 's1-tab2',
        userId: 'u1',
        displayName: 'Alice Owner',
        avatarUrl: null,
        color: '#2563EB',
        canEdit: true,
        joinedAt: '2026-01-01T00:00:01Z',
      },
      {
        socketId: 's2',
        userId: 'u2',
        displayName: 'Bob Viewer',
        avatarUrl: null,
        color: '#059669',
        canEdit: false,
        joinedAt: '2026-01-01T00:00:02Z',
      },
      {
        socketId: 's3',
        userId: 'u3',
        displayName: 'Carol',
        avatarUrl: null,
        color: '#D97706',
        canEdit: true,
        joinedAt: '2026-01-01T00:00:03Z',
      },
      {
        socketId: 's4',
        userId: 'u4',
        displayName: 'Dave',
        avatarUrl: null,
        color: '#7C3AED',
        canEdit: true,
        joinedAt: '2026-01-01T00:00:04Z',
      },
      {
        socketId: 's5',
        userId: 'u5',
        displayName: 'Eve',
        avatarUrl: null,
        color: '#DB2777',
        canEdit: true,
        joinedAt: '2026-01-01T00:00:05Z',
      },
    ];

    render(<PresenceAvatars users={users} currentUserId="u1" isConnected />);

    expect(screen.getByTestId('realtime-status')).toHaveTextContent('Live · 5 online');
    expect(screen.getByLabelText('Alice Owner (You) — Editing')).toBeInTheDocument();
    expect(screen.getByLabelText('Bob Viewer — Viewing')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('converges Yjs documents across two SocketYjsProvider clients without duplicate seeding', () => {
    const serverDoc = new Y.Doc();
    let serverSeeded = false;
    const sockA = new InMemorySocketClient('sock-a');
    const sockB = new InMemorySocketClient('sock-b');
    const pageId = '11111111-1111-4111-8111-111111111111';

    const relay = (sender: InMemorySocketClient, event: string, payload: unknown) => {
      const target = sender === sockA ? sockB : sockA;
      if (event === 'page:join') {
        const shouldSeed = !serverSeeded;
        sender.triggerLocal('yjs:sync-state', {
          pageId,
          state: Y.encodeStateAsUpdate(serverDoc),
          shouldSeedFromDb: shouldSeed,
          serverSeeded,
          canEdit: true,
          presence: [],
        });
      } else if (event === 'yjs:update') {
        const update = (payload as { update: Uint8Array }).update;
        Y.applyUpdate(serverDoc, update, sender.id);
        serverSeeded = true;
        target.triggerLocal('yjs:update', {
          pageId,
          update,
          originSocketId: sender.id,
        } satisfies YjsUpdateBroadcast);
      }
    };

    sockA.serverRoomHandler = relay;
    sockB.serverRoomHandler = relay;

    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const providerA = new SocketYjsProvider({
      socket: sockA,
      pageId,
      doc: docA,
      getInitialDocument: () => ({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Seeded' }] }],
      }),
      onSeedFromDocument: (ydoc) => {
        ydoc.transact(() => {
          ydoc.getText('content').insert(0, 'Seeded');
        }, 'seed');
      },
    });

    const providerB = new SocketYjsProvider({
      socket: sockB,
      pageId,
      doc: docB,
      getInitialDocument: () => ({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Seeded' }] }],
      }),
      onSeedFromDocument: (ydoc) => {
        ydoc.transact(() => {
          ydoc.getText('content').insert(0, 'Seeded');
        }, 'seed');
      },
    });

    providerA.connect();
    providerA.notifyEditorReady();
    providerB.connect();
    providerB.notifyEditorReady();

    expect(docA.getText('content').toString()).toBe('Seeded');
    expect(docB.getText('content').toString()).toBe('Seeded');

    docB.getText('content').insert(6, ' + PeerB');
    expect(docA.getText('content').toString()).toBe('Seeded + PeerB');

    providerA.disconnect();
    providerB.disconnect();
    docA.destroy();
    docB.destroy();
    serverDoc.destroy();
  });

  it('invalidates notifications cache on notification:new and updates editor version on remote page:saved', async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const mockSocket = new InMemorySocketClient('sock-live');
    const pageId = '22222222-2222-4222-8222-222222222222';

    mockSocket.serverRoomHandler = (sender, event) => {
      if (event === 'page:join') {
        sender.triggerLocal('yjs:sync-state', {
          pageId,
          state: new Uint8Array(),
          shouldSeedFromDb: true,
          serverSeeded: false,
          canEdit: true,
          presence: [],
        });
      }
    };

    function Probe() {
      const { isConnected } = useSocket();
      return <span data-testid="sock-conn">{isConnected ? 'yes' : 'no'}</span>;
    }

    const baseDoc: TiptapDocumentJson = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Live Paragraph' }] }],
    };

    render(
      <QueryClientProvider client={queryClient}>
        <SocketProvider socketOverride={mockSocket}>
          <Probe />
          <WorkSpaceEditor
            pageId={pageId}
            initialVersion={1}
            initialDocument={baseDoc}
            canEdit
            socket={mockSocket}
            collaborativeUser={{ id: 'u-bob', name: 'Bob', color: '#059669' }}
            onSaveDocument={vi.fn(async ({ document }) => ({ version: 2, document }))}
            onReloadLatest={vi.fn()}
          />
        </SocketProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('sock-conn')).toHaveTextContent('yes');

    mockSocket.triggerLocal('notification:new', { notificationCountDelta: 1 });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: NOTIFICATIONS_QUERY_KEY });

    mockSocket.triggerLocal('page:saved', {
      pageId,
      version: 4,
      savedByUserId: 'u-alice',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    await waitFor(() => {
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved · v4');
    });
  });
});
