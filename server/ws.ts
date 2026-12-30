import crypto from 'crypto';
import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import type { ServerToClientMessage } from '../src/shared/types.ts';
import { PRESET_COLORS } from '../src/shared/colors.ts';
import { createUniquePlayerRealm, recalculateContinent } from '../src/shared/realmGenerator.ts';
import { handleRealmMessage } from './realmActions.ts';
import {
  RoomLimitError,
  broadcastContinent,
  getOrCreateRoom,
  makeId,
  markRoomDirty,
  realmSummary,
  rooms,
  sendCitizenRanks,
  sendJson,
  socketMeta,
  type PlayerRecord,
  type RoomState,
} from './rooms.ts';
import { parseClientMessage } from './schemas.ts';

export const PLAYER_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function createPlayerToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Constant-time comparison of a stored token with the one a client sent. */
export function tokensMatch(expected: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Largest WebSocket frame accepted from a client. */
export const MAX_WS_PAYLOAD_BYTES = 16 * 1024;

/** Handles joins (with the player's secret token), realm:* messages and disconnects on /ws. */
export function attachWebSocketServer(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: MAX_WS_PAYLOAD_BYTES });

  wss.on('connection', (ws) => {
    ws.on('message', async (raw) => {
      const msg = parseClientMessage(raw);
      if (!msg) return;

      if (msg.type === 'room:join') {
        const roomId = String(msg.payload?.roomId || 'studio-1');
        let room: RoomState;
        try {
          room = await getOrCreateRoom(roomId);
        } catch (err) {
          const message = err instanceof RoomLimitError ? err.message : 'Could not open this city right now.';
          if (!(err instanceof RoomLimitError)) console.error('[rooms] join failed:', err);
          sendJson(ws, { type: 'error', payload: { code: 'room_unavailable', message } });
          ws.close();
          return;
        }
        if (ws.readyState !== WebSocket.OPEN) return;
        const requestedId = String(msg.payload?.playerId || '');
        const playerId = PLAYER_ID_PATTERN.test(requestedId) ? requestedId : makeId('p');
        const name =
          String(msg.payload?.name || 'Builder')
            .replace(/[<>]/g, '')
            .slice(0, 20) || 'Builder';
        const color =
          typeof msg.payload?.color === 'string' && HEX_COLOR_PATTERN.test(msg.payload.color)
            ? msg.payload.color
            : PRESET_COLORS[room.players.size % PRESET_COLORS.length];

        // Only the device holding this player's secret token may join as them
        const knownToken = room.tokens.get(playerId);
        let issuedToken: string | null = null;
        if (knownToken) {
          if (!tokensMatch(knownToken, msg.payload?.token)) {
            sendJson(ws, {
              type: 'error',
              payload: { code: 'auth_refused', message: 'This city belongs to another device.' },
            });
            ws.close();
            return;
          }
        } else {
          issuedToken = createPlayerToken();
          room.tokens.set(playerId, issuedToken);
        }

        // Detach any prior socket for this playerId (same owner reconnecting from a new tab)
        const prevSocket = room.sockets.get(playerId);
        if (prevSocket && prevSocket !== ws) {
          prevSocket.close();
        }

        const existing = room.players.get(playerId);
        const player: PlayerRecord = existing
          ? { ...existing, name, color, lastSeen: Date.now() }
          : { id: playerId, name, color, lastSeen: Date.now() };

        room.players.set(playerId, player);
        room.sockets.set(playerId, ws);
        room.emptySince = null;
        socketMeta.set(ws, { roomId: room.roomId, playerId });

        // Ensure every joining player gets their own unique 3D castle realm
        let realm = room.realms.get(playerId);
        if (!realm) {
          realm = createUniquePlayerRealm(playerId, player.name, player.color, room.roomId, 0);
          room.realms.set(playerId, realm);
        } else {
          realm.ownerName = player.name;
          realm.bannerColor = player.color;
        }
        realm.ownerLastSeenAt = Date.now();
        realm.away = false;

        if (issuedToken) {
          sendJson(ws, {
            type: 'auth:token',
            payload: { roomId: room.roomId, playerId, token: issuedToken },
          });
        }
        recalculateContinent(room.continent, Array.from(room.realms.values()));
        sendJson(ws, {
          type: 'realm:init',
          payload: {
            realms: Array.from(room.realms.values()).map((r) => (r.ownerId === playerId ? r : realmSummary(r))),
            ownerId: playerId,
            continent: room.continent,
          },
        });
        broadcastContinent(room);
        sendCitizenRanks(room, playerId);
        markRoomDirty(room);
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;
      player.lastSeen = Date.now();

      handleRealmMessage(room, player, msg.type, msg.payload);
      markRoomDirty(room);
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      if (room.sockets.get(meta.playerId) === ws) {
        room.sockets.delete(meta.playerId);
        room.players.delete(meta.playerId);
        room.viewing.delete(meta.playerId);
        const realm = room.realms.get(meta.playerId);
        if (realm) realm.ownerLastSeenAt = Date.now();
        if (room.sockets.size === 0) room.emptySince = Date.now();
        markRoomDirty(room);
      }
    });
  });

  return wss;
}
