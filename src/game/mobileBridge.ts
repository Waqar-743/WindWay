import { useSyncExternalStore } from 'react';
import { useGame, type RaceStatus, type ResumeRun } from './store';
import { validateBrowserAppState, validateBrowserSavedRun } from './mobileAppPreferences';
import { CHECKPOINTS } from './track';
import { LEVELS } from './levels';
import { clearInput, setTilt } from './input';
import { gameAudio } from '../audio';

export interface MobileConfig {
  steeringMode: 'arrows' | 'wheel' | 'tilt';
  character: 'waqar' | 'imran' | 'tatheer' | 'snowman';
  cameraMode: 'chase' | 'hood';
  sensitivity: number;
}
export interface SavedRun extends ResumeRun { version: 1; mapId: string; carId: string; level?: number; paint?: string }
interface NativeAPI {
  configure: (config: Record<string, unknown>) => void;
  start: (options?: { resume?: unknown }) => void;
  command: (command: string) => void;
  steer: (value: number) => void;
}
export interface WindwayAndroidHostAPI {
  loadState: () => string | null;
  saveState: (json: string) => boolean;
  setTiltActive: (active: boolean, sensitivity: number, inverted: boolean) => void;
  calibrateTilt: () => void;
  haptic: (kind: string) => void;
  setKeepScreenOn: (enabled: boolean) => void;
  getDeviceInfo: () => string;
  exitApp: () => void;
}
declare global {
  interface Window {
    WindwayNative?: { postMessage: (message: string) => void };
    WindwayMobile?: NativeAPI;
    WindwayAndroidHost?: WindwayAndroidHostAPI;
    onWindwayTilt?: (value: number) => void;
    onWindwayBack?: () => void;
    onWindwayLifecycle?: (event: string) => void;
  }
}
let config: MobileConfig = { steeringMode: 'arrows', character: 'waqar', cameraMode: 'chase', sensitivity: 1 };
const listeners = new Set<() => void>();
export const isNativeGame = () => typeof window !== 'undefined' && !!window.WindwayNative
  && new URLSearchParams(window.location.search).get('native') === '1';
export function useMobileConfig() {
  return useSyncExternalStore((callback) => { listeners.add(callback); return () => { listeners.delete(callback); }; }, () => config, () => config);
}
function post(message: Record<string, unknown>) {
  try { window.WindwayNative?.postMessage(JSON.stringify(message)); } catch { /* Native host may be tearing down. */ }
}
export const touchTick = () => post({ type: 'haptic', kind: 'tap' });
function number(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
/** Resume only from an earned checkpoint, never an unsafe world position. Shared with the app menus. */
export const validateSavedRun: (value: unknown) => SavedRun | null = validateBrowserSavedRun;
export function installMobileBridge() {
  if (!isNativeGame()) return () => {};
  let started = false, lastSave = '', savedAt = -Infinity, previousStatus = '', previousPage = '';
  let suspended: RaceStatus | null = null, pauseWhenReady = false, previousError: string | null = null;
  let lastCheckpoint = 0, lastBoosting = false;
  document.body.classList.add('windway-native');
  const save = (force = false) => {
    const state = useGame.getState();
    if (!started || !['loading', 'intro', 'countdown', 'running', 'paused', 'recovering'].includes(state.status)) return;
    const { checkpoint, lap, elapsed, resets } = state.telemetry;
    // Gates save at once; the clock refreshes every 10 s and on pause.
    const key = `${state.selectedMap}:${state.selectedCar}:${state.selectedLevel}:${checkpoint}:${lap}:${resets}`;
    if (!force && key === lastSave && performance.now() - savedAt < 10000) return;
    const candidate: Record<string, unknown> = { version: 1, mapId: state.selectedMap, carId: state.selectedCar, checkpoint, lap, elapsed, resets };
    if (state.telemetry.field) candidate.field = state.telemetry.field;
    if (state.selectedLevel > 0) candidate.level = state.selectedLevel;
    candidate.paint = state.paint;
    const run = validateSavedRun(candidate);
    if (!run) return;
    lastSave = key; savedAt = performance.now(); post({ type: 'save', run });
  };
  const api: NativeAPI = {
    configure: (incoming) => {
      if (!incoming || typeof incoming !== 'object') return;
      const state = useGame.getState(), { settings } = state;
      // Missing fields keep the current choice; everything is validated by the app's own rules.
      const current = { mapId: state.selectedMap, level: state.selectedLevel, carId: state.selectedCar, paint: state.paint, ...config, quality: settings.quality, effects: settings.effects, reducedMotion: settings.reducedMotion, sound: settings.sound, music: settings.music, voice: settings.voice };
      const app = validateBrowserAppState({ version: 1, config: { ...current, ...incoming }, bestTimes: incoming.bestTimes, completedLevels: incoming.completedLevels }), c = app.config;
      if (['idle', 'finished'].includes(state.status)) { state.setDifficulty(c.difficulty); state.selectMap(c.mapId); state.selectLevel(c.level); state.selectCar(c.carId); if ('paint' in incoming) state.setPaint(c.paint); }
      config = { steeringMode: c.steeringMode, character: c.character, cameraMode: c.cameraMode, sensitivity: c.sensitivity };
      clearInput();
      const bestTimes = { ...state.bestTimes }, completedLevels: Record<string, number[]> = { ...state.completedLevels };
      for (const [key, time] of Object.entries(app.bestTimes)) bestTimes[key] = Math.min(bestTimes[key] ?? Infinity, time);
      for (const [mapId, levels] of Object.entries(app.completedLevels)) completedLevels[mapId] = [...new Set([...(completedLevels[mapId] ?? []), ...levels])].sort((a, b) => a - b);
      useGame.setState({ bestTimes, completedLevels, cameraMode: 'cameraMode' in incoming ? c.cameraMode : state.cameraMode });
      state.updateSettings({ quality: c.quality, effects: c.effects, reducedMotion: c.reducedMotion, sound: c.sound, music: c.music, voice: c.voice, sensitivity: 1 });
      document.body.dataset.steering = c.steeringMode;
      listeners.forEach((notify) => notify());
    },
    start: (options) => {
      clearInput();
      const resume = validateSavedRun(options?.resume);
      const state = useGame.getState();
      // Only the native host can select the bundled configuration before a run.
      state.navigate('home');
      if (resume) {
        if (resume.field) state.setDifficulty(resume.field.difficulty);
        state.selectMap(resume.mapId);
        state.selectLevel(resume.level ?? 0);
        state.selectCar(resume.carId);
        if (resume.paint) state.setPaint(resume.paint);
      }
      started = true; lastSave = ''; savedAt = -Infinity;
      suspended = null; pauseWhenReady = false; previousError = null;
      lastCheckpoint = resume?.checkpoint ?? 0; lastBoosting = false;
      state.startRace(resume ? { field: resume.field, checkpoint: resume.checkpoint, lap: resume.lap, elapsed: resume.elapsed, resets: resume.resets } : undefined);
      useGame.setState({ cameraMode: config.cameraMode });
      void gameAudio.unlock();
    },
    command: (command) => {
      const state = useGame.getState();
      if (command === 'pause') {
        clearInput();
        // Back or leaving the app ends the opening film and waits on the grid.
        if (state.status === 'intro') { pauseWhenReady = true; state.finishIntro(); }
        else if (state.status === 'loading') pauseWhenReady = true;
        else if (['running', 'countdown', 'recovering'].includes(state.status)) { suspended = state.status; useGame.setState({ status: 'paused' }); }
        save(true);
      }
      else if (command === 'resume') { clearInput(); pauseWhenReady = false; void gameAudio.unlock(); if (state.status === 'paused' && suspended) { useGame.setState({ status: suspended, page: 'race' }); suspended = null; } else state.resume(); }
      else if (command === 'restart') { clearInput(); suspended = null; pauseWhenReady = false; previousError = null; lastCheckpoint = 0; lastBoosting = false; void gameAudio.unlock(); state.startRace(); useGame.setState({ cameraMode: config.cameraMode }); }
      else if (command === 'nextLevel') {
        clearInput(); suspended = null; pauseWhenReady = false; previousError = null; lastCheckpoint = 0; lastBoosting = false;
        const nextLevel = Math.min(LEVELS.length - 1, state.selectedLevel + 1);
        started = false; // Passing through the menu page must not tell the app that the drive ended.
        state.navigate('home');
        state.selectLevel(nextLevel);
        started = true;
        post({ type: 'level', level: nextLevel });
        void gameAudio.unlock();
        state.startRace();
        useGame.setState({ cameraMode: config.cameraMode });
      }
      else if (command === 'recover') { state.resetCar(); post({ type: 'haptic', kind: 'tap' }); }
      else if (command === 'camera') { state.toggleCamera(); post({ type: 'haptic', kind: 'tap' }); }
      else if (command === 'calibrate') { setTilt(); post({ type: 'calibrate' }); touchTick(); }
      else if (command === 'back') api.command(state.status === 'finished' ? 'menu' : state.status === 'paused' ? 'resume' : 'pause');
      else if (command === 'settings' || command === 'howto') post({ type: 'open', page: command });
      else if (command === 'menu' || command === 'changeMap') { save(true); clearInput(); started = false; state.navigate('home'); post({ type: 'exit', changeMap: command === 'changeMap' }); }
    },
    steer: (value) => {
      if (config.steeringMode === 'tilt' && useGame.getState().status === 'running') setTilt(number(value, -1, 1, 0));
    },
  };
  window.WindwayMobile = api;
  const unsubscribe = useGame.subscribe((state) => {
    if (!started) return;
    if (state.error && state.error !== previousError) { previousError = state.error; post({ type: 'error', message: state.error }); }
    if (pauseWhenReady && state.status === 'intro') { state.finishIntro(); return; }
    if (pauseWhenReady && state.status === 'countdown') { pauseWhenReady = false; suspended = 'countdown'; useGame.setState({ status: 'paused' }); return; }
    if (state.status === 'running') {
      if (state.telemetry.checkpoint > lastCheckpoint) {
        lastCheckpoint = state.telemetry.checkpoint;
        post({ type: 'haptic', kind: 'gate' });
      }
      if (state.telemetry.boosting && !lastBoosting) post({ type: 'haptic', kind: 'boost' });
      lastBoosting = state.telemetry.boosting;
    }
    if (state.status !== previousStatus || state.page !== previousPage) {
      const wasFinished = previousStatus === 'finished';
      previousStatus = state.status; previousPage = state.page;
      post({ type: 'state', status: state.status, page: state.page });
      if (state.status === 'recovering') post({ type: 'haptic', kind: 'impact' });
      if (state.status !== 'running') { clearInput(); save(true); }
      if (state.status === 'finished' && !wasFinished) {
        post({ type: 'haptic', kind: 'finish' });
        post({ type: 'finished', result: { ...state.result, carId: state.selectedCar, level: state.selectedLevel } });
      }
      if (['home', 'garage'].includes(state.page)) { started = false; post({ type: 'exit' }); }
    }
    if (state.telemetry.checkpoint < CHECKPOINTS.length) save();
  });
  const background = () => { if (document.visibilityState === 'hidden') api.command('pause'); };
  document.addEventListener('visibilitychange', background);
  const unlock = () => { void gameAudio.unlock(); };
  window.addEventListener('pointerdown', unlock, { once: true });
  post({ type: 'ready', protocol: 1 });
  return () => { save(true); clearInput(); unsubscribe(); document.removeEventListener('visibilitychange', background); window.removeEventListener('pointerdown', unlock); if (window.WindwayMobile === api) delete window.WindwayMobile; document.body.classList.remove('windway-native'); };
}
