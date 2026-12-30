import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  createFileRoomStore,
  createFirestoreRoomStore,
  type FirestoreLike,
  type StoredRoom,
} from '../server/roomStore.ts';
import { createInitialContinent, createUniquePlayerRealm } from '../src/shared/realmGenerator.ts';

function sampleRoom(): StoredRoom {
  const realm = createUniquePlayerRealm('p-test', 'Tester', '#3B82F6', 'room-a', 0);
  return { realms: [realm], continent: createInitialContinent(), savedAt: 1 };
}

test('file store saves and loads a room', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aim-store-'));
  const store = createFileRoomStore(dir);
  assert.equal(await store.loadRoom('room-a'), null);
  const room = sampleRoom();
  await store.saveRoom('room-a', room);
  const loaded = await store.loadRoom('room-a');
  assert.deepEqual(loaded, room);
  // No temp files left behind
  assert.deepEqual(fs.readdirSync(path.join(dir, 'rooms')), ['room-a.json']);
});

test('file store refuses ids that could escape its folder', async () => {
  const store = createFileRoomStore(fs.mkdtempSync(path.join(os.tmpdir(), 'aim-store-')));
  await assert.rejects(() => store.saveRoom('../evil', sampleRoom()));
  await assert.rejects(() => store.loadMeta('a/b'));
});

test('file store keeps meta records separately', async () => {
  const store = createFileRoomStore(fs.mkdtempSync(path.join(os.tmpdir(), 'aim-store-')));
  await store.saveMeta('ai-usage', { day: '2026-12-30', count: 3 });
  assert.deepEqual(await store.loadMeta('ai-usage'), { day: '2026-12-30', count: 3 });
});

test('firestore store writes one document per room', async () => {
  const docs = new Map<string, Record<string, unknown>>();
  const fake: FirestoreLike = {
    collection: (name) => ({
      doc: (id) => ({
        get: async () => ({ exists: docs.has(`${name}/${id}`), data: () => docs.get(`${name}/${id}`) }),
        set: async (data) => {
          docs.set(`${name}/${id}`, data);
        },
      }),
    }),
  };
  const store = createFirestoreRoomStore(fake, 'aim-rooms');
  const room = sampleRoom();
  await store.saveRoom('room-a', room);
  assert.ok(docs.has('aim-rooms/room_room-a'));
  assert.deepEqual(await store.loadRoom('room-a'), room);
  assert.equal(await store.loadRoom('room-b'), null);
});
