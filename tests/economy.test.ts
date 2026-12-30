import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAfford,
  computeBarterQuote,
  computeSpecialtySwapQuote,
  createInitialContinent,
  createUniquePlayerRealm,
  getUpgradeCost,
  spendResources,
} from '../src/shared/realmGenerator.ts';
import { BUILDING_CATALOG, type ResourceBundle } from '../src/shared/realmTypes.ts';

const bundle = (over: Partial<ResourceBundle> = {}): ResourceBundle => ({
  gold: 100,
  wood: 100,
  stone: 100,
  ore: 100,
  food: 100,
  tools: 100,
  ...over,
});

test('canAfford checks every resource', () => {
  assert.equal(canAfford(bundle(), { gold: 100, wood: 50 }), true);
  assert.equal(canAfford(bundle({ wood: 49 }), { gold: 100, wood: 50 }), false);
  assert.equal(canAfford(bundle(), {}), true);
});

test('spendResources subtracts and never goes below zero', () => {
  const have = bundle();
  spendResources(have, { gold: 30, ore: 150 });
  assert.equal(have.gold, 70);
  assert.equal(have.ore, 0);
  assert.equal(have.wood, 100);
});

test('upgrades cost more at level 2 than at level 1', () => {
  const kind = 'house';
  const base = BUILDING_CATALOG[kind].cost;
  const toL2 = getUpgradeCost(kind, 1);
  const toL3 = getUpgradeCost(kind, 2);
  for (const k of Object.keys(base) as Array<keyof ResourceBundle>) {
    if (!base[k]) continue;
    assert.ok((toL3[k] ?? 0) > (toL2[k] ?? 0), `${k} should rise`);
    assert.ok((toL2[k] ?? 0) >= base[k]!, `${k} at L2 should be at least the build cost`);
  }
});

test('barter quotes reward trust and what an AI city wants', () => {
  const target = createUniquePlayerRealm('p-x', 'X', '#fff', 'room', 0);
  target.trustScore = 50;
  const low = computeBarterQuote('wood', 100, 'stone', target);
  target.trustScore = 90;
  const high = computeBarterQuote('wood', 100, 'stone', target);
  assert.ok(high.receiveAmount > low.receiveAmount);
  target.isAi = true;
  target.aiDemand = 'wood';
  const craved = computeBarterQuote('wood', 100, 'stone', target);
  assert.ok(craved.receiveAmount > high.receiveAmount);
  assert.ok(computeBarterQuote('wood', 1, 'tools', target).receiveAmount >= 1);
});

test('specialty swaps get better with the compass charts tech', () => {
  const target = createUniquePlayerRealm('p-y', 'Y', '#fff', 'room', 0);
  const continent = createInitialContinent();
  const plain = computeSpecialtySwapQuote(20, 'sea_salt', 'pearls', target, continent);
  continent.unlockedTechs.push('compass_charts');
  const charted = computeSpecialtySwapQuote(20, 'sea_salt', 'pearls', target, continent);
  assert.ok(charted.receiveAmount > plain.receiveAmount);
  assert.ok(plain.receiveAmount >= 1);
});
