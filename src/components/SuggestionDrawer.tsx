import React from 'react';
import {
  ChevronLeft,
  Target,
  TrendingDown,
  X,
  Sparkles,
  Trees,
  Flame,
  Wind,
  Volume2,
  AlertTriangle,
  Handshake,
  Heart,
  MapPin,
} from 'lucide-react';
import type {
  CivicActionKind,
  DisturbanceResolution,
  NeighborhoodState,
  PlayerRealm,
} from '../shared/realmTypes.ts';
import { CIVIC_ACTION_META } from '../shared/neighborhoodSystem.ts';
import { canAfford } from '../shared/realmGenerator.ts';

interface SuggestionDrawerProps {
  realm: PlayerRealm;
  isOwnRealm: boolean;
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  onResolveDisturbance: (id: string, action: DisturbanceResolution) => void;
  onFocusCoords: (x: number, z: number) => void;
  onCivicAction: (action: CivicActionKind) => void;
}

export const SuggestionDrawer: React.FC<SuggestionDrawerProps> = ({
  realm,
  isOwnRealm,
  open,
  onClose,
  onOpen,
  onResolveDisturbance,
  onFocusCoords,
  onCivicAction,
}) => {
  const stag = realm.economy.stagnation;
  const activeTask = stag?.activeTask ?? null;
  const nb: NeighborhoodState | undefined = realm.economy.neighborhood;
  const dists = nb?.activeDisturbances ?? [];
  const negCount = dists.filter((d) => !d.positive).length;

  return (
    <div className="pointer-events-none fixed right-0 top-14 z-20 flex items-start justify-end">
      {/* Slim edge pull-tab tucked at the right edge when closed */}
      <button
        type="button"
        onClick={onOpen}
        title="Open Suggestions & Disturbances"
        aria-label="Open Suggestions & Disturbances"
        className={`pointer-events-auto flex items-center gap-1 rounded-l-lg border border-r-0 border-white/22 bg-[#06101B]/56 px-1.5 py-2 text-[9px] font-semibold text-white/90 shadow-lg hover:bg-[#0B1C2E]/78 cursor-pointer transition-all duration-300 ease-out ${
          open ? 'translate-x-full opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
        }`}
      >
        <ChevronLeft className="h-3 w-3 text-white/65" />
        <Target className="h-3.5 w-3.5 text-amber-300" />
        {negCount > 0 && (
          <span className="flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-rose-500/90 px-1 font-mono text-[8px] font-bold text-white">
            {negCount}
          </span>
        )}
      </button>

      {/* Main Suggestion / Tasks / Vibe / Disturbances panel — smoothly slides off to the right edge */}
      <div
        className={`absolute right-2 top-0 w-[216px] max-h-[calc(100vh-140px)] overflow-y-auto studio-scroll rounded-xl border border-white/18 bg-[#06101B]/58 text-white shadow-xl transition-all duration-300 ease-out ${
          open
            ? 'pointer-events-auto translate-x-0 opacity-100'
            : 'pointer-events-none translate-x-[calc(100%+16px)] opacity-0'
        }`}
      >
        {/* Header with explicit close (X) button */}
        <div className="flex items-center justify-between border-b border-white/12 px-2 py-1">
          <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
            <Target className="h-3 w-3" />
            <span>City Pulse &amp; Tasks</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            title="Close Suggestions"
            aria-label="Close Suggestions"
            className="rounded p-0.5 text-white/65 hover:text-white hover:bg-white/14 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        <div className="p-2 space-y-2 text-[9px]">
          {/* Active Stagnation Task */}
          {activeTask && stag && (
            <div className="rounded-lg border border-white/12 bg-[#030A13]/45 p-1.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-cyan-200">
                  T{activeTask.tier} · {activeTask.tierLabel}
                </span>
                <span className="font-mono text-white/65 tabular-nums">
                  {Math.ceil(activeTask.timeRemainingSec)}s
                </span>
              </div>
              <div className="text-[10px] font-semibold leading-tight text-white">
                {activeTask.title}
              </div>
              <div className="h-1.5 w-full rounded bg-white/12 overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.max(4, Math.round(activeTask.progress * 100))}%`,
                    backgroundColor: activeTask.progress >= 0.75 ? '#34D399' : '#38BDF8',
                  }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[8px] tabular-nums text-white/75">
                <span className="flex items-center gap-0.5 text-rose-300">
                  <TrendingDown className="h-2.5 w-2.5" />
                  {Math.round(stag.dragMult * 100)}% rate
                </span>
                <span className="text-emerald-300">
                  {stag.tasksCompleted} done · s{stag.streak}
                </span>
              </div>
              <div className="text-[8px] leading-tight text-white/55">{activeTask.hint}</div>
            </div>
          )}

          {/* Neighborhood Vibe Summary */}
          {nb && (
            <div className="rounded-lg border border-white/12 bg-[#030A13]/45 p-1.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 font-semibold text-white">
                  <Sparkles className="h-2.5 w-2.5" style={{ color: nb.vibeColor }} />
                  Vibe: <span style={{ color: nb.vibeColor }}>{nb.vibeLabel}</span>
                </span>
                <span className="font-mono font-bold tabular-nums text-white">
                  {nb.vibeScore}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[8px] font-mono tabular-nums text-center">
                <div className="rounded bg-white/[0.05] py-0.5">
                  <div className="text-white/45">Harm</div>
                  <div className="text-emerald-300">{nb.harmony}</div>
                </div>
                <div className="rounded bg-white/[0.05] py-0.5">
                  <div className="text-white/45">Buzz</div>
                  <div className="text-amber-300">{nb.socialEnergy}</div>
                </div>
                <div className="rounded bg-white/[0.05] py-0.5">
                  <div className="text-white/45">Calm</div>
                  <div className="text-sky-300">{nb.comfort}</div>
                </div>
              </div>
            </div>
          )}

          {/* New People Disturbances */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[8px] uppercase tracking-wider text-white/60 px-0.5">
              <span>Newcomer Events ({dists.length})</span>
              {nb && <span className="font-mono">{nb.disturbancesResolved} solved</span>}
            </div>
            {dists.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[8px] text-white/55">
                Streets are calm — new arrivals trigger events as the island grows.
              </div>
            ) : (
              dists.map((d) => (
                <div
                  key={d.id}
                  className={`rounded-lg border p-1.5 space-y-1 ${
                    d.positive
                      ? 'border-emerald-400/35 bg-emerald-500/10'
                      : 'border-rose-400/35 bg-rose-500/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-semibold text-white leading-tight">
                        {d.positive ? (
                          <Heart className="h-2.5 w-2.5 text-emerald-300 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-2.5 w-2.5 text-rose-300 shrink-0" />
                        )}
                        <span className="truncate">{d.title}</span>
                      </div>
                      <div className="text-[8px] text-white/65 leading-snug mt-0.5">{d.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onFocusCoords(d.x, d.z)}
                      title="Look at location"
                      className="rounded p-0.5 text-white/65 hover:text-white hover:bg-white/14 cursor-pointer shrink-0"
                    >
                      <MapPin className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[8px] text-white/75">
                    <span>
                      {d.noiseDelta !== 0 ? `N${d.noiseDelta > 0 ? '+' : ''}${d.noiseDelta} ` : ''}
                      {d.damageDelta > 0 ? `D+${d.damageDelta} ` : ''}
                      {d.angerDelta !== 0 ? `A${d.angerDelta > 0 ? '+' : ''}${d.angerDelta}` : ''}
                    </span>
                    <span className="text-white/50">{Math.ceil(d.timeRemainingSec)}s</span>
                  </div>
                  {isOwnRealm && (
                    <div className="grid grid-cols-3 gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onResolveDisturbance(d.id, 'mediate')}
                        className="flex items-center justify-center gap-0.5 rounded border border-sky-300/40 bg-sky-400/18 py-0.5 text-[8px] font-semibold text-sky-100 hover:bg-sky-400/28 cursor-pointer"
                        title="Mediate (12g): +7 Vibe, +3 morale"
                      >
                        <Handshake className="h-2 w-2" />
                        <span>12g</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveDisturbance(d.id, 'quiet_hours')}
                        className="flex items-center justify-center gap-0.5 rounded border border-white/20 bg-white/10 py-0.5 text-[8px] font-semibold text-white/90 hover:bg-white/18 cursor-pointer"
                        title="Quiet Hours (Free): hush noise 20s"
                      >
                        <Volume2 className="h-2 w-2" />
                        <span>Hush</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveDisturbance(d.id, 'welcome')}
                        className="flex items-center justify-center gap-0.5 rounded border border-emerald-300/45 bg-emerald-400/20 py-0.5 text-[8px] font-semibold text-emerald-100 hover:bg-emerald-400/30 cursor-pointer"
                        title="Host Welcome (10g, 10f): +12 Vibe, +5 morale"
                      >
                        <Heart className="h-2 w-2" />
                        <span>Host</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Mayor Civic Actions */}
          <div className="space-y-1 border-t border-white/12 pt-1.5">
            <div className="text-[8px] uppercase tracking-wider text-white/60 px-0.5">
              Mayor Actions
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['plant_grove', 'beach_bonfire', 'repair_sweep'] as CivicActionKind[]).map((act) => {
                const meta = CIVIC_ACTION_META[act];
                const ok = isOwnRealm && canAfford(realm.economy.resources, meta.cost);
                const Icon = act === 'plant_grove' ? Trees : act === 'beach_bonfire' ? Flame : Wind;
                return (
                  <button
                    key={act}
                    type="button"
                    disabled={!ok}
                    onClick={() => onCivicAction(act)}
                    title={meta.shortDesc}
                    style={{
                      borderColor: `${meta.color}66`,
                      backgroundColor: `${meta.color}1C`,
                    }}
                    className="flex flex-col items-center gap-0.5 rounded-lg border py-1 px-0.5 text-[8px] font-semibold text-white hover:brightness-125 disabled:opacity-35 cursor-pointer"
                  >
                    <Icon className="h-3 w-3" style={{ color: meta.color }} />
                    <span className="truncate max-w-full">
                      {act === 'plant_grove' ? 'Grove' : act === 'beach_bonfire' ? 'Bonfire' : 'Sweep'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
