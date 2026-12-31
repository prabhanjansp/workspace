import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { YjsHub } from '../../src/modules/realtime/yjs.hub.js';
import { getPresenceColorForUserId, parseCookieHeader } from '../../src/modules/realtime/realtime.types.js';

describe('YjsHub CRDT Room Coordinator & Realtime Utilities (Unit)', () => {
  const alice = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'alice@workspace.dev',
    displayName: 'Alice',
    avatarUrl: null,
  };
  const bob = {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'bob@workspace.dev',
    displayName: 'Bob',
    avatarUrl: null,
  };

  it('assigns DB seeding responsibility to the first editor only and converges concurrent edits', () => {
    const hub = new YjsHub();
    const pageId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    // Viewer joining first must NOT claim seed leadership since viewer cannot mutate doc
    const viewerFirst = hub.joinRoom(pageId, 'sock-viewer', bob, false);
    expect(viewerFirst.shouldSeedFromDb).toBe(false);
    expect(viewerFirst.presence).toHaveLength(1);

    // Editor 1 claims initial seed lock; Editor 2 joining concurrently waits for Editor 1's update
    const editor1Join = hub.joinRoom(pageId, 'sock-alice', alice, true);
    expect(editor1Join.shouldSeedFromDb).toBe(true);

    const editor2Join = hub.joinRoom(pageId, 'sock-bob', bob, true);
    expect(editor2Join.shouldSeedFromDb).toBe(false);
    expect(editor2Join.presence).toHaveLength(3);

    // Simulate Client A seeding initial text & Client B catching up
    const docA = new Y.Doc();
    docA.getText('content').insert(0, 'Hello Workspace');
    hub.applyUpdate(pageId, 'sock-alice', Y.encodeStateAsUpdate(docA));

    // Late joiner receives full seeded + live state
    const lateState = hub.getRoomState(pageId);
    expect(lateState).not.toBeNull();

    const docB = new Y.Doc();
    Y.applyUpdate(docB, lateState!, 'remote');
    expect(docB.getText('content').toString()).toBe('Hello Workspace');

    // Concurrent disconnected edits from A & B merge deterministically through hub
    docA.getText('content').insert(5, ' Collaborative');
    docB.getText('content').insert(docB.getText('content').length, '!');

    const updateFromA = Y.encodeStateAsUpdate(docA, Y.encodeStateVector(new Y.Doc()));
    const updateFromB = Y.encodeStateAsUpdate(docB, Y.encodeStateVector(new Y.Doc()));
    hub.applyUpdate(pageId, 'sock-alice', updateFromA);
    hub.applyUpdate(pageId, 'sock-bob', updateFromB);

    const converged = hub.getRoomState(pageId)!;
    const verifier = new Y.Doc();
    Y.applyUpdate(verifier, converged);
    expect(verifier.getText('content').toString()).toBe('Hello Collaborative Workspace!');

    docA.destroy();
    docB.destroy();
    verifier.destroy();
    hub.destroyAll();
  });

  it('hands off seeding if leader leaves mid-seed and destroys room cleanly when empty', () => {
    const hub = new YjsHub();
    const pageId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    const joinA = hub.joinRoom(pageId, 'sock-a', alice, true);
    const joinB = hub.joinRoom(pageId, 'sock-b', bob, true);
    expect(joinA.shouldSeedFromDb).toBe(true);
    expect(joinB.shouldSeedFromDb).toBe(false);

    const leaveA = hub.leaveRoom(pageId, 'sock-a');
    expect(leaveA.nextSeederSocketId).toBe('sock-b');
    expect(leaveA.remainingPresence).toHaveLength(1);
    expect(hub.getRoomCount()).toBe(1);

    const leaveB = hub.leaveRoom(pageId, 'sock-b');
    expect(leaveB.remainingPresence).toHaveLength(0);
    expect(hub.getRoomCount()).toBe(0);
  });

  it('resets room document cleanly and promotes active editor when restoring a page version', () => {
    const hub = new YjsHub();
    const pageId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    hub.joinRoom(pageId, 'sock-a', alice, true);

    const doc = new Y.Doc();
    doc.getText('body').insert(0, 'Old content');
    hub.applyUpdate(pageId, 'sock-a', Y.encodeStateAsUpdate(doc));
    doc.destroy();

    const reset = hub.resetRoom(pageId);
    expect(reset.nextSeederSocketId).toBe('sock-a');

    const emptyVerify = new Y.Doc();
    Y.applyUpdate(emptyVerify, hub.getRoomState(pageId)!);
    expect(emptyVerify.getText('body').toString()).toBe('');
    emptyVerify.destroy();
    hub.destroyAll();
  });

  it('parses HTTP cookies and assigns stable 6-digit hex colors deterministically', () => {
    const cookies = parseCookieHeader('ws_session=tok%2B123; theme=dark');
    expect(cookies.ws_session).toBe('tok+123');
    expect(cookies.theme).toBe('dark');

    const colorA = getPresenceColorForUserId(alice.id);
    const colorA2 = getPresenceColorForUserId(alice.id);
    expect(colorA).toBe(colorA2);
    expect(colorA).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});
