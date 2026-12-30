import {
  type CivicActionKind,
  type DisturbanceKind,
  type DisturbanceResolution,
  type NeighborhoodDisturbance,
  type NeighborhoodState,
  type NeighborhoodVibeLabel,
  type PlayerRealm,
  type PollutionMetrics,
  type ResourceBundle,
  type ResourceKey,
} from './realmTypes.ts';
import { canAfford, spendResources } from './realmGenerator.ts';

interface DisturbanceTemplate {
  kind: DisturbanceKind;
  title: string;
  desc: string;
  positive: boolean;
  severity: number;
  noiseDelta: number;
  damageDelta: number;
  angerDelta: number;
  vibeDelta: number;
  durationSec: number;
}

const DISTURBANCE_TEMPLATES: DisturbanceTemplate[] = [
  {
    kind: 'late_party',
    title: 'Balcony Bass Party',
    desc: 'New condo arrivals cranked speakers facing the bay.',
    positive: false,
    severity: 2,
    noiseDelta: 14,
    damageDelta: 2,
    angerDelta: 10,
    vibeDelta: -9,
    durationSec: 95,
  },
  {
    kind: 'moving_truck',
    title: 'Moving Van Jam',
    desc: 'Double-parked movers blocking coastal lanes & scraping curbs.',
    positive: false,
    severity: 2,
    noiseDelta: 11,
    damageDelta: 12,
    angerDelta: 7,
    vibeDelta: -7,
    durationSec: 85,
  },
  {
    kind: 'pet_scare',
    title: 'Sanctuary Crowd Rush',
    desc: 'Sightseers drifted too close to animal sanctuaries.',
    positive: false,
    severity: 1,
    noiseDelta: 7,
    damageDelta: 3,
    angerDelta: 9,
    vibeDelta: -6,
    durationSec: 80,
  },
  {
    kind: 'litter_wave',
    title: 'Boardwalk Litter',
    desc: 'Weekend crowd left cups & wrappers near the shore.',
    positive: false,
    severity: 2,
    noiseDelta: 3,
    damageDelta: 14,
    angerDelta: 8,
    vibeDelta: -8,
    durationSec: 90,
  },
  {
    kind: 'rent_rumor',
    title: 'Rent Rumor Thread',
    desc: 'New tenants debating rising coastal fees on balconies.',
    positive: false,
    severity: 3,
    noiseDelta: 5,
    damageDelta: 2,
    angerDelta: 15,
    vibeDelta: -12,
    durationSec: 100,
  },
  {
    kind: 'block_welcome',
    title: 'Warm Balcony Welcome',
    desc: 'New neighbors brought pastries & acoustic guitar vibes!',
    positive: true,
    severity: 1,
    noiseDelta: -3,
    damageDelta: 0,
    angerDelta: -8,
    vibeDelta: 12,
    durationSec: 75,
  },
];

export const CIVIC_ACTION_META: Record<
  CivicActionKind,
  {
    label: string;
    shortDesc: string;
    cost: Partial<ResourceBundle>;
    color: string;
  }
> = {
  plant_grove: {
    label: 'Plant Grove',
    shortDesc: '+5 coastal saplings away from buildings · cuts Noise & Anger',
    cost: { gold: 18, wood: 14 },
    color: '#34D399',
  },
  beach_bonfire: {
    label: 'Beach Bonfire',
    shortDesc: 'Boosts Vibe, citizen morale & sparks friendly chats',
    cost: { gold: 22, food: 18 },
    color: '#FBBF24',
  },
  repair_sweep: {
    label: 'Quiet Sweep',
    shortDesc: 'Repairs wear & hushes street noise for 45s',
    cost: { gold: 20, stone: 12 },
    color: '#38BDF8',
  },
};

export function classifyVibe(score: number): { label: NeighborhoodVibeLabel; color: string } {
  if (score >= 82) return { label: 'Tranquil', color: '#34D399' };
  if (score >= 66) return { label: 'Lively', color: '#38BDF8' };
  if (score >= 48) return { label: 'Buzzing', color: '#FBBF24' };
  if (score >= 30) return { label: 'Tense', color: '#FB923C' };
  return { label: 'Unruly', color: '#F43F5E' };
}

export function createInitialNeighborhoodState(realm: PlayerRealm): NeighborhoodState {
  const vibeScore = 76;
  const cls = classifyVibe(vibeScore);
  return {
    vibeScore,
    vibeLabel: cls.label,
    vibeColor: cls.color,
    harmony: 78,
    socialEnergy: 70,
    comfort: 76,
    activeDisturbances: [],
    disturbancesResolved: 0,
    welcomesHosted: 0,
    grovesPlanted: 0,
    bonfireBoostTimer: 0,
    sweepCalmTimer: 0,
    spawnCooldownSec: 26,
    lastPopSeen: realm.economy.population,
    lastBuildingCountSeen: realm.buildings.length,
  };
}

function makeDistId(): string {
  return `dist-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Picks a realistic coastal spot near a residential/district building for a disturbance beacon.
 */
function pickDisturbanceLocation(realm: PlayerRealm): { x: number; z: number; buildingId?: string } {
  const residential = realm.buildings.filter(
    (b) => b.kind === 'condo' || b.kind === 'house' || b.kind === 'quarters' || b.kind === 'farm' || b.kind === 'market' || b.kind === 'dock'
  );
  const pool = residential.length > 0 ? residential : realm.buildings;
  if (pool.length === 0) return { x: 8, z: 8 };
  const target = pool[Math.floor(Math.random() * pool.length)];
  const ang = Math.random() * Math.PI * 2;
  const off = 3.2 + Math.random() * 2.4;
  return {
    x: Number((target.x + Math.cos(ang) * off).toFixed(1)),
    z: Number((target.z + Math.sin(ang) * off).toFixed(1)),
    buildingId: target.id,
  };
}

export function spawnNewcomerDisturbance(
  realm: PlayerRealm,
  state: NeighborhoodState,
  forceKind?: DisturbanceKind
): NeighborhoodDisturbance | null {
  if (state.activeDisturbances.length >= 3) return null;

  let tpl: DisturbanceTemplate;
  if (forceKind) {
    tpl = DISTURBANCE_TEMPLATES.find((t) => t.kind === forceKind) ?? DISTURBANCE_TEMPLATES[0];
  } else {
    // 22% chance of a warm positive block welcome, 78% newcomer disturbance!
    const roll = Math.random();
    if (roll < 0.22) {
      tpl = DISTURBANCE_TEMPLATES.find((t) => t.kind === 'block_welcome')!;
    } else {
      const negatives = DISTURBANCE_TEMPLATES.filter((t) => !t.positive);
      tpl = negatives[Math.floor(Math.random() * negatives.length)];
    }
  }

  const loc = pickDisturbanceLocation(realm);
  const dist: NeighborhoodDisturbance = {
    id: makeDistId(),
    kind: tpl.kind,
    title: tpl.title,
    desc: tpl.desc,
    positive: tpl.positive,
    severity: tpl.severity,
    noiseDelta: tpl.noiseDelta,
    damageDelta: tpl.damageDelta,
    angerDelta: tpl.angerDelta,
    vibeDelta: tpl.vibeDelta,
    x: loc.x,
    z: loc.z,
    createdAt: Date.now(),
    timeRemainingSec: tpl.durationSec,
    timeLimitSec: tpl.durationSec,
    buildingId: loc.buildingId,
  };
  state.activeDisturbances.push(dist);
  return dist;
}

/**
 * Returns aggregate pollution & vibe deltas currently contributed by active disturbances & Mayor sweeps.
 */
export function getNeighborhoodModifiers(state?: NeighborhoodState | null): {
  noiseAdd: number;
  damageAdd: number;
  angerAdd: number;
  vibeAdd: number;
} {
  if (!state) return { noiseAdd: 0, damageAdd: 0, angerAdd: 0, vibeAdd: 0 };
  let noiseAdd = 0;
  let damageAdd = 0;
  let angerAdd = 0;
  let vibeAdd = 0;

  for (const d of state.activeDisturbances) {
    noiseAdd += d.noiseDelta;
    damageAdd += d.damageDelta;
    angerAdd += d.angerDelta;
    vibeAdd += d.vibeDelta;
  }

  if (state.sweepCalmTimer > 0) {
    noiseAdd -= 14;
    damageAdd -= 10;
    angerAdd -= 6;
  }
  if (state.bonfireBoostTimer > 0) {
    angerAdd -= 10;
    vibeAdd += 14;
  }
  return { noiseAdd, damageAdd, angerAdd, vibeAdd };
}

/**
 * Steps the Neighborhood Vibe & New People Disturbances simulation.
 */
export function tickNeighborhoodSystem(
  realm: PlayerRealm,
  state: NeighborhoodState,
  dtSec: number,
  pollution: PollutionMetrics,
  positiveCommsPct: number
): { spawned: NeighborhoodDisturbance | null; expired: NeighborhoodDisturbance[] } {
  if (state.bonfireBoostTimer > 0) state.bonfireBoostTimer = Math.max(0, state.bonfireBoostTimer - dtSec);
  if (state.sweepCalmTimer > 0) state.sweepCalmTimer = Math.max(0, state.sweepCalmTimer - dtSec);

  const expired: NeighborhoodDisturbance[] = [];
  for (let i = state.activeDisturbances.length - 1; i >= 0; i--) {
    const d = state.activeDisturbances[i];
    d.timeRemainingSec = Math.max(0, d.timeRemainingSec - dtSec);
    if (d.timeRemainingSec <= 0) {
      expired.push(d);
      state.activeDisturbances.splice(i, 1);
      // Ignored negative disturbance leaves a slight lingering morale sting
      if (!d.positive) {
        realm.economy.morale = Math.max(20, realm.economy.morale - 2);
      }
    }
  }

  // Trigger newcomers when population surges or new housing/buildings arrive!
  let spawned: NeighborhoodDisturbance | null = null;
  const popJump = realm.economy.population - state.lastPopSeen;
  const bldJump = realm.buildings.length - state.lastBuildingCountSeen;
  state.lastPopSeen = realm.economy.population;
  state.lastBuildingCountSeen = realm.buildings.length;

  state.spawnCooldownSec -= dtSec;
  if (bldJump > 0 && state.activeDisturbances.length < 3) {
    spawned = spawnNewcomerDisturbance(realm, state);
    state.spawnCooldownSec = 38;
  } else if (popJump >= 5 && state.activeDisturbances.length < 3) {
    spawned = spawnNewcomerDisturbance(realm, state);
    state.spawnCooldownSec = 40;
  } else if (state.spawnCooldownSec <= 0 && state.activeDisturbances.length < 2) {
    spawned = spawnNewcomerDisturbance(realm, state);
    state.spawnCooldownSec = 46 + Math.random() * 18;
  }

  // Recompute live Neighborhood Vibe pillars (0..100)
  const mods = getNeighborhoodModifiers(state);
  const harmony = Math.max(
    8,
    Math.min(100, Math.round(positiveCommsPct * 0.65 + (100 - pollution.anger) * 0.35 + (state.bonfireBoostTimer > 0 ? 10 : 0)))
  );
  const socialEnergy = Math.max(
    12,
    Math.min(100, Math.round(52 + Math.min(28, realm.economy.population * 0.45) + (state.bonfireBoostTimer > 0 ? 16 : 0) - Math.max(0, state.activeDisturbances.filter((d) => !d.positive).length * 7)))
  );
  const comfort = Math.max(
    8,
    Math.min(100, Math.round(100 - pollution.noise * 0.42 - pollution.damage * 0.36 + pollution.treeMitigation * 0.65))
  );

  const rawVibe = harmony * 0.38 + comfort * 0.36 + socialEnergy * 0.26 + mods.vibeAdd * 0.55;
  state.harmony = harmony;
  state.socialEnergy = socialEnergy;
  state.comfort = comfort;
  state.vibeScore = Math.max(0, Math.min(100, Math.round(state.vibeScore * 0.55 + rawVibe * 0.45)));
  const cls = classifyVibe(state.vibeScore);
  state.vibeLabel = cls.label;
  state.vibeColor = cls.color;

  return { spawned, expired };
}

export function resolveDisturbanceAction(
  realm: PlayerRealm,
  state: NeighborhoodState,
  disturbanceId: string,
  action: DisturbanceResolution
): { ok: boolean; message: string; disturbance?: NeighborhoodDisturbance; sentimentBoost?: 1 | 0 | -1 } {
  const idx = state.activeDisturbances.findIndex((d) => d.id === disturbanceId);
  if (idx === -1) {
    return { ok: false, message: 'Disturbance already cleared.' };
  }
  const dist = state.activeDisturbances[idx];
  const eco = realm.economy;

  if (action === 'mediate') {
    const cost: Partial<ResourceBundle> = { gold: 12 };
    if (!canAfford(eco.resources, cost)) {
      return { ok: false, message: 'Need 12 gold to mediate.' };
    }
    spendResources(eco.resources, cost);
    state.activeDisturbances.splice(idx, 1);
    state.disturbancesResolved += 1;
    state.vibeScore = Math.min(100, state.vibeScore + 7);
    eco.morale = Math.min(100, eco.morale + 3);
    const cls = classifyVibe(state.vibeScore);
    state.vibeLabel = cls.label;
    state.vibeColor = cls.color;
    return {
      ok: true,
      message: `Mediated "${dist.title}" (+7 Vibe, +3 morale).`,
      disturbance: dist,
      sentimentBoost: 1,
    };
  }

  if (action === 'quiet_hours') {
    state.activeDisturbances.splice(idx, 1);
    state.disturbancesResolved += 1;
    state.sweepCalmTimer = Math.max(state.sweepCalmTimer, 20);
    state.vibeScore = Math.min(100, state.vibeScore + (dist.positive ? -4 : 3));
    if (!dist.positive) eco.morale = Math.max(20, eco.morale - 1);
    const cls = classifyVibe(state.vibeScore);
    state.vibeLabel = cls.label;
    state.vibeColor = cls.color;
    return {
      ok: true,
      message: `Quiet hours called for "${dist.title}" (noise hushed 20s).`,
      disturbance: dist,
      sentimentBoost: dist.positive ? -1 : 0,
    };
  }

  // Host Welcome — turns either negative or positive events into community warmth!
  const cost: Partial<ResourceBundle> = { gold: 10, food: 10 };
  if (!canAfford(eco.resources, cost)) {
    return { ok: false, message: 'Need 10 gold & 10 food to host a welcome.' };
  }
  spendResources(eco.resources, cost);
  state.activeDisturbances.splice(idx, 1);
  state.disturbancesResolved += 1;
  state.welcomesHosted += 1;
  state.vibeScore = Math.min(100, state.vibeScore + 12);
  state.bonfireBoostTimer = Math.max(state.bonfireBoostTimer, 28);
  eco.morale = Math.min(100, eco.morale + 5);
  const cls = classifyVibe(state.vibeScore);
  state.vibeLabel = cls.label;
  state.vibeColor = cls.color;
  return {
    ok: true,
    message: `Hosted warm welcome for "${dist.title}" (+12 Vibe, +5 morale)!`,
    disturbance: dist,
    sentimentBoost: 1,
  };
}

export function applyCivicAction(
  realm: PlayerRealm,
  state: NeighborhoodState,
  action: CivicActionKind
): { ok: boolean; message: string } {
  const meta = CIVIC_ACTION_META[action];
  if (!meta) return { ok: false, message: 'Unknown civic action.' };
  const eco = realm.economy;
  if (!canAfford(eco.resources, meta.cost)) {
    const req = (Object.keys(meta.cost) as ResourceKey[])
      .map((k) => `${meta.cost[k]} ${k}`)
      .join(' & ');
    return { ok: false, message: `Need ${req} for ${meta.label}.` };
  }
  spendResources(eco.resources, meta.cost);

  if (action === 'plant_grove') {
    state.grovesPlanted += 1;
    state.vibeScore = Math.min(100, state.vibeScore + 6);
    eco.morale = Math.min(100, eco.morale + 3);
    const cls = classifyVibe(state.vibeScore);
    state.vibeLabel = cls.label;
    state.vibeColor = cls.color;
    return { ok: true, message: 'Planted coastal grove (+5 saplings away from buildings)!' };
  }

  if (action === 'beach_bonfire') {
    state.bonfireBoostTimer = Math.max(state.bonfireBoostTimer, 45);
    state.welcomesHosted += 1;
    state.vibeScore = Math.min(100, state.vibeScore + 11);
    eco.morale = Math.min(100, eco.morale + 6);
    const cls = classifyVibe(state.vibeScore);
    state.vibeLabel = cls.label;
    state.vibeColor = cls.color;
    return { ok: true, message: 'Beach bonfire lit! Neighborhood Vibe boosted for 45s.' };
  }

  // repair_sweep
  state.sweepCalmTimer = Math.max(state.sweepCalmTimer, 45);
  state.vibeScore = Math.min(100, state.vibeScore + 6);
  const cls = classifyVibe(state.vibeScore);
  state.vibeLabel = cls.label;
  state.vibeColor = cls.color;
  return { ok: true, message: 'Quiet Sweep active — noise & damage suppressed for 45s.' };
}
