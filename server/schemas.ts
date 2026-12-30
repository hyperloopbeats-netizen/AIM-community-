import { REALM_ACTION_TYPES, type ClientToServerMessage, type RealmActionType } from '../src/shared/types.ts';

/**
 * Shape checks for every message a client may send. A message whose type is unknown, whose
 * payload isn't an object, or whose fields have the wrong type is dropped. Fields that aren't
 * listed are removed. Handlers still clamp values (ranges, enums) themselves.
 */

type FieldKind = 'string' | 'number' | 'boolean' | 'array' | 'object';
interface FieldSpec {
  kind: FieldKind;
  required?: boolean;
  /** For strings: longest accepted length. */
  max?: number;
}
type Schema = Record<string, FieldSpec>;

const str = (max = 64, required = false): FieldSpec => ({ kind: 'string', max, required });
const num = (required = false): FieldSpec => ({ kind: 'number', required });

const JOIN_SCHEMA: Schema = {
  roomId: str(64),
  playerId: str(64),
  name: str(64),
  color: str(16),
  token: str(128),
};

const REALM_SCHEMAS: Record<RealmActionType, Schema> = {
  'realm:view': { ownerId: str(64, true) },
  'realm:build': { kind: str(32, true), x: num(true), z: num(true), rotation: num() },
  'realm:upgrade': { buildingId: str(64, true) },
  'realm:demolish': { buildingId: str(64, true) },
  'realm:policy': { taxRate: num(), rations: str(16), foodPriority: str(16) },
  'realm:workers': { weights: { kind: 'object', required: true } },
  'realm:toggle_auto_workers': { enabled: { kind: 'boolean' } },
  'realm:sell_specialty': { amount: num() },
  'realm:trade_specialty': { targetOwnerId: str(64, true), amount: num(), mode: str(16), wantResource: str(16) },
  'realm:trade': { targetOwnerId: str(64, true), resource: str(16, true), amount: num(true), mode: str(16) },
  'realm:barter': {
    targetOwnerId: str(64, true),
    giveResource: str(16, true),
    giveAmount: num(true),
    wantResource: str(16, true),
  },
  'realm:unlock_tech': { techId: str(64, true) },
  'realm:resolve_disturbance': { disturbanceId: str(64, true), action: str(16) },
  'realm:civic_action': { action: str(32, true) },
  'realm:citizen_events': { seed: { kind: 'array' }, events: { kind: 'array' } },
  'realm:citizen_file': { citizenId: str(64, true) },
  'realm:regenerate': {},
  'realm:undo_regenerate': {},
  'realm:chat': { text: str(2000, true) },
};

const REALM_TYPE_SET: ReadonlySet<string> = new Set(REALM_ACTION_TYPES);

function matches(value: unknown, spec: FieldSpec): boolean {
  switch (spec.kind) {
    case 'string':
      return typeof value === 'string' && value.length <= (spec.max ?? 64);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}

function checkPayload(raw: unknown, schema: Schema): Record<string, unknown> | null {
  const payload = raw ?? {};
  if (typeof payload !== 'object' || Array.isArray(payload)) return null;
  const input = payload as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [field, spec] of Object.entries(schema)) {
    const value = input[field];
    if (value === undefined || value === null) {
      if (spec.required) return null;
      continue;
    }
    if (!matches(value, spec)) return null;
    out[field] = value;
  }
  return out;
}

/** Parses and checks one raw WebSocket frame. Returns null for anything that doesn't fit. */
export function parseClientMessage(raw: unknown): ClientToServerMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(String(raw));
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { type, payload } = data as { type?: unknown; payload?: unknown };
  if (type === 'room:join') {
    const checked = checkPayload(payload, JOIN_SCHEMA);
    return checked ? { type, payload: checked } : null;
  }
  if (typeof type !== 'string' || !REALM_TYPE_SET.has(type)) return null;
  const realmType = type as RealmActionType;
  const checked = checkPayload(payload, REALM_SCHEMAS[realmType]);
  return checked ? { type: realmType, payload: checked } : null;
}
