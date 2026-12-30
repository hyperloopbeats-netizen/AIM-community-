import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AiBudget } from '../server/aiBudget.ts';
import { createMemoryRoomStore } from '../server/roomStore.ts';

const opts = { cooldownMs: 20_000, perPlayerDaily: 3, globalDaily: 5 };

test('a player must wait out the cooldown between AI requests', () => {
  let now = Date.UTC(2026, 11, 30, 12);
  const budget = new AiBudget(opts, null, () => now);
  assert.deepEqual(budget.check('p1'), { ok: true });
  budget.record('p1');
  const refused = budget.check('p1');
  assert.equal(refused.ok, false);
  assert.equal(refused.ok === false && refused.reason, 'cooldown');
  assert.equal(refused.ok === false && refused.waitSeconds, 20);
  assert.deepEqual(budget.check('p2'), { ok: true });
  now += 20_000;
  assert.deepEqual(budget.check('p1'), { ok: true });
});

test('daily limits apply per player and for the whole server, and reset the next UTC day', () => {
  let now = Date.UTC(2026, 11, 30, 12);
  const budget = new AiBudget(opts, null, () => now);
  for (let i = 0; i < 3; i++) {
    budget.record('p1');
    now += 21_000;
  }
  const playerRefusal = budget.check('p1');
  assert.equal(playerRefusal.ok === false && playerRefusal.reason, 'player_daily');
  budget.record('p2');
  budget.record('p3');
  const globalRefusal = budget.check('p4');
  assert.equal(globalRefusal.ok === false && globalRefusal.reason, 'global_daily');
  now = Date.UTC(2026, 11, 31, 0, 0, 30);
  assert.deepEqual(budget.check('p1'), { ok: true });
  assert.deepEqual(budget.check('p4'), { ok: true });
});

test('counters survive a restart through the store', async () => {
  const now = Date.UTC(2026, 11, 30, 12);
  const store = createMemoryRoomStore();
  const first = new AiBudget(opts, store, () => now);
  first.record('p1');
  await first.flush();
  const second = new AiBudget(opts, store, () => now + 1000);
  await second.load();
  assert.equal(second.usageToday().global, 1);
  const refused = second.check('p1');
  assert.equal(refused.ok === false && refused.reason, 'cooldown');
});

test('empty environment values fall back to the defaults', async () => {
  const { aiBudgetOptionsFromEnv } = await import('../server/aiBudget.ts');
  assert.deepEqual(aiBudgetOptionsFromEnv({ AI_PER_PLAYER_DAILY: '', AI_GLOBAL_DAILY: ' ' }), {
    cooldownMs: 20_000,
    perPlayerDaily: 30,
    globalDaily: 500,
  });
  assert.equal(aiBudgetOptionsFromEnv({ AI_GLOBAL_DAILY: '0' }).globalDaily, 0);
});
