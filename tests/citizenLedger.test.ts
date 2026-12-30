import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CONVERSATIONS_PER_CITIZEN,
  listRanks,
  positiveCommsPct,
  recordConversations,
  sanitizeReports,
  seedCitizens,
  trimLedger,
  type CitizenLedger,
} from '../server/citizenLedger.ts';

const report = (citizenId: string, sentiment: number, value: number) => ({
  citizenId,
  citizenName: citizenId,
  role: 'resident',
  unitCode: 'A1',
  partnerId: 'v-1',
  partnerName: 'Pat',
  sentiment,
  type: 'friendly',
  value,
  topic: 'weather',
  location: 'Plaza',
  pressureAtTime: 20,
});

test('sanitizeReports clamps values and drops bad entries', () => {
  const out = sanitizeReports([
    report('v-1', 5, 999),
    report('../etc', 1, 1),
    { nope: true },
    { ...report('v-2', -3, -50), type: 'hacked' },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].sentiment, 1);
  assert.equal(out[0].value, 10);
  assert.equal(out[1].sentiment, -1);
  assert.equal(out[1].value, -10);
  assert.equal(out[1].type, 'neutral');
});

test('sanitizeReports accepts at most 40 events', () => {
  const many = Array.from({ length: 100 }, (_, i) => report(`v-${i}`, 1, 2));
  assert.equal(sanitizeReports(many).length, 40);
  assert.deepEqual(sanitizeReports('not an array'), []);
});

test('two cities keep separate citizens', () => {
  const cityA: CitizenLedger = {};
  const cityB: CitizenLedger = {};
  recordConversations(cityA, sanitizeReports([report('v-3', 1, 6)]));
  recordConversations(cityB, sanitizeReports([report('v-3', -1, -6)]));
  assert.equal(cityA['v-3'].positiveCount, 1);
  assert.equal(cityA['v-3'].negativeCount, 0);
  assert.equal(cityB['v-3'].negativeCount, 1);
  assert.ok(cityA['v-3'].rank > cityB['v-3'].rank);
  assert.equal(positiveCommsPct(cityA), 100);
  assert.equal(positiveCommsPct(cityB), 0);
  assert.equal(positiveCommsPct(undefined), 68);
});

test('conversation history is capped per citizen', () => {
  const city: CitizenLedger = {};
  for (let i = 0; i < 50; i++) recordConversations(city, sanitizeReports([report('v-1', 0, 0)]));
  assert.equal(city['v-1'].conversations.length, MAX_CONVERSATIONS_PER_CITIZEN);
  assert.equal(city['v-1'].neutralCount, 50);
});

test('trimLedger drops the oldest arrivals first', () => {
  const city: CitizenLedger = {};
  seedCitizens(city, [{ id: 'v-0', name: 'Founder', role: 'r', unitCode: 'A1' }], 1);
  for (let i = 0; i < 5; i++) {
    seedCitizens(city, [{ id: `v-arr-x-${i}`, name: `New ${i}`, role: 'r', unitCode: 'A1' }], 10 + i);
  }
  trimLedger(city, 3);
  assert.deepEqual(Object.keys(city).sort(), ['v-0', 'v-arr-x-3', 'v-arr-x-4']);
  assert.equal(listRanks(city).length, 3);
});
