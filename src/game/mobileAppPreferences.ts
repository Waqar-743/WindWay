import type { FieldSave } from './race';
import type { Difficulty } from './difficulty';
import { GAME_CARS, PAINTS } from './config';
import { entrants } from './grid';
import { checkpointCount, LEVELS } from './levels';
import type {} from './mobileBridge';

export const BROWSER_APP_STORAGE_KEY = 'windway.mobile.app.v2';
const LEGACY_STORAGE_KEY = 'windway.browser.app.v1';
const MAX_STATE = 65536, MAX_TIME = 604800;

export const APP_MAPS = [
  { id: 'alpine', name: 'Alpine Valley', difficulty: 'Easy', laps: 1, art: 'site/route-alpine-800.webp', description: 'Flowing corners, pine forests and a boost ramp. The best place to learn the car.' },
  { id: 'jungle', name: 'Canopy Run', difficulty: 'Medium', laps: 2, art: 'site/route-jungle-800.webp', description: 'Two laps through the jungle with river crossings and a boost jump.' },
  { id: 'snow', name: 'Frostbite Ascent', difficulty: 'Hard', laps: 1, art: 'site/route-snow-800.webp', description: 'A one-way summit climb with switchbacks, black ice and snow hurdles.' },
  { id: 'town', name: 'Old Town', difficulty: 'Medium', laps: 1, art: 'site/route-town-800.webp', description: 'A street circuit between faded storefronts and vintage lamps.' },
  { id: 'circuit', name: 'Windway Grand Prix', difficulty: 'Medium', laps: 2, art: 'site/route-circuit-800.webp', description: 'A purpose-built circuit with a long pit straight, fast sweepers and three hairpins.' },
] as const;

export const APP_CREW = [
  { id: 'waqar', name: 'Waqar', art: 'jungle-pack/waqar.svg' },
  { id: 'imran', name: 'Imran', art: 'jungle-pack/imran.svg' },
  { id: 'tatheer', name: 'Tatheer', art: 'jungle-pack/tatheer.svg' },
  { id: 'snowman', name: 'Snowy', art: 'snow-pack/snowman.svg' },
] as const;

export type BrowserMapId = typeof APP_MAPS[number]['id'];
export type SteeringMode = 'arrows' | 'wheel' | 'tilt';

export interface BrowserGameConfig {
  mapId: BrowserMapId;
  difficulty: Difficulty;
  level: number;
  carId: string;
  paint: string;
  character: typeof APP_CREW[number]['id'];
  steeringMode: SteeringMode;
  cameraMode: 'chase' | 'hood';
  quality: 'auto' | 'low' | 'high';
  effects: boolean;
  sound: number;
  sensitivity: number;
  invertTilt: boolean;
  haptics: boolean;
  reducedMotion: boolean;
}

export interface BrowserSavedRun { field?: FieldSave; version: 1; mapId: BrowserMapId; carId: string; level?: number; checkpoint: number; lap: number; elapsed: number; resets: number }

export interface BrowserAppState {
  version: 1;
  onboardingCompleted: boolean;
  config: BrowserGameConfig;
  savedRun: BrowserSavedRun | null;
  completedLevels: Record<BrowserMapId, number[]>;
  bestTimes: Record<string, number>;
}

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const clamp = (value: unknown, fallback: number, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
const choice = <T extends string>(value: unknown, values: readonly T[], fallback: T): T => values.includes(value as T) ? value as T : fallback;
const flag = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
const isInt = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_TIME;
const mapOf = (id: unknown) => APP_MAPS.find((map) => map.id === id);
const knownCar = (id: unknown) => GAME_CARS.some((car) => car.id === id);

export const browserRecordKey = (mapId: string, carId: string, level = 0) =>
  level === 0 ? (mapId === 'alpine' ? carId : `${mapId}:${carId}`) : `${mapId}:${carId}:${level}`;

export function defaultBrowserAppState(): BrowserAppState {
  return {
    version: 1,
    onboardingCompleted: false,
    config: {
      mapId: 'alpine', difficulty: 'Medium', level: 0, carId: GAME_CARS[0].id, paint: PAINTS[0].hex, character: 'waqar',
      steeringMode: 'arrows', cameraMode: 'chase', quality: 'auto', effects: false, sound: .55,
      sensitivity: 1, invertTilt: false, haptics: true, reducedMotion: false,
    },
    savedRun: null,
    completedLevels: { alpine: [], jungle: [], snow: [], town: [], circuit: [] },
    bestTimes: {},
  };
}

/** Continue is only offered for an earned, unfinished checkpoint on a known path, level and car. */
export function validateBrowserSavedRun(value: unknown): BrowserSavedRun | null {
  const data = record(value), map = mapOf(data.mapId);
  if (data.version !== 1 || !map || !knownCar(data.carId)) return null;
  if (data.level !== undefined && !isInt(data.level, 0, LEVELS.length - 1)) return null;
  const level = (data.level as number | undefined) ?? 0;
  const lastGate = checkpointCount(map.id === 'snow', level) - (map.id === 'snow' ? 2 : 1);
  if (!isInt(data.checkpoint, 0, lastGate) || !isInt(data.lap, 1, map.laps) || !isInt(data.resets, 0, 1000000)) return null;
  if (typeof data.elapsed !== 'number' || !Number.isFinite(data.elapsed) || data.elapsed < 0 || data.elapsed > MAX_TIME) return null;
  const run: BrowserSavedRun = { version: 1, mapId: map.id, carId: String(data.carId), checkpoint: data.checkpoint, lap: data.lap, elapsed: data.elapsed, resets: data.resets };
  const field = record(data.field);
  const validSplits = (value: unknown, count: number) => Array.isArray(value) && value.length === count
    && value.every(t => isTime(t) && t <= run.elapsed) && value.reduce((a, b) => a + b, 0) <= run.elapsed + 0.001;
  if (validSplits(field.splits, run.lap - 1) && Array.isArray(field.rivals) && field.rivals.length === entrants.length
      && field.rivals.every(value => {
        const r = record(value);
        return typeof r.progress === 'number' && r.progress >= -0.5 && r.progress <= 1 && isInt(r.lap, 1, map.laps)
          && typeof r.finish === 'number' && r.finish >= 0 && r.finish <= run.elapsed
          && validSplits(r.splits, r.finish ? map.laps : r.lap - 1);
      })) {
    run.field = {
      difficulty: choice(field.difficulty, ['Easy', 'Medium', 'Hard'] as const, 'Medium'),
      points: isInt(field.points, 0, 100000000) ? field.points : 0,
      splits: field.splits as number[],
      rivals: field.rivals.map(({ progress, lap, splits, finish }) => ({ progress, lap, splits, finish })),
    };
  }
  if (level > 0) run.level = level;
  return run;
}

export function validateBrowserAppState(value: unknown): BrowserAppState {
  const defaults = defaultBrowserAppState(), data = record(value);
  if (data.version !== 1) return defaults;
  const s = record(data.config), d = defaults.config;
  const config: BrowserGameConfig = {
    difficulty: choice(s.difficulty, ['Easy', 'Medium', 'Hard'] as const, d.difficulty),
    mapId: choice(s.mapId, APP_MAPS.map((map) => map.id), d.mapId),
    level: isInt(s.level, 0, LEVELS.length - 1) ? s.level : d.level,
    carId: choice(s.carId, GAME_CARS.map((car) => car.id), d.carId),
    paint: choice(s.paint, PAINTS.map((paint) => paint.hex), d.paint),
    character: choice(s.character, APP_CREW.map((crew) => crew.id), d.character),
    steeringMode: choice(s.steeringMode, ['arrows', 'wheel', 'tilt'] as const, d.steeringMode),
    cameraMode: choice(s.cameraMode, ['chase', 'hood'] as const, d.cameraMode),
    quality: choice(s.quality, ['auto', 'low', 'high'] as const, d.quality),
    effects: flag(s.effects, d.effects),
    sound: clamp(s.sound, d.sound, 0, 1),
    sensitivity: clamp(s.sensitivity, d.sensitivity, .5, 1.5),
    invertTilt: flag(s.invertTilt, d.invertTilt),
    haptics: flag(s.haptics, d.haptics),
    reducedMotion: flag(s.reducedMotion, d.reducedMotion),
  };
  const times = record(data.bestTimes), bestTimes: Record<string, number> = {};
  for (const map of APP_MAPS) for (const car of GAME_CARS) for (const lvl of LEVELS) {
    const key = browserRecordKey(map.id, car.id, lvl.id);
    if (isTime(times[key])) bestTimes[key] = times[key] as number;
  }
  const done = record(data.completedLevels), completedLevels = defaults.completedLevels;
  for (const map of APP_MAPS) {
    const items = done[map.id];
    if (Array.isArray(items)) completedLevels[map.id] = [...new Set(items.filter((v): v is number => isInt(v, 0, LEVELS.length - 1)))].sort((a, b) => a - b);
  }
  return { version: 1, onboardingCompleted: flag(data.onboardingCompleted, false), config, savedRun: validateBrowserSavedRun(data.savedRun), completedLevels, bestTimes };
}

export const updateBrowserConfig = (state: BrowserAppState, patch: Partial<BrowserGameConfig>) =>
  validateBrowserAppState({ ...state, config: { ...state.config, ...patch } });

export const setOnboardingCompleted = (state: BrowserAppState, completed: boolean) =>
  validateBrowserAppState({ ...state, onboardingCompleted: completed });

export function saveBrowserCheckpoint(state: BrowserAppState, run: unknown): BrowserAppState {
  if (run === null) return { ...state, savedRun: null };
  const savedRun = validateBrowserSavedRun(run);
  return savedRun ? { ...state, savedRun } : state;
}

export function recordBrowserResult(state: BrowserAppState, value: unknown): BrowserAppState {
  const result = record(value), map = mapOf(result.mapId);
  if (!map || !knownCar(result.carId) || !isTime(result.time)) return state;
  const level = isInt(result.level, 0, LEVELS.length - 1) ? result.level : state.config.level;
  const key = browserRecordKey(map.id, String(result.carId), level), done = state.completedLevels[map.id] ?? [];
  return {
    ...state,
    savedRun: null,
    completedLevels: { ...state.completedLevels, [map.id]: done.includes(level) ? done : [...done, level].sort((a, b) => a - b) },
    bestTimes: { ...state.bestTimes, [key]: Math.min(state.bestTimes[key] ?? Infinity, result.time) },
  };
}

export const countTotalCompletions = (state: BrowserAppState) =>
  APP_MAPS.reduce((sum, map) => sum + (state.completedLevels[map.id]?.length ?? 0), 0);

export function loadBrowserAppState(storage?: Pick<Storage, 'getItem'>): BrowserAppState {
  try {
    const host = storage ? undefined : window.WindwayAndroidHost;
    const raw = host?.loadState() ?? (storage ?? window.localStorage).getItem(BROWSER_APP_STORAGE_KEY) ?? (storage ?? window.localStorage).getItem(LEGACY_STORAGE_KEY);
    return raw && raw.length <= MAX_STATE ? validateBrowserAppState(JSON.parse(raw)) : defaultBrowserAppState();
  } catch { return defaultBrowserAppState(); }
}

/** Saves to the Android host when present, and always mirrors to local storage. */
export function persistBrowserAppState(state: BrowserAppState, storage?: Pick<Storage, 'setItem'>): boolean {
  const serialized = JSON.stringify(validateBrowserAppState(state));
  const host = storage ? undefined : typeof window !== 'undefined' ? window.WindwayAndroidHost : undefined;
  let nativeSaved = true;
  if (host) { try { nativeSaved = Boolean(host.saveState(serialized)); } catch { nativeSaved = false; } }
  try { (storage ?? window.localStorage).setItem(BROWSER_APP_STORAGE_KEY, serialized); return nativeSaved; }
  catch { return host ? nativeSaved : false; }
}
