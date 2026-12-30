import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRealmTick } from '../src/lib/mergeRealmTick.ts';
import { getLiveStat, setLiveStat, subscribeLiveStat } from '../src/lib/liveStats.ts';
import { createUniquePlayerRealm } from '../src/shared/realmGenerator.ts';
import type { PlayerRealm } from '../src/shared/realmTypes.ts';

function realm(id: string): PlayerRealm {
  const r = createUniquePlayerRealm(id, id, '#3B82F6', 'room', 0);
  r.log = [{ id: 'l1', t: 1, sender: 'x', text: 'hello', status: 'info' }];
  r.economy.history = [{ t: 1, gold: 1, prosperity: 1, morale: 1 }];
  return r;
}

function tickCopy(r: PlayerRealm): PlayerRealm {
  const copy = structuredClone(r) as Partial<PlayerRealm>;
  delete copy.log;
  delete (copy.economy as Partial<PlayerRealm['economy']>).history;
  return copy as PlayerRealm;
}

test('a tick keeps the log and history it left out', () => {
  const own = realm('me');
  const next = tickCopy(own);
  next.economy.resources.gold = 999;
  const merged = mergeRealmTick([own], next, null, [], ['me'], 'me', 'me');
  assert.equal(merged[0].economy.resources.gold, 999);
  assert.equal(merged[0].log.length, 1);
  assert.equal(merged[0].economy.history.length, 1);
});

test('a summary never replaces the full copy of the city being viewed', () => {
  const own = realm('me');
  const other = realm('them');
  const summary = { ...other, buildings: [], isSummary: true } as PlayerRealm;
  const merged = mergeRealmTick([own, other], null, null, [summary], ['me', 'them'], 'them', 'me');
  assert.equal(merged[1], other);
  const notViewing = mergeRealmTick([own, other], null, null, [summary], ['me', 'them'], 'me', 'me');
  assert.equal(notViewing[1].isSummary, true);
});

test('live stats only notify when a value really changes', () => {
  let calls = 0;
  const off = subscribeLiveStat('daemons', () => calls++);
  setLiveStat('daemons', []);
  setLiveStat('daemons', []);
  assert.equal(calls, 1);
  setLiveStat('treeGrowth', null);
  assert.equal(calls, 1);
  off();
  assert.deepEqual(getLiveStat('daemons'), []);
});
