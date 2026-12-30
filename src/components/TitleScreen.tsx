import React, { useState } from 'react';
import { PRESET_COLORS } from '../shared/starterLevel.ts';
import { PenLine, FileText } from 'lucide-react';

interface TitleScreenProps {
  defaultName: string;
  defaultUnit: string;
  defaultVoids: number;
  defaultRoom: string;
  defaultColor: string;
  onJoin: (opts: {
    name: string;
    unitCode: string;
    householdVoids: number;
    roomId: string;
    color: string;
  }) => void;
}

const UNIT_PRESETS = ['MY-01', 'PH-02', '12B', '08A'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  defaultName,
  defaultUnit,
  defaultVoids,
  defaultRoom,
  defaultColor,
  onJoin,
}) => {
  const [name, setName] = useState(defaultName);
  const [unitCode, setUnitCode] = useState(defaultUnit || 'MY-01');
  const [householdVoids, setHouseholdVoids] = useState<number>(
    Math.max(0, Math.min(2, defaultVoids || 0))
  );
  const [roomId, setRoomId] = useState(defaultRoom);
  const [color, setColor] = useState(defaultColor);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || 'Alex';
    const cleanUnit = unitCode.trim().toUpperCase().slice(0, 8) || 'MY-01';
    const cleanRoom = roomId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'city-1';
    onJoin({
      name: cleanName,
      unitCode: cleanUnit,
      householdVoids,
      roomId: cleanRoom,
      color,
    });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0D1320] text-[#F1F5F9]">
      {/* City backdrop */}
      {!imgFailed && (
        <img
          src="/src/assets/images/condo_city_login_vista_1798604475373.jpg"
          alt="Modern coastal condo residences at dusk"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      {imgFailed && (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0F1B30] via-[#1F3A58] to-[#2B4257]" />
      )}
      <div className="absolute inset-0 bg-[#080D17]/72" />

      {/* Compact centered translucent coastal glass charter */}
      <div className="relative z-10 flex h-full w-full items-center justify-center p-4">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[388px] rounded-xl border border-white/22 bg-[#061220]/66 text-white shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="border-b border-white/14 bg-white/[0.04] px-4 py-3 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-widest text-cyan-300/90">
                <FileText className="h-3 w-3 text-emerald-300" />
                <span>Coastal Getaway Charter</span>
              </div>
              <h1 className="font-display text-lg font-bold tracking-tight text-white leading-tight mt-0.5">
                AIM Community
              </h1>
              <div className="text-[10px] text-cyan-100/75 leading-tight">a coastal getaway</div>
            </div>
            <div className="text-right font-mono text-[9px] text-white/55 leading-tight">
              <div>ISLE 01</div>
              <div>BAY VIEW</div>
            </div>
          </div>

          <div className="px-4 py-3 space-y-2.5 text-[11px]">
            {/* Short Info */}
            <div className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-2 text-[10px] leading-snug text-white/80 space-y-0.5">
              <p>
                <span className="font-semibold text-cyan-200">1. Goal:</span> Beat resource stagnation with escalating real-time city tasks.
              </p>
              <p>
                <span className="font-semibold text-emerald-300">2. Living Coast:</span> Balcony views, citizen sentiment JSON logs &amp; island tree regrowth.
              </p>
            </div>

            {/* Tenant / Mayor + Unit */}
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-7 space-y-1">
                <label htmlFor="tenant-name" className="block text-[10px] font-medium text-white/75">
                  Mayor / Resident
                </label>
                <input
                  id="tenant-name"
                  type="text"
                  maxLength={20}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="w-full rounded-md border border-white/18 bg-[#030A13]/65 px-2 py-1 text-xs text-white placeholder:text-white/35 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="col-span-5 space-y-1">
                <label htmlFor="unit-code" className="block text-[10px] font-medium text-white/75">
                  Suite
                </label>
                <input
                  id="unit-code"
                  type="text"
                  maxLength={8}
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                  placeholder="MY-01"
                  className="w-full rounded-md border border-white/18 bg-[#030A13]/65 px-2 py-1 text-xs font-mono uppercase text-white placeholder:text-white/35 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-1 text-[9px]">
              <span className="text-white/50">Suite:</span>
              {UNIT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setUnitCode(preset)}
                  className={`rounded px-1.5 py-0.5 font-mono cursor-pointer transition-colors border ${
                    unitCode === preset
                      ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-100 font-semibold'
                      : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Child Voids & District Code */}
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-6 space-y-1">
                <span className="block text-[10px] font-medium text-white/75">Child Voids</span>
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {([0, 1, 2] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setHouseholdVoids(cnt)}
                      className={`rounded border py-0.5 font-medium cursor-pointer transition-colors ${
                        householdVoids === cnt
                          ? 'border-emerald-400/60 bg-emerald-400/20 text-emerald-100'
                          : 'border-white/12 bg-white/5 text-white/70 hover:text-white'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-span-6 space-y-1">
                <label htmlFor="district-code" className="block text-[10px] font-medium text-white/75">
                  Island Code
                </label>
                <input
                  id="district-code"
                  type="text"
                  maxLength={32}
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  placeholder="city-1"
                  className="w-full rounded-md border border-white/18 bg-[#030A13]/65 px-2 py-0.5 text-[11px] font-mono text-white placeholder:text-white/35 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Residence Accent Color */}
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[10px] font-medium text-white/75">Beacon Color</span>
              <div className="flex items-center gap-1.5">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    aria-label={`Select color ${hex}`}
                    className={`h-4 w-4 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      color === hex ? 'scale-125 ring-2 ring-white/90 ring-offset-1 ring-offset-[#061220]' : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Signature Line */}
            <div className="border-t border-white/14 pt-2.5 flex items-end justify-between gap-2.5">
              <div className="min-w-0 flex-1 border-b border-white/25 pb-0.5">
                <div className="text-[8px] uppercase tracking-wider text-white/45">Mayor Signature</div>
                <div className="font-display italic text-sm text-cyan-100 truncate leading-tight">
                  {name.trim() || 'Mayor'}
                </div>
              </div>
              <button
                type="submit"
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-300/50 bg-gradient-to-r from-cyan-500/80 to-emerald-500/80 px-3.5 py-1.5 text-[11px] font-semibold text-[#031018] transition-all hover:brightness-110 cursor-pointer whitespace-nowrap"
              >
                <PenLine className="h-3 w-3" />
                <span>Enter Coast</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
