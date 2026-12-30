import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import path from 'path';
import { runEconomyTick } from './economyTick.ts';
import {
  ROOM_IDLE_UNLOAD_MS,
  aiBudget,
  dirtyRooms,
  initRoomServices,
  markRoomDirty,
  rooms,
  saveDirtyRooms,
  saveRoomNow,
} from './rooms.ts';
import { attachWebSocketServer } from './ws.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  await initRoomServices();
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const httpServer = http.createServer(app);
  attachWebSocketServer(httpServer);

  // Authoritative city economy & continental growth tick every 2 seconds
  setInterval(() => runEconomyTick(), 2000);

  // Save changed cities every 10 seconds, and everything on shutdown
  setInterval(() => {
    void saveDirtyRooms();
  }, 10_000);

  // Save and unload rooms nobody has been in for a while; they reload on the next join
  setInterval(
    () => {
      const now = Date.now();
      for (const room of Array.from(rooms.values())) {
        for (const [ownerId, replaced] of room.replacedRealms) {
          if (replaced.until < now) room.replacedRealms.delete(ownerId);
        }
        if (room.sockets.size > 0 || room.realmBusy.size > 0) continue;
        if (room.emptySince === null || now - room.emptySince < ROOM_IDLE_UNLOAD_MS) continue;
        void (async () => {
          await saveRoomNow(room);
          if (room.sockets.size === 0 && !dirtyRooms.has(room.roomId) && rooms.get(room.roomId) === room) {
            rooms.delete(room.roomId);
          }
        })();
      }
    },
    Math.min(60_000, ROOM_IDLE_UNLOAD_MS)
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[rooms] ${signal} received, saving ${rooms.size} room(s)...`);
    for (const room of rooms.values()) markRoomDirty(room);
    await saveDirtyRooms();
    await aiBudget.flush();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  if (process.env.NODE_ENV !== 'production') {
    // Vite is only needed while developing, so production never loads it
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still emits an unconditional transport.connect() to port 24678
    // in middlewareMode even when hmr/ws are false, which throws
    // "WebSocket closed without opened." behind reverse proxies.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AIM Community server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AIM Community server:', err);
  process.exit(1);
});
