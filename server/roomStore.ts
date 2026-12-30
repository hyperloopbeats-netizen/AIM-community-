import fs from 'fs';
import path from 'path';
import type { CitizenFileRecord, ContinentalState, PlayerRealm } from '../src/shared/realmTypes.ts';

/** Everything about a room that has to survive a server restart. */
export interface StoredRoom {
  realms: PlayerRealm[];
  continent: ContinentalState;
  savedAt: number;
  /** playerId -> secret token. Never sent to clients. */
  tokens?: Record<string, string>;
  /** ownerId -> that city's citizens (citizen id -> record). */
  citizens?: Record<string, Record<string, CitizenFileRecord>>;
}

export interface RoomStore {
  readonly kind: 'file' | 'firestore' | 'memory';
  loadRoom(roomId: string): Promise<StoredRoom | null>;
  saveRoom(roomId: string, data: StoredRoom): Promise<void>;
  /** Small server-wide records, such as daily AI usage counters. */
  loadMeta<T>(key: string): Promise<T | null>;
  saveMeta<T>(key: string, value: T): Promise<void>;
}

const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/;

function assertSafeId(id: string): void {
  if (!SAFE_ID.test(id)) throw new Error(`Invalid storage id: ${id}`);
}

/** One JSON file per room. Writes go to a temp file first, then rename, so a crash never leaves half a file. */
export function createFileRoomStore(baseDir: string): RoomStore {
  const roomsDir = path.join(baseDir, 'rooms');
  const metaDir = path.join(baseDir, 'meta');

  async function readJson<T>(file: string): Promise<T | null> {
    try {
      const raw = await fs.promises.readFile(file, 'utf8');
      return JSON.parse(raw) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      console.error(`[roomStore] could not read ${file}:`, err);
      return null;
    }
  }

  async function writeJson(dir: string, file: string, value: unknown): Promise<void> {
    await fs.promises.mkdir(dir, { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(value), 'utf8');
    await fs.promises.rename(tmp, file);
  }

  return {
    kind: 'file',
    async loadRoom(roomId) {
      assertSafeId(roomId);
      return readJson<StoredRoom>(path.join(roomsDir, `${roomId}.json`));
    },
    async saveRoom(roomId, data) {
      assertSafeId(roomId);
      await writeJson(roomsDir, path.join(roomsDir, `${roomId}.json`), data);
    },
    async loadMeta<T>(key: string) {
      assertSafeId(key);
      return readJson<T>(path.join(metaDir, `${key}.json`));
    },
    async saveMeta<T>(key: string, value: T) {
      assertSafeId(key);
      await writeJson(metaDir, path.join(metaDir, `${key}.json`), value);
    },
  };
}

/** The subset of the Firestore client this store uses, so tests can pass a fake. */
export interface FirestoreLike {
  collection(name: string): {
    doc(id: string): {
      get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
      set(data: Record<string, unknown>): Promise<unknown>;
    };
  };
}

/**
 * One Firestore document per room. The room is stored as a JSON string, because
 * Firestore rejects undefined values and nested arrays, and a room is well under
 * Firestore's 1 MiB document limit.
 */
export function createFirestoreRoomStore(db: FirestoreLike, collection: string): RoomStore {
  async function readDoc<T>(id: string): Promise<T | null> {
    const snap = await db.collection(collection).doc(id).get();
    if (!snap.exists) return null;
    const json = snap.data()?.json;
    return typeof json === 'string' ? (JSON.parse(json) as T) : null;
  }
  async function writeDoc(id: string, value: unknown): Promise<void> {
    await db.collection(collection).doc(id).set({ json: JSON.stringify(value), savedAt: Date.now() });
  }
  return {
    kind: 'firestore',
    loadRoom: (roomId) => {
      assertSafeId(roomId);
      return readDoc<StoredRoom>(`room_${roomId}`);
    },
    saveRoom: (roomId, data) => {
      assertSafeId(roomId);
      return writeDoc(`room_${roomId}`, data);
    },
    loadMeta: <T,>(key: string) => {
      assertSafeId(key);
      return readDoc<T>(`meta_${key}`);
    },
    saveMeta: <T,>(key: string, value: T) => {
      assertSafeId(key);
      return writeDoc(`meta_${key}`, value);
    },
  };
}

/** Keeps everything in memory. Used by tests. */
export function createMemoryRoomStore(): RoomStore {
  const rooms = new Map<string, string>();
  const meta = new Map<string, string>();
  return {
    kind: 'memory',
    async loadRoom(roomId) {
      const raw = rooms.get(roomId);
      return raw ? (JSON.parse(raw) as StoredRoom) : null;
    },
    async saveRoom(roomId, data) {
      rooms.set(roomId, JSON.stringify(data));
    },
    async loadMeta<T>(key: string) {
      const raw = meta.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    async saveMeta<T>(key: string, value: T) {
      meta.set(key, JSON.stringify(value));
    },
  };
}

/**
 * Picks the store from the environment:
 * - FIRESTORE_COLLECTION set: Firestore (needs the optional @google-cloud/firestore package,
 *   and Google Cloud credentials, which Cloud Run provides automatically).
 * - Otherwise: JSON files under DATA_DIR (default ./data).
 */
export async function createRoomStoreFromEnv(env: NodeJS.ProcessEnv = process.env): Promise<RoomStore> {
  const collection = env.FIRESTORE_COLLECTION?.trim();
  if (collection) {
    const moduleName = '@google-cloud/firestore';
    const mod = (await import(/* @vite-ignore */ moduleName)) as {
      Firestore: new (opts?: Record<string, unknown>) => FirestoreLike;
    };
    console.log(`[roomStore] saving cities to Firestore collection "${collection}"`);
    return createFirestoreRoomStore(new mod.Firestore(), collection);
  }
  const dir = path.resolve(env.DATA_DIR || path.join(process.cwd(), 'data'));
  console.log(`[roomStore] saving cities as JSON files in ${dir}`);
  return createFileRoomStore(dir);
}
