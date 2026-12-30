import {
  BUILDING_CATALOG,
  type BuildingCategory,
  type BuildingKind,
  type PlayerRealm,
  type PollutionLevel,
  type PollutionMetrics,
  type ResourceKey,
  type StagnationState,
  type StagnationTask,
} from './realmTypes.ts';

/**
 * Computes live Noise, Damage, and Anger pollution metrics for a city realm.
 * High building density, industry, extraction, low morale, and stagnation increase pressure.
 * Trees, parks/garden condos, waterfront, and civic clubhouses actively mitigate it.
 */
export function computePollutionMetrics(
  realm: PlayerRealm,
  treeCount = 120,
  saplingCount = 0,
  stagnationLevel = 0,
  positiveCommsPct = 65
): PollutionMetrics {
  const blds = realm.buildings;
  const pop = realm.economy.population;
  const popCap = Math.max(1, realm.economy.popCap);

  let noiseLoad = 4;
  let damageLoad = 2;
  let civicRelief = 0;

  for (const b of blds) {
    const lvlFactor = 1 + (b.level - 1) * 0.25;
    if (b.kind === 'mine' || b.kind === 'quarry') {
      noiseLoad += 8.5 * lvlFactor;
      damageLoad += 7.5 * lvlFactor;
    } else if (b.kind === 'workshop') {
      noiseLoad += 6.5 * lvlFactor;
      damageLoad += 5.5 * lvlFactor;
    } else if (b.kind === 'factory') {
      noiseLoad += 7.5 * lvlFactor;
      damageLoad += 6.0 * lvlFactor;
    } else if (b.kind === 'lumber') {
      noiseLoad += 5.0 * lvlFactor;
      damageLoad += 3.5 * lvlFactor;
    } else if (b.kind === 'market') {
      noiseLoad += 4.2 * lvlFactor;
      damageLoad += 2.2 * lvlFactor;
    } else if (b.kind === 'condo' || b.kind === 'tower') {
      noiseLoad += 3.4 * lvlFactor;
      damageLoad += 2.8 * lvlFactor;
    } else if (b.kind === 'quarters' || b.kind === 'warehouse') {
      noiseLoad += 2.2 * lvlFactor;
      damageLoad += 1.8 * lvlFactor;
    } else if (b.kind === 'bakery') {
      noiseLoad += 1.6 * lvlFactor;
      damageLoad += 1.1 * lvlFactor;
    } else if (b.kind === 'academy') {
      civicRelief += 10 * lvlFactor;
    } else if (b.kind === 'farm') {
      civicRelief += 4.5 * lvlFactor;
    } else if (b.kind === 'dock') {
      civicRelief += 3.5 * lvlFactor;
      noiseLoad += 1.5;
    }
  }

  // Crowding pressure when approaching housing cap
  const crowding = Math.max(0, pop / popCap - 0.55) * 34;
  // Stagnation drag makes residents restless & damages maintenance
  const stagPush = stagnationLevel * 0.34;
  // Natural tree canopy mitigation (up to 38 points)
  const treeMitigation = Math.min(38, Math.round(treeCount * 0.14 + saplingCount * 0.22 + civicRelief));

  const noise = Math.max(0, Math.min(100, Math.round(noiseLoad + crowding * 0.55 - treeMitigation * 0.45)));
  const damage = Math.max(0, Math.min(100, Math.round(damageLoad + stagPush * 0.72 + Math.max(0, blds.length - 10) * 1.4 - civicRelief * 0.5)));

  const moraleGap = Math.max(0, 82 - realm.economy.morale) * 0.65;
  const taxAnger = Math.max(0, realm.economy.taxRate - 12) * 1.9;
  const commsFriction = Math.max(0, 62 - positiveCommsPct) * 0.45;
  const anger = Math.max(
    0,
    Math.min(100, Math.round(noise * 0.38 + damage * 0.32 + moraleGap + taxAnger + stagPush * 0.55 + commsFriction - treeMitigation * 0.22))
  );

  const pressureIndex = Math.round(noise * 0.35 + damage * 0.3 + anger * 0.35);
  let level: PollutionLevel = 'calm';
  if (pressureIndex >= 72) level = 'critical';
  else if (pressureIndex >= 50) level = 'elevated';
  else if (pressureIndex >= 28) level = 'moderate';

  return { noise, damage, anger, pressureIndex, treeMitigation, level };
}

export interface GrowthWheelRecommendation {
  category: BuildingCategory;
  kind: Exclude<BuildingKind, 'keep'>;
  reason: string;
  urgency: number; // 0..100
  affectedAreas: string[];
  color: string;
  deltaSummary: string;
}

export const CATEGORY_WHEEL_META: Record<
  BuildingCategory,
  { label: string; color: string; short: string }
> = {
  housing: { label: 'Housing', color: '#38BDF8', short: 'HOUS' },
  food: { label: 'Food', color: '#A3E635', short: 'FOOD' },
  extraction: { label: 'Extract', color: '#FB923C', short: 'EXTR' },
  storage: { label: 'Storage', color: '#FBBF24', short: 'STOR' },
  industry: { label: 'Industry', color: '#F472B6', short: 'INDU' },
  civic: { label: 'Civic', color: '#34D399', short: 'CIVC' },
};

/**
 * Evaluates the live coastal city and computes which segment of the
 * Wheel of Growth needs to be built next and which districts will be affected.
 */
export function computeGrowthWheel(realm: PlayerRealm): {
  scores: Record<BuildingCategory, number>; // 0..100 health/capacity score per wedge
  nextBuild: GrowthWheelRecommendation;
  recommendations: GrowthWheelRecommendation[];
} {
  const eco = realm.economy;
  const pol = eco.pollution ?? computePollutionMetrics(realm);
  const countCat = (cat: BuildingCategory) =>
    realm.buildings.filter((b) => BUILDING_CATALOG[b.kind].category === cat).length;

  const popHeadroom = Math.max(0, eco.popCap - eco.population);
  const housingScore = Math.max(12, Math.min(100, Math.round((popHeadroom / Math.max(20, eco.popCap * 0.45)) * 85 + (countCat('housing') > 3 ? 20 : 0))));
  const foodScore = Math.max(10, Math.min(100, Math.round((eco.rates.food >= 0 ? 60 : 22) + (eco.resources.food / Math.max(1, eco.storageCap.food)) * 45)));
  const extractScore = Math.max(10, Math.min(100, Math.round(Math.min(100, (eco.rates.wood + eco.rates.stone + eco.rates.ore) * 3.1 + 18))));
  const storageFullRatio =
    Math.max(
      eco.resources.gold / Math.max(1, eco.storageCap.gold),
      eco.resources.wood / Math.max(1, eco.storageCap.wood),
      eco.resources.food / Math.max(1, eco.storageCap.food)
    );
  const storageScore = Math.max(12, Math.min(100, Math.round((1 - storageFullRatio * 0.68) * 100)));
  const industryScore = Math.max(10, Math.min(100, Math.round(countCat('industry') * 28 + Math.min(44, eco.resources.tools * 3.5))));
  const civicScore = Math.max(10, Math.min(100, Math.round(100 - pol.pressureIndex * 0.85 + (countCat('civic') - 1) * 14)));

  const scores: Record<BuildingCategory, number> = {
    housing: housingScore,
    food: foodScore,
    extraction: extractScore,
    storage: storageScore,
    industry: industryScore,
    civic: civicScore,
  };

  const recommendations: GrowthWheelRecommendation[] = [
    {
      category: 'housing',
      kind: eco.resources.gold >= 34 ? 'condo' : 'house',
      reason: popHeadroom < 18 ? 'Housing cap nearly full — expand condos/homes' : 'Add coastal residences for incoming tenants',
      urgency: Math.round(100 - housingScore),
      affectedAreas: ['Tenant Population', 'Tax Income', 'Noise Ring'],
      color: CATEGORY_WHEEL_META.housing.color,
      deltaSummary: eco.resources.gold >= 34 ? '+60 cap · +3 noise · +balconies' : '+10 cap · calm density',
    },
    {
      category: 'food',
      kind: eco.rates.food < 4 ? 'bakery' : 'farm',
      reason: eco.rates.food < 4 ? 'Food surplus shrinking — add Café & Suites' : 'Add Garden Condo with hydroponic rooftop',
      urgency: Math.round(100 - foodScore),
      affectedAreas: ['Worker Energy', 'Citizen Mood', 'Pantry Flow'],
      color: CATEGORY_WHEEL_META.food.color,
      deltaSummary: eco.rates.food < 4 ? '+28 food · +7 morale' : '+55 cap · +18 food · -4 pressure',
    },
    {
      category: 'extraction',
      kind: eco.resources.stone < eco.resources.wood ? 'quarry' : eco.resources.ore < 25 ? 'mine' : 'lumber',
      reason: 'Boost raw building supplies to fight stagnation',
      urgency: Math.round(100 - extractScore),
      affectedAreas: ['Wood/Stone/Ore', 'Build Speed', 'Damage Ring'],
      color: CATEGORY_WHEEL_META.extraction.color,
      deltaSummary: eco.resources.stone < eco.resources.wood ? '+12 stone · +7 dmg' : '+14 wood · +5 noise',
    },
    {
      category: 'storage',
      kind: eco.resources.food / Math.max(1, eco.storageCap.food) > 0.78 ? 'granary' : 'warehouse',
      reason: storageFullRatio > 0.72 ? 'Vaults near full — stop wasted overflow' : 'Expand neighborhood mail & pantry capacity',
      urgency: Math.round(100 - storageScore),
      affectedAreas: ['Storage Caps', 'Spoilage Cut', 'Trade Buffer'],
      color: CATEGORY_WHEEL_META.storage.color,
      deltaSummary: '+280–340 cap · less waste',
    },
    {
      category: 'industry',
      kind: eco.resources.tools < 10 ? 'workshop' : 'market',
      reason: eco.resources.tools < 10 ? 'Low tools slow output — build Live-Work Studio' : 'Grow mixed-use retail income',
      urgency: Math.round(100 - industryScore),
      affectedAreas: ['Tool Bonus', 'Gold Income', 'Anger Pressure'],
      color: CATEGORY_WHEEL_META.industry.color,
      deltaSummary: eco.resources.tools < 10 ? '+5 tools · +5 dmg' : '+20 gold · +6 morale',
    },
    {
      category: 'civic',
      kind: pol.pressureIndex >= 40 ? 'academy' : 'dock',
      reason: pol.pressureIndex >= 40 ? 'High pressure — Clubhouse cuts noise & anger' : 'Build waterfront marina pier to boost morale',
      urgency: Math.round(100 - civicScore),
      affectedAreas: ['Noise & Anger', 'Citizen Ranks', 'Tree Buffer'],
      color: CATEGORY_WHEEL_META.civic.color,
      deltaSummary: pol.pressureIndex >= 40 ? '-10 pressure · +10 morale' : '+14 cap · +8 food · coastal boost',
    },
  ];

  recommendations.sort((a, b) => b.urgency - a.urgency);

  return {
    scores,
    nextBuild: recommendations[0],
    recommendations,
  };
}

const TIER_LABELS: Record<number, string> = {
  1: 'Easy',
  2: 'Growing',
  3: 'Steady',
  4: 'Complex',
  5: 'Master',
};

function makeTaskId(seq: number): string {
  return `task-${Date.now().toString(36)}-${seq}`;
}

export function createInitialStagnationState(realm: PlayerRealm): StagnationState {
  const state: StagnationState = {
    level: 4,
    streak: 0,
    tasksCompleted: 0,
    complexityTier: 1,
    activeTask: null,
    dragMult: 1.0,
    positiveCommsPct: 68,
    recentHistory: [],
  };
  state.activeTask = assembleNextStagnationTask(realm, state);
  return state;
}

/**
 * Assembles the next escalating real-time task based on current city state & complexity tier.
 * Starts super easy (build 1 home, gather wood) and scales into multi-system urban balancing.
 */
export function assembleNextStagnationTask(
  realm: PlayerRealm,
  state: StagnationState
): StagnationTask {
  const completed = state.tasksCompleted;
  const tier = Math.max(1, Math.min(5, 1 + Math.floor(completed / 2)));
  state.complexityTier = tier;
  const bCount = realm.buildings.length;
  const eco = realm.economy;
  const pol = eco.pollution ?? computePollutionMetrics(realm);

  const pick = (seed: number, len: number) => Math.abs(seed) % len;
  const variant = pick(completed + Math.floor(realm.seed % 7), 3);

  if (tier === 1) {
    if (variant === 0) {
      return {
        id: makeTaskId(completed + 1),
        tier,
        tierLabel: TIER_LABELS[tier],
        title: 'Place 1 New Building',
        hint: 'Beat stagnation early by adding any residence or utility block.',
        category: 'housing',
        targetKind: 'build_any',
        targetValue: bCount + 1,
        baselineValue: bCount,
        currentValue: bCount,
        progress: 0,
        timeRemainingSec: 90,
        timeLimitSec: 90,
        reward: { gold: 45, wood: 35, food: 25 },
        completed: false,
      };
    }
    if (variant === 1) {
      const target = Math.round(eco.resources.gold + 50);
      return {
        id: makeTaskId(completed + 1),
        tier,
        tierLabel: TIER_LABELS[tier],
        title: `Stock ${target} Gold`,
        hint: 'Raise taxes slightly, sell surplus goods, or build a Condo Mall.',
        category: 'economy',
        targetKind: 'reach_resource',
        targetResource: 'gold',
        targetValue: target,
        baselineValue: Math.round(eco.resources.gold),
        currentValue: Math.round(eco.resources.gold),
        progress: 0,
        timeRemainingSec: 85,
        timeLimitSec: 85,
        reward: { wood: 45, stone: 35, tools: 4 },
        completed: false,
      };
    }
    return {
      id: makeTaskId(completed + 1),
      tier,
      tierLabel: TIER_LABELS[tier],
      title: 'Add 1 Garden or Café',
      hint: 'Keep new residents fed with a Garden Condo or Café Suites.',
      category: 'food',
      targetKind: 'build_category',
      targetCategory: 'food',
      targetValue: realm.buildings.filter((b) => BUILDING_CATALOG[b.kind].category === 'food').length + 1,
      baselineValue: realm.buildings.filter((b) => BUILDING_CATALOG[b.kind].category === 'food').length,
      currentValue: realm.buildings.filter((b) => BUILDING_CATALOG[b.kind].category === 'food').length,
      progress: 0,
      timeRemainingSec: 95,
      timeLimitSec: 95,
      reward: { gold: 55, stone: 30, food: 30 },
      completed: false,
    };
  }

  if (tier === 2) {
    if (variant === 0) {
      const goalPop = Math.min(eco.popCap + 60, eco.population + 42);
      return {
        id: makeTaskId(completed + 1),
        tier,
        tierLabel: TIER_LABELS[tier],
        title: `Grow to ${goalPop} Tenants`,
        hint: 'Build Condo Units or Duplex Townhomes to welcome families.',
        category: 'housing',
        targetKind: 'reach_pop',
        targetValue: goalPop,
        baselineValue: eco.population,
        currentValue: eco.population,
        progress: 0,
        timeRemainingSec: 110,
        timeLimitSec: 110,
        reward: { gold: 80, wood: 55, stone: 45, tools: 6 },
        completed: false,
      };
    }
    if (variant === 1) {
      const target = Math.max(1, realm.buildings.filter((b) => b.level >= 2).length + 1);
      return {
        id: makeTaskId(completed + 1),
        tier,
        tierLabel: TIER_LABELS[tier],
        title: 'Upgrade Any Building Lv2',
        hint: 'Click a building in the 3D bay and tap Upgrade.',
        category: 'storage',
        targetKind: 'upgrade_building',
        targetValue: target,
        baselineValue: target - 1,
        currentValue: target - 1,
        progress: 0,
        timeRemainingSec: 105,
        timeLimitSec: 105,
        reward: { gold: 75, ore: 28, tools: 8 },
        completed: false,
      };
    }
    return {
      id: makeTaskId(completed + 1),
      tier,
      tierLabel: TIER_LABELS[tier],
      title: 'Expand District (+2 Bldgs)',
      hint: 'Stagnation climbs fast — construct two new blocks anywhere clear.',
      category: 'extraction',
      targetKind: 'build_any',
      targetValue: bCount + 2,
      baselineValue: bCount,
      currentValue: bCount,
      progress: 0,
      timeRemainingSec: 120,
      timeLimitSec: 120,
      reward: { gold: 95, wood: 65, food: 40 },
      completed: false,
    };
  }

  if (tier === 3) {
    if (variant === 0) {
      return {
        id: makeTaskId(completed + 1),
        tier,
        tierLabel: TIER_LABELS[tier],
        title: 'Build Civic Clubhouse',
        hint: 'Mitigate rising Noise & Anger pollution with a Clubhouse.',
        category: 'civic',
        targetKind: 'build_specific',
        targetBuildingKind: 'academy',
        targetValue: realm.buildings.filter((b) => b.kind === 'academy').length + 1,
        baselineValue: realm.buildings.filter((b) => b.kind === 'academy').length,
        currentValue: realm.buildings.filter((b) => b.kind === 'academy').length,
        progress: 0,
        timeRemainingSec: 130,
        timeLimitSec: 130,
        reward: { gold: 130, wood: 70, stone: 60, tools: 10 },
        completed: false,
      };
    }
    if (variant === 1) {
      const targetPressure = Math.max(18, pol.pressureIndex - 8);
      return {
        id: makeTaskId(completed + 1),
        tier,
        tierLabel: TIER_LABELS[tier],
        title: `Ease Pressure ≤ ${targetPressure}`,
        hint: 'Add trees via growth, lower tax, or build Civic / Garden Condos.',
        category: 'ecology',
        targetKind: 'reduce_pollution',
        targetValue: targetPressure,
        baselineValue: pol.pressureIndex,
        currentValue: pol.pressureIndex,
        progress: 0,
        timeRemainingSec: 125,
        timeLimitSec: 125,
        reward: { gold: 110, food: 65, tools: 10 },
        completed: false,
      };
    }
    return {
      id: makeTaskId(completed + 1),
      tier,
      tierLabel: TIER_LABELS[tier],
      title: 'Add Waterfront Bay Pier',
      hint: 'Grow coastal trade along the shoreline for fresh food & gold.',
      category: 'civic',
      targetKind: 'build_specific',
      targetBuildingKind: 'dock',
      targetValue: realm.buildings.filter((b) => b.kind === 'dock').length + 1,
      baselineValue: realm.buildings.filter((b) => b.kind === 'dock').length,
      currentValue: realm.buildings.filter((b) => b.kind === 'dock').length,
      progress: 0,
      timeRemainingSec: 135,
      timeLimitSec: 135,
      reward: { gold: 125, wood: 75, ore: 30 },
      completed: false,
    };
  }

  // Tier 4 & 5: High-complexity multi-system growth mandates
  if (variant === 0) {
    return {
      id: makeTaskId(completed + 1),
      tier,
      tierLabel: TIER_LABELS[tier],
      title: `Surge Expansion (+${tier - 1} Bldgs)`,
      hint: 'Rapid stagnation pressure! Construct new district blocks promptly.',
      category: 'industry',
      targetKind: 'build_any',
      targetValue: bCount + (tier - 1),
      baselineValue: bCount,
      currentValue: bCount,
      progress: 0,
      timeRemainingSec: 145,
      timeLimitSec: 145,
      reward: { gold: 180, wood: 110, stone: 95, ore: 45, tools: 14 },
      completed: false,
    };
  }
  const targetTools = Math.round(eco.resources.tools + 8 + tier * 2);
  return {
    id: makeTaskId(completed + 1),
    tier,
    tierLabel: TIER_LABELS[tier],
    title: `Reach ${targetTools} Tools`,
    hint: 'Upgrade Live-Work Studios & keep citizens positively ranked.',
    category: 'industry',
    targetKind: 'reach_resource',
    targetResource: 'tools',
    targetValue: targetTools,
    baselineValue: Math.round(eco.resources.tools),
    currentValue: Math.round(eco.resources.tools),
    progress: 0,
    timeRemainingSec: 140,
    timeLimitSec: 140,
    reward: { gold: 210, wood: 95, stone: 95, food: 80 },
    completed: false,
  };
}

/**
 * Steps the real-time stagnation pressure AI tick.
 * Returns { completedTask, expiredTask } so the caller can celebrate or issue warnings.
 */
export function tickStagnationSystem(
  realm: PlayerRealm,
  state: StagnationState,
  dtSec: number,
  pollution: PollutionMetrics,
  positiveCommsPct: number
): { completedTask: StagnationTask | null; stalled: boolean } {
  state.positiveCommsPct = positiveCommsPct;

  if (!state.activeTask) {
    state.activeTask = assembleNextStagnationTask(realm, state);
  }

  const task = state.activeTask;
  task.timeRemainingSec = Math.max(0, task.timeRemainingSec - dtSec);

  // Measure live task progress
  let done = false;
  switch (task.targetKind) {
    case 'build_any':
      task.currentValue = realm.buildings.length;
      task.progress = Math.max(0, Math.min(1, (task.currentValue - task.baselineValue) / Math.max(1, task.targetValue - task.baselineValue)));
      done = task.currentValue >= task.targetValue;
      break;
    case 'build_category': {
      const cnt = realm.buildings.filter((b) => BUILDING_CATALOG[b.kind].category === task.targetCategory).length;
      task.currentValue = cnt;
      task.progress = Math.max(0, Math.min(1, (cnt - task.baselineValue) / Math.max(1, task.targetValue - task.baselineValue)));
      done = cnt >= task.targetValue;
      break;
    }
    case 'build_specific': {
      const cnt = realm.buildings.filter((b) => b.kind === task.targetBuildingKind).length;
      task.currentValue = cnt;
      task.progress = Math.max(0, Math.min(1, (cnt - task.baselineValue) / Math.max(1, task.targetValue - task.baselineValue)));
      done = cnt >= task.targetValue;
      break;
    }
    case 'upgrade_building': {
      const cnt = realm.buildings.filter((b) => b.level >= 2).length;
      task.currentValue = cnt;
      task.progress = Math.max(0, Math.min(1, (cnt - task.baselineValue) / Math.max(1, task.targetValue - task.baselineValue)));
      done = cnt >= task.targetValue;
      break;
    }
    case 'reach_pop':
      task.currentValue = realm.economy.population;
      task.progress = Math.max(0, Math.min(1, (task.currentValue - task.baselineValue) / Math.max(1, task.targetValue - task.baselineValue)));
      done = task.currentValue >= task.targetValue;
      break;
    case 'reach_resource': {
      const k = task.targetResource ?? 'gold';
      task.currentValue = Math.round(realm.economy.resources[k]);
      task.progress = Math.max(0, Math.min(1, (task.currentValue - task.baselineValue) / Math.max(1, task.targetValue - task.baselineValue)));
      done = task.currentValue >= task.targetValue;
      break;
    }
    case 'reduce_pollution':
      task.currentValue = pollution.pressureIndex;
      task.progress = Math.max(0, Math.min(1, (task.baselineValue - task.currentValue) / Math.max(1, task.baselineValue - task.targetValue)));
      done = task.currentValue <= task.targetValue;
      break;
    default:
      break;
  }

  if (done) {
    task.completed = true;
    state.streak += 1;
    state.tasksCompleted += 1;
    state.level = Math.max(0, state.level - (18 + state.complexityTier * 2));
    state.recentHistory.unshift({
      id: task.id,
      title: task.title,
      tier: task.tier,
      completedAt: Date.now(),
    });
    if (state.recentHistory.length > 8) state.recentHistory.pop();

    // Grant reward bundle immediately
    const r = realm.economy.resources;
    const cap = realm.economy.storageCap;
    for (const key of Object.keys(task.reward) as ResourceKey[]) {
      const bonus = task.reward[key] ?? 0;
      r[key] = Math.min(cap[key], r[key] + bonus);
    }
    state.dragMult = Number(Math.max(0.58, Math.min(1.22, 1.12 - state.level * 0.0055)).toFixed(2));
    const finished = { ...task };
    state.activeTask = assembleNextStagnationTask(realm, state);
    return { completedTask: finished, stalled: false };
  }

  // Constant gradual stagnation drag forces growth over time!
  const pace = 0.28 + state.complexityTier * 0.14;
  let stalled = false;
  if (task.timeRemainingSec <= 0) {
    // Task stalled: surge stagnation, reset timer with slightly tighter pressure
    state.level = Math.min(100, state.level + 14 + state.complexityTier * 2);
    state.streak = 0;
    task.timeRemainingSec = Math.max(60, task.timeLimitSec - 10);
    stalled = true;
  } else {
    state.level = Math.min(100, state.level + pace * dtSec);
  }

  state.dragMult = Number(Math.max(0.58, Math.min(1.22, 1.08 - state.level * 0.005)).toFixed(2));
  return { completedTask: null, stalled };
}
