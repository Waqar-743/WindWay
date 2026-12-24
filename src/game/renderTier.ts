import { getRenderQuality, type RenderQuality } from '../utils/renderQuality';

export type Quality = 'auto' | 'low' | 'high';
export type Tier = 'low' | 'medium' | 'high';

export interface TierProfile {
  tier: Tier;
  /** Fog is pulled in on lighter tiers; repeated scenery past the fully fogged distance is not drawn. */
  fogScale: number;
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  /** Fixed resolution, or the range adaptive resolution may move within. */
  dpr: [number, number];
  /** Lighter tiers trade reflective clear-coat car paint for a cheaper finish. */
  richMaterials: boolean;
  /** Dense scenery counts (trees, grass, rocks) use the reduced set when false. */
  dense: boolean;
  /** See-through mist, light shafts, pollen and butterflies: costly overdraw, so High only. */
  ambient: boolean;
}

/** Each choice is visibly different: Low is light and quick, High is sharp with long views. */
export function tierProfile(quality: Quality, device: RenderQuality = getRenderQuality()): TierProfile {
  const pixelRatio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  // Auto only falls back to Low on very limited devices; otherwise it adapts resolution while racing.
  const tier: Tier = quality === 'auto' ? (device.shadows ? 'medium' : 'low') : quality;
  const constrained = device.dpr[1] <= 1.15;
  if (tier === 'low') return { tier, fogScale: 0.6, shadows: false, shadowMapSize: 512, antialias: false, dpr: [1, 1], richMaterials: false, dense: false, ambient: false };
  if (tier === 'medium') return { tier, fogScale: constrained ? 0.8 : 1, shadows: true, shadowMapSize: 1024, antialias: true, dpr: [device.strong ? 1 : 0.85, Math.min(constrained ? 1.35 : device.strong ? 1.9 : 1.6, Math.max(1, pixelRatio))], richMaterials: Boolean(device.strong), dense: !constrained, ambient: false };
  const sharp = Math.min(2, Math.max(1, pixelRatio));
  return { tier, fogScale: 1, shadows: true, shadowMapSize: 2048, antialias: true, dpr: [sharp, sharp], richMaterials: true, dense: true, ambient: true };
}

/** Read by the scenery cells: GameScene sets the materials, SceneAtmosphere the fully fogged distance. */
export const activeTier = { drawDistance: Infinity, richMaterials: false, ambient: false };
