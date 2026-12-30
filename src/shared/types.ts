// WebSocket messages shared by the city client and the server.
import type {
  CitizenFileRecord,
  CitizenRankEntry,
  ContinentalState,
  PlayerRealm,
  RealmLogEntry,
} from './realmTypes.ts';

// ---------------------------------------------------------------------------
// Server -> client
// ---------------------------------------------------------------------------

export type ServerToClientMessage =
  | { type: 'error'; payload: { code?: string; message: string } }
  | { type: 'auth:token'; payload: { roomId: string; playerId: string; token: string } }
  | {
      type: 'realm:init';
      /** Own city in full, every other city as a summary. */
      payload: { realms: Array<PlayerRealm | Record<string, unknown>>; ownerId: string; continent: ContinentalState };
    }
  | { type: 'realm:update'; payload: { realm: PlayerRealm } }
  | {
      type: 'realm:tick';
      payload: {
        /** Own city without its log; history only every 5th tick. */
        own: Record<string, unknown> | null;
        /** The city being visited, same shape as own. */
        viewed: Record<string, unknown> | null;
        /** Every other city as a short summary (isSummary: true). */
        summaries: Record<string, unknown>[];
        order: string[];
        continent: ContinentalState;
      };
    }
  | { type: 'realm:continent'; payload: { continent: ContinentalState } }
  | { type: 'realm:log'; payload: { ownerId: string; entry: RealmLogEntry } }
  | { type: 'realm:fx'; payload: { ownerId: string; x: number; z: number; color: string } }
  | {
      type: 'realm:busy';
      payload: { ownerId: string; busy: boolean; cooldownSeconds?: number; limitReason?: string };
    }
  | { type: 'realm:citizen_ranks'; payload: { ownerId: string; ranks: CitizenRankEntry[] } }
  | {
      type: 'realm:citizen_file';
      payload: { ownerId: string; citizenId: string; record: CitizenFileRecord | null };
    }
  | { type: 'realm:regenerated'; payload: { ownerId: string; undoSeconds: number } };

export type ServerToClientType = ServerToClientMessage['type'];

// ---------------------------------------------------------------------------
// Client -> server
// ---------------------------------------------------------------------------

/** Every realm:* message a client may send. Their fields are checked in server/schemas.ts. */
export const REALM_ACTION_TYPES = [
  'realm:view',
  'realm:build',
  'realm:upgrade',
  'realm:demolish',
  'realm:policy',
  'realm:workers',
  'realm:toggle_auto_workers',
  'realm:sell_specialty',
  'realm:trade_specialty',
  'realm:trade',
  'realm:barter',
  'realm:unlock_tech',
  'realm:resolve_disturbance',
  'realm:civic_action',
  'realm:citizen_events',
  'realm:citizen_file',
  'realm:regenerate',
  'realm:undo_regenerate',
  'realm:chat',
] as const;

export type RealmActionType = (typeof REALM_ACTION_TYPES)[number];

export interface RoomJoinPayload {
  roomId?: string;
  playerId?: string;
  name?: string;
  color?: string;
  token?: string;
}

export type ClientToServerMessage =
  | { type: 'room:join'; payload: RoomJoinPayload }
  | { type: RealmActionType; payload: Record<string, unknown> };
