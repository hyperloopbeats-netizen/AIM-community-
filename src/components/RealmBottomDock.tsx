import React, { useEffect, useState } from 'react';
import { useLiveStat } from '../lib/liveStats.ts';
import { GRAPHICS_LABELS, type GraphicsLevel } from '../lib/graphics.ts';
import {
  ChevronDown,
  ChevronUp,
  Hammer,
  Coins,
  Bot,
  Globe,
  Send,
  ArrowUpCircle,
  Trash2,
  RefreshCw,
  Loader2,
  Eye,
  Package,
  ArrowLeftRight,
  Lock,
  CheckCircle2,
  Compass,
  Grid3x3,
  DoorOpen,
  Navigation,
  Users,
  Cpu,
  Sun,
  Moon,
  CloudRain,
  Pause,
  Play,
  MessageSquare,
  FileJson,
  Volume2,
  AlertTriangle,
  Flame,
  Trees,
  X,
  Sparkles,
  Handshake,
  Heart,
  MapPin,
  Wind,
} from 'lucide-react';
import {
  BIOME_PALETTES,
  BUILDING_CATALOG,
  CONTINENTAL_TECHS,
  RESOURCE_META,
  SPECIALTY_META,
  WORKER_SECTORS,
  type BuildingCategory,
  type BuildingKind,
  type ChildVoidRosterItem,
  type CitizenFileRecord,
  type CitizenRankEntry,
  type CivicActionKind,
  type ContinentalState,
  type DaemonSnapshot,
  type DisturbanceResolution,
  type FoodPriority,
  type HabitatSanctuary,
  type PlayerRealm,
  type RationPolicy,
  type ResourceKey,
  type TreeGrowthMetrics,
  type VillagerRosterItem,
  type WeatherKind,
  type WorkerAllocation,
} from '../shared/realmTypes.ts';
import {
  ALL_RESOURCE_KEYS,
  canAfford,
  computeBarterQuote,
  computeSpecialtySwapQuote,
  computeSpecialtyToResourceQuote,
  getUpgradeCost,
} from '../shared/realmGenerator.ts';
import { CIVIC_ACTION_META } from '../shared/neighborhoodSystem.ts';
import { formatTimeOfDay } from '../shared/realmDaemons.ts';
import type { AtmosphereSummary, CameraPreset } from './RealmViewport.tsx';

export type RealmDockTab = 'build' | 'vibe' | 'comms' | 'logistics' | 'economy' | 'trade' | 'continent' | 'daemons' | 'agents';

interface RealmBottomDockProps {
  realm: PlayerRealm;
  ownRealm: PlayerRealm;
  allRealms: PlayerRealm[];
  continent: ContinentalState;
  ownPlayerId: string;
  isOwnRealm: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  tab: RealmDockTab;
  onTabChange: (t: RealmDockTab) => void;
  buildKind: Exclude<BuildingKind, 'keep'> | null;
  onSelectBuildKind: (k: Exclude<BuildingKind, 'keep'> | null) => void;
  placementGrid: 'grid' | 'free';
  onTogglePlacementGrid: () => void;
  showInteriors: boolean;
  onToggleShowInteriors: () => void;
  onInspectBuilding: (id: string) => void;
  selectedBuildingId: string | null;
  onUpgradeBuilding: (id: string) => void;
  onDemolishBuilding: (id: string) => void;
  onClearSelection: () => void;
  onPolicyChange: (taxRate: number, rations: RationPolicy) => void;
  onFoodPriorityChange: (priority: FoodPriority) => void;
  onWorkerWeightsChange: (weights: WorkerAllocation) => void;
  onToggleAutoWorkers?: (enabled: boolean) => void;
  onSellSpecialty?: (amount: number) => void;
  onTradeSpecialty?: (
    targetOwnerId: string,
    amount: number,
    mode: 'specialty' | 'resource',
    wantResource?: ResourceKey
  ) => void;

  followVillagerId: string | null;
  onFollowVillager: (id: string | null) => void;

  clockPaused: boolean;
  onToggleClockPaused: () => void;
  onJumpTime: (hour: number) => void;
  weatherOverride: WeatherKind | 'auto';
  onWeatherChange: (w: WeatherKind | 'auto') => void;
  graphics: GraphicsLevel;
  onGraphicsChange: (level: GraphicsLevel) => void;
  onMarketTrade: (mode: 'buy' | 'sell', resource: ResourceKey, amount: number) => void;
  onSendGift: (targetOwnerId: string, resource: ResourceKey, amount: number) => void;
  onBarter: (targetOwnerId: string, giveResource: ResourceKey, giveAmount: number, wantResource: ResourceKey) => void;
  onUnlockTech: (techId: string) => void;
  onSendAiCommand: (text: string) => void;
  aiBusy: boolean;
  /** When the player's AI cooldown ends (ms timestamp). */
  aiCooldownUntil?: number;
  onVisitRealm: (ownerId: string) => void;
  onRegenerateRealm: () => void;
  /** Name and building count of the player's own city, for the "New Biome" confirmation. */
  ownRealmName: string;
  ownBuildingCount: number;
  cameraPreset: CameraPreset;
  onCameraPreset: (p: CameraPreset) => void;
  citizenRanks?: CitizenRankEntry[];
  inspectedCitizen?: CitizenFileRecord | null;
  onInspectCitizenFile?: (citizenId: string | null) => void;
  treeGrowth?: TreeGrowthMetrics | null;
  onResolveDisturbance?: (id: string, action: DisturbanceResolution) => void;
  onCivicAction?: (action: CivicActionKind) => void;
  onFocusCoords?: (x: number, z: number) => void;
}

// Sorted strictly smallest → largest total building supply list (all require lumber; stone scales with complexity)
const BUILDABLE_KINDS: Array<Exclude<BuildingKind, 'keep'>> = [
  'house',
  'lumber',
  'granary',
  'quarters',
  'bakery',
  'farm',
  'quarry',
  'warehouse',
  'condo',
  'factory',
  'mine',
  'market',
  'workshop',
  'dock',
  'tower',
  'academy',
];

const BUILD_CATS: Array<{ id: 'all' | BuildingCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'housing', label: 'Housing' },
  { id: 'food', label: 'Food' },
  { id: 'extraction', label: 'Extract' },
  { id: 'storage', label: 'Storage' },
  { id: 'industry', label: 'Industry' },
  { id: 'civic', label: 'Civic' },
];

const AI_QUICK_COMMANDS = [
  'Build a condo unit block, café suites, and private family home',
  'Add garden condo units and a pantry building for residents',
  'Construct a live-work studio building and bay condos',
  'Switch to terracotta biome and add duplex townhomes',
];

function formatCost(cost: Partial<Record<ResourceKey, number>>): string {
  return ALL_RESOURCE_KEYS.filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]}${RESOURCE_META[k].short}`)
    .join(' ');
}

function getSupplyTotal(cost: Partial<Record<ResourceKey, number>>): number {
  return ALL_RESOURCE_KEYS.reduce((s, k) => s + (cost[k] ?? 0), 0);
}

export const RealmBottomDock: React.FC<RealmBottomDockProps> = (props) => {
  const [aiDraft, setAiDraft] = useState('');
  const [buildFilter, setBuildFilter] = useState<'all' | BuildingCategory>('all');
  const [tradeTargetId, setTradeTargetId] = useState<string>('');
  const [giveRes, setGiveRes] = useState<ResourceKey>('food');
  const [giveAmt, setGiveAmt] = useState(25);
  const [wantRes, setWantRes] = useState<ResourceKey>('ore');
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);

  const selectedBuilding = props.selectedBuildingId
    ? props.realm.buildings.find((b) => b.id === props.selectedBuildingId) ?? null
    : null;

  // Tick once a second while an AI cooldown is running so the countdown updates
  const [aiNow, setAiNow] = useState(() => Date.now());
  const cooldownUntil = props.aiCooldownUntil ?? 0;
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setAiNow(t);
      if (t >= cooldownUntil) window.clearInterval(id);
    }, 1000);
    setAiNow(Date.now());
    return () => window.clearInterval(id);
  }, [cooldownUntil]);
  const aiCooldownLeft = Math.max(0, Math.ceil((cooldownUntil - aiNow) / 1000));
  const aiCoolingDown = aiCooldownLeft > 0 && !props.aiBusy;

  const submitAi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDraft.trim() || aiCoolingDown) return;
    props.onSendAiCommand(aiDraft.trim());
    setAiDraft('');
  };

  // Live 3D-view stats, subscribed only while a panel that shows them is open
  const dockOpen = !props.collapsed;
  const villagerRoster = useLiveStat(
    'villagerRoster',
    dockOpen && (props.tab === 'vibe' || props.tab === 'comms' || props.tab === 'logistics')
  );
  const childVoids = useLiveStat('childVoids', dockOpen && props.tab === 'logistics');
  const daemons = useLiveStat('daemons', dockOpen && props.tab === 'daemons');
  const atmosphere = useLiveStat('atmosphere', dockOpen && props.tab === 'daemons');

  const eco = props.realm.economy;
  const logi = eco.logistics;
  const filteredKinds =
    buildFilter === 'all'
      ? BUILDABLE_KINDS
      : BUILDABLE_KINDS.filter((k) => BUILDING_CATALOG[k].category === buildFilter);

  const tradePartners = props.allRealms.filter((r) => r.ownerId !== props.ownPlayerId);
  const activePartner =
    tradePartners.find((r) => r.ownerId === tradeTargetId) ?? tradePartners[0] ?? null;

  const barterQuote = activePartner
    ? computeBarterQuote(giveRes, giveAmt, wantRes, activePartner, props.continent)
    : null;

  const spark = eco.history
    .map((pt, i) => {
      const x = eco.history.length > 1 ? (i / (eco.history.length - 1)) * 220 : 110;
      const maxG = Math.max(250, ...eco.history.map((h) => h.gold));
      const y = 44 - (pt.gold / maxG) * 38;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const eraPct = Math.max(
    4,
    Math.min(100, Math.round((props.continent.growthScore / Math.max(1, props.continent.nextEraScore)) * 100))
  );

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-[max(0.5rem,env(safe-area-inset-left))] pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
      {/* Selected building floating glass action chip */}
      {selectedBuilding && props.isOwnRealm && (
        <div className="pointer-events-auto mb-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/45 bg-[#06101B]/68 px-2.5 py-1 text-xs text-white shadow-xl">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: BUILDING_CATALOG[selectedBuilding.kind].accentColor }} />
            <span className="font-semibold text-white">
              {BUILDING_CATALOG[selectedBuilding.kind].shortName}
            </span>
            <span className="font-mono text-amber-300">L{selectedBuilding.level}</span>
          </div>
          {(selectedBuilding.kind === 'keep' ||
            selectedBuilding.kind === 'condo' ||
            selectedBuilding.kind === 'farm' ||
            selectedBuilding.kind === 'house' ||
            selectedBuilding.kind === 'quarters') && (
            <button
              type="button"
              onClick={() => props.onInspectBuilding(selectedBuilding.id)}
              className="flex items-center gap-1 rounded border border-sky-400/45 bg-sky-500/20 px-1.5 py-0.5 text-xs font-medium text-sky-100 hover:bg-sky-500/30 cursor-pointer whitespace-nowrap"
            >
              <DoorOpen className="h-2.5 w-2.5" />
              <span>Inside</span>
            </button>
          )}
          {selectedBuilding.level < 3 && (() => {
            const cost = getUpgradeCost(selectedBuilding.kind, selectedBuilding.level);
            const ok = canAfford(eco.resources, cost);
            return (
              <button
                type="button"
                disabled={!ok}
                onClick={() => props.onUpgradeBuilding(selectedBuilding.id)}
                className="flex items-center gap-1 rounded border border-amber-300/50 bg-amber-400/25 px-1.5 py-0.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/35 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ArrowUpCircle className="h-2.5 w-2.5" />
                <span>Up ({formatCost(cost)})</span>
              </button>
            );
          })()}
          {selectedBuilding.kind !== 'keep' && (
            <button
              type="button"
              onClick={() => props.onDemolishBuilding(selectedBuilding.id)}
              className="flex items-center gap-1 rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 text-xs text-rose-200 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-2.5 w-2.5" />
              <span>Del</span>
            </button>
          )}
          <button
            type="button"
            onClick={props.onClearSelection}
            className="text-white/55 hover:text-white cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {confirmRegenerate && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="regen-title"
          onClick={() => setConfirmRegenerate(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-white/15 bg-[#131722] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="regen-title" className="text-base font-semibold text-white">
              Replace your city?
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              This replaces {props.ownRealmName} and its {props.ownBuildingCount}{' '}
              {props.ownBuildingCount === 1 ? 'building' : 'buildings'} with a new, empty city. You can undo it for 2 minutes.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmRegenerate(false)}
                className="min-h-[44px] flex-1 rounded-lg border border-white/15 px-3 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmRegenerate(false);
                  props.onRegenerateRealm();
                }}
                className="min-h-[44px] flex-1 rounded-lg bg-rose-500 px-3 text-sm font-semibold text-white hover:bg-rose-400 cursor-pointer"
              >
                Replace city
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Super-compact bottom edge pull-tab tucked when collapsed */}
      <button
        type="button"
        onClick={props.onToggleCollapsed}
        aria-label={props.collapsed ? 'Open menu' : 'Close menu'}
        className={`pointer-events-auto flex items-center gap-1 rounded-t-md border border-b-0 border-white/22 bg-[#06101B]/56 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white/85 hover:text-white cursor-pointer transition-all duration-300 ease-out ${
          props.collapsed ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0 pointer-events-none absolute bottom-0'
        }`}
      >
        <ChevronUp className="h-2.5 w-2.5" />
        <span>Menu</span>
      </button>

      {/* Main bottom glass dock — smoothly slides down off bottom edge when closed */}
      <div
        className={`w-full max-w-[980px] max-h-[75dvh] rounded-xl border border-white/18 bg-[#06101B]/58 shadow-2xl overflow-y-auto overscroll-contain text-white transition-all duration-300 ease-out ${
          props.collapsed
            ? 'pointer-events-none translate-y-[calc(100%+16px)] opacity-0 absolute bottom-0'
            : 'pointer-events-auto translate-y-0 opacity-100'
        }`}
      >
        {/* Ultra-compact icon-packed glass tab strip with close button */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/12 bg-[#030A13]/42 px-2 py-1">
          <div className="flex items-center gap-0.5 overflow-x-auto">
            {(
              [
                { id: 'build', label: 'Build', icon: Hammer, color: '#FBBF24' },
                { id: 'vibe', label: 'Vibe', icon: Sparkles, color: '#22D3EE' },
                { id: 'comms', label: `Comms`, icon: MessageSquare, color: '#34D399' },
                { id: 'logistics', label: 'Flow', icon: Package, color: '#38BDF8' },
                { id: 'economy', label: 'Econ', icon: Coins, color: '#F59E0B' },
                { id: 'trade', label: `Trade ${props.allRealms.length}`, icon: ArrowLeftRight, color: '#A78BFA' },
                { id: 'continent', label: `E${props.continent.era}`, icon: Compass, color: '#22D3EE' },
                { id: 'daemons', label: `${daemons.length || 11} AI`, icon: Cpu, color: '#10B981' },
                { id: 'agents', label: 'Council', icon: Bot, color: '#F472B6' },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = props.tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => props.onTabChange(t.id)}
                  style={active ? { backgroundColor: `${t.color}2A`, borderColor: `${t.color}88` } : undefined}
                  className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? 'text-white'
                      : 'border-transparent text-white/70 hover:text-white hover:bg-white/8'
                  }`}
                >
                  <Icon className="h-2.5 w-2.5 shrink-0" style={{ color: active ? t.color : undefined }} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              onClick={props.onTogglePlacementGrid}
              title="Toggle 4m locked grid or free placement (G)"
              className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold cursor-pointer whitespace-nowrap border ${
                props.placementGrid === 'grid'
                  ? 'border-amber-400/50 bg-amber-400/18 text-amber-200'
                  : 'border-white/14 bg-white/6 text-white/70 hover:text-white'
              }`}
            >
              <Grid3x3 className="h-2.5 w-2.5" />
              <span>{props.placementGrid === 'grid' ? '4m' : 'Free'}</span>
            </button>
            <button
              type="button"
              onClick={props.onToggleShowInteriors}
              title="Toggle cutaway roofs to view real building interiors"
              className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold cursor-pointer whitespace-nowrap border ${
                props.showInteriors
                  ? 'border-sky-400/50 bg-sky-400/20 text-sky-100'
                  : 'border-white/14 bg-white/6 text-white/70 hover:text-white'
              }`}
            >
              <DoorOpen className="h-2.5 w-2.5" />
              <span>Roofs</span>
            </button>
            <div className="hidden lg:flex items-center gap-0.5 ml-0.5 pl-1 border-l border-white/12">
              {(['overview', 'courtyard', 'aerial', 'horizon'] as const).map((cp) => (
                <button
                  key={cp}
                  type="button"
                  onClick={() => props.onCameraPreset(cp)}
                  className={`rounded px-1 py-0.5 capitalize cursor-pointer text-xs ${
                    props.cameraPreset === cp ? 'bg-white/18 text-white font-semibold' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {cp.slice(0, 4)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={props.onToggleCollapsed}
              title="Close Menu"
              aria-label="Close Menu"
              className="ml-0.5 rounded p-0.5 text-white/65 hover:text-white hover:bg-white/14 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="px-2.5 py-2">
            {/* BUILD TAB */}
            {props.tab === 'build' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {BUILD_CATS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBuildFilter(cat.id)}
                        className={`rounded px-2 py-0.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                          buildFilter === cat.id
                            ? 'bg-white/15 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {!props.isOwnRealm && (
                    <span className="text-xs text-amber-300">
                      Viewing {props.realm.realmName} — return to your realm to build.
                    </span>
                  )}
                </div>

                <div className="flex gap-2 overflow-x-auto studio-scroll pb-1">
                  {filteredKinds.map((kind) => {
                    const def = BUILDING_CATALOG[kind];
                    const affordable = canAfford(eco.resources, def.cost);
                    const active = props.buildKind === kind;
                    const supplyTotal = getSupplyTotal(def.cost);
                    return (
                      <button
                        key={kind}
                        type="button"
                        disabled={!props.isOwnRealm}
                        onClick={() => props.onSelectBuildKind(active ? null : kind)}
                        className={`min-w-[114px] shrink-0 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-45 ${
                          active
                            ? 'border-amber-300/80 bg-amber-400/22 text-white'
                            : 'border-white/12 bg-white/[0.04] text-white/90 hover:border-white/28 hover:bg-white/[0.08]'
                        }`}
                        title={def.shortDesc}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: def.accentColor }} />
                            <span className="text-xs font-semibold truncate">{def.shortName}</span>
                          </div>
                          <span className="font-mono text-xs text-white/45 shrink-0">{supplyTotal}</span>
                        </div>
                        <div className={`mt-0.5 font-mono text-xs tabular-nums ${affordable ? 'text-white/75' : 'text-rose-300'}`}>
                          {formatCost(def.cost)}
                        </div>
                        <div className="text-xs text-white/50 truncate">
                          {def.popCap > 0 ? `+${def.popCap}p ` : ''}
                          {def.storageBonus ? 'stor ' : ''}
                          {def.workers > 0 ? `${def.workers}w` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {props.buildKind && props.isOwnRealm && (
                  <div className="flex items-center justify-between text-xs text-amber-200">
                    <span>
                      Click {props.buildKind === 'dock' ? 'shore' : 'island'} to place{' '}
                      <strong>{BUILDING_CATALOG[props.buildKind].shortName}</strong> (trees clear locally &amp; new growth sprouts away).
                    </span>
                    <button
                      type="button"
                      onClick={() => props.onSelectBuildKind(null)}
                      className="text-white/70 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* NEIGHBORHOOD VIBE, DISTURBANCES & MAYOR CIVIC ACTIONS TAB */}
            {props.tab === 'vibe' && (() => {
              const nb = eco.neighborhood;
              const dists = nb?.activeDisturbances ?? [];
              return (
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-12 text-xs">
                  {/* Vibe Pillars */}
                  <div className="lg:col-span-4 rounded-lg border border-white/12 bg-[#030A13]/45 p-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-semibold text-white">
                        <Sparkles className="h-3 w-3" style={{ color: nb?.vibeColor ?? '#38BDF8' }} />
                        Neighborhood Vibe
                      </span>
                      <span className="font-mono font-bold" style={{ color: nb?.vibeColor ?? '#38BDF8' }}>
                        {nb?.vibeScore ?? 76} · {nb?.vibeLabel ?? 'Lively'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono text-xs tabular-nums">
                      {[
                        { label: 'Harmony', val: nb?.harmony ?? 78, col: '#34D399' },
                        { label: 'Buzz', val: nb?.socialEnergy ?? 70, col: '#FBBF24' },
                        { label: 'Calm', val: nb?.comfort ?? 76, col: '#38BDF8' },
                      ].map((p) => (
                        <div key={p.label} className="space-y-0.5">
                          <div className="flex justify-between text-white/75">
                            <span>{p.label}</span>
                            <span>{p.val}</span>
                          </div>
                          <div className="h-1 rounded bg-white/12 overflow-hidden">
                            <div className="h-full" style={{ width: `${p.val}%`, backgroundColor: p.col }} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-0.5">
                      {(['plant_grove', 'beach_bonfire', 'repair_sweep'] as CivicActionKind[]).map((act) => {
                        const meta = CIVIC_ACTION_META[act];
                        const ok = props.isOwnRealm && canAfford(eco.resources, meta.cost);
                        const Icon = act === 'plant_grove' ? Trees : act === 'beach_bonfire' ? Flame : Wind;
                        return (
                          <button
                            key={act}
                            type="button"
                            disabled={!ok}
                            onClick={() => props.onCivicAction?.(act)}
                            title={meta.shortDesc}
                            style={{ borderColor: `${meta.color}66`, backgroundColor: `${meta.color}1C` }}
                            className="flex flex-col items-center gap-0.5 rounded border py-1 text-xs font-semibold text-white hover:brightness-125 disabled:opacity-35 cursor-pointer"
                          >
                            <Icon className="h-2.5 w-2.5" style={{ color: meta.color }} />
                            <span>{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active New People Disturbances */}
                  <div className="lg:col-span-5 space-y-1">
                    <div className="flex items-center justify-between text-xs text-white/70">
                      <span className="font-semibold text-white">New People Disturbances ({dists.length})</span>
                      <span className="font-mono">Resolved: {nb?.disturbancesResolved ?? 0}</span>
                    </div>
                    {dists.length === 0 ? (
                      <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-3 text-xs text-white/60">
                        Peaceful coastline — new tenants &amp; visitors trigger live disturbances or warm block welcomes as your community grows.
                      </div>
                    ) : (
                      <div className="flex gap-1.5 overflow-x-auto studio-scroll pb-1">
                        {dists.map((d) => (
                          <div
                            key={d.id}
                            className={`min-w-[164px] shrink-0 rounded-lg border p-1.5 space-y-1 text-xs ${
                              d.positive
                                ? 'border-emerald-400/40 bg-emerald-500/12'
                                : 'border-rose-400/40 bg-rose-500/12'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-white truncate">{d.title}</span>
                              <button
                                type="button"
                                onClick={() => props.onFocusCoords?.(d.x, d.z)}
                                className="text-white/65 hover:text-white cursor-pointer"
                                title="Focus camera"
                              >
                                <MapPin className="h-2.5 w-2.5" />
                              </button>
                            </div>
                            <div className="text-xs text-white/70 line-clamp-2">{d.desc}</div>
                            {props.isOwnRealm && (
                              <div className="grid grid-cols-3 gap-1">
                                <button
                                  type="button"
                                  onClick={() => props.onResolveDisturbance?.(d.id, 'mediate')}
                                  className="flex items-center justify-center gap-0.5 rounded border border-sky-300/40 bg-sky-400/20 py-0.5 text-xs font-semibold text-sky-100 cursor-pointer"
                                >
                                  <Handshake className="h-2 w-2" />
                                  12g
                                </button>
                                <button
                                  type="button"
                                  onClick={() => props.onResolveDisturbance?.(d.id, 'quiet_hours')}
                                  className="rounded border border-white/20 bg-white/10 py-0.5 text-xs font-semibold text-white/90 cursor-pointer"
                                >
                                  Hush
                                </button>
                                <button
                                  type="button"
                                  onClick={() => props.onResolveDisturbance?.(d.id, 'welcome')}
                                  className="flex items-center justify-center gap-0.5 rounded border border-emerald-300/45 bg-emerald-400/22 py-0.5 text-xs font-semibold text-emerald-100 cursor-pointer"
                                >
                                  <Heart className="h-2 w-2" />
                                  Host
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Live Citizen Interaction Snapshot */}
                  <div className="lg:col-span-3 rounded-lg border border-white/12 bg-[#030A13]/45 p-1.5 space-y-1">
                    <div className="font-semibold text-xs text-white">Live Citizen Actions</div>
                    <div className="space-y-0.5 max-h-[78px] overflow-y-auto studio-scroll text-xs">
                      {villagerRoster.slice(0, 6).map((v) => (
                        <div key={v.id} className="flex items-center justify-between gap-1 rounded bg-white/[0.03] px-1.5 py-0.5">
                          <span className="truncate text-white/85">
                            <span className="font-semibold text-white">{v.name}:</span> {v.activity}
                          </span>
                          <button
                            type="button"
                            onClick={() => props.onFollowVillager(v.id)}
                            className="text-sky-300 hover:text-sky-200 cursor-pointer shrink-0"
                            title="Follow citizen"
                          >
                            <Navigation className="h-2 w-2" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* CITIZEN COMMS, SENTIMENT (+1/0/-1) & GLOBAL RANKS (0-100) JSON TAB */}
            {props.tab === 'comms' && (
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
                {/* Global Citizen Ranks List */}
                <div className="lg:col-span-7 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1 font-semibold text-white">
                      <MessageSquare className="h-3 w-3 text-emerald-300" />
                      Global Ranks JSON (0–100)
                    </span>
                    <span className="font-mono text-xs text-white/55">
                      data/citizen_ranks.json · {(props.citizenRanks ?? []).length} ranked
                    </span>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto studio-scroll pb-1">
                    {(props.citizenRanks ?? []).length > 0 ? (
                      (props.citizenRanks ?? []).slice(0, 20).map((c) => {
                        const selected = props.inspectedCitizen?.id === c.id;
                        const liveV = villagerRoster.find((v) => v.id === c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => props.onInspectCitizenFile?.(selected ? null : c.id)}
                            className={`min-w-[136px] shrink-0 rounded-lg border px-2 py-1 text-left cursor-pointer transition-colors ${
                              selected
                                ? 'border-emerald-300/75 bg-emerald-400/18'
                                : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-xs">
                              <span className="font-semibold text-white truncate">{c.name}</span>
                              <span className="font-mono font-bold text-cyan-200 tabular-nums">{c.rank}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs text-white/60 mt-0.5">
                              <span className="truncate">{c.tier}</span>
                              <span className="font-mono capitalize text-amber-200/90">{c.lastType}</span>
                            </div>
                            <div className="mt-1 flex items-center justify-between font-mono text-xs tabular-nums">
                              <span className="text-emerald-300">+{c.positiveCount}</span>
                              <span className="text-white/55">0:{c.neutralCount}</span>
                              <span className="text-rose-300">-{c.negativeCount}</span>
                              <span className={c.totalValue >= 0 ? 'text-emerald-200' : 'text-rose-300'}>
                                v{c.totalValue >= 0 ? `+${c.totalValue}` : c.totalValue}
                              </span>
                            </div>
                            <div className="mt-0.5 h-1 w-full rounded bg-white/10 overflow-hidden">
                              <div
                                className="h-full"
                                style={{
                                  width: `${Math.min(100, c.rank)}%`,
                                  backgroundColor:
                                    c.rank >= 75 ? '#34D399' : c.rank >= 50 ? '#38BDF8' : c.rank >= 30 ? '#FBBF24' : '#F43F5E',
                                }}
                              />
                            </div>
                            {liveV?.balcony && (
                              <div className="mt-0.5 text-xs text-cyan-300 truncate">On balcony</div>
                            )}
                          </button>
                        );
                      })
                    ) : (
                      villagerRoster.slice(0, 12).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => props.onInspectCitizenFile?.(v.id)}
                          className="min-w-[132px] shrink-0 rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1 text-left cursor-pointer hover:bg-white/[0.08]"
                        >
                          <div className="flex items-center justify-between gap-1 text-xs">
                            <span className="font-semibold text-white truncate">{v.name}</span>
                            <span className="font-mono text-cyan-200">{v.rank ?? 50}</span>
                          </div>
                          <div className="text-xs text-white/60 truncate">{v.activity}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                {/* Individual Citizen JSON File Inspector */}
                <div className="lg:col-span-5 rounded-lg border border-white/14 bg-[#030A13]/55 px-2.5 py-1.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 font-semibold text-cyan-200">
                      <FileJson className="h-3 w-3" />
                      {props.inspectedCitizen
                        ? `data/citizens/${props.inspectedCitizen.id}.json`
                        : 'Select a citizen for JSON log'}
                    </span>
                    {props.inspectedCitizen && (
                      <button
                        type="button"
                        onClick={() => props.onFollowVillager(props.inspectedCitizen!.id)}
                        className="flex items-center gap-0.5 rounded border border-sky-400/45 bg-sky-400/18 px-1.5 py-0.5 text-xs text-sky-100 cursor-pointer"
                      >
                        <Navigation className="h-2.5 w-2.5" />
                        Cam
                      </button>
                    )}
                  </div>
                  {props.inspectedCitizen ? (
                    <div className="space-y-1 max-h-[82px] overflow-y-auto studio-scroll pr-1 font-mono">
                      <div className="flex items-center justify-between text-white/80">
                        <span>
                          {props.inspectedCitizen.name} · rank {props.inspectedCitizen.rank}/100
                        </span>
                        <span
                          className={
                            props.inspectedCitizen.lastSentiment > 0
                              ? 'text-emerald-300'
                              : props.inspectedCitizen.lastSentiment < 0
                              ? 'text-rose-300'
                              : 'text-white/60'
                          }
                        >
                          last: {props.inspectedCitizen.lastSentiment > 0 ? '+1' : props.inspectedCitizen.lastSentiment} ({props.inspectedCitizen.lastType})
                        </span>
                      </div>
                      {props.inspectedCitizen.conversations.slice(0, 5).map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-1 rounded border border-white/8 bg-white/[0.03] px-1.5 py-0.5 text-xs"
                        >
                          <span className="truncate text-white/80">
                            <span
                              className={
                                ev.sentiment > 0
                                  ? 'text-emerald-300 font-bold'
                                  : ev.sentiment < 0
                                  ? 'text-rose-300 font-bold'
                                  : 'text-white/55 font-bold'
                              }
                            >
                              {ev.sentiment > 0 ? '+1' : ev.sentiment}
                            </span>{' '}
                            [{ev.type}] w/ {ev.partnerName}: {ev.topic}
                          </span>
                          <span className={ev.value >= 0 ? 'text-emerald-200 shrink-0' : 'text-rose-300 shrink-0'}>
                            {ev.value >= 0 ? `+${ev.value}` : ev.value}
                          </span>
                        </div>
                      ))}
                      {props.inspectedCitizen.conversations.length === 0 && (
                        <div className="text-white/45">No conversations logged yet — citizens chat near plazas &amp; condos.</div>
                      )}
                    </div>
                  ) : (
                    <div className="text-white/50 leading-snug py-1">
                      Each resident saves their own JSON file recording <span className="text-emerald-300">+1</span>, <span className="text-white/75">0</span>, or <span className="text-rose-300">-1</span> sentiment, conversation type, and numeric value.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* LOGISTICS, FOOD PRIORITY & VILLAGER ROSTER TAB */}
            {props.tab === 'logistics' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  {/* Storage Capacity Bars */}
                  <div className="lg:col-span-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">Storage Vaults</span>
                      <span
                        className={`font-mono text-xs uppercase ${
                          logi.chainStatus === 'thriving'
                            ? 'text-emerald-400'
                            : logi.chainStatus === 'balanced'
                            ? 'text-sky-300'
                            : logi.chainStatus === 'strained'
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }`}
                      >
                        {logi.chainStatus} · {logi.sustainabilityScore}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
                      {ALL_RESOURCE_KEYS.map((k) => {
                        const val = Math.round(eco.resources[k]);
                        const cap = Math.max(1, eco.storageCap[k]);
                        const pct = Math.min(100, Math.round((val / cap) * 100));
                        const rate = eco.rates[k];
                        return (
                          <div key={k} className="space-y-0.5">
                            <div className="flex items-center justify-between text-xs tabular-nums">
                              <span className="text-slate-300">{RESOURCE_META[k].label}</span>
                              <span className={pct >= 98 ? 'font-mono text-amber-300' : 'font-mono text-slate-400'}>
                                {val}/{cap} ({rate >= 0 ? `+${rate}` : rate})
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded bg-[#0D101A] overflow-hidden">
                              <div
                                className="h-full transition-all"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: pct >= 98 ? '#F59E0B' : RESOURCE_META[k].color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Worker Allocation (Auto-balanced by workload need or Manual sliders) */}
                  <div className="lg:col-span-4 space-y-1">
                    <div className="flex items-center justify-between text-xs gap-1">
                      <span className="font-medium text-slate-200 truncate">Sector Workforce</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!props.isOwnRealm}
                          onClick={() => props.onToggleAutoWorkers?.(eco.autoWorkers === false)}
                          title="Automatically assign citizens to factories and businesses by live workload need"
                          className={`rounded border px-1.5 py-0.5 text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                            eco.autoWorkers !== false
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/15 bg-white/5 text-slate-400 hover:text-white'
                          }`}
                        >
                          {eco.autoWorkers !== false ? 'Auto: ON' : 'Manual'}
                        </button>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {eco.population}/{eco.popCap}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {WORKER_SECTORS.map((sec) => {
                        const assigned = logi.workersAssigned[sec.id];
                        const needed = logi.workersNeeded[sec.id];
                        const eff = Math.round(logi.sectorEfficiency[sec.id] * 100);
                        const isAuto = eco.autoWorkers !== false;
                        return (
                          <div key={sec.id} className="grid grid-cols-12 items-center gap-1.5 text-xs">
                            <span className="col-span-3 text-slate-300 font-medium truncate" title={sec.hint}>
                              {sec.label}
                            </span>
                            <input
                              type="range"
                              min={5}
                              max={60}
                              disabled={!props.isOwnRealm || isAuto}
                              value={eco.workerWeights[sec.id]}
                              onChange={(e) =>
                                props.onWorkerWeightsChange({
                                  ...eco.workerWeights,
                                  [sec.id]: Number(e.target.value),
                                })
                              }
                              className="col-span-5 h-1.5 accent-amber-500 cursor-pointer disabled:opacity-45"
                            />
                            <span className="col-span-2 text-right font-mono tabular-nums text-white">
                              {assigned}/{needed}
                            </span>
                            <span className="col-span-2 text-right font-mono tabular-nums text-emerald-300">
                              {eff}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Food Extraction → Refinement → Distribution Priority */}
                  <div className="lg:col-span-4 rounded-lg bg-[#0D101A] p-2 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">Food Priority</span>
                      <span className="font-mono text-lime-300 tabular-nums">
                        Tools +{Math.round((logi.toolBonus - 1) * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'workers_first', label: 'Workers' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'growth_first', label: 'Growth' },
                          { id: 'stockpile', label: 'Stockpile' },
                        ] as const
                      ).map((fp) => (
                        <button
                          key={fp.id}
                          type="button"
                          disabled={!props.isOwnRealm}
                          onClick={() => props.onFoodPriorityChange(fp.id)}
                          className={`rounded py-1 font-medium cursor-pointer disabled:opacity-45 ${
                            eco.foodPriority === fp.id
                              ? 'bg-lime-500 text-[#0E170B]'
                              : 'bg-[#171C2A] text-slate-300 hover:text-white'
                          }`}
                        >
                          {fp.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1 pt-0.5 text-center font-mono tabular-nums">
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-xs text-slate-400">Extract</div>
                        <div className="text-lime-300">+{eco.foodFlow.extracted}</div>
                      </div>
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-xs text-slate-400">Refine</div>
                        <div className="text-amber-300">+{eco.foodFlow.refined}</div>
                      </div>
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-xs text-slate-400">Spoil</div>
                        <div className="text-rose-300">-{eco.foodFlow.spoiled}</div>
                      </div>
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-xs text-slate-400">Net</div>
                        <div className={eco.foodFlow.netSurplus >= 0 ? 'text-emerald-300' : 'text-rose-400'}>
                          {eco.foodFlow.netSurplus >= 0 ? `+${eco.foodFlow.netSurplus}` : eco.foodFlow.netSurplus}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
                      <span>Workers fed: {Math.round(eco.foodFlow.workerFedRatio * 100)}%</span>
                      <span>Homes fed: {Math.round(eco.foodFlow.housingFedRatio * 100)}%</span>
                    </div>
                  </div>
                </div>

                {/* Live Tenants & Dependent Child Voids Roster */}
                <div className="flex items-center gap-2 overflow-x-auto studio-scroll pt-1 border-t border-white/10">
                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-300 shrink-0 pr-1">
                    <Users className="h-3 w-3 text-sky-400" />
                    <span>
                      Tenants ({villagerRoster.length}) · Voids ({childVoids.length})
                    </span>
                  </div>
                  {villagerRoster.map((v) => {
                    const watching = props.followVillagerId === v.id;
                    const vCount = v.voidCount ?? 0;
                    return (
                      <div
                        key={v.id}
                        className={`min-w-[178px] shrink-0 rounded-md border px-2 py-1 flex items-center justify-between gap-2 text-xs ${
                          watching
                            ? 'border-sky-400 bg-sky-500/15'
                            : v.isPlayerTenant
                            ? 'border-amber-400/60 bg-amber-500/10'
                            : 'border-white/10 bg-[#171C2A]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: v.tunicColor }}
                            />
                            <span className="font-semibold text-white truncate">
                              {v.name}
                              {v.isPlayerTenant ? ' (You)' : ''}
                            </span>
                            {v.unitCode && (
                              <span className="text-xs font-mono text-sky-300 shrink-0">{v.unitCode}</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-300 truncate">
                            {v.activity}
                            {vCount > 0 ? ` · ${vCount} void${vCount > 1 ? 's' : ''}` : ''}
                          </div>
                          <div className="mt-0.5 h-1 w-full rounded bg-[#0D101A] overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${Math.min(100, v.loopStep * 10)}%`, backgroundColor: v.tunicColor }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => props.onFollowVillager(watching ? null : v.id)}
                          title={watching ? 'Stop following tenant' : 'Follow tenant camera'}
                          className={`rounded p-1 shrink-0 cursor-pointer ${
                            watching
                              ? 'bg-sky-400 text-[#0A1320]'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          <Navigation className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ECONOMY TAB */}
            {props.tab === 'economy' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Tax Rate</span>
                    <span className="font-mono font-semibold tabular-nums text-amber-300">{eco.taxRate}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    disabled={!props.isOwnRealm}
                    value={eco.taxRate}
                    onChange={(e) => props.onPolicyChange(Number(e.target.value), eco.rations)}
                    className="w-full accent-amber-500 cursor-pointer disabled:opacity-45"
                  />
                  <div className="flex items-center gap-1 pt-0.5">
                    {(['rationed', 'standard', 'feast'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={!props.isOwnRealm}
                        onClick={() => props.onPolicyChange(eco.taxRate, r)}
                        className={`flex-1 rounded-md py-1 text-xs font-medium capitalize cursor-pointer disabled:opacity-45 ${
                          eco.rations === r ? 'bg-amber-500 text-[#111520]' : 'bg-[#171C2A] text-slate-300 hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Market Exchange</span>
                    <span className="font-mono text-emerald-300 tabular-nums">{eco.marketIndex.toFixed(2)}x</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 text-xs">
                    {(['wood', 'stone', 'ore', 'food', 'tools'] as const).map((res) => (
                      <div key={res} className="flex flex-col gap-1">
                        <button
                          type="button"
                          disabled={!props.isOwnRealm || eco.resources[res] < (res === 'tools' ? 5 : 20)}
                          onClick={() => props.onMarketTrade('sell', res, res === 'tools' ? 5 : 20)}
                          className="rounded border border-white/12 bg-[#171C2A] py-1 text-slate-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer capitalize"
                        >
                          -{res.slice(0, 4)}
                        </button>
                        <button
                          type="button"
                          disabled={!props.isOwnRealm}
                          onClick={() => props.onMarketTrade('buy', res, res === 'tools' ? 5 : 20)}
                          className="rounded border border-white/10 py-1 text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-40 cursor-pointer"
                        >
                          +{res === 'tools' ? 5 : 20}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Prosperity · Defense</span>
                    <span className="font-mono tabular-nums text-white">
                      {eco.prosperity} · {eco.defense}
                    </span>
                  </div>
                  <svg viewBox="0 0 220 48" className="h-12 w-full rounded-md bg-[#0D101A] p-1">
                    {spark && <polyline fill="none" stroke="#F59E0B" strokeWidth="2" points={spark} />}
                  </svg>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    +{eco.rates.gold}g · {eco.rates.wood}w · +{eco.rates.stone}s · {eco.rates.ore}o · {eco.rates.food}f · +{eco.rates.tools}t
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs font-mono">
                    <span className="flex items-center gap-1 text-emerald-300">
                      <Trees className="h-2.5 w-2.5" />
                      Tree stock: {Math.round(eco.islandTreeStock ?? 210)}
                    </span>
                    {eco.specialty && (
                      <button
                        type="button"
                        onClick={() => props.onTabChange('trade')}
                        className="hover:underline cursor-pointer"
                        style={{ color: SPECIALTY_META[eco.specialty.key].color }}
                      >
                        {SPECIALTY_META[eco.specialty.key].shortLabel}: {Math.round(eco.specialty.stock)}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TRADE, ISLAND SPECIALTY MARKET & COMMUNITIES TAB */}
            {props.tab === 'trade' && (() => {
              const mySpec = props.ownRealm.economy.specialty;
              const mySpecMeta = mySpec ? SPECIALTY_META[mySpec.key] : null;
              const partnerSpec = activePartner?.economy.specialty;
              const partnerSpecMeta = partnerSpec ? SPECIALTY_META[partnerSpec.key] : null;
              const swapQuote =
                mySpec && partnerSpec && activePartner
                  ? computeSpecialtySwapQuote(15, mySpec.key, partnerSpec.key, activePartner, props.continent)
                  : null;
              const woodQuote =
                mySpec && activePartner
                  ? computeSpecialtyToResourceQuote(15, mySpec.key, 'wood', activePartner, props.continent)
                  : null;
              const stoneQuote =
                mySpec && activePartner
                  ? computeSpecialtyToResourceQuote(15, mySpec.key, 'stone', activePartner, props.continent)
                  : null;
              return (
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
                {/* Island Specialty Market (Unique Abundant Resource per Island) */}
                <div className="lg:col-span-4 rounded-lg border border-white/14 bg-[#0D101A]/90 p-2 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-white flex items-center gap-1">
                      <Sparkles className="h-3 w-3" style={{ color: mySpecMeta?.color ?? '#38BDF8' }} />
                      Island Specialty
                    </span>
                    {mySpec && mySpecMeta && (
                      <span className="font-mono font-bold tabular-nums" style={{ color: mySpecMeta.color }}>
                        {mySpecMeta.label}: {Math.round(mySpec.stock)} (+{mySpec.ratePerTick}/t)
                      </span>
                    )}
                  </div>
                  {mySpec && mySpecMeta && (
                    <>
                      <div className="text-xs text-slate-400 leading-tight">
                        {mySpecMeta.desc} Live price: <span className="font-mono text-amber-300">{mySpec.unitPrice.toFixed(1)}g</span>/ea
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([10, 25, 50] as const).map((amt) => {
                          const goldEst = Math.round(amt * mySpec.unitPrice * (props.continent.unlockedTechs.includes('compass_charts') ? 1.2 : 1));
                          return (
                            <button
                              key={amt}
                              type="button"
                              disabled={!props.isOwnRealm || mySpec.stock < amt}
                              onClick={() => props.onSellSpecialty?.(amt)}
                              className="rounded border border-amber-400/35 bg-amber-500/15 py-1 font-mono text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-35 cursor-pointer"
                            >
                              Sell {amt} → {goldEst}g
                            </button>
                          );
                        })}
                      </div>
                      {activePartner && (
                        <div className="grid grid-cols-3 gap-1 pt-0.5">
                          <button
                            type="button"
                            disabled={!props.isOwnRealm || mySpec.stock < 15 || !partnerSpec}
                            onClick={() => props.onTradeSpecialty?.(activePartner.ownerId, 15, 'specialty')}
                            className="rounded border border-cyan-400/35 bg-cyan-500/15 py-1 font-mono text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-35 cursor-pointer truncate px-1"
                            title={partnerSpecMeta ? `Swap 15 ${mySpecMeta.shortLabel} for ${swapQuote?.receiveAmount ?? 0} ${partnerSpecMeta.label}` : ''}
                          >
                            15→{swapQuote?.receiveAmount ?? 0} {partnerSpecMeta?.shortLabel ?? 'Spec'}
                          </button>
                          <button
                            type="button"
                            disabled={!props.isOwnRealm || mySpec.stock < 15}
                            onClick={() => props.onTradeSpecialty?.(activePartner.ownerId, 15, 'resource', 'wood')}
                            className="rounded border border-orange-400/35 bg-orange-500/15 py-1 font-mono text-xs font-semibold text-orange-200 hover:bg-orange-500/25 disabled:opacity-35 cursor-pointer"
                          >
                            15→{woodQuote?.receiveAmount ?? 0}w
                          </button>
                          <button
                            type="button"
                            disabled={!props.isOwnRealm || mySpec.stock < 15}
                            onClick={() => props.onTradeSpecialty?.(activePartner.ownerId, 15, 'resource', 'stone')}
                            className="rounded border border-slate-300/35 bg-white/10 py-1 font-mono text-xs font-semibold text-slate-200 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                          >
                            15→{stoneQuote?.receiveAmount ?? 0}s
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Barter Exchange Controls */}
                <div className="lg:col-span-4 rounded-lg border border-white/10 bg-[#0D101A] p-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <ArrowLeftRight className="h-3 w-3 text-amber-400" />
                      Barter Caravan
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmRegenerate(true)}
                      className="flex items-center gap-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="h-2.5 w-2.5" />
                      New Biome
                    </button>
                  </div>
                  {activePartner ? (
                    <>
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="truncate">
                          <strong className="text-white">{activePartner.realmName}</strong>
                        </span>
                        <span className="font-mono text-emerald-300 shrink-0">Trust {activePartner.trustScore ?? 55}</span>
                      </div>
                      <div className="grid grid-cols-12 gap-1 items-center text-xs">
                        <input
                          type="number"
                          min={4}
                          max={200}
                          value={giveAmt}
                          onChange={(e) => setGiveAmt(Math.max(4, Math.min(200, Number(e.target.value) || 20)))}
                          className="col-span-3 rounded bg-[#171C2A] border border-white/12 px-1 py-1 font-mono text-white"
                        />
                        <select
                          value={giveRes}
                          onChange={(e) => setGiveRes(e.target.value as ResourceKey)}
                          className="col-span-4 rounded bg-[#171C2A] border border-white/12 px-1 py-1 text-white capitalize"
                        >
                          {ALL_RESOURCE_KEYS.map((k) => (
                            <option key={k} value={k}>
                              {RESOURCE_META[k].label}
                            </option>
                          ))}
                        </select>
                        <span className="col-span-1 text-center text-slate-400">⇄</span>
                        <select
                          value={wantRes}
                          onChange={(e) => setWantRes(e.target.value as ResourceKey)}
                          className="col-span-4 rounded bg-[#171C2A] border border-white/12 px-1 py-1 text-white capitalize"
                        >
                          {ALL_RESOURCE_KEYS.map((k) => (
                            <option key={k} value={k}>
                              {RESOURCE_META[k].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs text-amber-200 font-mono">
                          Get {barterQuote?.receiveAmount ?? 0} {wantRes}
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            disabled={
                              giveRes === wantRes ||
                              props.ownRealm.economy.resources[giveRes] < giveAmt ||
                              activePartner.economy.resources[wantRes] < (barterQuote?.receiveAmount ?? 9999)
                            }
                            onClick={() => props.onBarter(activePartner.ownerId, giveRes, giveAmt, wantRes)}
                            className="rounded bg-amber-500 px-2 py-0.5 text-xs font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                          >
                            Barter
                          </button>
                          <button
                            type="button"
                            disabled={props.ownRealm.economy.resources[giveRes] < giveAmt}
                            onClick={() => props.onSendGift(activePartner.ownerId, giveRes, giveAmt)}
                            className="rounded border border-emerald-400/35 px-2 py-0.5 text-xs text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
                          >
                            Gift
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-400">No neighboring communities yet.</div>
                  )}
                </div>

                {/* All Realms & AI Communities */}
                <div className="lg:col-span-4 flex gap-1.5 overflow-x-auto studio-scroll pb-1">
                  {props.allRealms.map((rm) => {
                    const viewing = rm.ownerId === props.realm.ownerId;
                    const isMine = rm.ownerId === props.ownPlayerId;
                    const selected = activePartner?.ownerId === rm.ownerId;
                    const rmSpec = rm.economy.specialty;
                    const rmSpecMeta = rmSpec ? SPECIALTY_META[rmSpec.key] : null;
                    return (
                      <div
                        key={rm.ownerId}
                        onClick={() => !isMine && setTradeTargetId(rm.ownerId)}
                        className={`min-w-[158px] shrink-0 rounded-lg border p-2 flex flex-col justify-between gap-1 ${
                          viewing
                            ? 'border-amber-400 bg-amber-500/12'
                            : selected
                            ? 'border-sky-400/70 bg-sky-500/10'
                            : 'border-white/10 bg-[#171C2A]'
                        } ${!isMine ? 'cursor-pointer' : ''}`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: rm.bannerColor }} />
                              <span className="text-xs font-semibold text-white truncate">{rm.realmName}</span>
                            </div>
                            <span className="text-xs uppercase tracking-wide text-slate-400 shrink-0">
                              {isMine ? 'You' : rm.isAi ? 'AI' : rm.away ? 'Away' : 'P'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5 truncate">
                            {BIOME_PALETTES[rm.biome]?.label} · T{rm.castleTier}
                          </div>
                          {rmSpec && rmSpecMeta && (
                            <div className="text-xs mt-0.5 font-mono truncate" style={{ color: rmSpecMeta.color }}>
                              ✦ {rmSpecMeta.label} ({Math.round(rmSpec.stock)})
                            </div>
                          )}
                          {rm.isAi && rm.aiSpecialty && rm.aiDemand && (
                            <div className="text-xs text-emerald-300 mt-0.5 font-mono truncate">
                              +{rm.aiSpecialty} · wants {rm.aiDemand}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onVisitRealm(rm.ownerId);
                          }}
                          className="flex w-full items-center justify-center gap-1 rounded bg-white/10 py-0.5 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
                        >
                          <Eye className="h-2.5 w-2.5" />
                          <span>{viewing ? 'Viewing' : 'Visit'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              );
            })()}

            {/* CONTINENT & BARTER TECH TREE TAB */}
            {props.tab === 'continent' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-sky-400" />
                    <span className="font-semibold text-white">
                      Era {props.continent.era}: {props.continent.eraName}
                    </span>
                    <span className="text-slate-400">
                      (+{Math.round((props.continent.globalBonusMult - 1) * 100)}% global output)
                    </span>
                  </div>
                  <div className="font-mono text-xs text-slate-300 tabular-nums">
                    Trades {props.continent.totalTrades} · Pop {props.continent.totalPopulation} · Growth{' '}
                    {props.continent.growthScore}/{props.continent.nextEraScore}
                  </div>
                </div>
                <div className="h-1.5 w-full rounded bg-[#0D101A] overflow-hidden">
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${eraPct}%` }} />
                </div>

                <div className="flex gap-2 overflow-x-auto studio-scroll pb-1">
                  {CONTINENTAL_TECHS.map((tech) => {
                    const unlocked = props.continent.unlockedTechs.includes(tech.id);
                    const enoughTrades = props.continent.totalTrades >= tech.minTrades;
                    const affordable = canAfford(props.ownRealm.economy.resources, tech.cost);
                    return (
                      <div
                        key={tech.id}
                        className={`min-w-[162px] shrink-0 rounded-lg border p-2 flex flex-col justify-between gap-1.5 ${
                          unlocked
                            ? 'border-emerald-400/50 bg-emerald-500/10'
                            : 'border-white/10 bg-[#171C2A]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-white truncate">{tech.name}</span>
                            {unlocked ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                            ) : !enoughTrades ? (
                              <Lock className="h-3 w-3 text-slate-500 shrink-0" />
                            ) : null}
                          </div>
                          <div className="text-xs text-amber-300 font-medium mt-0.5">{tech.effectLabel}</div>
                          <div className="text-xs text-slate-400 font-mono mt-0.5">
                            {formatCost(tech.cost)} · {tech.minTrades} trd
                          </div>
                        </div>
                        {!unlocked && (
                          <button
                            type="button"
                            disabled={!enoughTrades || !affordable}
                            onClick={() => props.onUnlockTech(tech.id)}
                            className="w-full rounded bg-amber-500 py-1 text-xs font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                          >
                            {!enoughTrades ? `Need ${tech.minTrades} trades` : 'Unlock'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 11 DAEMONS (incl. Sylva Tree Growth), DAY/NIGHT & WEATHER TAB */}
            {props.tab === 'daemons' && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="font-semibold text-white flex items-center gap-1">
                      {atmosphere.phase === 'Night' ? (
                        <Moon className="h-3 w-3 text-sky-300" />
                      ) : (
                        <Sun className="h-3 w-3 text-amber-300" />
                      )}
                      D{atmosphere.dayCount} {formatTimeOfDay(atmosphere.timeOfDay)} {atmosphere.phase}
                    </span>
                    <button
                      type="button"
                      onClick={props.onToggleClockPaused}
                      className="rounded border border-white/14 bg-white/8 p-0.5 text-white hover:bg-white/16 cursor-pointer"
                      title={props.clockPaused ? 'Resume day/night clock' : 'Pause day/night clock'}
                    >
                      {props.clockPaused ? <Play className="h-2.5 w-2.5" /> : <Pause className="h-2.5 w-2.5" />}
                    </button>
                    {(
                      [
                        { label: 'Dawn', h: 6.3 },
                        { label: 'Noon', h: 12.5 },
                        { label: 'Dusk', h: 18.6 },
                        { label: 'Night', h: 22.0 },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => props.onJumpTime(t.h)}
                        className="rounded border border-white/12 bg-white/6 px-1.5 py-0.5 text-xs text-white/80 hover:text-white hover:border-amber-300/50 cursor-pointer"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <CloudRain className="h-3 w-3 text-sky-300" />
                    {(['auto', 'clear', 'breeze', 'overcast', 'rain', 'golden_mist'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => props.onWeatherChange(w)}
                        className={`rounded px-1.5 py-0.5 text-xs capitalize cursor-pointer border ${
                          props.weatherOverride === w
                            ? 'border-sky-300/70 bg-sky-400/25 text-white font-semibold'
                            : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
                        }`}
                      >
                        {w.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap" role="radiogroup" aria-label="Graphics">
                    <span className="text-xs text-white/60 mr-0.5">Graphics</span>
                    {(['battery', 'balanced', 'high'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        role="radio"
                        aria-checked={props.graphics === level}
                        onClick={() => props.onGraphicsChange(level)}
                        className={`rounded px-1.5 py-0.5 text-xs cursor-pointer border ${
                          props.graphics === level
                            ? 'border-emerald-300/70 bg-emerald-400/25 text-white font-semibold'
                            : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
                        }`}
                      >
                        {GRAPHICS_LABELS[level]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Tree Growth + Pollution micro bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/12 bg-[#030A13]/42 px-2 py-1 text-xs font-mono tabular-nums">
                  <span className="flex items-center gap-1 text-emerald-300">
                    <Trees className="h-3 w-3" />
                    Trees {props.treeGrowth?.matureTrees ?? 0} · New +{props.treeGrowth?.newGrowthSaplings ?? 0} ({props.treeGrowth?.regrowthProgress ?? 100}%) · Cleared {props.treeGrowth?.clearedNearBuilds ?? 0}
                  </span>
                  {eco.pollution && (
                    <span className="flex items-center gap-2">
                      <span className="flex items-center gap-0.5 text-amber-300">
                        <Volume2 className="h-2.5 w-2.5" /> {eco.pollution.noise}
                      </span>
                      <span className="flex items-center gap-0.5 text-orange-300">
                        <AlertTriangle className="h-2.5 w-2.5" /> {eco.pollution.damage}
                      </span>
                      <span className="flex items-center gap-0.5 text-rose-300">
                        <Flame className="h-2.5 w-2.5" /> {eco.pollution.anger}
                      </span>
                      <span className="text-white/60">mit -{eco.pollution.treeMitigation}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
                  {daemons.map((dm) => (
                    <div
                      key={dm.id}
                      className="rounded-md border border-white/12 bg-[#030A13]/45 px-1.5 py-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-white truncate">{dm.name}</span>
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: dm.status === 'recovering' ? '#F43F5E' : dm.color }}
                        />
                      </div>
                      <div className="text-xs text-white/50 truncate">{dm.domain}</div>
                      <div className="font-mono text-xs text-cyan-100/90 truncate">{dm.metric}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI COUNCIL TAB */}
            {props.tab === 'agents' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-7 flex flex-col gap-2">
                  <div className="max-h-20 overflow-y-auto studio-scroll space-y-1 pr-1 text-xs">
                    {props.realm.log.slice(-5).map((entry) => (
                      <div key={entry.id} className="leading-snug">
                        <span
                          className={`font-semibold mr-1.5 ${
                            entry.status === 'error'
                              ? 'text-rose-400'
                              : entry.role === 'director'
                              ? 'text-emerald-400'
                              : entry.role === 'architect'
                              ? 'text-amber-400'
                              : entry.role === 'engineer'
                              ? 'text-blue-400'
                              : entry.role === 'qa'
                              ? 'text-rose-300'
                              : 'text-slate-200'
                          }`}
                        >
                          {entry.sender}:
                        </span>
                        <span className={entry.status === 'error' ? 'text-rose-300' : 'text-slate-300'}>{entry.text}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={submitAi} className="flex gap-2">
                    <input
                      type="text"
                      disabled={!props.isOwnRealm}
                      value={aiDraft}
                      maxLength={320}
                      onChange={(e) => setAiDraft(e.target.value)}
                      placeholder={
                        props.isOwnRealm
                          ? 'Command AI council (e.g. "build a mine, storehouse, and bakery")'
                          : 'Switch to your realm to issue commands'
                      }
                      className="flex-1 min-w-0 rounded-lg border border-white/12 bg-[#0D101A] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!props.isOwnRealm || props.aiBusy || aiCoolingDown || !aiDraft.trim()}
                      title={aiCoolingDown ? `The council can take another command in ${aiCooldownLeft} s` : undefined}
                      className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      {props.aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      <span>{aiCoolingDown ? `${aiCooldownLeft}s` : 'Send'}</span>
                    </button>
                  </form>
                </div>

                <div className="md:col-span-5 flex flex-col justify-center gap-1.5">
                  <span className="text-xs font-medium text-slate-400">Quick Decrees</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {AI_QUICK_COMMANDS.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        disabled={!props.isOwnRealm || props.aiBusy || aiCoolingDown}
                        onClick={() => props.onSendAiCommand(cmd)}
                        className="rounded-md border border-white/10 bg-[#171C2A] px-2 py-1.5 text-left text-xs leading-tight text-slate-300 hover:border-amber-400/50 hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
      </div>
    </div>
  );
};
