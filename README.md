# AIM Community

A multiplayer 3D coastal city builder. Every player grows their own island city, trades with
neighbors and three AI communities, and can give an AI council (Gemini, called from the server)
plain-language orders to plan and build.

The browser client is React + three.js (`src/`). One Node server (`server/`) owns every city's
economy and talks to clients over a WebSocket at `/ws`.

## Run it

Needs Node 22 or later.

```bash
npm install
cp .env.example .env      # then add your GEMINI_API_KEY
npm run dev               # http://localhost:3000, with Vite for the client
```

For production:

```bash
npm run build             # client into dist/, server bundle into dist-server/server.js
npm start                 # NODE_ENV=production node dist-server/server.js
```

Other scripts: `npm test` (unit tests with Node's test runner), `npm run lint` (TypeScript check).

## Environment variables

| Variable | Default | What it does |
| --- | --- | --- |
| `GEMINI_API_KEY` | none | Key for the AI council. Without it, AI commands answer with an error and the rest of the game works. |
| `PORT` | `3000` | HTTP and WebSocket port. |
| `FIRESTORE_COLLECTION` | unset | When set, cities are saved in this Firestore collection (one document per room). Use this on Cloud Run. |
| `DATA_DIR` | `./data` | Where cities are saved as JSON files when `FIRESTORE_COLLECTION` isn't set. |
| `AI_COOLDOWN_SECONDS` | `20` | Minimum time between two AI commands from one player. |
| `AI_PER_PLAYER_DAILY` | `30` | AI commands one player may send per day (UTC). |
| `AI_GLOBAL_DAILY` | `500` | AI commands the whole server may send per day (UTC). |
| `MAX_ROOMS` | `50` | Rooms held in memory at once. Joins that would open more are refused. |
| `ROOM_IDLE_UNLOAD_SECONDS` | `600` | An empty room is saved and unloaded after this long. |

## Saving cities

Cities are saved every 10 seconds and on shutdown (`SIGTERM`/`SIGINT`), and load again on the
next join. Locally they go to `data/rooms/<room>.json`. The disk of a Cloud Run service is wiped
on every restart, so when the app is published there, turn on Firestore in the same Google Cloud
project and set `FIRESTORE_COLLECTION` (for example `aim-rooms`). Cloud Run's service account
provides the credentials. As a stopgap without Firestore, run exactly one instance (minimum and
maximum 1) so players share one copy, knowing a restart still loses cities.

## Players and tokens

On a player's first join the server issues a secret token, which the browser keeps in
`localStorage` (`aim_player_token:<room>`). A later join as that player needs the token, so nobody
can take over someone else's city. Clearing browser storage on a device means that device can no
longer open its old city.

## Code map

- `server/index.ts`: Express, startup, timers, shutdown, Vite in development.
- `server/ws.ts`: WebSocket connections, joins with tokens, message routing.
- `server/schemas.ts`: shape checks for every incoming message.
- `server/realmActions.ts`: one function per `realm:*` message.
- `server/economyTick.ts`: the 2-second economy tick.
- `server/rooms.ts`: room state, loading, saving and sending.
- `server/roomStore.ts`: JSON-file and Firestore storage.
- `server/aiBudget.ts`: Gemini cooldown and daily limits.
- `server/citizenLedger.ts`: each city's citizens and their conversations.
- `server/realmOrchestrator.ts`: the Gemini call for the AI council.
- `src/shared/types.ts`: every WebSocket message, typed.
- `src/shared/realmGenerator.ts`: city generation and economy rules.
