import type { RealmActionType, ServerToClientMessage } from '../src/shared/types.ts';
import {
  BUILDING_CATALOG,
  CONTINENTAL_TECHS,
  SPECIALTY_META,
  type BuildingKind,
  type CivicActionKind,
  type DisturbanceResolution,
  type PlayerRealm,
  type RationPolicy,
  type RealmBiome,
  type RealmBuilding,
  type ResourceKey,
} from '../src/shared/realmTypes.ts';
import {
  ALL_RESOURCE_KEYS,
  canAfford,
  computeBarterQuote,
  computeRealmMetrics,
  computeSpecialtySwapQuote,
  computeSpecialtyToResourceQuote,
  createIslandSpecialty,
  createUniquePlayerRealm,
  getRealmGroundHeight,
  getUpgradeCost,
  spendResources,
} from '../src/shared/realmGenerator.ts';
import {
  applyCivicAction,
  createInitialNeighborhoodState,
  resolveDisturbanceAction,
} from '../src/shared/neighborhoodSystem.ts';
import { runRealmOrchestrator } from './realmOrchestrator.ts';
import { describeRefusal } from './aiBudget.ts';
import {
  listRanks,
  recordConversations,
  sanitizeReports,
  sanitizeSeeds,
  seedCitizens,
  type ConversationReport,
} from './citizenLedger.ts';
import {
  REGENERATE_COOLDOWN_MS,
  REGENERATE_UNDO_MS,
  aiBudget,
  broadcastContinent,
  getCitizenLedger,
  makeId,
  markRoomDirty,
  pushRealmLog,
  sendCitizenRanks,
  sendCityStates,
  sendJson,
  sendRealmScoped,
  type PlayerRecord,
  type RoomState,
} from './rooms.ts';

/** What every realm:* handler gets. Handlers only ever change the sender's own city, or a trade partner's. */
export interface RealmActionContext {
  room: RoomState;
  player: PlayerRecord;
  payload: Record<string, unknown>;
  /** The sender's own city. A handler that replaces it sets ctx.realm too. */
  realm: PlayerRealm;
  /** Recomputes the sender's city and sends it to its owner and viewers, then the continent. */
  broadcastRealm: () => void;
}

export function isPlacementValid(realm: PlayerRealm, kind: BuildingKind, x: number, z: number): boolean {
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

/** Records one conversation between the two highest-ranked citizens of a city, if it has two. */
export function recordTopCitizensConversation(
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

function handleView(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
      type: 'realm:update',
      payload: { realm: target },
    });
  }
  return;
}

function handleBuild(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const kind = String(payload.kind || '') as BuildingKind;
  const x = Number(payload.x);
  const z = Number(payload.z);
  const rotation = typeof payload.rotation === 'number' ? payload.rotation : 0;
  const def = BUILDING_CATALOG[kind];
  if (!def || kind === 'keep' || !Number.isFinite(x) || !Number.isFinite(z)) return;
  if (!canAfford(realm.economy.resources, def.cost)) {
    pushRealmLog(room, realm, {
      sender: 'Treasury Steward',
      role: 'engineer',
      text: `Not enough resources to build ${def.name}.`,
      status: 'error',
    });
    return;
  }
  if (!isPlacementValid(realm, kind, x, z)) {
    pushRealmLog(room, realm, {
      sender: 'Defense & QA Lead',
      role: 'qa',
      text: `Invalid plot for ${def.name}: choose clear dry ground${kind === 'dock' ? ' or shoreline' : ''}.`,
      status: 'error',
    });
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
    type: 'realm:fx',
    payload: { ownerId: realm.ownerId, x: building.x, z: building.z, color: def.accentColor },
  });
  pushRealmLog(room, realm, {
    sender: player.name,
    text:
      newcomers > 0 ? `Constructed ${def.name} — ${newcomers} arriving tenants moving in!` : `Constructed ${def.name}.`,
    status: 'ok',
  });
}

function handleUpgrade(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const bid = String(payload.buildingId || '');
  const b = realm.buildings.find((item) => item.id === bid);
  if (!b || b.level >= 3) return;
  const cost = getUpgradeCost(b.kind, b.level);
  if (!canAfford(realm.economy.resources, cost)) {
    pushRealmLog(room, realm, {
      sender: 'Treasury Steward',
      role: 'engineer',
      text: `Insufficient resources to upgrade ${BUILDING_CATALOG[b.kind].name}.`,
      status: 'error',
    });
    return;
  }
  spendResources(realm.economy.resources, cost);
  b.level += 1;
  broadcastRealm();
  sendRealmScoped(room, {
    type: 'realm:fx',
    payload: { ownerId: realm.ownerId, x: b.x, z: b.z, color: '#FBBF24' },
  });
  pushRealmLog(room, realm, {
    sender: 'Royal Architect',
    role: 'architect',
    text: `Upgraded ${BUILDING_CATALOG[b.kind].name} to Level ${b.level}!`,
    status: 'ok',
  });
}

function handleDemolish(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
  pushRealmLog(room, realm, {
    sender: player.name,
    text: `Demolished ${BUILDING_CATALOG[b.kind].name} (50% refunded).`,
    status: 'info',
  });
}

function handlePolicy(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
}

function handleWorkers(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
}

function handleToggleAutoWorkers(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
}

function handleSellSpecialty(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
}

function handleTradeSpecialty(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
      type: 'realm:update',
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
      type: 'realm:update',
      payload: { realm: target },
    });
    pushRealmLog(room, realm, {
      sender: 'Treasury Steward',
      role: 'engineer',
      text: `Traded ${amount} ${myMeta.label} with ${target.realmName} for ${quote.receiveAmount} ${wantResource}!`,
      status: 'ok',
    });
  }
}

function handleTrade(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
      pushRealmLog(room, realm, {
        sender: 'Treasury Steward',
        role: 'engineer',
        text: `Sold ${amount} ${resource} at market (${rate.toFixed(2)}x) for ${payout} gold.`,
        status: 'ok',
      });
    } else {
      const costGold = Math.round((amount * unitVal[resource] * 1.15 * rate) / chartBonus);
      if (realm.economy.resources.gold < costGold) return;
      realm.economy.resources.gold -= costGold;
      realm.economy.resources[resource] = Math.min(
        realm.economy.storageCap[resource],
        realm.economy.resources[resource] + amount
      );
      room.continent.totalTrades += 1;
      broadcastRealm();
      pushRealmLog(room, realm, {
        sender: 'Treasury Steward',
        role: 'engineer',
        text: `Bought ${amount} ${resource} for ${costGold} gold.`,
        status: 'ok',
      });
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
    type: 'realm:update',
    payload: { realm: target },
  });
  pushRealmLog(room, realm, {
    sender: 'Treasury Steward',
    role: 'engineer',
    text: `Sent a caravan with ${amount} ${resource} to ${target.realmName}. (+4 trust)`,
    status: 'ok',
  });
  pushRealmLog(room, target, {
    sender: 'Creative Director',
    role: 'director',
    text: `Received ${amount} ${resource} caravan from ${realm.realmName}!`,
    status: 'ok',
  });
}

function handleBarter(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const targetOwnerId = String(payload.targetOwnerId || '');
  const giveResource = String(payload.giveResource || 'wood') as ResourceKey;
  const wantResource = String(payload.wantResource || 'ore') as ResourceKey;
  const giveAmount = Math.max(4, Math.min(300, Math.round(Number(payload.giveAmount) || 20)));
  if (!ALL_RESOURCE_KEYS.includes(giveResource) || !ALL_RESOURCE_KEYS.includes(wantResource)) return;
  if (giveResource === wantResource) return;

  const target = room.realms.get(targetOwnerId);
  if (!target || target.ownerId === realm.ownerId) return;
  if (realm.economy.resources[giveResource] < giveAmount) {
    pushRealmLog(room, realm, {
      sender: 'Treasury Steward',
      role: 'engineer',
      text: `Need ${giveAmount} ${giveResource} to dispatch that barter caravan.`,
      status: 'error',
    });
    return;
  }

  const quote = computeBarterQuote(giveResource, giveAmount, wantResource, target, room.continent);
  if (target.economy.resources[wantResource] < quote.receiveAmount) {
    pushRealmLog(room, realm, {
      sender: 'Treasury Steward',
      role: 'engineer',
      text: `${target.realmName} only has ${Math.floor(target.economy.resources[wantResource])} ${wantResource} stocked right now.`,
      status: 'error',
    });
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
    type: 'realm:update',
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
}

function handleUnlockTech(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const techId = String(payload.techId || '');
  const tech = CONTINENTAL_TECHS.find((t) => t.id === techId);
  if (!tech) return;
  if (room.continent.unlockedTechs.includes(techId)) return;
  if (room.continent.totalTrades < tech.minTrades) {
    pushRealmLog(room, realm, {
      sender: 'Creative Director',
      role: 'director',
      text: `Need ${tech.minTrades} continental trades to unlock ${tech.name}.`,
      status: 'error',
    });
    return;
  }
  if (!canAfford(realm.economy.resources, tech.cost)) {
    pushRealmLog(room, realm, {
      sender: 'Treasury Steward',
      role: 'engineer',
      text: `Insufficient treasury or tools to unlock ${tech.name}.`,
      status: 'error',
    });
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
}

function handleResolveDisturbance(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
      type: 'realm:fx',
      payload: {
        ownerId: realm.ownerId,
        x: res.disturbance.x,
        z: res.disturbance.z,
        color: action === 'quiet_hours' ? '#38BDF8' : '#34D399',
      },
    });
  }
  if (typeof res.sentimentBoost === 'number' && res.sentimentBoost !== 0) {
    recordTopCitizensConversation(room, realm, {
      topic:
        action === 'welcome'
          ? 'Coastal welcome gathering'
          : action === 'mediate'
            ? 'Mayor mediated noise issue'
            : 'Strict quiet hours notice',
      sentiment: res.sentimentBoost > 0 ? 1 : -1,
      type: action === 'welcome' ? 'celebration' : action === 'mediate' ? 'friendly' : 'complaint',
      value: res.sentimentBoost > 0 ? 4 : -2,
      location: 'Coastal Courtyard',
      pressureAtTime: realm.economy.pollution?.pressureIndex ?? 18,
    });
  }
  broadcastRealm();
}

function handleCivicAction(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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
    type: 'realm:fx',
    payload: {
      ownerId: realm.ownerId,
      x: 0,
      z: 0,
      color: action === 'plant_grove' ? '#34D399' : action === 'beach_bonfire' ? '#FBBF24' : '#38BDF8',
    },
  });
  broadcastRealm();
}

function handleCitizenEvents(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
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

function handleCitizenFile(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const citizenId = String(payload.citizenId || '');
  const record = getCitizenLedger(room, realm.ownerId)[citizenId] ?? null;
  const ws = room.sockets.get(player.id);
  if (ws) {
    sendJson(ws, {
      type: 'realm:citizen_file',
      payload: { ownerId: realm.ownerId, citizenId, record },
    });
  }
  return;
}

function handleRegenerate(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  let realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const now = Date.now();
  const last = room.lastRegenerateAt.get(player.id) ?? 0;
  if (now - last < REGENERATE_COOLDOWN_MS) {
    const wait = Math.ceil((REGENERATE_COOLDOWN_MS - (now - last)) / 1000);
    pushRealmLog(room, realm, {
      sender: 'Royal Architect',
      role: 'architect',
      text: `You can make a new city again in ${wait} seconds.`,
      status: 'error',
    });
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
  realm = ctx.realm = next;
  broadcastRealm();
  sendCitizenRanks(room, player.id);
  const ws = room.sockets.get(player.id);
  if (ws) {
    sendJson(ws, {
      type: 'realm:regenerated',
      payload: { ownerId: player.id, undoSeconds: REGENERATE_UNDO_MS / 1000 },
    });
  }
}

function handleUndoRegenerate(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  let realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const saved = room.replacedRealms.get(player.id);
  room.replacedRealms.delete(player.id);
  if (!saved || saved.until < Date.now()) {
    pushRealmLog(room, realm, {
      sender: 'Royal Architect',
      role: 'architect',
      text: 'Your previous city can no longer be restored.',
      status: 'error',
    });
    return;
  }
  saved.realm.ownerLastSeenAt = Date.now();
  room.realms.set(player.id, saved.realm);
  if (saved.citizens) room.citizens.set(player.id, saved.citizens);
  else room.citizens.delete(player.id);
  realm = ctx.realm = saved.realm;
  broadcastRealm();
  sendCitizenRanks(room, player.id);
  pushRealmLog(room, realm, {
    sender: 'Royal Architect',
    role: 'architect',
    text: `Restored ${realm.realmName}.`,
    status: 'ok',
  });
}

function handleChat(ctx: RealmActionContext): void {
  const { room, player, payload } = ctx;
  const realm = ctx.realm;
  const broadcastRealm = ctx.broadcastRealm;
  const text = String(payload.text || '')
    .trim()
    .slice(0, 320);
  if (!text) return;
  pushRealmLog(room, realm, { sender: player.name, text, status: 'info' });
  if (room.realmBusy.has(realm.ownerId)) {
    pushRealmLog(room, realm, {
      sender: 'Creative Director',
      role: 'director',
      text: 'Your royal council is still executing the previous decree.',
      status: 'info',
    });
    return;
  }
  const decision = aiBudget.check(player.id);
  if (!decision.ok) {
    pushRealmLog(room, realm, {
      sender: 'Creative Director',
      role: 'director',
      text: describeRefusal(decision),
      status: 'info',
    });
    const ownerSocket = room.sockets.get(player.id);
    if (ownerSocket) {
      sendJson(ownerSocket, {
        type: 'realm:busy',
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
    type: 'realm:busy',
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

      pushRealmLog(room, activeRealm, {
        sender: 'Creative Director',
        role: 'director',
        text: plan.directorDecree,
        status: 'ok',
      });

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
          type: 'realm:fx',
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
              type: 'realm:fx',
              payload: { ownerId: activeRealm.ownerId, x: keep.x, z: keep.z, color: '#FBBF24' },
            });
          }
        }
      }

      computeRealmMetrics(activeRealm, room.continent);
      sendRealmScoped(room, {
        type: 'realm:update',
        payload: { realm: activeRealm },
      });
      broadcastContinent(room);

      pushRealmLog(room, activeRealm, {
        sender: 'Royal Architect',
        role: 'architect',
        text: `${plan.architectNote}${builtCount > 0 ? ` (${builtCount} constructed)` : ''}`,
        status: 'ok',
      });
      pushRealmLog(room, activeRealm, {
        sender: 'Logistics Steward',
        role: 'engineer',
        text: plan.stewardNote,
        status: 'ok',
      });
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
        type: 'realm:busy',
        payload: { ownerId: activeRealm.ownerId, busy: false, cooldownSeconds: aiBudget.cooldownSeconds(requestedBy) },
      });
    }
  })();
}

const REALM_ACTIONS: Record<RealmActionType, (ctx: RealmActionContext) => void> = {
  'realm:view': handleView,
  'realm:build': handleBuild,
  'realm:upgrade': handleUpgrade,
  'realm:demolish': handleDemolish,
  'realm:policy': handlePolicy,
  'realm:workers': handleWorkers,
  'realm:toggle_auto_workers': handleToggleAutoWorkers,
  'realm:sell_specialty': handleSellSpecialty,
  'realm:trade_specialty': handleTradeSpecialty,
  'realm:trade': handleTrade,
  'realm:barter': handleBarter,
  'realm:unlock_tech': handleUnlockTech,
  'realm:resolve_disturbance': handleResolveDisturbance,
  'realm:civic_action': handleCivicAction,
  'realm:citizen_events': handleCitizenEvents,
  'realm:citizen_file': handleCitizenFile,
  'realm:regenerate': handleRegenerate,
  'realm:undo_regenerate': handleUndoRegenerate,
  'realm:chat': handleChat,
};

/** Runs one realm:* message for a player, creating their city first if they have none. */
export function handleRealmMessage(
  room: RoomState,
  player: PlayerRecord,
  type: RealmActionType,
  payload: Record<string, unknown>
): void {
  let realm = room.realms.get(player.id);
  if (!realm) {
    realm = createUniquePlayerRealm(player.id, player.name, player.color, room.roomId, 0);
    room.realms.set(player.id, realm);
  }
  const ctx: RealmActionContext = {
    room,
    player,
    payload,
    realm,
    broadcastRealm: () => {
      computeRealmMetrics(ctx.realm, room.continent);
      sendRealmScoped(room, { type: 'realm:update', payload: { realm: ctx.realm } });
      broadcastContinent(room);
    },
  };
  REALM_ACTIONS[type](ctx);
}
