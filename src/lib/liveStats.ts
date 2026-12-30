import { useSyncExternalStore } from 'react';
import type { AtmosphereSummary } from '../components/RealmViewport.tsx';
import type {
  ChildVoidRosterItem,
  DaemonSnapshot,
  HabitatSanctuary,
  TreeGrowthMetrics,
  VillagerRosterItem,
} from '../shared/realmTypes.ts';

/**
 * Numbers the 3D view reports about every 0.65 s. They live here instead of in App state,
 * so only the panels that show them re-render, and only when a value actually changed.
 */
export interface LiveStats {
  villagerRoster: VillagerRosterItem[];
  childVoids: ChildVoidRosterItem[];
  sanctuaries: HabitatSanctuary[];
  daemons: DaemonSnapshot[];
  atmosphere: AtmosphereSummary;
  treeGrowth: TreeGrowthMetrics | null;
}

export type LiveStatKey = keyof LiveStats;

const state: LiveStats = {
  villagerRoster: [],
  childVoids: [],
  sanctuaries: [],
  daemons: [],
  atmosphere: { timeOfDay: 10.25, dayCount: 1, phase: 'Morning', weather: 'clear' },
  treeGrowth: null,
};

const serialized = new Map<LiveStatKey, string>();
const listeners = new Map<LiveStatKey, Set<() => void>>();

export function getLiveStat<K extends LiveStatKey>(key: K): LiveStats[K] {
  return state[key];
}

/** Stores a value and notifies subscribers, unless it equals the current value. */
export function setLiveStat<K extends LiveStatKey>(key: K, value: LiveStats[K]): void {
  const json = JSON.stringify(value);
  if (serialized.get(key) === json) return;
  serialized.set(key, json);
  state[key] = value;
  listeners.get(key)?.forEach((fn) => fn());
}

export function subscribeLiveStat(key: LiveStatKey, fn: () => void): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(fn);
  return () => {
    set!.delete(fn);
  };
}

const subscribers = new Map<LiveStatKey, (fn: () => void) => () => void>();
const noopSubscribe = () => () => undefined;

function subscriberFor(key: LiveStatKey) {
  let sub = subscribers.get(key);
  if (!sub) {
    sub = (fn: () => void) => subscribeLiveStat(key, fn);
    subscribers.set(key, sub);
  }
  return sub;
}

/**
 * Reads a live stat. With `enabled` false (for example while a panel is closed) the component
 * doesn't re-render when the stat changes; it still reads the latest value when it renders.
 */
export function useLiveStat<K extends LiveStatKey>(key: K, enabled = true): LiveStats[K] {
  return useSyncExternalStore(enabled ? subscriberFor(key) : noopSubscribe, () => state[key]);
}

/** Stable callbacks to hand to the 3D view. */
export const liveStatSetters = {
  villagerRoster: (v: VillagerRosterItem[]) => setLiveStat('villagerRoster', v),
  childVoids: (v: ChildVoidRosterItem[]) => setLiveStat('childVoids', v),
  sanctuaries: (v: HabitatSanctuary[]) => setLiveStat('sanctuaries', v),
  daemons: (v: DaemonSnapshot[]) => setLiveStat('daemons', v),
  atmosphere: (v: AtmosphereSummary) => setLiveStat('atmosphere', v),
  treeGrowth: (v: TreeGrowthMetrics | null) => setLiveStat('treeGrowth', v),
};
