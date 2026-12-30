import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Hammer,
  Trees,
  Volume2,
  AlertTriangle,
  Flame,
  X,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  type BuildingCategory,
  type BuildingKind,
  type PlayerRealm,
  type TreeGrowthMetrics,
} from '../shared/realmTypes.ts';
import {
  CATEGORY_WHEEL_META,
  computeGrowthWheel,
  computePollutionMetrics,
} from '../shared/stagnationSystem.ts';

interface GrowthWheelProps {
  realm: PlayerRealm;
  isOwnRealm: boolean;
  treeGrowth?: TreeGrowthMetrics | null;
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  onSelectBuildKind: (kind: Exclude<BuildingKind, 'keep'>) => void;
}

const WHEEL_ORDER: BuildingCategory[] = [
  'housing',
  'food',
  'extraction',
  'storage',
  'industry',
  'civic',
];

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcWedge(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const o1 = polarToXY(cx, cy, outerR, startDeg);
  const o2 = polarToXY(cx, cy, outerR, endDeg);
  const i1 = polarToXY(cx, cy, innerR, endDeg);
  const i2 = polarToXY(cx, cy, innerR, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${o1.x.toFixed(2)} ${o1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${o2.x.toFixed(2)} ${o2.y.toFixed(2)}`,
    `L ${i1.x.toFixed(2)} ${i1.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${i2.x.toFixed(2)} ${i2.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function describeArcLine(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarToXY(cx, cy, r, startDeg);
  const p2 = polarToXY(cx, cy, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

export const GrowthWheel: React.FC<GrowthWheelProps> = ({
  realm,
  isOwnRealm,
  treeGrowth,
  open,
  onClose,
  onOpen,
  onSelectBuildKind,
}) => {
  const [hoveredCat, setHoveredCat] = useState<BuildingCategory | null>(null);

  const wheel = useMemo(() => computeGrowthWheel(realm), [realm]);
  const pollution = useMemo(
    () =>
      realm.economy.pollution ??
      computePollutionMetrics(
        realm,
        treeGrowth?.matureTrees ?? 120,
        treeGrowth?.newGrowthSaplings ?? 0,
        realm.economy.stagnation?.level ?? 0,
        realm.economy.stagnation?.positiveCommsPct ?? 65
      ),
    [realm, treeGrowth]
  );

  const activeRec = useMemo(() => {
    if (hoveredCat) {
      return wheel.recommendations.find((r) => r.category === hoveredCat) ?? wheel.nextBuild;
    }
    return wheel.nextBuild;
  }, [hoveredCat, wheel]);

  const canopyPct = treeGrowth?.canopyHealth ?? 88;
  const canopyEnd = Math.max(8, (canopyPct / 100) * 356);

  const cx = 80;
  const cy = 80;
  const wedgeSpan = 56;
  const wedgeGap = 4;

  return (
    <div className="pointer-events-none fixed left-0 top-14 z-20 flex items-start">
      {/* Slim edge pull-tab docked at the left edge when closed */}
      <button
        type="button"
        onClick={onOpen}
        title="Open Wheel of Growth"
        aria-label="Open Wheel of Growth"
        className={`pointer-events-auto flex items-center gap-1 rounded-r-lg border border-l-0 border-white/22 bg-[#06101B]/56 px-1.5 py-2 text-[9px] font-semibold text-white/90 shadow-lg hover:bg-[#0B1C2E]/78 cursor-pointer transition-all duration-300 ease-out ${
          open ? '-translate-x-full opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
        }`}
      >
        <Compass className="h-3.5 w-3.5 text-emerald-300" />
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: wheel.nextBuild.color }}
        />
        <ChevronRight className="h-3 w-3 text-white/65" />
      </button>

      {/* Main Wheel of Growth glass drawer — smoothly slides off to the left edge */}
      <div
        className={`absolute left-2 top-0 w-[198px] rounded-xl border border-white/18 bg-[#06101B]/58 text-white shadow-xl overflow-hidden select-none transition-all duration-300 ease-out ${
          open
            ? 'pointer-events-auto translate-x-0 opacity-100'
            : 'pointer-events-none -translate-x-[calc(100%+16px)] opacity-0'
        }`}
      >
        {/* Tiny glass header with explicit close (X) button */}
        <div className="flex items-center justify-between border-b border-white/12 px-2 py-1">
          <div className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-white/90">
            <Compass className="h-3 w-3 text-emerald-300 shrink-0" />
            <span>Wheel of Growth</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close Wheel of Growth"
            aria-label="Close Wheel of Growth"
            className="rounded p-0.5 text-white/65 hover:text-white hover:bg-white/14 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        {/* Color-coded see-through radial SVG */}
        <div className="relative flex flex-col items-center px-2 pt-1.5 pb-1">
          <svg viewBox="0 0 160 160" className="h-[138px] w-[138px] overflow-visible">
            <circle
              cx={cx}
              cy={cy}
              r={74}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="2.5"
            />
            <path
              d={describeArcLine(cx, cy, 74, 0, canopyEnd)}
              fill="none"
              stroke="#34D399"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.88"
            />

            {WHEEL_ORDER.map((cat, idx) => {
              const meta = CATEGORY_WHEEL_META[cat];
              const score = wheel.scores[cat];
              const start = idx * 60 + wedgeGap / 2;
              const end = start + wedgeSpan;
              const mid = (start + end) / 2;
              const outerR = 42 + (Math.max(18, score) / 100) * 26;
              const isNext = wheel.nextBuild.category === cat;
              const isHover = hoveredCat === cat;
              const lblPos = polarToXY(cx, cy, 56, mid);

              return (
                <g
                  key={cat}
                  onMouseEnter={() => setHoveredCat(cat)}
                  onMouseLeave={() => setHoveredCat(null)}
                  onClick={() => {
                    const rec = wheel.recommendations.find((r) => r.category === cat);
                    if (rec && isOwnRealm) onSelectBuildKind(rec.kind);
                  }}
                  className={isOwnRealm ? 'cursor-pointer' : 'cursor-default'}
                >
                  <path
                    d={describeArcWedge(cx, cy, 38, 68, start, end)}
                    fill={meta.color}
                    fillOpacity={0.1}
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth={0.7}
                  />
                  <path
                    d={describeArcWedge(cx, cy, 38, outerR, start, end)}
                    fill={meta.color}
                    fillOpacity={isHover ? 0.68 : isNext ? 0.56 : 0.34}
                    stroke={isNext || isHover ? '#FFFFFF' : meta.color}
                    strokeWidth={isNext ? 1.6 : isHover ? 1.3 : 0.7}
                  />
                  <text
                    x={lblPos.x}
                    y={lblPos.y + 2}
                    textAnchor="middle"
                    className="pointer-events-none"
                    fill={isNext || isHover ? '#FFFFFF' : 'rgba(241,245,249,0.88)'}
                    fontSize="6.5"
                    fontWeight={isNext ? 700 : 600}
                    letterSpacing="0.04em"
                  >
                    {meta.short}
                  </text>
                </g>
              );
            })}

            <circle
              cx={cx}
              cy={cy}
              r={31}
              fill="rgba(6,16,27,0.45)"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
            <path
              d={describeArcLine(cx, cy, 31, 4, Math.max(8, 4 + (pollution.noise / 100) * 112))}
              fill="none"
              stroke="#FBBF24"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.88"
            />
            <path
              d={describeArcLine(cx, cy, 31, 124, Math.max(128, 124 + (pollution.damage / 100) * 112))}
              fill="none"
              stroke="#FB923C"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.88"
            />
            <path
              d={describeArcLine(cx, cy, 31, 244, Math.max(248, 244 + (pollution.anger / 100) * 112))}
              fill="none"
              stroke="#F43F5E"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.88"
            />

            <text
              x={cx}
              y={cy - 3}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11"
              fontWeight={700}
              className="font-mono"
            >
              {pollution.pressureIndex}
            </text>
            <text
              x={cx}
              y={cy + 7}
              textAnchor="middle"
              fill={
                pollution.pressureIndex >= 72
                  ? '#FDA4AF'
                  : pollution.pressureIndex >= 50
                  ? '#FCD34D'
                  : '#6EE7B7'
              }
              fontSize="6"
              fontWeight={600}
              letterSpacing="0.06em"
            >
              PRESSURE
            </text>
          </svg>

          <div className="mt-0.5 flex w-full items-center justify-between px-0.5 text-[9px] font-mono tabular-nums text-white/80">
            <span className="flex items-center gap-0.5" title="Noise">
              <Volume2 className="h-2.5 w-2.5 text-amber-300" />
              {pollution.noise}
            </span>
            <span className="flex items-center gap-0.5" title="Damage">
              <AlertTriangle className="h-2.5 w-2.5 text-orange-300" />
              {pollution.damage}
            </span>
            <span className="flex items-center gap-0.5" title="Anger">
              <Flame className="h-2.5 w-2.5 text-rose-400" />
              {pollution.anger}
            </span>
            <span className="flex items-center gap-0.5 text-emerald-300" title="Canopy Health">
              <Trees className="h-2.5 w-2.5" />
              {canopyPct}%
            </span>
          </div>
        </div>

        <div className="border-t border-white/12 bg-[#030A13]/40 px-2 py-1.5 space-y-1 text-[9px]">
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 font-semibold text-white truncate">
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: activeRec.color }}
              />
              <span className="truncate">Next: {BUILDING_CATALOG[activeRec.kind].shortName}</span>
            </span>
            <span className="font-mono text-white/65 shrink-0">{activeRec.urgency}%</span>
          </div>
          <div className="text-[9px] leading-tight text-white/75">{activeRec.deltaSummary}</div>
          <div className="flex flex-wrap gap-1">
            {activeRec.affectedAreas.map((area) => (
              <span
                key={area}
                className="rounded border border-white/14 bg-white/8 px-1 py-0.5 text-[8px] font-medium text-white/85 whitespace-nowrap"
              >
                {area}
              </span>
            ))}
          </div>
          <button
            type="button"
            disabled={!isOwnRealm}
            onClick={() => onSelectBuildKind(activeRec.kind)}
            style={{
              borderColor: `${activeRec.color}88`,
              backgroundColor: `${activeRec.color}28`,
            }}
            className="mt-0.5 flex w-full items-center justify-center gap-1 rounded border py-1 text-[9px] font-semibold text-white hover:brightness-125 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Hammer className="h-2.5 w-2.5" />
            <span>Build {BUILDING_CATALOG[activeRec.kind].shortName}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
