import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import crypto from 'crypto';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { PRESET_COLORS } from './src/shared/colors.ts';
import type { ClientToServerMessage, ServerToClientMessage } from './src/shared/types.ts';
import {
  BUILDING_CATALOG,
  CONTINENTAL_TECHS,
  SPECIALTY_META,
  type BuildingKind,
  type CivicActionKind,
  type ContinentalState,
  type DisturbanceResolution,
  type PlayerRealm,
  type RationPolicy,
  type RealmBiome,
  type RealmBuilding,
  type RealmLogEntry,
  type ResourceKey,
} from './src/shared/realmTypes.ts';
import {
  ALL_RESOURCE_KEYS,
  canAfford,
  computeBarterQuote,
  computeRealmMetrics,
  computeSpecialtySwapQuote,
  computeSpecialtyToResourceQuote,
  createAiCommunityRealms,
  createInitialContinent,
  createIslandSpecialty,
  createUniquePlayerRealm,
  getRealmGroundHeight,
  getUpgradeCost,
  recalculateContinent,
  spendResources,
  tickAiCommunity,
} from './src/shared/realmGenerator.ts';
import { runRealmOrchestrator } from './server/realmOrchestrator.ts';
import { AiBudget, aiBudgetOptionsFromEnv, describeRefusal } from './server/aiBudget.ts';
import { createRoomStoreFromEnv, type RoomStore, type StoredRoom } from './server/roomStore.ts';
import {
  listRanks,
  positiveCommsPct as cityPositiveCommsPct,
  recordConversations,
  sanitizeReports,
  sanitizeSeeds,
  seedCitizens,
  type CitizenLedger,
  type ConversationReport,
} from './server/citizenLedger.ts';
import {
  computePollutionMetrics,
  createInitialStagnationState,
  tickStagnationSystem,
} from './src/shared/stagnationSystem.ts';
import {
  applyCivicAction,
  createInitialNeighborhoodState,
  getNeighborhoodModifiers,
  resolveDisturbanceAction,
  tickNeighborhoodSystem,
} from './src/shared/neighborhoodSystem.ts';


const PORT = Number(process.env.PORT) || 3000;

interface PlayerRecord {
  id: string;
  name: string;
  color: string;
  lastSeen: number;
}

interface RoomState {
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

const rooms = new Map<string, RoomState>();
const socketMeta = new WeakMap<WebSocket, { roomId: string; playerId: string }>();

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const REGENERATE_UNDO_MS = 2 * 60 * 1000;
const REGENERATE_COOLDOWN_MS = 30 * 1000;
const MAX_ROOMS = Math.max(1, Number(process.env.MAX_ROOMS) || 50);
/** An empty room is saved and dropped from memory after this long. */
const ROOM_IDLE_UNLOAD_MS = (Number(process.env.ROOM_IDLE_UNLOAD_SECONDS) || 600) * 1000;
/** A human city stops ticking once its owner has been away this long. */
const OWNER_AWAY_MS = 24 * 60 * 60 * 1000;

class RoomLimitError extends Error {}

let roomStore: RoomStore;
let aiBudget: AiBudget;
const loadingRooms = new Map<string, Promise<RoomState>>();
const dirtyRooms = new Set<string>();

function normalizeRoomId(roomIdRaw: string): string {
  return (roomIdRaw || 'studio-1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'studio-1';
}

function markRoomDirty(room: RoomState): void {
  dirtyRooms.add(room.roomId);
}

function toStoredRoom(room: RoomState): StoredRoom {
  return {
    realms: Array.from(room.realms.values()),
    continent: room.continent,
    savedAt: Date.now(),
    tokens: Object.fromEntries(room.tokens),
    citizens: Object.fromEntries(room.citizens),
  };
}

async function saveRoomNow(room: RoomState): Promise<void> {
  dirtyRooms.delete(room.roomId);
  try {
    await roomStore.saveRoom(room.roomId, toStoredRoom(room));
  } catch (err) {
    dirtyRooms.add(room.roomId);
    console.error(`[rooms] failed to save room ${room.roomId}:`, err);
  }
}

async function saveDirtyRooms(): Promise<void> {
  const ids = Array.from(dirtyRooms);
  for (const id of ids) {
    const room = rooms.get(id);
    if (room) await saveRoomNow(room);
    else dirtyRooms.delete(id);
  }
}

async function loadRoom(roomId: string): Promise<RoomState> {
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

async function getOrCreateRoom(roomIdRaw: string): Promise<RoomState> {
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

const PLAYER_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function createPlayerToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Constant-time comparison of a stored token with the one a client sent. */
function tokensMatch(expected: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomState, msg: ServerToClientMessage, excludePlayerId?: string): void {
  const encoded = JSON.stringify(msg);
  for (const [pid, ws] of room.sockets.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

/** Rounds fractional numbers to 2 decimals while serializing. */
function roundNumbers(_key: string, value: unknown): unknown {
  return typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 100) / 100 : value;
}

/** Sends a city's message only to its owner and to players currently viewing that city. */
function sendRealmScoped(room: RoomState, msg: ServerToClientMessage): void {
  const p = msg.payload;
  const ownerId =
    typeof p.ownerId === 'string' ? p.ownerId : ((p.realm as PlayerRealm | undefined)?.ownerId ?? '');
  if (!ownerId) return;
  const encoded = JSON.stringify(msg);
  for (const [pid, ws] of room.sockets.entries()) {
    if (pid !== ownerId && room.viewing.get(pid) !== ownerId) continue;
    if (ws.readyState === WebSocket.OPEN) ws.send(encoded);
  }
}

/** A city as the 2 s tick sends it: no log (realm:log streams it) and history only now and then. */
function realmForTick(realm: PlayerRealm, includeHistory: boolean): Record<string, unknown> {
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
function realmSummary(realm: PlayerRealm): Record<string, unknown> {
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
function sendCityStates(room: RoomState, includeHistory: boolean): void {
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

function pushRealmLog(room: RoomState, realm: PlayerRealm, entry: Omit<RealmLogEntry, 'id' | 't'>): void {
  const full: RealmLogEntry = { id: makeId('rlog'), t: Date.now(), ...entry };
  realm.log.push(full);
  if (realm.log.length > 60) realm.log.splice(0, realm.log.length - 60);
  sendRealmScoped(room, {
    type: 'realm:log' as unknown as ServerToClientMessage['type'],
    payload: { ownerId: realm.ownerId, entry: full },
  });
}

function isPlacementValid(realm: PlayerRealm, kind: BuildingKind, x: number, z: number): boolean {
  const def = BUILDING_CATALOG[kind];
  const dist = Math.hypot(x, z);
  if (dist > realm.islandRadius * 0.72) return false;
  const minH = kind === 'dock' ? -0.35 : 0.75;
  if (getRealmGroundHeight(x, z, realm.seed, realm.islandRadius) < minH) return false;
  for (const b of realm.buildings) {
    const other = BUILDING_CATALOG[b.kind];
    if (Math.hypot(x - b.x, z - b.z) < def.radius + other.radius - 0.5) return false;
  }
  return true;
}

function broadcastContinent(room: RoomState): void {
  recalculateContinent(room.continent, Array.from(room.realms.values()));
  broadcast(room, {
    type: 'realm:continent' as unknown as ServerToClientMessage['type'],
    payload: { continent: room.continent },
  });
}

function getCitizenLedger(room: RoomState, ownerId: string): CitizenLedger {
  let ledger = room.citizens.get(ownerId);
  if (!ledger) {
    ledger = {};
    room.citizens.set(ownerId, ledger);
  }
  return ledger;
}

/** Sends a city's citizen ranks to its owner only. */
function sendCitizenRanks(room: RoomState, ownerId: string): void {
  const ws = room.sockets.get(ownerId);
  if (!ws) return;
  sendJson(ws, {
    type: 'realm:citizen_ranks' as unknown as ServerToClientMessage['type'],
    payload: { ownerId, ranks: listRanks(getCitizenLedger(room, ownerId)) },
  });
}

/** Records one conversation between the two highest-ranked citizens of a city, if it has two. */
function recordTopCitizensConversation(
  room: RoomState,
  realm: PlayerRealm,
  report: Omit<ConversationReport, 'citizenId' | 'citizenName' | 'role' | 'unitCode' | 'partnerId' | 'partnerName'>
): void {
  const ledger = getCitizenLedger(room, realm.ownerId);
  const ranks = listRanks(ledger);
  if (ranks.length < 2) return;
  const [a, b] = ranks;
  recordConversations(ledger, [
    {
      ...report,
      citizenId: a.id,
      citizenName: a.name,
      role: a.role,
      unitCode: a.unitCode,
      partnerId: b.id,
      partnerName: b.name,
    },
  ]);
  sendCitizenRanks(room, realm.ownerId);
}

function handleRealmMessage(
  room: RoomState,
  player: PlayerRecord,
  type: string,
  payload: Record<string, unknown>
): void {
  let realm = room.realms.get(player.id);
  if (!realm) {
    realm = createUniquePlayerRealm(player.id, player.name, player.color, room.roomId, 0);
    room.realms.set(player.id, realm);
  }

  const broadcastRealm = () => {
    computeRealmMetrics(realm!, room.continent);
    sendRealmScoped(room, {
      type: 'realm:update' as unknown as ServerToClientMessage['type'],
      payload: { realm },
    });
    broadcastContinent(room);
  };

  switch (type) {
    case 'realm:view': {
      const ownerId = String(payload.ownerId || '');
      const target = room.realms.get(ownerId);
      if (!target || ownerId === player.id) {
        room.viewing.delete(player.id);
        return;
      }
      room.viewing.set(player.id, ownerId);
      const ws = room.sockets.get(player.id);
      if (ws) {
        sendJson(ws, {
          type: 'realm:update' as unknown as ServerToClientMessage['type'],
          payload: { realm: target },
        });
      }
      return;
    }

    case 'realm:build': {
      const kind = String(payload.kind || '') as BuildingKind;
      const x = Number(payload.x);
      const z = Number(payload.z);
      const rotation = typeof payload.rotation === 'number' ? payload.rotation : 0;
      const def = BUILDING_CATALOG[kind];
      if (!def || kind === 'keep' || !Number.isFinite(x) || !Number.isFinite(z)) return;
      if (!canAfford(realm.economy.resources, def.cost)) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Not enough resources to build ${def.name}.`, status: 'error' });
        return;
      }
      if (!isPlacementValid(realm, kind, x, z)) {
        pushRealmLog(room, realm, { sender: 'Defense & QA Lead', role: 'qa', text: `Invalid plot for ${def.name}: choose clear dry ground${kind === 'dock' ? ' or shoreline' : ''}.`, status: 'error' });
        return;
      }
      spendResources(realm.economy.resources, def.cost);
      const building: RealmBuilding = {
        id: makeId('rb'),
        kind,
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        rotation,
        level: 1,
        builtBy: player.name,
        builtAt: Date.now(),
      };
      realm.buildings.push(building);
      // Immediately welcome arriving tenants when a new residential habitat is built
      const moveInCounts: Partial<Record<BuildingKind, number>> = {
        condo: 50,
        farm: 45,
        quarters: 18,
        house: 8,
      };
      const newcomers = moveInCounts[kind] ?? 0;
      computeRealmMetrics(realm, room.continent);
      if (newcomers > 0) {
        realm.economy.population = Math.min(realm.economy.popCap, realm.economy.population + newcomers);
      }
      broadcastRealm();
      sendRealmScoped(room, {
        type: 'realm:fx' as unknown as ServerToClientMessage['type'],
        payload: { ownerId: realm.ownerId, x: building.x, z: building.z, color: def.accentColor },
      });
      pushRealmLog(room, realm, {
        sender: player.name,
        text: newcomers > 0
          ? `Constructed ${def.name} — ${newcomers} arriving tenants moving in!`
          : `Constructed ${def.name}.`,
        status: 'ok',
      });
      break;
    }

    case 'realm:upgrade': {
      const bid = String(payload.buildingId || '');
      const b = realm.buildings.find((item) => item.id === bid);
      if (!b || b.level >= 3) return;
      const cost = getUpgradeCost(b.kind, b.level);
      if (!canAfford(realm.economy.resources, cost)) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Insufficient resources to upgrade ${BUILDING_CATALOG[b.kind].name}.`, status: 'error' });
        return;
      }
      spendResources(realm.economy.resources, cost);
      b.level += 1;
      broadcastRealm();
      sendRealmScoped(room, {
        type: 'realm:fx' as unknown as ServerToClientMessage['type'],
        payload: { ownerId: realm.ownerId, x: b.x, z: b.z, color: '#FBBF24' },
      });
      pushRealmLog(room, realm, { sender: 'Royal Architect', role: 'architect', text: `Upgraded ${BUILDING_CATALOG[b.kind].name} to Level ${b.level}!`, status: 'ok' });
      break;
    }

    case 'realm:demolish': {
      const bid = String(payload.buildingId || '');
      const idx = realm.buildings.findIndex((item) => item.id === bid);
      if (idx < 0) return;
      const b = realm.buildings[idx];
      if (b.kind === 'keep') return;
      realm.buildings.splice(idx, 1);
      const cost = BUILDING_CATALOG[b.kind].cost;
      for (const k of ALL_RESOURCE_KEYS) {
        realm.economy.resources[k] = Math.min(
          realm.economy.storageCap[k],
          realm.economy.resources[k] + Math.round((cost[k] ?? 0) * 0.5)
        );
      }
      broadcastRealm();
      pushRealmLog(room, realm, { sender: player.name, text: `Demolished ${BUILDING_CATALOG[b.kind].name} (50% refunded).`, status: 'info' });
      break;
    }

    case 'realm:policy': {
      if (typeof payload.taxRate === 'number') {
        realm.economy.taxRate = Math.max(0, Math.min(30, Math.round(payload.taxRate)));
      }
      if (payload.rations === 'rationed' || payload.rations === 'standard' || payload.rations === 'feast') {
        realm.economy.rations = payload.rations;
      }
      if (
        payload.foodPriority === 'workers_first' ||
        payload.foodPriority === 'balanced' ||
        payload.foodPriority === 'growth_first' ||
        payload.foodPriority === 'stockpile'
      ) {
        realm.economy.foodPriority = payload.foodPriority;
      }
      broadcastRealm();
      break;
    }

    case 'realm:workers': {
      const w = payload.weights as Record<string, unknown> | undefined;
      if (!w) return;
      const clamp = (v: unknown, fb: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : fb;
      realm.economy.autoWorkers = false;
      realm.economy.workerWeights = {
        farming: clamp(w.farming, realm.economy.workerWeights.farming),
        timber: clamp(w.timber, realm.economy.workerWeights.timber),
        mining: clamp(w.mining, realm.economy.workerWeights.mining),
        crafting: clamp(w.crafting, realm.economy.workerWeights.crafting),
        trade: clamp(w.trade, realm.economy.workerWeights.trade),
      };
      broadcastRealm();
      break;
    }

    case 'realm:toggle_auto_workers': {
      const enabled = payload.enabled !== false;
      realm.economy.autoWorkers = enabled;
      broadcastRealm();
      pushRealmLog(room, realm, {
        sender: 'Quartermaster',
        role: 'engineer',
        text: enabled
          ? 'Auto-balanced citizens across factories and businesses by live workload need.'
          : 'Switched workforce distribution to manual weights.',
        status: 'info',
      });
      break;
    }

    case 'realm:sell_specialty': {
      if (!realm.economy.specialty) {
        realm.economy.specialty = createIslandSpecialty(realm.seed, Boolean(realm.isAi));
      }
      const spec = realm.economy.specialty;
      const meta = SPECIALTY_META[spec.key];
      const amount = Math.max(5, Math.min(200, Math.round(Number(payload.amount) || 10)));
      if (spec.stock < amount) {
        pushRealmLog(room, realm, {
          sender: 'Treasury Steward',
          role: 'engineer',
          text: `Need ${amount} ${meta.label} to sell (stock: ${Math.floor(spec.stock)}).`,
          status: 'error',
        });
        return;
      }
      const chartBonus = room.continent.unlockedTechs.includes('compass_charts') ? 1.2 : 1.0;
      const payout = Math.round(amount * spec.unitPrice * chartBonus);
      spec.stock -= amount;
      spec.soldTotal += amount;
      realm.economy.resources.gold = Math.min(realm.economy.storageCap.gold, realm.economy.resources.gold + payout);
      room.continent.totalTrades += 1;
      room.continent.tradeHistory.unshift({
        id: makeId('spec'),
        t: Date.now(),
        from: realm.realmName,
        to: 'Coastal Market',
        summary: `Sold ${amount} ${meta.shortLabel} → ${payout}g`,
      });
      if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
      broadcastRealm();
      pushRealmLog(room, realm, {
        sender: 'Treasury Steward',
        role: 'engineer',
        text: `Sold ${amount} ${meta.label} at the coastal market for ${payout} gold!`,
        status: 'ok',
      });
      break;
    }

    case 'realm:trade_specialty': {
      const targetOwnerId = String(payload.targetOwnerId || '');
      const amount = Math.max(5, Math.min(100, Math.round(Number(payload.amount) || 15)));
      const mode = String(payload.mode || 'specialty');
      const target = room.realms.get(targetOwnerId);
      if (!target || target.ownerId === realm.ownerId) return;

      if (!realm.economy.specialty) {
        realm.economy.specialty = createIslandSpecialty(realm.seed, Boolean(realm.isAi));
      }
      if (!target.economy.specialty) {
        target.economy.specialty = createIslandSpecialty(target.seed, Boolean(target.isAi));
      }
      const mySpec = realm.economy.specialty;
      const myMeta = SPECIALTY_META[mySpec.key];
      if (mySpec.stock < amount) {
        pushRealmLog(room, realm, {
          sender: 'Treasury Steward',
          role: 'engineer',
          text: `Need ${amount} ${myMeta.label} to dispatch trade ship.`,
          status: 'error',
        });
        return;
      }

      if (mode === 'specialty') {
        const targetSpec = target.economy.specialty;
        const targetMeta = SPECIALTY_META[targetSpec.key];
        const quote = computeSpecialtySwapQuote(amount, mySpec.key, targetSpec.key, target, room.continent);
        if (targetSpec.stock < quote.receiveAmount) {
          pushRealmLog(room, realm, {
            sender: 'Treasury Steward',
            role: 'engineer',
            text: `${target.realmName} only has ${Math.floor(targetSpec.stock)} ${targetMeta.label} ready.`,
            status: 'error',
          });
          return;
        }
        mySpec.stock -= amount;
        mySpec.tradedTotal += amount;
        targetSpec.stock -= quote.receiveAmount;
        // Convert received rare foreign specialty directly into high-value gold & trust dividend + record
        const goldBonus = Math.round(quote.receiveAmount * targetMeta.basePrice * 1.12);
        realm.economy.resources.gold = Math.min(realm.economy.storageCap.gold, realm.economy.resources.gold + goldBonus);
        target.trustScore = Math.min(100, (target.trustScore ?? 55) + 6);
        room.continent.totalTrades += 1;
        room.continent.tradeHistory.unshift({
          id: makeId('sswap'),
          t: Date.now(),
          from: realm.realmName,
          to: target.realmName,
          summary: `${amount} ${myMeta.shortLabel} ⇄ ${quote.receiveAmount} ${targetMeta.shortLabel}`,
        });
        if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
        computeRealmMetrics(target, room.continent);
        broadcastRealm();
        sendRealmScoped(room, {
          type: 'realm:update' as unknown as ServerToClientMessage['type'],
          payload: { realm: target },
        });
        pushRealmLog(room, realm, {
          sender: 'Treasury Steward',
          role: 'engineer',
          text: `Traded ${amount} ${myMeta.label} with ${target.realmName} for ${quote.receiveAmount} ${targetMeta.label} (+${goldBonus}g value, +6 trust)!`,
          status: 'ok',
        });
      } else {
        const wantResource = String(payload.wantResource || 'stone') as ResourceKey;
        if (!ALL_RESOURCE_KEYS.includes(wantResource)) return;
        const quote = computeSpecialtyToResourceQuote(amount, mySpec.key, wantResource, target, room.continent);
        mySpec.stock -= amount;
        mySpec.tradedTotal += amount;
        realm.economy.resources[wantResource] = Math.min(
          realm.economy.storageCap[wantResource],
          realm.economy.resources[wantResource] + quote.receiveAmount
        );
        target.trustScore = Math.min(100, (target.trustScore ?? 55) + 4);
        room.continent.totalTrades += 1;
        room.continent.tradeHistory.unshift({
          id: makeId('strd'),
          t: Date.now(),
          from: realm.realmName,
          to: target.realmName,
          summary: `${amount} ${myMeta.shortLabel} → ${quote.receiveAmount} ${wantResource}`,
        });
        if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
        computeRealmMetrics(target, room.continent);
        broadcastRealm();
        sendRealmScoped(room, {
          type: 'realm:update' as unknown as ServerToClientMessage['type'],
          payload: { realm: target },
        });
        pushRealmLog(room, realm, {
          sender: 'Treasury Steward',
          role: 'engineer',
          text: `Traded ${amount} ${myMeta.label} with ${target.realmName} for ${quote.receiveAmount} ${wantResource}!`,
          status: 'ok',
        });
      }
      break;
    }

    case 'realm:trade': {
      const targetOwnerId = String(payload.targetOwnerId || '');
      const resource = String(payload.resource || 'gold') as ResourceKey;
      const amount = Math.max(5, Math.min(500, Math.round(Number(payload.amount) || 25)));
      if (!ALL_RESOURCE_KEYS.includes(resource)) return;

      if (targetOwnerId === 'market') {
        const rate = realm.economy.marketIndex;
        if (resource === 'gold') return;
        const unitVal: Record<ResourceKey, number> = {
          gold: 1,
          food: 0.72,
          wood: 0.88,
          stone: 1.08,
          ore: 1.55,
          tools: 4.3,
        };
        const mode = String(payload.mode || 'sell');
        const chartBonus = room.continent.unlockedTechs.includes('compass_charts') ? 1.2 : 1.0;
        if (mode === 'sell') {
          if (realm.economy.resources[resource] < amount) return;
          const payout = Math.round(amount * unitVal[resource] * rate * chartBonus);
          realm.economy.resources[resource] -= amount;
          realm.economy.resources.gold = Math.min(realm.economy.storageCap.gold, realm.economy.resources.gold + payout);
          room.continent.totalTrades += 1;
          room.continent.tradeHistory.unshift({
            id: makeId('tr'),
            t: Date.now(),
            from: realm.realmName,
            to: 'Guild Market',
            summary: `Sold ${amount} ${resource} → ${payout}g`,
          });
          if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
          broadcastRealm();
          pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Sold ${amount} ${resource} at market (${rate.toFixed(2)}x) for ${payout} gold.`, status: 'ok' });
        } else {
          const costGold = Math.round(amount * unitVal[resource] * 1.15 * rate / chartBonus);
          if (realm.economy.resources.gold < costGold) return;
          realm.economy.resources.gold -= costGold;
          realm.economy.resources[resource] = Math.min(
            realm.economy.storageCap[resource],
            realm.economy.resources[resource] + amount
          );
          room.continent.totalTrades += 1;
          broadcastRealm();
          pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Bought ${amount} ${resource} for ${costGold} gold.`, status: 'ok' });
        }
        return;
      }

      const target = room.realms.get(targetOwnerId);
      if (!target || target.ownerId === realm.ownerId) return;
      if (realm.economy.resources[resource] < amount) return;
      realm.economy.resources[resource] -= amount;
      target.economy.resources[resource] = Math.min(
        target.economy.storageCap[resource],
        target.economy.resources[resource] + amount
      );
      target.economy.morale = Math.min(100, target.economy.morale + 3);
      target.trustScore = Math.min(100, (target.trustScore ?? 55) + 4);
      room.continent.totalTrades += 1;
      room.continent.tradeHistory.unshift({
        id: makeId('tr'),
        t: Date.now(),
        from: realm.realmName,
        to: target.realmName,
        summary: `Caravan gift: ${amount} ${resource}`,
      });
      if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();
      computeRealmMetrics(target, room.continent);
      broadcastRealm();
      sendRealmScoped(room, {
        type: 'realm:update' as unknown as ServerToClientMessage['type'],
        payload: { realm: target },
      });
      pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Sent a caravan with ${amount} ${resource} to ${target.realmName}. (+4 trust)`, status: 'ok' });
      pushRealmLog(room, target, { sender: 'Creative Director', role: 'director', text: `Received ${amount} ${resource} caravan from ${realm.realmName}!`, status: 'ok' });
      break;
    }

    case 'realm:barter': {
      const targetOwnerId = String(payload.targetOwnerId || '');
      const giveResource = String(payload.giveResource || 'wood') as ResourceKey;
      const wantResource = String(payload.wantResource || 'ore') as ResourceKey;
      const giveAmount = Math.max(4, Math.min(300, Math.round(Number(payload.giveAmount) || 20)));
      if (!ALL_RESOURCE_KEYS.includes(giveResource) || !ALL_RESOURCE_KEYS.includes(wantResource)) return;
      if (giveResource === wantResource) return;

      const target = room.realms.get(targetOwnerId);
      if (!target || target.ownerId === realm.ownerId) return;
      if (realm.economy.resources[giveResource] < giveAmount) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Need ${giveAmount} ${giveResource} to dispatch that barter caravan.`, status: 'error' });
        return;
      }

      const quote = computeBarterQuote(giveResource, giveAmount, wantResource, target, room.continent);
      if (target.economy.resources[wantResource] < quote.receiveAmount) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `${target.realmName} only has ${Math.floor(target.economy.resources[wantResource])} ${wantResource} stocked right now.`, status: 'error' });
        return;
      }

      realm.economy.resources[giveResource] -= giveAmount;
      realm.economy.resources[wantResource] = Math.min(
        realm.economy.storageCap[wantResource],
        realm.economy.resources[wantResource] + quote.receiveAmount
      );
      target.economy.resources[wantResource] -= quote.receiveAmount;
      target.economy.resources[giveResource] = Math.min(
        target.economy.storageCap[giveResource],
        target.economy.resources[giveResource] + giveAmount
      );
      target.trustScore = Math.min(100, (target.trustScore ?? 55) + 5);
      realm.trustScore = Math.min(100, (realm.trustScore ?? 60) + 2);

      room.continent.totalTrades += 1;
      room.continent.tradeHistory.unshift({
        id: makeId('barter'),
        t: Date.now(),
        from: realm.realmName,
        to: target.realmName,
        summary: `${giveAmount} ${giveResource} ⇄ ${quote.receiveAmount} ${wantResource}`,
      });
      if (room.continent.tradeHistory.length > 20) room.continent.tradeHistory.pop();

      computeRealmMetrics(target, room.continent);
      broadcastRealm();
      sendRealmScoped(room, {
        type: 'realm:update' as unknown as ServerToClientMessage['type'],
        payload: { realm: target },
      });
      pushRealmLog(room, realm, {
        sender: 'Treasury Steward',
        role: 'engineer',
        text: `Bartered ${giveAmount} ${giveResource} with ${target.realmName} for ${quote.receiveAmount} ${wantResource}!`,
        status: 'ok',
      });
      pushRealmLog(room, target, {
        sender: 'Creative Director',
        role: 'director',
        text: `Completed barter with ${realm.realmName}: +${giveAmount} ${giveResource} / -${quote.receiveAmount} ${wantResource}.`,
        status: 'ok',
      });
      break;
    }

    case 'realm:unlock_tech': {
      const techId = String(payload.techId || '');
      const tech = CONTINENTAL_TECHS.find((t) => t.id === techId);
      if (!tech) return;
      if (room.continent.unlockedTechs.includes(techId)) return;
      if (room.continent.totalTrades < tech.minTrades) {
        pushRealmLog(room, realm, { sender: 'Creative Director', role: 'director', text: `Need ${tech.minTrades} continental trades to unlock ${tech.name}.`, status: 'error' });
        return;
      }
      if (!canAfford(realm.economy.resources, tech.cost)) {
        pushRealmLog(room, realm, { sender: 'Treasury Steward', role: 'engineer', text: `Insufficient treasury or tools to unlock ${tech.name}.`, status: 'error' });
        return;
      }
      spendResources(realm.economy.resources, tech.cost);
      room.continent.unlockedTechs.push(techId);
      for (const r of room.realms.values()) {
        computeRealmMetrics(r, room.continent);
      }
      broadcastContinent(room);
      sendCityStates(room, false);
      pushRealmLog(room, realm, {
        sender: 'Creative Director',
        role: 'director',
        text: `Unlocked continental tool "${tech.name}" (${tech.effectLabel}) for every realm!`,
        status: 'ok',
      });
      break;
    }

    case 'realm:resolve_disturbance': {
      if (!realm.economy.neighborhood) {
        realm.economy.neighborhood = createInitialNeighborhoodState(realm);
      }
      const distId = String(payload.disturbanceId || '');
      const action = String(payload.action || 'quiet_hours') as DisturbanceResolution;
      const res = resolveDisturbanceAction(realm, realm.economy.neighborhood, distId, action);
      if (!res.ok) {
        pushRealmLog(room, realm, { sender: 'Neighborhood', role: 'qa', text: res.message, status: 'error' });
        return;
      }
      pushRealmLog(room, realm, { sender: 'Neighborhood', role: 'director', text: res.message, status: 'ok' });
      if (res.disturbance) {
        sendRealmScoped(room, {
          type: 'realm:fx' as unknown as ServerToClientMessage['type'],
          payload: { ownerId: realm.ownerId, x: res.disturbance.x, z: res.disturbance.z, color: action === 'quiet_hours' ? '#38BDF8' : '#34D399' },
        });
      }
      if (typeof res.sentimentBoost === 'number' && res.sentimentBoost !== 0) {
        recordTopCitizensConversation(room, realm, {
          topic: action === 'welcome' ? 'Coastal welcome gathering' : action === 'mediate' ? 'Mayor mediated noise issue' : 'Strict quiet hours notice',
          sentiment: res.sentimentBoost > 0 ? 1 : -1,
          type: action === 'welcome' ? 'celebration' : action === 'mediate' ? 'friendly' : 'complaint',
          value: res.sentimentBoost > 0 ? 4 : -2,
          location: 'Coastal Courtyard',
          pressureAtTime: realm.economy.pollution?.pressureIndex ?? 18,
        });
      }
      broadcastRealm();
      break;
    }

    case 'realm:civic_action': {
      if (!realm.economy.neighborhood) {
        realm.economy.neighborhood = createInitialNeighborhoodState(realm);
      }
      const action = String(payload.action || '') as CivicActionKind;
      const res = applyCivicAction(realm, realm.economy.neighborhood, action);
      if (!res.ok) {
        pushRealmLog(room, realm, { sender: 'Mayor Desk', role: 'engineer', text: res.message, status: 'error' });
        return;
      }
      pushRealmLog(room, realm, { sender: 'Mayor Desk', role: 'director', text: res.message, status: 'ok' });
      if (action === 'beach_bonfire') {
        recordTopCitizensConversation(room, realm, {
          topic: 'Beach bonfire night by the shore',
          sentiment: 1,
          type: 'celebration',
          value: 5,
          location: 'Shoreline Bonfire',
          pressureAtTime: realm.economy.pollution?.pressureIndex ?? 14,
        });
      }
      sendRealmScoped(room, {
        type: 'realm:fx' as unknown as ServerToClientMessage['type'],
        payload: {
          ownerId: realm.ownerId,
          x: 0,
          z: 0,
          color: action === 'plant_grove' ? '#34D399' : action === 'beach_bonfire' ? '#FBBF24' : '#38BDF8',
        },
      });
      broadcastRealm();
      break;
    }

    case 'realm:citizen_events': {
      // At most one batch per second per player, and only into the sender's own city
      const now = Date.now();
      const last = room.lastCitizenEventAt.get(player.id) ?? 0;
      if (now - last < 1000) return;
      room.lastCitizenEventAt.set(player.id, now);
      const ledger = getCitizenLedger(room, realm.ownerId);
      seedCitizens(ledger, sanitizeSeeds(payload.seed), now);
      recordConversations(ledger, sanitizeReports(payload.events), now);
      sendCitizenRanks(room, realm.ownerId);
      return;
    }

    case 'realm:citizen_file': {
      const citizenId = String(payload.citizenId || '');
      const record = getCitizenLedger(room, realm.ownerId)[citizenId] ?? null;
      const ws = room.sockets.get(player.id);
      if (ws) {
        sendJson(ws, {
          type: 'realm:citizen_file' as unknown as ServerToClientMessage['type'],
          payload: { ownerId: realm.ownerId, citizenId, record },
        });
      }
      return;
    }

    case 'realm:regenerate': {
      const now = Date.now();
      const last = room.lastRegenerateAt.get(player.id) ?? 0;
      if (now - last < REGENERATE_COOLDOWN_MS) {
        const wait = Math.ceil((REGENERATE_COOLDOWN_MS - (now - last)) / 1000);
        pushRealmLog(room, realm, { sender: 'Royal Architect', role: 'architect', text: `You can make a new city again in ${wait} seconds.`, status: 'error' });
        return;
      }
      room.lastRegenerateAt.set(player.id, now);
      // Keep the old city for a while so the player can undo
      room.replacedRealms.set(player.id, {
        realm,
        citizens: room.citizens.get(player.id),
        until: now + REGENERATE_UNDO_MS,
      });
      room.citizens.delete(player.id);
      const salt = Math.floor(Math.random() * 100000);
      const next = createUniquePlayerRealm(player.id, player.name, player.color, room.roomId, salt);
      next.ownerLastSeenAt = now;
      room.realms.set(player.id, next);
      realm = next;
      broadcastRealm();
      sendCitizenRanks(room, player.id);
      const ws = room.sockets.get(player.id);
      if (ws) {
        sendJson(ws, {
          type: 'realm:regenerated' as unknown as ServerToClientMessage['type'],
          payload: { ownerId: player.id, undoSeconds: REGENERATE_UNDO_MS / 1000 },
        });
      }
      break;
    }

    case 'realm:undo_regenerate': {
      const saved = room.replacedRealms.get(player.id);
      room.replacedRealms.delete(player.id);
      if (!saved || saved.until < Date.now()) {
        pushRealmLog(room, realm, { sender: 'Royal Architect', role: 'architect', text: 'Your previous city can no longer be restored.', status: 'error' });
        return;
      }
      saved.realm.ownerLastSeenAt = Date.now();
      room.realms.set(player.id, saved.realm);
      if (saved.citizens) room.citizens.set(player.id, saved.citizens);
      else room.citizens.delete(player.id);
      realm = saved.realm;
      broadcastRealm();
      sendCitizenRanks(room, player.id);
      pushRealmLog(room, realm, { sender: 'Royal Architect', role: 'architect', text: `Restored ${realm.realmName}.`, status: 'ok' });
      break;
    }

    case 'realm:chat': {
      const text = String(payload.text || '').trim().slice(0, 320);
      if (!text) return;
      pushRealmLog(room, realm, { sender: player.name, text, status: 'info' });
      if (room.realmBusy.has(realm.ownerId)) {
        pushRealmLog(room, realm, { sender: 'Creative Director', role: 'director', text: 'Your royal council is still executing the previous decree.', status: 'info' });
        return;
      }
      const decision = aiBudget.check(player.id);
      if (!decision.ok) {
        pushRealmLog(room, realm, { sender: 'Creative Director', role: 'director', text: describeRefusal(decision), status: 'info' });
        const ownerSocket = room.sockets.get(player.id);
        if (ownerSocket) {
          sendJson(ownerSocket, {
            type: 'realm:busy' as unknown as ServerToClientMessage['type'],
            payload: {
              ownerId: realm.ownerId,
              busy: false,
              cooldownSeconds: decision.waitSeconds,
              limitReason: decision.reason,
            },
          });
        }
        return;
      }
      aiBudget.record(player.id);
      room.realmBusy.add(realm.ownerId);
      sendRealmScoped(room, {
        type: 'realm:busy' as unknown as ServerToClientMessage['type'],
        payload: { ownerId: realm.ownerId, busy: true, cooldownSeconds: aiBudget.cooldownSeconds(player.id) },
      });

      const activeRealm = realm;
      const requestedBy = player.id;
      const startedAt = Date.now();
      void (async () => {
        let outcome = 'ok';
        try {
          const plan = await runRealmOrchestrator(activeRealm, text, room.continent);
          if (plan.newRealmName) activeRealm.realmName = plan.newRealmName;
          if (plan.biome) activeRealm.biome = plan.biome as RealmBiome;
          if (typeof plan.taxRate === 'number') activeRealm.economy.taxRate = plan.taxRate;
          if (plan.rations) activeRealm.economy.rations = plan.rations as RationPolicy;

          pushRealmLog(room, activeRealm, { sender: 'Creative Director', role: 'director', text: plan.directorDecree, status: 'ok' });

          let builtCount = 0;
          for (const bp of plan.buildingsToConstruct) {
            const def = BUILDING_CATALOG[bp.kind];
            if (!def || !canAfford(activeRealm.economy.resources, def.cost)) continue;
            let px = bp.x;
            let pz = bp.z;
            if (!isPlacementValid(activeRealm, bp.kind, px, pz)) {
              let found = false;
              for (let step = 1; step <= 24; step++) {
                const ang = step * 0.85;
                const rad = 12 + step * 1.35;
                const tx = Math.cos(ang) * rad;
                const tz = Math.sin(ang) * rad;
                if (isPlacementValid(activeRealm, bp.kind, tx, tz)) {
                  px = tx;
                  pz = tz;
                  found = true;
                  break;
                }
              }
              if (!found) continue;
            }
            spendResources(activeRealm.economy.resources, def.cost);
            const nb: RealmBuilding = {
              id: makeId('rb'),
              kind: bp.kind,
              x: Number(px.toFixed(2)),
              z: Number(pz.toFixed(2)),
              rotation: bp.rotation ?? Math.atan2(-px, -pz),
              level: 1,
              builtBy: 'Royal Architect',
              builtAt: Date.now(),
            };
            activeRealm.buildings.push(nb);
            builtCount += 1;
            sendRealmScoped(room, {
              type: 'realm:fx' as unknown as ServerToClientMessage['type'],
              payload: { ownerId: activeRealm.ownerId, x: nb.x, z: nb.z, color: def.accentColor },
            });
          }

          if (plan.upgradeKeep) {
            const keep = activeRealm.buildings.find((b) => b.kind === 'keep');
            if (keep && keep.level < 3) {
              const upCost = getUpgradeCost('keep', keep.level);
              if (canAfford(activeRealm.economy.resources, upCost)) {
                spendResources(activeRealm.economy.resources, upCost);
                keep.level += 1;
                sendRealmScoped(room, {
                  type: 'realm:fx' as unknown as ServerToClientMessage['type'],
                  payload: { ownerId: activeRealm.ownerId, x: keep.x, z: keep.z, color: '#FBBF24' },
                });
              }
            }
          }

          computeRealmMetrics(activeRealm, room.continent);
          sendRealmScoped(room, {
            type: 'realm:update' as unknown as ServerToClientMessage['type'],
            payload: { realm: activeRealm },
          });
          broadcastContinent(room);

          pushRealmLog(room, activeRealm, {
            sender: 'Royal Architect',
            role: 'architect',
            text: `${plan.architectNote}${builtCount > 0 ? ` (${builtCount} constructed)` : ''}`,
            status: 'ok',
          });
          pushRealmLog(room, activeRealm, { sender: 'Logistics Steward', role: 'engineer', text: plan.stewardNote, status: 'ok' });
          pushRealmLog(room, activeRealm, { sender: 'Defense & QA Lead', role: 'qa', text: plan.qaNote, status: 'ok' });
        } catch (err) {
          outcome = 'failed';
          const message = err instanceof Error ? err.message : 'Royal Orchestrator failed.';
          pushRealmLog(room, activeRealm, { sender: 'Royal Orchestrator', text: message, status: 'error' });
        } finally {
          const usage = aiBudget.usageToday();
          console.log(
            `[ai] gemini call player=${requestedBy} room=${room.roomId} ms=${Date.now() - startedAt} ${outcome} (server total today ${usage.global})`
          );
          markRoomDirty(room);
          room.realmBusy.delete(activeRealm.ownerId);
          sendRealmScoped(room, {
            type: 'realm:busy' as unknown as ServerToClientMessage['type'],
            payload: { ownerId: activeRealm.ownerId, busy: false, cooldownSeconds: aiBudget.cooldownSeconds(requestedBy) },
          });
        }
      })();
      break;
    }
  }
}

async function startServer(): Promise<void> {
  roomStore = await createRoomStoreFromEnv();
  aiBudget = new AiBudget(aiBudgetOptionsFromEnv(), roomStore);
  await aiBudget.load();
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', async (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:join') {
        const roomId = String(msg.payload?.roomId || 'studio-1');
        let room: RoomState;
        try {
          room = await getOrCreateRoom(roomId);
        } catch (err) {
          const message = err instanceof RoomLimitError ? err.message : 'Could not open this city right now.';
          if (!(err instanceof RoomLimitError)) console.error('[rooms] join failed:', err);
          sendJson(ws, { type: 'error', payload: { code: 'room_unavailable', message } });
          ws.close();
          return;
        }
        if (ws.readyState !== WebSocket.OPEN) return;
        const requestedId = String(msg.payload?.playerId || '');
        const playerId = PLAYER_ID_PATTERN.test(requestedId) ? requestedId : makeId('p');
        const name = String(msg.payload?.name || 'Builder').replace(/[<>]/g, '').slice(0, 20) || 'Builder';
        const color =
          typeof msg.payload?.color === 'string' && HEX_COLOR_PATTERN.test(msg.payload.color)
            ? msg.payload.color
            : PRESET_COLORS[room.players.size % PRESET_COLORS.length];

        // Only the device holding this player's secret token may join as them
        const knownToken = room.tokens.get(playerId);
        let issuedToken: string | null = null;
        if (knownToken) {
          if (!tokensMatch(knownToken, msg.payload?.token)) {
            sendJson(ws, {
              type: 'error',
              payload: { code: 'auth_refused', message: 'This city belongs to another device.' },
            });
            ws.close();
            return;
          }
        } else {
          issuedToken = createPlayerToken();
          room.tokens.set(playerId, issuedToken);
        }

        // Detach any prior socket for this playerId (same owner reconnecting from a new tab)
        const prevSocket = room.sockets.get(playerId);
        if (prevSocket && prevSocket !== ws) {
          prevSocket.close();
        }

        const existing = room.players.get(playerId);
        const player: PlayerRecord = existing
          ? { ...existing, name, color, lastSeen: Date.now() }
          : { id: playerId, name, color, lastSeen: Date.now() };

        room.players.set(playerId, player);
        room.sockets.set(playerId, ws);
        room.emptySince = null;
        socketMeta.set(ws, { roomId: room.roomId, playerId });

        // Ensure every joining player gets their own unique 3D castle realm
        let realm = room.realms.get(playerId);
        if (!realm) {
          realm = createUniquePlayerRealm(playerId, player.name, player.color, room.roomId, 0);
          room.realms.set(playerId, realm);
        } else {
          realm.ownerName = player.name;
          realm.bannerColor = player.color;
        }
        realm.ownerLastSeenAt = Date.now();
        realm.away = false;

        if (issuedToken) {
          sendJson(ws, {
            type: 'auth:token' as unknown as ServerToClientMessage['type'],
            payload: { roomId: room.roomId, playerId, token: issuedToken },
          });
        }
        recalculateContinent(room.continent, Array.from(room.realms.values()));
        sendJson(ws, {
          type: 'realm:init' as unknown as ServerToClientMessage['type'],
          payload: {
            realms: Array.from(room.realms.values()).map((r) => (r.ownerId === playerId ? r : realmSummary(r))),
            ownerId: playerId,
            continent: room.continent,
          },
        });
        broadcastContinent(room);
        sendCitizenRanks(room, playerId);
        markRoomDirty(room);
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;
      player.lastSeen = Date.now();

      const rawType = String((msg as unknown as { type: string }).type);
      if (!rawType.startsWith('realm:')) return;
      handleRealmMessage(room, player, rawType, msg.payload || {});
      markRoomDirty(room);
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      if (room.sockets.get(meta.playerId) === ws) {
        room.sockets.delete(meta.playerId);
        room.players.delete(meta.playerId);
        room.viewing.delete(meta.playerId);
        const realm = room.realms.get(meta.playerId);
        if (realm) realm.ownerLastSeenAt = Date.now();
        if (room.sockets.size === 0) room.emptySince = Date.now();
        markRoomDirty(room);
      }
    });
  });

  // Authoritative Castle Economy & Continental Growth tick every 2.0 seconds
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.players.size === 0) continue;

      for (const realm of room.realms.values()) {
        // Pause human cities whose owner has been offline for a long time
        if (!realm.isAi && !room.sockets.has(realm.ownerId)) {
          const lastSeen = realm.ownerLastSeenAt ?? realm.lastTickAt ?? 0;
          const away = now - lastSeen > OWNER_AWAY_MS;
          realm.away = away;
          if (away) continue;
        }
        const positiveCommsPct = cityPositiveCommsPct(room.citizens.get(realm.ownerId));
        // Gentle dynamic market demand wave per realm
        const wave = Math.sin(now * 0.00018 + realm.seed * 0.01) * 0.22;
        realm.economy.marketIndex = Number((1.0 + wave + Math.min(0.18, realm.buildings.length * 0.015)).toFixed(2));
        computeRealmMetrics(realm, room.continent);

        // Initialize & tick Stagnation Pressure AI + Noise/Damage/Anger Pollution + Neighborhood Vibe for human realms
        if (!realm.isAi) {
          if (!realm.economy.stagnation) {
            realm.economy.stagnation = createInitialStagnationState(realm);
          }
          if (!realm.economy.neighborhood) {
            realm.economy.neighborhood = createInitialNeighborhoodState(realm);
          }
          const basePol = computePollutionMetrics(
            realm,
            Math.max(85, 165 - realm.buildings.length * 4),
            Math.min(24, Math.max(4, realm.buildings.length * 2) + realm.economy.neighborhood.grovesPlanted * 5),
            realm.economy.stagnation.level,
            positiveCommsPct
          );
          const nbMods = getNeighborhoodModifiers(realm.economy.neighborhood);
          const noise = Math.max(0, Math.min(100, Math.round(basePol.noise + nbMods.noiseAdd)));
          const damage = Math.max(0, Math.min(100, Math.round(basePol.damage + nbMods.damageAdd)));
          const anger = Math.max(0, Math.min(100, Math.round(basePol.anger + nbMods.angerAdd)));
          const pressureIndex = Math.round(noise * 0.35 + damage * 0.3 + anger * 0.35);
          const level: typeof basePol.level =
            pressureIndex >= 72 ? 'critical' : pressureIndex >= 50 ? 'elevated' : pressureIndex >= 28 ? 'moderate' : 'calm';
          const pol = { noise, damage, anger, pressureIndex, treeMitigation: basePol.treeMitigation, level };
          realm.economy.pollution = pol;

          const nbRes = tickNeighborhoodSystem(realm, realm.economy.neighborhood, 2.0, pol, positiveCommsPct);
          if (nbRes.spawned) {
            const entry: RealmLogEntry = {
              id: makeId('rlog'),
              t: now,
              sender: 'Neighborhood',
              role: nbRes.spawned.positive ? 'director' : 'qa',
              status: nbRes.spawned.positive ? 'ok' : 'info',
              text: `${nbRes.spawned.title}: ${nbRes.spawned.desc}`,
            };
            realm.log.push(entry);
            if (realm.log.length > 60) realm.log.shift();
          }

          const stagRes = tickStagnationSystem(realm, realm.economy.stagnation, 2.0, pol, positiveCommsPct);
          if (stagRes.completedTask) {
            const entry: RealmLogEntry = {
              id: makeId('rlog'),
              t: now,
              sender: 'Director',
              role: 'director',
              status: 'ok',
              text: `Cleared "${stagRes.completedTask.title}" (Tier ${stagRes.completedTask.tier}). Growth grant awarded!`,
            };
            realm.log.push(entry);
            if (realm.log.length > 60) realm.log.shift();
          } else if (stagRes.stalled) {
            const entry: RealmLogEntry = {
              id: makeId('rlog'),
              t: now,
              sender: 'QA Monitor',
              role: 'qa',
              status: 'error',
              text: `Stagnation surge! Active task timed out — resource drag rising.`,
            };
            realm.log.push(entry);
            if (realm.log.length > 60) realm.log.shift();
          }
        }

        const dragMult = realm.isAi ? 1.0 : (realm.economy.stagnation?.dragMult ?? 1.0);
        const r = realm.economy.resources;
        const cap = realm.economy.storageCap;
        for (const k of ALL_RESOURCE_KEYS) {
          const adjRate = realm.economy.rates[k] > 0
            ? Math.round(realm.economy.rates[k] * dragMult)
            : realm.economy.rates[k];
          r[k] = Math.max(0, Math.min(cap[k], Math.round(r[k] + adjRate)));
        }

        // Live island tree lumber extraction & Sylva regrowth replenishment
        if (typeof realm.economy.islandTreeStock !== 'number') {
          realm.economy.islandTreeStock = 210;
        }
        const millCount = realm.buildings.filter((b) => b.kind === 'lumber' || b.kind === 'factory').length;
        const extracted = Math.min(Math.max(0, millCount * 2), Math.max(0, realm.economy.islandTreeStock - 25));
        const groves = realm.economy.neighborhood?.grovesPlanted ?? 0;
        const naturalRegrowth = 2 + Math.min(4, Math.floor(groves * 0.8));
        realm.economy.islandTreeStock = Math.max(
          25,
          Math.min(340, Math.round(realm.economy.islandTreeStock - extracted + naturalRegrowth))
        );
        realm.economy.lumberExtractedTotal = (realm.economy.lumberExtractedTotal ?? 0) + extracted;

        // Abundant unique island specialty resource accumulation & live market price swing
        if (!realm.economy.specialty) {
          realm.economy.specialty = createIslandSpecialty(realm.seed, Boolean(realm.isAi));
        }
        const spec = realm.economy.specialty;
        const specMeta = SPECIALTY_META[spec.key];
        const dockBoost = realm.buildings.filter((b) => b.kind === 'dock' || b.kind === 'market').length;
        spec.ratePerTick = Math.max(4, Math.round((6 + dockBoost * 2) * dragMult));
        spec.stock = Math.min(999, spec.stock + spec.ratePerTick);
        spec.unitPrice = Number(
          Math.max(1.8, specMeta.basePrice * realm.economy.marketIndex).toFixed(2)
        );

        // Population grows with food distribution priority & living quarters capacity
        const housingWellFed = (realm.economy.foodFlow?.housingFedRatio ?? 1) >= 0.75;
        const growthBoost = realm.economy.foodPriority === 'growth_first' && r.food > 35 ? 2 : 1;
        if (realm.economy.rates.food >= 0 && housingWellFed && realm.economy.population < realm.economy.popCap && r.food > 18) {
          realm.economy.population = Math.min(realm.economy.popCap, realm.economy.population + growthBoost);
        } else if (r.food <= 0 && realm.economy.population > 6) {
          realm.economy.population -= 1;
        }

        // Autonomous AI communities expand gradually alongside human players
        if (realm.isAi) {
          tickAiCommunity(realm, now);
        }

        realm.lastTickAt = now;
        realm.economy.history.push({
          t: now,
          gold: r.gold,
          prosperity: realm.economy.prosperity,
          morale: realm.economy.morale,
        });
        if (realm.economy.history.length > 36) realm.economy.history.shift();
      }
      recalculateContinent(room.continent, Array.from(room.realms.values()));
      markRoomDirty(room);
      room.tickCount += 1;
      sendCityStates(room, room.tickCount % 5 === 1);
    }
  }, 2000);

  // Save changed cities every 10 seconds, and everything on shutdown
  setInterval(() => {
    void saveDirtyRooms();
  }, 10_000);

  // Save and unload rooms nobody has been in for a while; they reload on the next join
  setInterval(() => {
    const now = Date.now();
    for (const room of Array.from(rooms.values())) {
      for (const [ownerId, replaced] of room.replacedRealms) {
        if (replaced.until < now) room.replacedRealms.delete(ownerId);
      }
      if (room.sockets.size > 0 || room.realmBusy.size > 0) continue;
      if (room.emptySince === null || now - room.emptySince < ROOM_IDLE_UNLOAD_MS) continue;
      void (async () => {
        await saveRoomNow(room);
        if (room.sockets.size === 0 && !dirtyRooms.has(room.roomId) && rooms.get(room.roomId) === room) {
          rooms.delete(room.roomId);
        }
      })();
    }
  }, Math.min(60_000, ROOM_IDLE_UNLOAD_MS));

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[rooms] ${signal} received, saving ${rooms.size} room(s)...`);
    for (const room of rooms.values()) markRoomDirty(room);
    await saveDirtyRooms();
    await aiBudget.flush();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still emits an unconditional transport.connect() to port 24678
    // in middlewareMode even when hmr/ws are false, which throws
    // "WebSocket closed without opened." behind reverse proxies.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AIM Community server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AIM Community server:', err);
  process.exit(1);
});
