import type { RealmLogEntry } from '../src/shared/realmTypes.ts';
import { SPECIALTY_META } from '../src/shared/realmTypes.ts';
import {
  ALL_RESOURCE_KEYS,
  computeRealmMetrics,
  createIslandSpecialty,
  recalculateContinent,
  tickAiCommunity,
} from '../src/shared/realmGenerator.ts';
import {
  computePollutionMetrics,
  createInitialStagnationState,
  tickStagnationSystem,
} from '../src/shared/stagnationSystem.ts';
import {
  createInitialNeighborhoodState,
  getNeighborhoodModifiers,
  tickNeighborhoodSystem,
} from '../src/shared/neighborhoodSystem.ts';
import { positiveCommsPct as cityPositiveCommsPct } from './citizenLedger.ts';
import { OWNER_AWAY_MS, makeId, markRoomDirty, rooms, sendCityStates, type RoomState } from './rooms.ts';

/**
 * The authoritative economy tick, run every 2 seconds: resources, population, pollution,
 * neighborhood and stagnation for every city in every room with someone in it, then each
 * player's city state is sent.
 */
export function runEconomyTick(now = Date.now(), roomList: Iterable<RoomState> = rooms.values()): void {
  for (const room of roomList) {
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
          pressureIndex >= 72
            ? 'critical'
            : pressureIndex >= 50
              ? 'elevated'
              : pressureIndex >= 28
                ? 'moderate'
                : 'calm';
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
        const adjRate =
          realm.economy.rates[k] > 0 ? Math.round(realm.economy.rates[k] * dragMult) : realm.economy.rates[k];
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
      spec.unitPrice = Number(Math.max(1.8, specMeta.basePrice * realm.economy.marketIndex).toFixed(2));

      // Population grows with food distribution priority & living quarters capacity
      const housingWellFed = (realm.economy.foodFlow?.housingFedRatio ?? 1) >= 0.75;
      const growthBoost = realm.economy.foodPriority === 'growth_first' && r.food > 35 ? 2 : 1;
      if (
        realm.economy.rates.food >= 0 &&
        housingWellFed &&
        realm.economy.population < realm.economy.popCap &&
        r.food > 18
      ) {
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
}
