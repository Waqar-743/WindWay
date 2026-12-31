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
export function tierProfile(quality: Quality, device: RenderQuality = getRenderQuality(), detail = device.budget ? 2 : 0): TierProfile {
  const pixelRatio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  // Expensive context and shader choices are fixed before racing.
  if (quality === 'auto' && device.phone) {
    const level = device.shadows ? detail : 3;
    const sharp = Math.min(Math.max(1, pixelRatio), [device.strong ? 1.65 : 1.4, 1.25, 1.1, 1][level]);
    return {
      tier: level >= 2 ? 'low' : 'medium', fogScale: 1, shadows: level === 0, shadowMapSize: 1024,
      antialias: level === 0, dpr: [sharp, sharp], richMaterials: level === 0 && !!device.strong,
      dense: level === 0, ambient: false,
    };
  }
  const tier: Tier = quality === 'auto' ? (device.shadows ? 'medium' : 'low') : quality;
  const constrained = device.dpr[1] <= 1.15;
  if (tier === 'low') return { tier, fogScale: device.phone ? 1 : 0.6, shadows: false, shadowMapSize: 512, antialias: false, dpr: [1, 1], richMaterials: false, dense: false, ambient: false };
  if (tier === 'medium') return { tier, fogScale: constrained ? 0.8 : 1, shadows: true, shadowMapSize: 1024, antialias: true, dpr: [device.strong ? 1 : 0.85, Math.min(constrained ? 1.35 : device.strong ? 1.9 : 1.6, Math.max(1, pixelRatio))], richMaterials: Boolean(device.strong), dense: !constrained, ambient: false };
  const sharp = Math.min(2, Math.max(1, pixelRatio));
  return { tier, fogScale: 1, shadows: true, shadowMapSize: 2048, antialias: true, dpr: [sharp, sharp], richMaterials: true, dense: true, ambient: true };
}

/** Read by the scenery cells: GameScene sets the materials, SceneAtmosphere the fully fogged distance. */
export const activeTier = { phone: false, detail: 0, distanceScale: 1, drawDistance: Infinity, richMaterials: false, ambient: false };
