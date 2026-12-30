import fs from 'fs';
import path from 'path';
import type {
  CitizenConversationEntry,
  CitizenFileRecord,
  CitizenRankEntry,
  ConversationSentiment,
  ConversationType,
} from '../src/shared/realmTypes.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CITIZENS_DIR = path.join(DATA_DIR, 'citizens');
const GLOBAL_RANKS_FILE = path.join(DATA_DIR, 'citizen_ranks.json');

function ensureDirs(): void {
  if (!fs.existsSync(CITIZENS_DIR)) {
    fs.mkdirSync(CITIZENS_DIR, { recursive: true });
  }
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'citizen';
}

function getTier(rank: number): CitizenRankEntry['tier'] {
  if (rank >= 86) return 'Luminary';
  if (rank >= 68) return 'Pillar';
  if (rank >= 48) return 'Neighbor';
  if (rank >= 28) return 'Resident';
  return 'Newcomer';
}

function citizenFilePath(id: string): string {
  return path.join(CITIZENS_DIR, `${sanitizeId(id)}.json`);
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, data: unknown): void {
  ensureDirs();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export interface GlobalRanksDocument {
  updatedAt: number;
  citizens: Record<string, CitizenRankEntry>;
}

export function loadGlobalRanks(): GlobalRanksDocument {
  return readJson<GlobalRanksDocument>(GLOBAL_RANKS_FILE, {
    updatedAt: Date.now(),
    citizens: {},
  });
}

export function listGlobalRankArray(): CitizenRankEntry[] {
  const doc = loadGlobalRanks();
  return Object.values(doc.citizens).sort((a, b) => b.rank - a.rank);
}

export function getCitizenFile(id: string): CitizenFileRecord | null {
  const fp = citizenFilePath(id);
  if (!fs.existsSync(fp)) return null;
  return readJson<CitizenFileRecord | null>(fp, null);
}

export interface IncomingConversationReport {
  citizenId: string;
  citizenName: string;
  role: string;
  unitCode: string;
  partnerId: string;
  partnerName: string;
  sentiment: ConversationSentiment; // +1, 0, or -1
  type: ConversationType;
  value: number;
  topic: string;
  location: string;
  pressureAtTime: number;
}

/**
 * Records citizen conversation outcomes into:
 * 1) Individual JSON file: data/citizens/<citizenId>.json (stores +1 / 0 / -1 sentiment, type, numeric value & log)
 * 2) Global JSON rank file: data/citizen_ranks.json (tracks 0..100 rank for every citizen)
 */
export function recordCitizenConversations(reports: IncomingConversationReport[]): CitizenRankEntry[] {
  if (reports.length === 0) return listGlobalRankArray();
  ensureDirs();

  const ranksDoc = loadGlobalRanks();
  const now = Date.now();

  for (const rep of reports) {
    const cid = sanitizeId(rep.citizenId);
    const fp = citizenFilePath(cid);
    const sentiment: ConversationSentiment =
      rep.sentiment > 0 ? 1 : rep.sentiment < 0 ? -1 : 0;

    const existing = readJson<CitizenFileRecord | null>(fp, null) ?? {
      id: cid,
      name: rep.citizenName || cid,
      role: rep.role || 'resident',
      unitCode: rep.unitCode || 'A1',
      rank: 52,
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 0,
      totalValue: 0,
      lastSentiment: 0 as ConversationSentiment,
      lastType: 'neutral' as ConversationType,
      lastUpdated: now,
      conversations: [],
    };

    const entry: CitizenConversationEntry = {
      id: `conv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      t: now,
      partnerId: rep.partnerId,
      partnerName: rep.partnerName,
      sentiment,
      type: rep.type,
      value: Math.round(rep.value),
      topic: rep.topic,
      location: rep.location,
      pressureAtTime: Math.round(rep.pressureAtTime),
    };

    existing.name = rep.citizenName || existing.name;
    existing.role = rep.role || existing.role;
    existing.unitCode = rep.unitCode || existing.unitCode;
    if (sentiment === 1) existing.positiveCount += 1;
    else if (sentiment === -1) existing.negativeCount += 1;
    else existing.neutralCount += 1;

    existing.totalValue = Math.round(existing.totalValue + rep.value);
    // Adjust citizen rank 0..100 cleanly based on conversation sentiment & value
    const rankDelta =
      sentiment === 1
        ? Math.min(4, Math.max(1, Math.round(Math.abs(rep.value) * 0.45)))
        : sentiment === -1
        ? -Math.min(4, Math.max(1, Math.round(Math.abs(rep.value) * 0.5)))
        : 0;
    existing.rank = Math.max(0, Math.min(100, existing.rank + rankDelta));
    existing.lastSentiment = sentiment;
    existing.lastType = rep.type;
    existing.lastUpdated = now;
    existing.conversations.unshift(entry);
    if (existing.conversations.length > 60) {
      existing.conversations.length = 60;
    }

    writeJson(fp, existing);

    ranksDoc.citizens[cid] = {
      id: cid,
      name: existing.name,
      role: existing.role,
      unitCode: existing.unitCode,
      rank: existing.rank,
      tier: getTier(existing.rank),
      positiveCount: existing.positiveCount,
      neutralCount: existing.neutralCount,
      negativeCount: existing.negativeCount,
      totalValue: existing.totalValue,
      lastType: existing.lastType,
      lastUpdated: now,
    };
  }

  ranksDoc.updatedAt = now;
  writeJson(GLOBAL_RANKS_FILE, ranksDoc);
  return Object.values(ranksDoc.citizens).sort((a, b) => b.rank - a.rank);
}

/**
 * Ensures initial citizens are seeded in data/citizen_ranks.json and individual JSON files.
 */
export function ensureCitizensSeeded(
  list: Array<{ id: string; name: string; role: string; unitCode: string }>
): CitizenRankEntry[] {
  ensureDirs();
  const ranksDoc = loadGlobalRanks();
  const now = Date.now();
  let changed = false;

  for (const c of list) {
    const cid = sanitizeId(c.id);
    if (!ranksDoc.citizens[cid]) {
      const startRank = 48 + (Math.abs(cid.charCodeAt(cid.length - 1)) % 14);
      ranksDoc.citizens[cid] = {
        id: cid,
        name: c.name,
        role: c.role,
        unitCode: c.unitCode,
        rank: startRank,
        tier: getTier(startRank),
        positiveCount: 0,
        neutralCount: 0,
        negativeCount: 0,
        totalValue: 0,
        lastType: 'neutral',
        lastUpdated: now,
      };
      changed = true;
    }
    const fp = citizenFilePath(cid);
    if (!fs.existsSync(fp)) {
      const rec: CitizenFileRecord = {
        id: cid,
        name: c.name,
        role: c.role,
        unitCode: c.unitCode,
        rank: ranksDoc.citizens[cid].rank,
        positiveCount: 0,
        neutralCount: 0,
        negativeCount: 0,
        totalValue: 0,
        lastSentiment: 0,
        lastType: 'neutral',
        lastUpdated: now,
        conversations: [],
      };
      writeJson(fp, rec);
    }
  }

  if (changed) {
    ranksDoc.updatedAt = now;
    writeJson(GLOBAL_RANKS_FILE, ranksDoc);
  }
  return Object.values(ranksDoc.citizens).sort((a, b) => b.rank - a.rank);
}
