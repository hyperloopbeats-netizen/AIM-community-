import type {
  CitizenConversationEntry,
  CitizenFileRecord,
  CitizenRankEntry,
  ConversationSentiment,
  ConversationType,
} from '../src/shared/realmTypes.ts';

/**
 * One city's citizens and their conversation history, keyed by villager id.
 * Each city has its own ledger; it is saved with the room, not in shared files.
 */
export type CitizenLedger = Record<string, CitizenFileRecord>;

export const MAX_CITIZENS_PER_CITY = 80;
export const MAX_CONVERSATIONS_PER_CITIZEN = 20;
export const MAX_EVENTS_PER_MESSAGE = 40;
export const MAX_SEED_PER_MESSAGE = 80;

export interface CitizenSeed {
  id: string;
  name: string;
  role: string;
  unitCode: string;
}

export interface ConversationReport {
  citizenId: string;
  citizenName: string;
  role: string;
  unitCode: string;
  partnerId: string;
  partnerName: string;
  sentiment: ConversationSentiment;
  type: ConversationType;
  value: number;
  topic: string;
  location: string;
  pressureAtTime: number;
}

const CONVERSATION_TYPES: ReadonlySet<string> = new Set<ConversationType>([
  'friendly',
  'mentorship',
  'celebration',
  'smalltalk',
  'neutral',
  'gossip',
  'debate',
  'complaint',
]);

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function cleanText(value: unknown, max: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[<>]/g, '').slice(0, max) || fallback;
}

function cleanNumber(value: unknown, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function getTier(rank: number): CitizenRankEntry['tier'] {
  if (rank >= 86) return 'Luminary';
  if (rank >= 68) return 'Pillar';
  if (rank >= 48) return 'Neighbor';
  if (rank >= 28) return 'Resident';
  return 'Newcomer';
}

/** Turns whatever a browser sent into well-formed reports, dropping anything malformed. */
export function sanitizeReports(raw: unknown): ConversationReport[] {
  if (!Array.isArray(raw)) return [];
  const out: ConversationReport[] = [];
  for (const item of raw.slice(0, MAX_EVENTS_PER_MESSAGE)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.citizenId !== 'string' || !ID_PATTERN.test(r.citizenId)) continue;
    const sentimentNum = Number(r.sentiment);
    const sentiment: ConversationSentiment = sentimentNum > 0 ? 1 : sentimentNum < 0 ? -1 : 0;
    const type = typeof r.type === 'string' && CONVERSATION_TYPES.has(r.type) ? (r.type as ConversationType) : 'neutral';
    out.push({
      citizenId: r.citizenId,
      citizenName: cleanText(r.citizenName, 40, r.citizenId),
      role: cleanText(r.role, 32, 'resident'),
      unitCode: cleanText(r.unitCode, 16, 'A1'),
      partnerId: typeof r.partnerId === 'string' && ID_PATTERN.test(r.partnerId) ? r.partnerId : '',
      partnerName: cleanText(r.partnerName, 40),
      sentiment,
      type,
      value: cleanNumber(r.value, -10, 10),
      topic: cleanText(r.topic, 80),
      location: cleanText(r.location, 60),
      pressureAtTime: cleanNumber(r.pressureAtTime, 0, 100),
    });
  }
  return out;
}

export function sanitizeSeeds(raw: unknown): CitizenSeed[] {
  if (!Array.isArray(raw)) return [];
  const out: CitizenSeed[] = [];
  for (const item of raw.slice(0, MAX_SEED_PER_MESSAGE)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !ID_PATTERN.test(r.id)) continue;
    out.push({
      id: r.id,
      name: cleanText(r.name, 40, r.id),
      role: cleanText(r.role, 32, 'resident'),
      unitCode: cleanText(r.unitCode, 16, 'A1'),
    });
  }
  return out;
}

function newRecord(id: string, name: string, role: string, unitCode: string, rank: number, now: number): CitizenFileRecord {
  return {
    id,
    name,
    role,
    unitCode,
    rank,
    positiveCount: 0,
    neutralCount: 0,
    negativeCount: 0,
    totalValue: 0,
    lastSentiment: 0,
    lastType: 'neutral',
    lastUpdated: now,
    conversations: [],
  };
}

/** Adds citizens the ledger doesn't know yet. Returns true when anything changed. */
export function seedCitizens(ledger: CitizenLedger, seeds: CitizenSeed[], now = Date.now()): boolean {
  let changed = false;
  for (const c of seeds) {
    if (ledger[c.id]) continue;
    const startRank = 48 + (Math.abs(c.id.charCodeAt(c.id.length - 1)) % 14);
    ledger[c.id] = newRecord(c.id, c.name, c.role, c.unitCode, startRank, now);
    changed = true;
  }
  if (changed) trimLedger(ledger);
  return changed;
}

export function recordConversations(ledger: CitizenLedger, reports: ConversationReport[], now = Date.now()): void {
  for (const rep of reports) {
    const existing = ledger[rep.citizenId] ?? newRecord(rep.citizenId, rep.citizenName, rep.role, rep.unitCode, 52, now);
    const entry: CitizenConversationEntry = {
      id: `conv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      t: now,
      partnerId: rep.partnerId,
      partnerName: rep.partnerName,
      sentiment: rep.sentiment,
      type: rep.type,
      value: rep.value,
      topic: rep.topic,
      location: rep.location,
      pressureAtTime: rep.pressureAtTime,
    };
    existing.name = rep.citizenName || existing.name;
    existing.role = rep.role || existing.role;
    existing.unitCode = rep.unitCode || existing.unitCode;
    if (rep.sentiment === 1) existing.positiveCount += 1;
    else if (rep.sentiment === -1) existing.negativeCount += 1;
    else existing.neutralCount += 1;
    existing.totalValue = Math.round(existing.totalValue + rep.value);
    const rankDelta =
      rep.sentiment === 1
        ? Math.min(4, Math.max(1, Math.round(Math.abs(rep.value) * 0.45)))
        : rep.sentiment === -1
        ? -Math.min(4, Math.max(1, Math.round(Math.abs(rep.value) * 0.5)))
        : 0;
    existing.rank = Math.max(0, Math.min(100, existing.rank + rankDelta));
    existing.lastSentiment = rep.sentiment;
    existing.lastType = rep.type;
    existing.lastUpdated = now;
    existing.conversations.unshift(entry);
    if (existing.conversations.length > MAX_CONVERSATIONS_PER_CITIZEN) {
      existing.conversations.length = MAX_CONVERSATIONS_PER_CITIZEN;
    }
    ledger[rep.citizenId] = existing;
  }
  trimLedger(ledger);
}

/** Keeps at most `max` citizens, dropping the least recently active newcomers (v-arr-*) first. */
export function trimLedger(ledger: CitizenLedger, max = MAX_CITIZENS_PER_CITY): void {
  const ids = Object.keys(ledger);
  if (ids.length <= max) return;
  const isArrival = (id: string) => id.startsWith('v-arr-');
  ids.sort((a, b) => {
    if (isArrival(a) !== isArrival(b)) return isArrival(a) ? -1 : 1;
    return ledger[a].lastUpdated - ledger[b].lastUpdated;
  });
  for (const id of ids.slice(0, ids.length - max)) delete ledger[id];
}

export function listRanks(ledger: CitizenLedger): CitizenRankEntry[] {
  return Object.values(ledger)
    .map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      unitCode: c.unitCode,
      rank: c.rank,
      tier: getTier(c.rank),
      positiveCount: c.positiveCount,
      neutralCount: c.neutralCount,
      negativeCount: c.negativeCount,
      totalValue: c.totalValue,
      lastType: c.lastType,
      lastUpdated: c.lastUpdated,
    }))
    .sort((a, b) => b.rank - a.rank);
}

/** Share of this city's conversations that were positive, 0..100. 68 when there are none yet. */
export function positiveCommsPct(ledger: CitizenLedger | undefined): number {
  if (!ledger) return 68;
  let pos = 0;
  let total = 0;
  for (const c of Object.values(ledger)) {
    pos += c.positiveCount;
    total += c.positiveCount + c.neutralCount + c.negativeCount;
  }
  return total > 0 ? Math.round((pos / total) * 100) : 68;
}
