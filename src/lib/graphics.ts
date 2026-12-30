export type GraphicsLevel = 'battery' | 'balanced' | 'high';

export interface GraphicsSettings {
  /** Upper limit for the device pixel ratio. */
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Soft (PCFSoft) shadows cost much more than plain PCF ones. */
  softShadows: boolean;
  /** Antialiasing is fixed when the 3D view is created, so a change applies after a reload. */
  antialias: boolean;
  /** 0 means no cap. */
  maxFps: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsLevel, GraphicsSettings> = {
  battery: { maxPixelRatio: 1, shadows: false, shadowMapSize: 512, softShadows: false, antialias: false, maxFps: 30 },
  balanced: { maxPixelRatio: 1.5, shadows: true, shadowMapSize: 1024, softShadows: false, antialias: false, maxFps: 0 },
  high: { maxPixelRatio: 2, shadows: true, shadowMapSize: 2048, softShadows: true, antialias: true, maxFps: 0 },
};

export const GRAPHICS_LABELS: Record<GraphicsLevel, string> = {
  battery: 'Battery',
  balanced: 'Balanced',
  high: 'High',
};

const STORAGE_KEY = 'aim_graphics';

/** Phones, tablets and low-core machines start on Balanced; everything else on High. */
export function defaultGraphicsLevel(): GraphicsLevel {
  try {
    const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
    if (coarse || (typeof cores === 'number' && cores <= 4)) return 'balanced';
  } catch {
    // ignore
  }
  return 'high';
}

export function loadGraphicsLevel(): GraphicsLevel {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'battery' || saved === 'balanced' || saved === 'high') return saved;
  } catch {
    // ignore storage errors
  }
  return defaultGraphicsLevel();
}

export function saveGraphicsLevel(level: GraphicsLevel): void {
  try {
    localStorage.setItem(STORAGE_KEY, level);
  } catch {
    // ignore storage errors
  }
}
