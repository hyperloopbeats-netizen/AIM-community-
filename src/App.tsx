import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Copy,
  Check,
  Coins,
  Trees,
  Mountain,
  Gem,
  Wheat,
  Hammer,
  Users,
  Sun,
  Moon,
  CloudRain,
  Navigation,
  AlertTriangle,
  Flame,
  MessageSquare,
  X,
  RotateCw,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import { PRESET_COLORS } from './shared/colors.ts';
import type { ServerToClientMessage } from './shared/types.ts';
import { TitleScreen } from './components/TitleScreen.tsx';
import { RealmViewport, type AtmosphereSummary, type CameraPreset } from './components/RealmViewport.tsx';
import { RealmBottomDock, type RealmDockTab } from './components/RealmBottomDock.tsx';
import { GrowthWheel } from './components/GrowthWheel.tsx';
import { SuggestionDrawer } from './components/SuggestionDrawer.tsx';
import { createInitialContinent, createUniquePlayerRealm } from './shared/realmGenerator.ts';
import { formatTimeOfDay } from './shared/realmDaemons.ts';
import { computePollutionMetrics } from './shared/stagnationSystem.ts';
import type { CitizenCommEvent } from './shared/villagerSim.ts';
import { SPECIALTY_META } from './shared/realmTypes.ts';
import type {
  BuildingKind,
  ChildVoidRosterItem,
  CitizenFileRecord,
  CitizenRankEntry,
  CivicActionKind,
  ContinentalState,
  DaemonSnapshot,
  DisturbanceResolution,
  FoodPriority,
  HabitatSanctuary,
  PlayerRealm,
  RealmLogEntry,
  TenantProfile,
  TreeGrowthMetrics,
  VillagerRosterItem,
  WeatherKind,
} from './shared/realmTypes.ts';
import { studioAudio } from './lib/audio.ts';
import { mergeRealmTick } from './lib/mergeRealmTick.ts';
import { loadGraphicsLevel, saveGraphicsLevel, type GraphicsLevel } from './lib/graphics.ts';
import { getLiveStat, liveStatSetters, subscribeLiveStat, useLiveStat } from './lib/liveStats.ts';

const PROFILE_KEY = 'aim_tenant_profile';

/** Moves profiles saved under the old Forgebound keys to the AIM keys, once. */
function migrateLegacyProfileKeys(): void {
  try {
    if (localStorage.getItem(PROFILE_KEY)) return;
    const old = localStorage.getItem('forgebound_tenant_profile');
    if (old) {
      localStorage.setItem(PROFILE_KEY, old);
      localStorage.removeItem('forgebound_tenant_profile');
    }
  } catch {
    // ignore storage errors
  }
}

function getStoredTenantProfile(): TenantProfile {
  migrateLegacyProfileKeys();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TenantProfile>;
      if (parsed && parsed.id && parsed.name) {
        return {
          id: parsed.id,
          name: parsed.name,
          unitCode: parsed.unitCode || 'PH-402',
          color: parsed.color || PRESET_COLORS[0],
          householdVoids: Math.max(0, Math.min(2, Number(parsed.householdVoids) || 0)),
        };
      }
    }
    const legacyRaw = localStorage.getItem('forgebound_profile');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as { id?: string; name?: string; color?: string };
      return {
        id: legacy.id || `p-${Math.random().toString(36).slice(2, 9)}`,
        name: legacy.name || 'Alex',
        unitCode: 'PH-402',
        color: legacy.color || PRESET_COLORS[0],
        householdVoids: 1,
      };
    }
  } catch {
    // ignore storage errors
  }
  const id = `p-${Math.random().toString(36).slice(2, 9)}`;
  const color = PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)];
  return { id, name: 'Alex', unitCode: 'MY-01', color, householdVoids: 1 };
}

// Secret token the server issues on a player's first join. It proves this device owns the city.
function playerTokenKey(roomId: string): string {
  return `aim_player_token:${roomId}`;
}

function getStoredPlayerToken(roomId: string): string | undefined {
  try {
    return localStorage.getItem(playerTokenKey(roomId)) || undefined;
  } catch {
    return undefined;
  }
}

function storePlayerToken(roomId: string, token: string): void {
  try {
    localStorage.setItem(playerTokenKey(roomId), token);
  } catch {
    // ignore storage errors
  }
}

function getRoomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || 'city-1').replace(/[^a-zA-Z0-9_-]/g, '') || 'city-1';
}

/** Time and weather chip; re-renders on its own as the 3D view's clock moves. */
function LiveClockChip() {
  const atmosphere = useLiveStat('atmosphere');
  return (
    <>
      {atmosphere.weather === 'rain' ? (
        <CloudRain className="h-2.5 w-2.5 text-sky-300" />
      ) : atmosphere.phase === 'Night' ? (
        <Moon className="h-2.5 w-2.5 text-sky-300" />
      ) : (
        <Sun className="h-2.5 w-2.5 text-amber-300" />
      )}
      <span className="font-mono">{formatTimeOfDay(atmosphere.timeOfDay)}</span>
    </>
  );
}

export default function App() {
  const [tenantProfile, setTenantProfile] = useState<TenantProfile>(() => getStoredTenantProfile());
  const [roomId, setRoomId] = useState(() => getRoomFromUrl());
  const [joined, setJoined] = useState(false);

  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // 3D Modern City & Tenant Experience state
  const [realms, setRealms] = useState<PlayerRealm[]>(() => [
    createUniquePlayerRealm(tenantProfile.id, tenantProfile.name, tenantProfile.color, roomId, 0),
  ]);
  const [continent, setContinent] = useState<ContinentalState>(() => createInitialContinent());
  const [viewingRealmId, setViewingRealmId] = useState<string>(tenantProfile.id);
  const [realmBuildKind, setRealmBuildKind] = useState<Exclude<BuildingKind, 'keep'> | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [hudOpen, setHudOpen] = useState(false);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [focusCoords, setFocusCoords] = useState<{ x: number; z: number; nonce: number } | null>(null);
  const [groveTrigger, setGroveTrigger] = useState(0);
  const [dockTab, setDockTab] = useState<RealmDockTab>('build');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [realmAiBusy, setRealmAiBusy] = useState<Record<string, boolean>>({});
  // When our own AI cooldown ends (ms timestamp), as told by the server
  const [aiCooldownUntil, setAiCooldownUntil] = useState(0);
  // When the last "New Biome" can no longer be undone (ms timestamp), or 0
  const [regenUndoUntil, setRegenUndoUntil] = useState(0);
  useEffect(() => {
    if (regenUndoUntil <= 0) return;
    const t = window.setTimeout(() => setRegenUndoUntil(0), Math.max(0, regenUndoUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [regenUndoUntil]);
  const [placementGrid, setPlacementGrid] = useState<'grid' | 'free'>('grid');
  const [showInteriors, setShowInteriors] = useState(false);
  const [inspectBuildingId, setInspectBuildingId] = useState<string | null>(null);
  const [followVillagerId, setFollowVillagerId] = useState<string | null>(null);
  const [clockPaused, setClockPaused] = useState(false);
  const [timeJump, setTimeJump] = useState<{ hour: number; nonce: number } | null>(null);
  const [weatherOverride, setWeatherOverride] = useState<WeatherKind | 'auto'>('auto');
  const [graphics, setGraphics] = useState<GraphicsLevel>(() => loadGraphicsLevel());
  const [citizenRanks, setCitizenRanks] = useState<CitizenRankEntry[]>([]);
  const [inspectedCitizen, setInspectedCitizen] = useState<CitizenFileRecord | null>(null);
  // Stats from the 3D view live in a small store (src/lib/liveStats.ts) so they don't re-render the whole app
  const treeGrowth = useLiveStat('treeGrowth');
  const seededRef = useRef(false);
  const seenDisturbanceIdsRef = useRef<Set<string>>(new Set());
  const realmFxQueueRef = useRef<Array<{ x: number; z: number; color: string }>>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const sendRealmWs = useCallback((type: string, payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  // The 3D view only simulates citizens of the city being viewed; report them only for our own city
  const viewingOwnRealmRef = useRef(true);
  viewingOwnRealmRef.current = viewingRealmId === tenantProfile.id;
  const viewingRealmIdRef = useRef(viewingRealmId);
  viewingRealmIdRef.current = viewingRealmId;

  // Tell the server which city we're looking at, so it sends that one in full
  useEffect(() => {
    if (!joined || !connected) return;
    sendRealmWs('realm:view', { ownerId: viewingRealmId });
  }, [joined, connected, viewingRealmId, sendRealmWs]);

  // Register this city's initial citizens with the server once they appear
  useEffect(() => {
    if (!joined || !connected) return;
    const trySeed = () => {
      const villagerRoster = getLiveStat('villagerRoster');
      if (seededRef.current || villagerRoster.length === 0 || !viewingOwnRealmRef.current) return;
      seededRef.current = true;
      sendRealmWs('realm:citizen_events', {
        seed: villagerRoster.map((v) => ({
          id: v.id,
          name: v.name,
          role: v.role,
          unitCode: v.unitCode || 'A1',
        })),
      });
    };
    trySeed();
    return subscribeLiveStat('villagerRoster', trySeed);
  }, [joined, connected, sendRealmWs]);

  // Citizen conversations arrive about every 1.2 s; the server accepts one batch per second
  const pendingCommEventsRef = useRef<CitizenCommEvent[]>([]);
  const lastCommSendRef = useRef(0);
  const handleCommEvents = useCallback(
    (events: CitizenCommEvent[]) => {
      if (events.length === 0 || !viewingOwnRealmRef.current) return;
      pendingCommEventsRef.current.push(...events);
      const now = Date.now();
      if (now - lastCommSendRef.current < 1100) return;
      lastCommSendRef.current = now;
      const batch = pendingCommEventsRef.current.splice(0, 40);
      pendingCommEventsRef.current = [];
      sendRealmWs('realm:citizen_events', { events: batch });
    },
    [sendRealmWs]
  );

  const handleInspectCitizenFile = useCallback(
    (citizenId: string | null) => {
      if (!citizenId) {
        setInspectedCitizen(null);
        return;
      }
      sendRealmWs('realm:citizen_file', { citizenId });
    },
    [sendRealmWs]
  );

  // WebSocket lifecycle with auto-reconnect (city sync only)
  useEffect(() => {
    if (!joined) return;
    let disposed = false;
    let reconnectTimer = 0;
    let refused = false;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            payload: {
              roomId,
              playerId: tenantProfile.id,
              name: tenantProfile.name,
              color: tenantProfile.color,
              token: getStoredPlayerToken(roomId),
            },
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerToClientMessage;
        } catch {
          return;
        }

        const pl = msg.payload as Record<string, unknown>;
        const msgType = String(msg.type);

        if (msgType === 'auth:token') {
          if (typeof pl.token === 'string' && pl.playerId === tenantProfile.id) {
            storePlayerToken(String(pl.roomId || roomId), pl.token);
          }
          return;
        }
        if (msgType === 'realm:regenerated') {
          if (pl.ownerId === tenantProfile.id) {
            const seconds = typeof pl.undoSeconds === 'number' ? pl.undoSeconds : 0;
            setRegenUndoUntil(seconds > 0 ? Date.now() + seconds * 1000 : 0);
          }
          return;
        }
        if (msgType === 'realm:citizen_ranks') {
          if (pl.ownerId === tenantProfile.id && Array.isArray(pl.ranks)) {
            setCitizenRanks(pl.ranks as CitizenRankEntry[]);
          }
          return;
        }
        if (msgType === 'realm:citizen_file') {
          if (pl.record) setInspectedCitizen(pl.record as CitizenFileRecord);
          return;
        }
        if (msgType === 'realm:init') {
          const list = pl.realms as PlayerRealm[];
          if (Array.isArray(list) && list.length > 0) {
            setRealms(list);
            setViewingRealmId(String(pl.ownerId || tenantProfile.id));
          }
          if (pl.continent) setContinent(pl.continent as ContinentalState);
          return;
        }
        if (msgType === 'realm:update') {
          const updated = pl.realm as PlayerRealm;
          if (updated?.ownerId) {
            setRealms((prev) =>
              prev.some((r) => r.ownerId === updated.ownerId)
                ? prev.map((r) => (r.ownerId === updated.ownerId ? updated : r))
                : [...prev, updated]
            );
          }
          return;
        }
        if (msgType === 'realm:tick') {
          const own = pl.own as PlayerRealm | null;
          const viewed = pl.viewed as PlayerRealm | null;
          const summaries = Array.isArray(pl.summaries) ? (pl.summaries as PlayerRealm[]) : [];
          const order = Array.isArray(pl.order) ? (pl.order as string[]) : null;
          setRealms((prev) => mergeRealmTick(prev, own, viewed, summaries, order, viewingRealmIdRef.current, tenantProfile.id));
          if (pl.continent) setContinent(pl.continent as ContinentalState);
          return;
        }
        if (msgType === 'realm:continent') {
          if (pl.continent) setContinent(pl.continent as ContinentalState);
          return;
        }
        if (msgType === 'realm:log') {
          const oid = String(pl.ownerId || '');
          const entry = pl.entry as RealmLogEntry;
          setRealms((prev) =>
            prev.map((r) => (r.ownerId === oid ? { ...r, log: [...r.log, entry].slice(-60) } : r))
          );
          if (entry?.status === 'ok' && entry.role === 'architect') studioAudio.agentBuild();
          return;
        }
        if (msgType === 'realm:fx') {
          realmFxQueueRef.current.push({
            x: Number(pl.x) || 0,
            z: Number(pl.z) || 0,
            color: String(pl.color || '#38BDF8'),
          });
          studioAudio.build();
          return;
        }
        if (msgType === 'realm:busy') {
          const oid = String(pl.ownerId || '');
          setRealmAiBusy((prev) => ({ ...prev, [oid]: Boolean(pl.busy) }));
          if (oid === tenantProfile.id && typeof pl.cooldownSeconds === 'number') {
            setAiCooldownUntil(Date.now() + pl.cooldownSeconds * 1000);
          }
          return;
        }
        if (msgType === 'error') {
          if (pl.code === 'auth_refused') refused = true;
          showToast(String(pl.message || 'District sync error'));
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!disposed && !refused) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [joined, roomId, tenantProfile.id, tenantProfile.name, tenantProfile.color, showToast]);

  // Global keyboard shortcuts (no accidental screen selection on Ctrl+A)
  useEffect(() => {
    if (!joined) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') {
        e.preventDefault();
        return;
      }
      if (e.code === 'KeyH') setDockCollapsed((c) => !c);
      if (e.code === 'KeyG') {
        setPlacementGrid((g) => {
          const next = g === 'grid' ? 'free' : 'grid';
          showToast(next === 'grid' ? 'Grid snap enabled (4m)' : 'Free placement enabled');
          return next;
        });
      }
      if (e.code === 'Escape') {
        setRealmBuildKind(null);
        setSelectedBuildingId(null);
        setInspectBuildingId(null);
        setFollowVillagerId(null);
        setWheelOpen(false);
        setTaskOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [joined, showToast]);

  const handleJoin = (opts: {
    name: string;
    unitCode: string;
    householdVoids: number;
    roomId: string;
    color: string;
  }) => {
    const nextProfile: TenantProfile = {
      id: tenantProfile.id,
      name: opts.name,
      unitCode: opts.unitCode,
      householdVoids: opts.householdVoids,
      color: opts.color,
    };
    setTenantProfile(nextProfile);
    setRoomId(opts.roomId);
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(nextProfile));
      localStorage.removeItem('forgebound_profile');
    } catch {
      // ignore
    }
    const url = new URL(window.location.href);
    url.searchParams.set('room', opts.roomId);
    window.history.replaceState({}, '', url.toString());
    setDockCollapsed(true);
    setWheelOpen(false);
    setTaskOpen(false);
    setHudOpen(false);
    setAutoOrbit(true);
    setJoined(true);
  };

  const handleCopyInvite = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    void navigator.clipboard?.writeText(url.toString());
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
    showToast('District invite link copied');
  };

  const handleFocusMyUnit = () => {
    setAutoOrbit(false);
    const myTenant = getLiveStat('villagerRoster').find((v) => v.isPlayerTenant);
    if (myTenant) {
      setInspectBuildingId(null);
      setFollowVillagerId(myTenant.id);
      showToast(`Following ${myTenant.name} · Unit ${myTenant.unitCode ?? tenantProfile.unitCode}`);
      return;
    }
    const myHome = realms
      .find((r) => r.ownerId === viewingRealmId)
      ?.buildings.find((b) => b.kind === 'keep' || b.kind === 'condo');
    if (myHome) {
      setFollowVillagerId(null);
      setInspectBuildingId(myHome.id);
      showToast(`Inspecting Mayor's Residence · ${tenantProfile.unitCode}`);
    }
  };

  const handleResolveDisturbance = useCallback(
    (disturbanceId: string, action: DisturbanceResolution) => {
      sendRealmWs('realm:resolve_disturbance', { disturbanceId, action });
      studioAudio.calm();
      showToast(
        action === 'welcome'
          ? 'Hosting neighborhood welcome!'
          : action === 'mediate'
            ? 'Mediating with neighbors'
            : 'Quiet hours activated'
      );
    },
    [sendRealmWs, showToast]
  );

  const handleCivicAction = useCallback(
    (action: CivicActionKind) => {
      sendRealmWs('realm:civic_action', { action });
      if (action === 'plant_grove') {
        setGroveTrigger((n) => n + 1);
        studioAudio.grove();
        showToast('Planting new coastal grove away from buildings');
      } else if (action === 'beach_bonfire') {
        studioAudio.calm();
        showToast('Beach bonfire lit — vibe & morale rising!');
      } else {
        studioAudio.calm();
        showToast('Quiet Sweep dispatched — noise & wear suppressed');
      }
    },
    [sendRealmWs, showToast]
  );

  const handleFocusCoords = useCallback((x: number, z: number) => {
    setAutoOrbit(false);
    setFollowVillagerId(null);
    setInspectBuildingId(null);
    setFocusCoords({ x, z, nonce: Date.now() });
  }, []);

  // Gentle alert chime + brief toast when a brand-new newcomer disturbance spawns
  const viewingDists = realms.find((r) => r.ownerId === viewingRealmId)?.economy.neighborhood?.activeDisturbances;
  useEffect(() => {
    if (!joined || !viewingDists) return;
    for (const d of viewingDists) {
      if (!seenDisturbanceIdsRef.current.has(d.id)) {
        seenDisturbanceIdsRef.current.add(d.id);
        studioAudio.disturbanceAlert();
        showToast(`${d.positive ? 'Warm arrival' : 'Disturbance'}: ${d.title}`);
      }
    }
  }, [joined, viewingDists, showToast]);

  if (!joined) {
    return (
      <TitleScreen
        defaultName={tenantProfile.name}
        defaultUnit={tenantProfile.unitCode}
        defaultVoids={tenantProfile.householdVoids}
        defaultRoom={roomId}
        defaultColor={tenantProfile.color}
        onJoin={handleJoin}
      />
    );
  }

  // Another city arrives as a short summary first; show our own until its full copy is here
  const ownRealmFull = realms.find((r) => r.ownerId === tenantProfile.id && !r.isSummary);
  const viewedRealm = realms.find((r) => r.ownerId === viewingRealmId && !r.isSummary);
  const activeRealm = viewedRealm ?? ownRealmFull ?? realms.find((r) => !r.isSummary) ?? realms[0];
  const ownRealm = ownRealmFull ?? activeRealm;
  const isOwnRealm = activeRealm?.ownerId === tenantProfile.id;
  const livePollution =
    activeRealm?.economy.pollution ??
    (activeRealm
      ? computePollutionMetrics(
          activeRealm,
          treeGrowth?.matureTrees ?? 120,
          treeGrowth?.newGrowthSaplings ?? 0,
          activeRealm.economy.stagnation?.level ?? 0,
          activeRealm.economy.stagnation?.positiveCommsPct ?? 68
        )
      : { noise: 10, damage: 5, anger: 8, pressureIndex: 8, treeMitigation: 18, level: 'calm' as const });

  const nbState = activeRealm?.economy.neighborhood ?? null;
  const negDistCount = nbState?.activeDisturbances.filter((d) => !d.positive).length ?? 0;

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#061220] text-slate-100 select-none">
      {/* Ultra-minimal translucent coastal bar — zero clutter over the view */}
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#06101B]/38 px-2.5 sm:px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-xs sm:text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            AIM Community
          </span>
          <span className="hidden sm:inline text-xs font-medium text-cyan-200/70 whitespace-nowrap shrink-0">
            a coastal getaway
          </span>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="hidden md:flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-xs text-white/65 hover:text-cyan-200 cursor-pointer whitespace-nowrap"
            title="Copy coastal island invite link"
          >
            <span className="font-mono">{roomId}</span>
            {copiedLink ? <Check className="h-2.5 w-2.5 text-emerald-300" /> : <Copy className="h-2.5 w-2.5" />}
          </button>
          <span
            className="hidden md:inline-block h-1.5 w-1.5 rounded-full shrink-0"
            title={connected ? 'Live' : 'Reconnecting'}
            style={{ backgroundColor: connected ? '#10B981' : '#F59E0B' }}
          />
        </div>

        {/* Tiny minimal right controls: HUD toggle, Orbit toggle, Home, Mute */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setHudOpen((v) => !v)}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              hudOpen
                ? 'border-cyan-300/50 bg-cyan-400/22 text-cyan-100'
                : 'border-white/14 bg-white/[0.05] text-white/80 hover:bg-white/12'
            }`}
            title="Toggle resources, vibe & pollution strip"
          >
            <BarChart3 className="h-2.5 w-2.5" />
            <span>HUD</span>
            {negDistCount > 0 && !hudOpen && (
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setAutoOrbit((v) => !v)}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              autoOrbit
                ? 'border-emerald-300/40 bg-emerald-400/18 text-emerald-200'
                : 'border-white/14 bg-white/[0.05] text-white/75 hover:bg-white/12'
            }`}
            title={autoOrbit ? 'Pause gentle coastal orbit' : 'Resume gentle coastal orbit'}
          >
            <RotateCw className={`h-2.5 w-2.5 ${autoOrbit ? 'animate-spin' : ''}`} style={autoOrbit ? { animationDuration: '9s' } : undefined} />
            <span className="hidden sm:inline">Orbit</span>
          </button>
          <button
            type="button"
            onClick={handleFocusMyUnit}
            className="flex items-center gap-1 rounded-md border border-cyan-300/35 bg-cyan-400/16 px-2 py-0.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/28 cursor-pointer whitespace-nowrap"
            title="Follow your resident tenant & dependent child voids"
          >
            <Navigation className="h-2.5 w-2.5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              studioAudio.muted = next;
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="rounded-md border border-white/12 p-1 text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
          </button>
        </div>
      </header>

      {/* Full-Viewport 3D Coastal City Simulator */}
      {activeRealm && (
        <main className="relative flex-1 min-h-0 overflow-hidden bg-[#12263C]">
          <RealmViewport
            realm={activeRealm}
            continent={continent}
            tenantProfile={tenantProfile}
            isOwnRealm={isOwnRealm}
            buildKind={realmBuildKind}
            placementGrid={placementGrid}
            showInteriors={showInteriors}
            inspectBuildingId={inspectBuildingId}
            followVillagerId={followVillagerId}
            selectedBuildingId={selectedBuildingId}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            aiBusy={Boolean(realmAiBusy[activeRealm.ownerId])}
            clockPaused={clockPaused}
            timeJump={timeJump}
            weatherOverride={weatherOverride}
            pressureIndex={livePollution.pressureIndex}
            fxQueueRef={realmFxQueueRef}
            focusCoords={focusCoords}
            groveTrigger={groveTrigger}
            autoOrbit={autoOrbit}
            onUserInteract={() => setAutoOrbit(false)}
            onPlaceBuilding={(kind, x, z, rotation) => {
              sendRealmWs('realm:build', { kind, x, z, rotation });
            }}
            onSelectBuilding={(id) => {
              setSelectedBuildingId(id);
              if (!id) setInspectBuildingId(null);
            }}
            onVillagerRosterUpdate={liveStatSetters.villagerRoster}
            onVoidsUpdate={liveStatSetters.childVoids}
            onSanctuariesUpdate={liveStatSetters.sanctuaries}
            onDaemonsUpdate={liveStatSetters.daemons}
            onAtmosphereUpdate={liveStatSetters.atmosphere}
            onCommEvents={handleCommEvents}
            onTreeGrowthUpdate={liveStatSetters.treeGrowth}
            graphics={graphics}
          />

          {/* Slide-off Top Glass Resource / Vibe / Pollution HUD Strip */}
          <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-20 flex flex-col items-center gap-1 px-[max(0.5rem,env(safe-area-inset-left))]">
            <div
              className={`pointer-events-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-lg border border-white/18 bg-[#06101B]/56 px-2.5 py-1 text-xs text-white shadow-lg tabular-nums transition-all duration-300 ease-out ${
                hudOpen ? 'translate-y-0 opacity-100' : '-translate-y-12 opacity-0 pointer-events-none'
              }`}
            >
              <div className="flex items-center gap-0.5" title={`Gold: ${Math.round(activeRealm.economy.resources.gold)}/${activeRealm.economy.storageCap.gold}`}>
                <Coins className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                <span className="font-mono font-semibold text-amber-200">{Math.round(activeRealm.economy.resources.gold)}</span>
              </div>
              <div className="flex items-center gap-0.5" title={`Wood: ${Math.round(activeRealm.economy.resources.wood)}/${activeRealm.economy.storageCap.wood}`}>
                <Trees className="h-2.5 w-2.5 text-orange-300 shrink-0" />
                <span className="font-mono font-semibold text-orange-200">{Math.round(activeRealm.economy.resources.wood)}</span>
              </div>
              <div className="flex items-center gap-0.5" title={`Stone: ${Math.round(activeRealm.economy.resources.stone)}/${activeRealm.economy.storageCap.stone}`}>
                <Mountain className="h-2.5 w-2.5 text-slate-200 shrink-0" />
                <span className="font-mono font-semibold text-white">{Math.round(activeRealm.economy.resources.stone)}</span>
              </div>
              <div className="flex items-center gap-0.5" title={`Ore: ${Math.round(activeRealm.economy.resources.ore)}/${activeRealm.economy.storageCap.ore}`}>
                <Gem className="h-2.5 w-2.5 text-sky-300 shrink-0" />
                <span className="font-mono font-semibold text-sky-200">{Math.round(activeRealm.economy.resources.ore)}</span>
              </div>
              <div className="flex items-center gap-0.5" title={`Food: ${Math.round(activeRealm.economy.resources.food)}/${activeRealm.economy.storageCap.food}`}>
                <Wheat className="h-2.5 w-2.5 text-lime-300 shrink-0" />
                <span className="font-mono font-semibold text-lime-200">{Math.round(activeRealm.economy.resources.food)}</span>
              </div>
              <div className="flex items-center gap-0.5" title={`Tools: ${Math.round(activeRealm.economy.resources.tools)}/${activeRealm.economy.storageCap.tools}`}>
                <Hammer className="h-2.5 w-2.5 text-amber-400 shrink-0" />
                <span className="font-mono font-semibold text-amber-300">{Math.round(activeRealm.economy.resources.tools)}</span>
              </div>
              {activeRealm.economy.specialty && (
                <button
                  type="button"
                  onClick={() => {
                    setDockCollapsed(false);
                    setDockTab('trade');
                  }}
                  className="flex items-center gap-0.5 border-l border-white/15 pl-2 cursor-pointer hover:opacity-90"
                  title={`${SPECIALTY_META[activeRealm.economy.specialty.key].label} (Unique Island Specialty) — click to sell or trade`}
                  style={{ color: SPECIALTY_META[activeRealm.economy.specialty.key].color }}
                >
                  <Sparkles className="h-2.5 w-2.5 shrink-0" />
                  <span className="font-mono font-semibold">{Math.round(activeRealm.economy.specialty.stock)}</span>
                  <span className="hidden sm:inline text-xs">{SPECIALTY_META[activeRealm.economy.specialty.key].shortLabel}</span>
                </button>
              )}
              <div className="flex items-center gap-0.5 border-l border-white/15 pl-2" title="Tenants / Capacity">
                <Users className="h-2.5 w-2.5 text-indigo-300 shrink-0" />
                <span className="font-mono font-semibold text-white">
                  {activeRealm.economy.population}/{activeRealm.economy.popCap}
                </span>
              </div>

              {/* Neighborhood Vibe micro readout */}
              {nbState && (
                <button
                  type="button"
                  onClick={() => {
                    setDockCollapsed(false);
                    setDockTab('vibe');
                  }}
                  className="flex items-center gap-1 border-l border-white/15 pl-2 text-xs hover:opacity-90 cursor-pointer"
                  title="Open Neighborhood Vibe & Civic Actions"
                  style={{ color: nbState.vibeColor }}
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  <span className="font-mono font-semibold">{nbState.vibeScore}</span>
                  <span className="hidden sm:inline">{nbState.vibeLabel}</span>
                </button>
              )}

              {/* Inline Pollution micro-meters: Noise, Damage, Anger */}
              <div className="flex items-center gap-1.5 border-l border-white/15 pl-2 text-xs font-mono" title="Urban Pressure: Noise / Damage / Anger">
                <span className="flex items-center gap-0.5 text-amber-300">
                  <Volume2 className="h-2.5 w-2.5" />
                  {livePollution.noise}
                </span>
                <span className="flex items-center gap-0.5 text-orange-300">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  {livePollution.damage}
                </span>
                <span className="flex items-center gap-0.5 text-rose-300">
                  <Flame className="h-2.5 w-2.5" />
                  {livePollution.anger}
                </span>
              </div>

              {/* Comms JSON quick link */}
              <button
                type="button"
                onClick={() => {
                  setDockCollapsed(false);
                  setDockTab('comms');
                }}
                className="flex items-center gap-1 border-l border-white/15 pl-2 text-xs text-emerald-300 hover:text-emerald-200 cursor-pointer"
                title="Citizen Sentiment (+1/0/-1) & Global Ranks JSON"
              >
                <MessageSquare className="h-2.5 w-2.5" />
                <span className="font-mono">{citizenRanks.length}</span>
              </button>

              {/* Tree Growth Daemon chip */}
              <button
                type="button"
                onClick={() => {
                  setDockCollapsed(false);
                  setDockTab('daemons');
                }}
                className="flex items-center gap-1 border-l border-white/15 pl-2 text-xs text-emerald-300 hover:text-emerald-200 cursor-pointer"
                title="Sylva Tree Growth Tracker & 11 Daemons"
              >
                <Trees className="h-2.5 w-2.5" />
                <span className="font-mono">{treeGrowth?.newGrowthSaplings ?? 0}+</span>
              </button>

              {/* Time & Weather micro chip */}
              <button
                type="button"
                onClick={() => {
                  setDockCollapsed(false);
                  setDockTab('daemons');
                }}
                className="flex items-center gap-1 border-l border-white/15 pl-2 text-xs text-white/85 hover:text-white cursor-pointer"
                title="Open 11 Daemons, Time & Weather"
              >
                <LiveClockChip />
              </button>

              <button
                type="button"
                onClick={() => setHudOpen(false)}
                title="Hide top HUD strip"
                aria-label="Hide top HUD strip"
                className="ml-0.5 rounded border border-white/12 p-0.5 text-white/60 hover:bg-white/12 hover:text-white cursor-pointer"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
            {toast && (
              <div className="rounded-md border border-cyan-300/40 bg-[#06101B]/72 px-2.5 py-0.5 text-xs font-medium text-cyan-100 shadow-lg">
                {toast}
              </div>
            )}
          </div>

          {regenUndoUntil > 0 && (
            <div className="pointer-events-auto fixed left-1/2 top-16 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-amber-300/40 bg-[#131722]/95 px-4 py-2 text-sm text-white shadow-xl">
              <span>Your city was replaced.</span>
              <button
                type="button"
                onClick={() => {
                  sendRealmWs('realm:undo_regenerate', {});
                  setRegenUndoUntil(0);
                  setViewingRealmId(tenantProfile.id);
                }}
                className="min-h-[44px] rounded-lg bg-amber-500 px-4 font-semibold text-[#111520] hover:bg-amber-400 cursor-pointer"
              >
                Undo
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setRegenUndoUntil(0)}
                className="min-h-[44px] min-w-[44px] rounded-lg text-white/70 hover:text-white cursor-pointer"
              >
                <X className="mx-auto h-4 w-4" />
              </button>
            </div>
          )}

          {/* Left Edge Slide-Off: See-through color-coded Wheel of Growth */}
          <GrowthWheel
            realm={activeRealm}
            isOwnRealm={isOwnRealm}
            treeGrowth={treeGrowth}
            open={wheelOpen}
            onClose={() => setWheelOpen(false)}
            onOpen={() => setWheelOpen(true)}
            onSelectBuildKind={(k) => {
              setRealmBuildKind(k);
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
              showToast(`Selected ${k} from Wheel of Growth`);
            }}
          />

          {/* Right Edge Slide-Off: Suggestions, Vibe, Disturbances & Mayor Civic Actions */}
          <SuggestionDrawer
            realm={activeRealm}
            isOwnRealm={isOwnRealm}
            open={taskOpen}
            onClose={() => setTaskOpen(false)}
            onOpen={() => setTaskOpen(true)}
            onResolveDisturbance={handleResolveDisturbance}
            onFocusCoords={handleFocusCoords}
            onCivicAction={handleCivicAction}
          />

          <RealmBottomDock
            realm={activeRealm}
            ownRealm={ownRealm}
            allRealms={realms}
            continent={continent}
            ownPlayerId={tenantProfile.id}
            isOwnRealm={isOwnRealm}
            collapsed={dockCollapsed}
            onToggleCollapsed={() => setDockCollapsed((c) => !c)}
            tab={dockTab}
            onTabChange={setDockTab}
            buildKind={realmBuildKind}
            onSelectBuildKind={(k) => {
              setRealmBuildKind(k);
              if (k) {
                setSelectedBuildingId(null);
                setInspectBuildingId(null);
              }
            }}
            placementGrid={placementGrid}
            onTogglePlacementGrid={() => {
              setPlacementGrid((g) => {
                const next = g === 'grid' ? 'free' : 'grid';
                showToast(next === 'grid' ? 'Grid snap enabled (4m)' : 'Free placement enabled');
                return next;
              });
            }}
            showInteriors={showInteriors}
            onToggleShowInteriors={() => {
              setShowInteriors((v) => {
                const next = !v;
                if (!next) setInspectBuildingId(null);
                return next;
              });
            }}
            onInspectBuilding={(id) => {
              setFollowVillagerId(null);
              setInspectBuildingId(id);
              showToast('Cutaway lobby active — orbit to look inside');
            }}
            selectedBuildingId={selectedBuildingId}
            onUpgradeBuilding={(buildingId) => sendRealmWs('realm:upgrade', { buildingId })}
            onDemolishBuilding={(buildingId) => {
              sendRealmWs('realm:demolish', { buildingId });
              setSelectedBuildingId(null);
              if (inspectBuildingId === buildingId) setInspectBuildingId(null);
            }}
            onClearSelection={() => {
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
            }}
            onPolicyChange={(taxRate, rations) => sendRealmWs('realm:policy', { taxRate, rations })}
            onFoodPriorityChange={(foodPriority: FoodPriority) =>
              sendRealmWs('realm:policy', { foodPriority })
            }
            onWorkerWeightsChange={(weights) => sendRealmWs('realm:workers', { weights })}
            onToggleAutoWorkers={(enabled) => sendRealmWs('realm:toggle_auto_workers', { enabled })}
            onSellSpecialty={(amount) => {
              sendRealmWs('realm:sell_specialty', { amount });
              showToast(`Sold ${amount} island specialty at coastal market`);
            }}
            onTradeSpecialty={(targetOwnerId, amount, mode, wantResource) => {
              sendRealmWs('realm:trade_specialty', { targetOwnerId, amount, mode, wantResource });
              showToast(`Dispatched specialty trade ship (${amount} units)`);
            }}
            followVillagerId={followVillagerId}
            onFollowVillager={(id) => {
              setInspectBuildingId(null);
              setFollowVillagerId(id);
              if (id) {
                const v = getLiveStat('villagerRoster').find((x) => x.id === id);
                if (v) showToast(`Following ${v.name}${v.unitCode ? ` · Unit ${v.unitCode}` : ''}`);
              }
            }}
            clockPaused={clockPaused}
            onToggleClockPaused={() => setClockPaused((p) => !p)}
            onJumpTime={(hour) => setTimeJump({ hour, nonce: Date.now() })}
            weatherOverride={weatherOverride}
            onWeatherChange={setWeatherOverride}
            graphics={graphics}
            onGraphicsChange={(level) => {
              setGraphics(level);
              saveGraphicsLevel(level);
            }}
            onMarketTrade={(mode, resource, amount) =>
              sendRealmWs('realm:trade', { targetOwnerId: 'market', mode, resource, amount })
            }
            onSendGift={(targetOwnerId, resource, amount) => {
              sendRealmWs('realm:trade', { targetOwnerId, resource, amount });
              showToast(`Dispatched ${amount} ${resource} caravan`);
            }}
            onBarter={(targetOwnerId, giveResource, giveAmount, wantResource) => {
              sendRealmWs('realm:barter', { targetOwnerId, giveResource, giveAmount, wantResource });
              showToast(`Barter caravan sent (${giveAmount} ${giveResource} ⇄ ${wantResource})`);
            }}
            onUnlockTech={(techId) => {
              sendRealmWs('realm:unlock_tech', { techId });
              showToast('Unlocked city tech!');
            }}
            onSendAiCommand={(text) => sendRealmWs('realm:chat', { text })}
            aiCooldownUntil={aiCooldownUntil}
            aiBusy={Boolean(realmAiBusy[activeRealm.ownerId])}
            onVisitRealm={(ownerId) => {
              setViewingRealmId(ownerId);
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
              setFollowVillagerId(null);
              setRealmBuildKind(null);
              setCameraPreset('overview');
              setCameraTrigger((n) => n + 1);
            }}
            ownRealmName={ownRealm.realmName}
            ownBuildingCount={ownRealm.buildings.length}
            onRegenerateRealm={() => {
              sendRealmWs('realm:regenerate', {});
              setViewingRealmId(tenantProfile.id);
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
              setFollowVillagerId(null);
              setCameraPreset('overview');
              setCameraTrigger((n) => n + 1);
              showToast('Generating a new coastal city…');
            }}
            cameraPreset={cameraPreset}
            onCameraPreset={(p) => {
              setInspectBuildingId(null);
              setFollowVillagerId(null);
              setCameraPreset(p);
              setCameraTrigger((n) => n + 1);
            }}
            citizenRanks={citizenRanks}
            inspectedCitizen={inspectedCitizen}
            onInspectCitizenFile={handleInspectCitizenFile}
            treeGrowth={treeGrowth}
            onResolveDisturbance={handleResolveDisturbance}
            onCivicAction={handleCivicAction}
            onFocusCoords={handleFocusCoords}
          />
        </main>
      )}
    </div>
  );
}
