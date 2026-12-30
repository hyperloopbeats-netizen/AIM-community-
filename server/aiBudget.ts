import type { RoomStore } from './roomStore.ts';

export interface AiBudgetOptions {
  /** Minimum gap between two AI requests from one player. */
  cooldownMs: number;
  /** AI requests one player may make per day. */
  perPlayerDaily: number;
  /** AI requests the whole server may make per day. */
  globalDaily: number;
}

export type AiBudgetDecision =
  | { ok: true }
  | { ok: false; reason: 'cooldown' | 'player_daily' | 'global_daily'; waitSeconds: number };

interface UsageRecord {
  day: string;
  global: number;
  perPlayer: Record<string, number>;
  /** playerId -> time of their last AI request (not reset daily). */
  lastAt: Record<string, number>;
}

const META_KEY = 'ai-usage';

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function secondsUntilNextDay(now: number): number {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.ceil((next - now) / 1000);
}

export function aiBudgetOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): AiBudgetOptions {
  const num = (v: string | undefined, fallback: number) => {
    if (v === undefined || v.trim() === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    cooldownMs: num(env.AI_COOLDOWN_SECONDS, 20) * 1000,
    perPlayerDaily: num(env.AI_PER_PLAYER_DAILY, 30),
    globalDaily: num(env.AI_GLOBAL_DAILY, 500),
  };
}

/**
 * Limits how often Gemini is called: a per-player cooldown, a per-player daily allowance and a
 * server-wide daily cap. Days are UTC. Counters are saved through the room store, so a restart
 * doesn't reset them.
 */
export class AiBudget {
  private usage: UsageRecord;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly options: AiBudgetOptions,
    private readonly store: RoomStore | null = null,
    private readonly clock: () => number = Date.now
  ) {
    this.usage = { day: dayKey(clock()), global: 0, perPlayer: {}, lastAt: {} };
  }

  async load(): Promise<void> {
    if (!this.store) return;
    try {
      const saved = await this.store.loadMeta<UsageRecord>(META_KEY);
      if (saved && typeof saved.day === 'string') {
        this.usage = {
          day: saved.day,
          global: Number(saved.global) || 0,
          perPlayer: saved.perPlayer ?? {},
          lastAt: saved.lastAt ?? {},
        };
      }
    } catch (err) {
      console.error('[aiBudget] could not load usage counters:', err);
    }
    this.rollDay();
  }

  private rollDay(): void {
    const today = dayKey(this.clock());
    if (this.usage.day !== today) {
      this.usage = { day: today, global: 0, perPlayer: {}, lastAt: this.usage.lastAt };
    }
  }

  /** Whether this player may make an AI request right now. Doesn't count anything. */
  check(playerId: string): AiBudgetDecision {
    this.rollDay();
    const now = this.clock();
    const last = this.usage.lastAt[playerId] ?? 0;
    const sinceLast = now - last;
    if (sinceLast < this.options.cooldownMs) {
      return { ok: false, reason: 'cooldown', waitSeconds: Math.ceil((this.options.cooldownMs - sinceLast) / 1000) };
    }
    if ((this.usage.perPlayer[playerId] ?? 0) >= this.options.perPlayerDaily) {
      return { ok: false, reason: 'player_daily', waitSeconds: secondsUntilNextDay(now) };
    }
    if (this.usage.global >= this.options.globalDaily) {
      return { ok: false, reason: 'global_daily', waitSeconds: secondsUntilNextDay(now) };
    }
    return { ok: true };
  }

  /** Counts one request that is about to reach Gemini. */
  record(playerId: string): void {
    this.rollDay();
    this.usage.global += 1;
    this.usage.perPlayer[playerId] = (this.usage.perPlayer[playerId] ?? 0) + 1;
    this.usage.lastAt[playerId] = this.clock();
    this.scheduleSave();
  }

  /** Seconds left on this player's cooldown, 0 when they may send again. */
  cooldownSeconds(playerId: string): number {
    const last = this.usage.lastAt[playerId] ?? 0;
    return Math.max(0, Math.ceil((this.options.cooldownMs - (this.clock() - last)) / 1000));
  }

  usageToday(): { global: number; day: string } {
    this.rollDay();
    return { global: this.usage.global, day: this.usage.day };
  }

  private scheduleSave(): void {
    if (!this.store || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, 2000);
  }

  async flush(): Promise<void> {
    if (!this.store) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    // Drop cooldown stamps older than a day so the record stays small
    const cutoff = this.clock() - 24 * 60 * 60 * 1000;
    for (const [pid, t] of Object.entries(this.usage.lastAt)) {
      if (t < cutoff) delete this.usage.lastAt[pid];
    }
    try {
      await this.store.saveMeta(META_KEY, this.usage);
    } catch (err) {
      console.error('[aiBudget] could not save usage counters:', err);
    }
  }
}

export function describeRefusal(decision: Exclude<AiBudgetDecision, { ok: true }>): string {
  if (decision.reason === 'cooldown') {
    return `The council is resting. You can send another AI command in ${decision.waitSeconds} seconds.`;
  }
  if (decision.reason === 'player_daily') {
    return "You've used today's AI commands. Try again tomorrow.";
  }
  return 'The AI council has reached its daily limit for this server. Try again tomorrow.';
}
