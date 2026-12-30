import { WebSocket } from 'ws';
import type { ServerToClientMessage } from '../src/shared/types.ts';
import type { ContinentalState, PlayerRealm, RealmLogEntry } from '../src/shared/realmTypes.ts';
import { createAiCommunityRealms, createInitialContinent, recalculateContinent } from '../src/shared/realmGenerator.ts';
import { AiBudget, aiBudgetOptionsFromEnv } from './aiBudget.ts';
import { listRanks, type CitizenLedger } from './citizenLedger.ts';
import { createRoomStoreFromEnv, type RoomStore, type StoredRoom } from './roomStore.ts';

export interface PlayerRecord {
  id: string;
  name: string;
  color: string;
  lastSeen: number;
}

export interface RoomState {
  roomId: string;
  players: Map<string, PlayerRecord>;
  sockets: Map<string, WebSocket>;
  realms: Map<string, PlayerRealm>;
  realmBusy: Set<string>;
  continent: ContinentalState;
  /** playerId -> secret token. Saved with the room, never sent to anyone but its owner. */
  tokens: Map<string, string>;
  /** When the last player left, or null while someone is connected. */
  emptySince: number | null;
  /** ownerId -> that city's own citizens. Saved with the room. */
  citizens: Map<string, CitizenLedger>;
  /** playerId -> last time they sent citizen events (rate limit, not saved). */
  lastCitizenEventAt: Map<string, number>;
  /** playerId -> ownerId of the other city they are looking at (absent when viewing their own). */
  viewing: Map<string, string>;
  /** ownerId -> the city (and its citizens) replaced by "New Biome", kept for a short undo window. Not saved. */
  replacedRealms: Map<string, { realm: PlayerRealm; citizens: CitizenLedger | undefined; until: number }>;
  /** playerId -> last time they used "New Biome". */
  lastRegenerateAt: Map<string, number>;
  /** Economy ticks since the room loaded; city history is sent every 5th tick. */
  tickCount: number;
}

export const rooms = new Map<string, RoomState>();
export const socketMeta = new WeakMap<WebSocket, { roomId: string; playerId: string }>();

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const REGENERATE_UNDO_MS = 2 * 60 * 1000;
export const REGENERATE_COOLDOWN_MS = 30 * 1000;
export const MAX_ROOMS = Math.max(1, Number(process.env.MAX_ROOMS) || 50);
/** An empty room is saved and dropped from memory after this long. */
export const ROOM_IDLE_UNLOAD_MS = (Number(process.env.ROOM_IDLE_UNLOAD_SECONDS) || 600) * 1000;
/** A human city stops ticking once its owner has been away this long. */
export const OWNER_AWAY_MS = 24 * 60 * 60 * 1000;

export class RoomLimitError extends Error {}

export let roomStore: RoomStore;
export let aiBudget: AiBudget;

/** Creates the storage backend and the AI budget. Call once before anything else touches rooms. */
export async function initRoomServices(store?: RoomStore): Promise<void> {
  roomStore = store ?? (await createRoomStoreFromEnv());
  aiBudget = new AiBudget(aiBudgetOptionsFromEnv(), roomStore);
  await aiBudget.load();
}
export const loadingRooms = new Map<string, Promise<RoomState>>();
export const dirtyRooms = new Set<string>();

export function normalizeRoomId(roomIdRaw: string): string {
  return (roomIdRaw || 'studio-1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'studio-1';
}

export function markRoomDirty(room: RoomState): void {
  dirtyRooms.add(room.roomId);
}

export function toStoredRoom(room: RoomState): StoredRoom {
  return {
    realms: Array.from(room.realms.values()),
    continent: room.continent,
    savedAt: Date.now(),
    tokens: Object.fromEntries(room.tokens),
    citizens: Object.fromEntries(room.citizens),
  };
}

export async function saveRoomNow(room: RoomState): Promise<void> {
  dirtyRooms.delete(room.roomId);
  try {
    await roomStore.saveRoom(room.roomId, toStoredRoom(room));
  } catch (err) {
    dirtyRooms.add(room.roomId);
    console.error(`[rooms] failed to save room ${room.roomId}:`, err);
  }
}

export async function saveDirtyRooms(): Promise<void> {
  const ids = Array.from(dirtyRooms);
  for (const id of ids) {
    const room = rooms.get(id);
    if (room) await saveRoomNow(room);
    else dirtyRooms.delete(id);
  }
}

export async function loadRoom(roomId: string): Promise<RoomState> {
  const room: RoomState = {
    roomId,
    players: new Map(),
    sockets: new Map(),
    realms: new Map(),
    realmBusy: new Set(),
    continent: createInitialContinent(),
    tokens: new Map(),
    emptySince: Date.now(),
    citizens: new Map(),
    lastCitizenEventAt: new Map(),
    viewing: new Map(),
    replacedRealms: new Map(),
    lastRegenerateAt: new Map(),
    tickCount: 0,
  };
  let saved: StoredRoom | null = null;
  try {
    saved = await roomStore.loadRoom(roomId);
  } catch (err) {
    console.error(`[rooms] failed to load room ${roomId}, starting fresh:`, err);
  }
  if (saved && Array.isArray(saved.realms) && saved.realms.length > 0) {
    for (const realm of saved.realms) room.realms.set(realm.ownerId, realm);
    if (saved.continent) room.continent = saved.continent;
    for (const [pid, token] of Object.entries(saved.tokens ?? {})) {
      if (typeof token === 'string') room.tokens.set(pid, token);
    }
    for (const [ownerId, ledger] of Object.entries(saved.citizens ?? {})) {
      if (ledger && typeof ledger === 'object') room.citizens.set(ownerId, ledger);
    }
  } else {
    // Populate 3 autonomous AI communities so every new room begins with a living trading continent
    for (const aiRealm of createAiCommunityRealms(roomId)) {
      room.realms.set(aiRealm.ownerId, aiRealm);
    }
  }
  recalculateContinent(room.continent, Array.from(room.realms.values()));
  rooms.set(roomId, room);
  if (!saved) markRoomDirty(room);
  return room;
}

export async function getOrCreateRoom(roomIdRaw: string): Promise<RoomState> {
  const roomId = normalizeRoomId(roomIdRaw);
  const existing = rooms.get(roomId);
  if (existing) return existing;
  let pending = loadingRooms.get(roomId);
  if (!pending) {
    if (rooms.size + loadingRooms.size >= MAX_ROOMS) {
      throw new RoomLimitError('The server is full right now. Please try again later.');
    }
    pending = loadRoom(roomId).finally(() => loadingRooms.delete(roomId));
    loadingRooms.set(roomId, pending);
  }
  return pending;
}

export function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

export function broadcast(room: RoomState, msg: ServerToClientMessage, excludePlayerId?: string): void {
  const encoded = JSON.stringify(msg);
  for (const [pid, ws] of room.sockets.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

/** Rounds fractional numbers to 2 decimals while serializing. */
export function roundNumbers(_key: string, value: unknown): unknown {
  return typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 100) / 100 : value;
}

/** Sends a city's message only to its owner and to players currently viewing that city. */
export function sendRealmScoped(room: RoomState, msg: ServerToClientMessage): void {
  const p = msg.payload as { ownerId?: unknown; realm?: PlayerRealm };
  const ownerId = typeof p.ownerId === 'string' ? p.ownerId : (p.realm?.ownerId ?? '');
  if (!ownerId) return;
  const encoded = JSON.stringify(msg);
  for (const [pid, ws] of room.sockets.entries()) {
    if (pid !== ownerId && room.viewing.get(pid) !== ownerId) continue;
    if (ws.readyState === WebSocket.OPEN) ws.send(encoded);
  }
}

/** A city as the 2 s tick sends it: no log (realm:log streams it) and history only now and then. */
export function realmForTick(realm: PlayerRealm, includeHistory: boolean): Record<string, unknown> {
  const economy: Record<string, unknown> = { ...realm.economy };
  if (!includeHistory) delete economy.history;
  const out: Record<string, unknown> = { ...realm, economy };
  delete out.log;
  return out;
}

/**
 * A short version of a city for the city list and trading: identity, trade standing, stock and
 * headline numbers. No buildings, log, history or detailed economy.
 */
export function realmSummary(realm: PlayerRealm): Record<string, unknown> {
  const e = realm.economy;
  return {
    ownerId: realm.ownerId,
    ownerName: realm.ownerName,
    realmName: realm.realmName,
    bannerColor: realm.bannerColor,
    seed: realm.seed,
    biome: realm.biome,
    islandRadius: realm.islandRadius,
    castleTier: realm.castleTier,
    isAi: realm.isAi,
    aiSpecialty: realm.aiSpecialty,
    aiDemand: realm.aiDemand,
    aiPersonality: realm.aiPersonality,
    trustScore: realm.trustScore,
    away: realm.away,
    createdAt: realm.createdAt,
    lastTickAt: realm.lastTickAt,
    buildings: [],
    log: [],
    isSummary: true,
    buildingCount: realm.buildings.length,
    economy: {
      resources: e.resources,
      storageCap: e.storageCap,
      specialty: e.specialty,
      prosperity: e.prosperity,
      population: e.population,
      popCap: e.popCap,
      morale: e.morale,
      marketIndex: e.marketIndex,
      history: [],
    },
  };
}

/**
 * Sends each player their own city in full, the city they are visiting (if any) in full,
 * and a short summary of every other city.
 */
export function sendCityStates(room: RoomState, includeHistory: boolean): void {
  const order = Array.from(room.realms.keys());
  const summaries = new Map<string, Record<string, unknown>>();
  for (const [ownerId, realm] of room.realms) summaries.set(ownerId, realmSummary(realm));
  for (const [pid, ws] of room.sockets.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    const own = room.realms.get(pid);
    const viewedId = room.viewing.get(pid);
    const viewed = viewedId ? room.realms.get(viewedId) : undefined;
    const others: Record<string, unknown>[] = [];
    for (const [ownerId, summary] of summaries) {
      if (ownerId === pid || ownerId === viewedId) continue;
      others.push(summary);
    }
    const msg = {
      type: 'realm:tick',
      payload: {
        own: own ? realmForTick(own, includeHistory) : null,
        viewed: viewed ? realmForTick(viewed, includeHistory) : null,
        summaries: others,
        order,
        continent: room.continent,
      },
    };
    ws.send(JSON.stringify(msg, roundNumbers));
  }
}

export function pushRealmLog(room: RoomState, realm: PlayerRealm, entry: Omit<RealmLogEntry, 'id' | 't'>): void {
  const full: RealmLogEntry = { id: makeId('rlog'), t: Date.now(), ...entry };
  realm.log.push(full);
  if (realm.log.length > 60) realm.log.splice(0, realm.log.length - 60);
  sendRealmScoped(room, {
    type: 'realm:log',
    payload: { ownerId: realm.ownerId, entry: full },
  });
}

export function broadcastContinent(room: RoomState): void {
  recalculateContinent(room.continent, Array.from(room.realms.values()));
  broadcast(room, {
    type: 'realm:continent',
    payload: { continent: room.continent },
  });
}

export function getCitizenLedger(room: RoomState, ownerId: string): CitizenLedger {
  let ledger = room.citizens.get(ownerId);
  if (!ledger) {
    ledger = {};
    room.citizens.set(ownerId, ledger);
  }
  return ledger;
}

/** Sends a city's citizen ranks to its owner only. */
export function sendCitizenRanks(room: RoomState, ownerId: string): void {
  const ws = room.sockets.get(ownerId);
  if (!ws) return;
  sendJson(ws, {
    type: 'realm:citizen_ranks',
    payload: { ownerId, ranks: listRanks(getCitizenLedger(room, ownerId)) },
  });
}
