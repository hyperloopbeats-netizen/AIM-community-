import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createMemoryRoomStore } from '../server/roomStore.ts';
import { getOrCreateRoom, initRoomServices, type RoomState } from '../server/rooms.ts';
import { handleRealmMessage } from '../server/realmActions.ts';
import { runEconomyTick } from '../server/economyTick.ts';
import { parseClientMessage } from '../server/schemas.ts';
import { BUILDING_CATALOG } from '../src/shared/realmTypes.ts';

interface FakeSocket {
  readyState: number;
  sent: Array<{ type: string; payload: Record<string, unknown> }>;
  send(data: string): void;
}

function fakeSocket(): FakeSocket {
  return {
    readyState: WebSocket.OPEN,
    sent: [],
    send(data: string) {
      this.sent.push(JSON.parse(data));
    },
  };
}

async function roomWithPlayer(roomId: string, playerId: string) {
  const room = await getOrCreateRoom(roomId);
  const player = { id: playerId, name: 'Tester', color: '#3B82F6', lastSeen: Date.now() };
  const ws = fakeSocket();
  room.players.set(playerId, player);
  room.sockets.set(playerId, ws as unknown as WebSocket);
  return { room, player, ws };
}

function buildAnywhere(room: RoomState, player: { id: string; name: string; color: string; lastSeen: number }) {
  for (let i = 0; i < 40; i++) {
    const a = i * 0.7;
    const r = 10 + (i % 8) * 2;
    handleRealmMessage(room, player, 'realm:build', { kind: 'house', x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
}

before(async () => {
  await initRoomServices(createMemoryRoomStore());
});

test('a new room starts with the three AI cities', async () => {
  const room = await getOrCreateRoom('fresh-room');
  assert.equal(Array.from(room.realms.values()).filter((r) => r.isAi).length, 3);
});

test("a player can't build without enough resources", async () => {
  const { room, player, ws } = await roomWithPlayer('broke-room', 'p-broke');
  handleRealmMessage(room, player, 'realm:view', { ownerId: 'p-broke' }); // creates the city
  const realm = room.realms.get('p-broke')!;
  for (const k of Object.keys(realm.economy.resources) as Array<keyof typeof realm.economy.resources>) {
    realm.economy.resources[k] = 0;
  }
  const before = realm.buildings.length;
  buildAnywhere(room, player);
  assert.equal(realm.buildings.length, before);
  const errors = ws.sent.filter((m) => m.type === 'realm:log' && (m.payload.entry as { status: string }).status === 'error');
  assert.ok(errors.length > 0);
});

test('building with enough resources adds a building and spends its cost', async () => {
  const { room, player } = await roomWithPlayer('rich-room', 'p-rich');
  handleRealmMessage(room, player, 'realm:view', { ownerId: 'p-rich' });
  const realm = room.realms.get('p-rich')!;
  realm.economy.resources.gold = 5000;
  realm.economy.resources.wood = 5000;
  realm.economy.resources.stone = 5000;
  const goldBefore = realm.economy.resources.gold;
  const before = realm.buildings.length;
  handleRealmMessage(room, player, 'realm:build', { kind: 'house', x: 14, z: 3 });
  if (realm.buildings.length === before) buildAnywhere(room, player);
  assert.equal(realm.buildings.length, before + 1);
  assert.equal(realm.economy.resources.gold, goldBefore - (BUILDING_CATALOG.house.cost.gold ?? 0));
});

test('one economy tick moves resources and sends each player a tick', async () => {
  const { room, ws } = await roomWithPlayer('tick-room', 'p-tick');
  handleRealmMessage(room, room.players.get('p-tick')!, 'realm:view', { ownerId: 'p-tick' });
  const realm = room.realms.get('p-tick')!;
  const before = JSON.stringify(realm.economy.resources);
  const now = Date.now();
  runEconomyTick(now, [room]);
  assert.equal(realm.lastTickAt, now);
  assert.notEqual(JSON.stringify(realm.economy.resources), before);
  const tick = ws.sent.find((m) => m.type === 'realm:tick');
  assert.ok(tick);
  assert.equal((tick!.payload.own as { ownerId: string }).ownerId, 'p-tick');
  assert.equal((tick!.payload.summaries as unknown[]).length, 3);
});

test('message schemas drop malformed messages', () => {
  assert.equal(parseClientMessage('not json'), null);
  assert.equal(parseClientMessage(JSON.stringify({ type: 'player:state', payload: {} })), null);
  assert.equal(parseClientMessage(JSON.stringify({ type: 'realm:build', payload: { kind: 'house', x: 'a', z: 1 } })), null);
  assert.equal(parseClientMessage(JSON.stringify({ type: 'realm:upgrade', payload: {} })), null);
  const ok = parseClientMessage(
    JSON.stringify({ type: 'realm:build', payload: { kind: 'house', x: 1, z: 2, extra: 'dropped' } })
  );
  assert.deepEqual(ok, { type: 'realm:build', payload: { kind: 'house', x: 1, z: 2 } });
  assert.deepEqual(parseClientMessage(JSON.stringify({ type: 'realm:regenerate' })), {
    type: 'realm:regenerate',
    payload: {},
  });
});
