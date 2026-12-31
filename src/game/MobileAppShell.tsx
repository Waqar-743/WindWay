import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { carById } from './config';
import { LEVELS } from './levels';
import {
  APP_MAPS,
  defaultBrowserAppState,
  loadBrowserAppState,
  persistBrowserAppState,
  recordBrowserResult,
  saveBrowserCheckpoint,
  setOnboardingCompleted,
  updateBrowserConfig,
  validateBrowserSavedRun,
  type BrowserAppState,
  type BrowserGameConfig,
  type BrowserSavedRun,
} from './mobileAppPreferences';
import { Credits, Garage, Home, HowTo, Records, Settings, Setup, type AppPage } from './MobileAppPages';
import { Icon } from '../ui/Icon';
import { posters } from '../ui/posters';
import mark from '../ui/mark.svg?url';
import { gameAudio } from '../audio';
import { useGame } from './store';
import '../ui/style.css';
import './mobile-app-shell.css';

interface GameSession { id: number; config: BrowserGameConfig; resume: BrowserSavedRun | null }

const ACTIVE = ['intro', 'countdown', 'running', 'paused', 'recovering', 'finished'];

const TOO_SLOW = 'The drive is taking too long to open. Try again, or pick Low graphics in Settings.';

const host = () => (typeof window !== 'undefined' ? window.WindwayAndroidHost : undefined);
function callHost(action: (api: NonNullable<Window['WindwayAndroidHost']>) => void) {
  const api = host();
  if (api) try { action(api); } catch { /* The Android host is optional. */ }
}
function hostHasTilt() {
  try { return JSON.parse(host()?.getDeviceInfo() ?? '{}').hasTiltSensor !== false; } catch { return true; }
}

export default function MobileAppShell() {
  const [app, setApp] = useState(loadBrowserAppState);
  const [page, setPage] = useState<AppPage>(app.onboardingCompleted ? 'home' : 'howto');
  const [session, setSession] = useState<GameSession | null>(null);
  const [gameStatus, setGameStatus] = useState('idle');
  const [gameError, setGameError] = useState<string | null>(null);
  /** Settings or help opened over a paused race. */
  const [sheet, setSheet] = useState<AppPage | null>(null);
  const [notice, setNotice] = useState('');
  const isAndroidHost = Boolean(host());
  const [hasTiltSensor] = useState(() => isAndroidHost && hostHasTilt());

  const iframe = useRef<HTMLIFrameElement>(null);
  const live = useRef({ app, page, session, sheet, gameStatus, gameError, lastBackAt: 0, handshake: -1, pauseOnStart: false, lastSave: null as BrowserSavedRun | null, nextId: 0 });
  useLayoutEffect(() => {
    Object.assign(live.current, { app, page, session, sheet, gameStatus, gameError });
  }, [app, page, session, sheet, gameStatus, gameError]);
  useLayoutEffect(() => {
    if (!persistBrowserAppState(app)) setNotice('Storage is unavailable, so progress may not be saved.');
  }, [app]);

  const update = useCallback((transform: (state: BrowserAppState) => BrowserAppState) => setApp(transform), []);
  const patch = useCallback((value: Partial<BrowserGameConfig>) => update((state) => updateBrowserConfig(state, value)), [update]);
  const haptic = useCallback((kind: string) => { if (live.current.app.config.haptics) callHost((api) => api.haptic(kind)); }, []);
  const post = useCallback((message: Record<string, unknown>) => iframe.current?.contentWindow?.postMessage({ source: 'windway-app', ...message }, window.location.origin), []);
  const sendCommand = useCallback((command: string) => post({ type: 'command', command }), [post]);
  const go = useCallback((next: AppPage) => { haptic('tap'); live.current.lastBackAt = 0; update((state) => state.onboardingCompleted ? state : setOnboardingCompleted(state, true)); setPage(next); }, [haptic, update]);

  const startDrive = useCallback((resume = false) => {
    haptic('boost');
    setGameError(null); setGameStatus('loading');
    live.current.handshake = -1; live.current.lastSave = null; live.current.pauseOnStart = false;
    const { app: state } = live.current;
    setSession({ id: ++live.current.nextId, config: { ...state.config }, resume: resume ? state.savedRun : null });
  }, [haptic]);

  const retryDrive = () => {
    const old = live.current.session;
    if (!old) return;
    setGameError(null); setGameStatus('loading'); live.current.handshake = -1;
    setSession({ ...old, id: ++live.current.nextId, config: { ...old.config, level: live.current.app.config.level }, resume: live.current.lastSave ?? old.resume });
  };

  const leaveDrive = useCallback(() => {
    setSession(null); setSheet(null); setGameError(null); setGameStatus('idle'); setPage('home');
    callHost((api) => { api.setTiltActive(false, 1, false); api.setKeepScreenOn(false); });
  }, []);

  const goSheet = useCallback((next: AppPage) => {
    haptic('tap');
    if (next === 'settings' || next === 'credits') return setSheet(next);
    setSheet(null);
    // The race keeps its own camera unless it was changed here.
    const { app: { config }, session: drive } = live.current, { cameraMode, ...rest } = config;
    post({ type: 'configure', config: cameraMode === drive?.config.cameraMode ? rest : config });
    if (drive) drive.config.cameraMode = cameraMode;
  }, [haptic, post]);

  // Screen wake lock and tilt streaming follow the drive.
  const { steeringMode, sensitivity, invertTilt } = app.config;
  useEffect(() => {
    const tilt = Boolean(session) && gameStatus === 'running' && steeringMode === 'tilt' && hasTiltSensor;
    callHost((api) => { api.setKeepScreenOn(Boolean(session)); api.setTiltActive(tilt, sensitivity, invertTilt); });
  }, [session, gameStatus, steeringMode, sensitivity, invertTilt, hasTiltSensor]);

  // The menus have the same music as the website; a drive brings its own sound.
  const { sound, music, voice } = app.config, inMenu = !session;
  useEffect(() => { useGame.getState().updateSettings({ sound, music, voice }); }, [sound, music, voice]);
  useEffect(() => {
    if (!inMenu) return;
    const unlock = () => void gameAudio.unlock();
    if (live.current.nextId) unlock();
    window.addEventListener('pointerup', unlock);
    return () => { window.removeEventListener('pointerup', unlock); gameAudio.close(); };
  }, [inMenu]);

  // Android host callbacks: tilt samples, lifecycle and the hardware Back button.
  useEffect(() => {
    const back = () => {
      const state = live.current;
      if (state.sheet) return goSheet(state.sheet === 'credits' ? 'settings' : 'home');
      if (state.session) return state.gameError || !ACTIVE.includes(state.gameStatus) ? leaveDrive() : sendCommand('back');
      if (state.page !== 'home') return go(state.page === 'credits' ? 'settings' : 'home');
      if (Date.now() - state.lastBackAt < 2400) return callHost((api) => api.exitApp());
      state.lastBackAt = Date.now();
      setNotice('Press Back again to exit.');
    };
    const pause = () => { persistBrowserAppState(live.current.app); if (live.current.session) { live.current.pauseOnStart = live.current.handshake !== live.current.session.id; sendCommand('pause'); } };
    window.onWindwayTilt = (value) => {
      if (!live.current.session || !Number.isFinite(value)) return;
      // The offline frame is same-origin. Deliver the latest sample before its next physics step.
      const driver = iframe.current?.contentWindow?.WindwayMobile;
      if (driver) driver.steer(value);
      else post({ type: 'steer', value });
    };
    window.onWindwayLifecycle = (event) => { if (event === 'pause') pause(); };
    window.onWindwayBack = back;
    const hidden = () => { if (document.visibilityState === 'hidden') pause(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') back(); };
    document.addEventListener('visibilitychange', hidden); window.addEventListener('pagehide', pause); window.addEventListener('keydown', key);
    document.body.classList.add('windway-app');
    return () => {
      delete window.onWindwayTilt; delete window.onWindwayLifecycle; delete window.onWindwayBack;
      document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', pause); window.removeEventListener('keydown', key);
      document.body.classList.remove('windway-app');
    };
  }, [go, goSheet, leaveDrive, post, sendCommand]);

  // Messages from the game frame.
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const active = live.current.session, child = iframe.current?.contentWindow;
      if (!active || !child || event.source !== child || event.origin !== window.location.origin) return;
      const envelope = event.data as Record<string, unknown> | null;
      if (!envelope || envelope.source !== 'windway-game' || !envelope.message || typeof envelope.message !== 'object') return;
      const message = envelope.message as Record<string, unknown>, expected = active.resume ?? active.config;
      const sameRun = (value: unknown) => !!value && typeof value === 'object' && (value as BrowserSavedRun).mapId === expected.mapId && (value as BrowserSavedRun).carId === expected.carId;
      switch (message.type) {
        case 'ready':
          if (message.protocol !== 1) { setGameError('Restart Windway to update the game, then try again.'); return; }
          if (live.current.handshake === active.id) return;
          live.current.handshake = active.id;
          post({ type: 'configure', config: { ...active.config, bestTimes: live.current.app.bestTimes, completedLevels: live.current.app.completedLevels } });
          post({ type: 'start', resume: active.resume });
          if (live.current.pauseOnStart) { live.current.pauseOnStart = false; sendCommand('pause'); }
          return;
        case 'state':
          if (typeof message.status !== 'string') return;
          setGameStatus(message.status);
          // A slow phone may still finish loading; the warning must not cover the race.
          if (ACTIVE.includes(message.status)) setGameError((error) => error === TOO_SLOW ? null : error);
          return;
        case 'save': {
          const run = validateBrowserSavedRun(message.run);
          if (run && sameRun(run)) { live.current.lastSave = run; update((state) => saveBrowserCheckpoint(state, run)); }
          return;
        }
        case 'level':
          if (typeof message.level === 'number') patch({ level: message.level });
          return;
        case 'finished':
          if (sameRun(message.result)) update((state) => recordBrowserResult(state, message.result));
          return;
        case 'open': if (message.page === 'settings' || message.page === 'howto') { haptic('tap'); setSheet(message.page); } return;
        case 'calibrate': return callHost((api) => api.calibrateTilt());
        case 'haptic': if (typeof message.kind === 'string') haptic(message.kind); return;
        case 'exit': leaveDrive(); if (message.changeMap) setPage('setup'); return;
        case 'error': setGameError('The drive could not load. Try again, or pick Low graphics in Settings. Your last gate is saved.');
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [haptic, leaveDrive, patch, post, sendCommand, update]);

  const loaded = ACTIVE.includes(gameStatus);
  useEffect(() => {
    if (!session || loaded || gameError) return;
    const timer = setTimeout(() => setGameError(TOO_SLOW), 90000);
    return () => clearTimeout(timer);
  }, [session, loaded, gameError]);

  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3200); return () => clearTimeout(timer); }, [notice]);

  // Continue may open another track than the one chosen in Race setup.
  const run = session?.resume ?? app.config;
  const map = APP_MAPS.find((item) => item.id === run.mapId) ?? APP_MAPS[0];
  const level = LEVELS[run.level ?? 0] ?? LEVELS[0];
  const props = { app, hasTiltSensor, patch, go: session ? goSheet : go, onHaptic: haptic };
  const resetDefaults = () => { const { mapId, level, carId, paint, difficulty } = app.config; patch({ ...defaultBrowserAppState().config, mapId, level, carId, paint, difficulty }); setNotice('Settings restored.'); };

  return <main className={`ww app${app.config.reducedMotion ? ' calm' : ''}`} data-app-page={session ? 'game' : page}>
    {session ? <div className="wwa-game">
      <iframe key={session.id} ref={iframe} title="Windway drive" src={`${import.meta.env.BASE_URL}index.html?native=1&previewGame=1`} allow="autoplay; fullscreen" />
      {(!loaded || gameError) && <div className="wwa-loading" role={gameError ? 'alert' : 'status'} style={{ backgroundImage: `url("${posters[map.id]}")` }}>
        <img src={mark} alt="" width="64" height="64" />
        <h1>{gameError ? 'Let’s try that again' : map.name}</h1>
        <p>{gameError ?? `Level ${level.id} · ${level.name} · ${carById(run.carId).nickname}`}</p>
        {!gameError && <div className="wwa-progress"><span /></div>}
        {gameError && <button type="button" className="primary" onClick={retryDrive}><Icon name="restart" />Try again</button>}
        <button type="button" onClick={leaveDrive}><Icon name="close" />Main menu</button>
      </div>}
      {sheet && <div className="wwa-sheet">
        {sheet === 'howto' ? <HowTo {...props} racing /> : sheet === 'credits' ? <Credits go={goSheet} /> : <Settings {...props} onResetDefaults={resetDefaults} />}
      </div>}
    </div> : page === 'setup' ? <Setup {...props} onDrive={startDrive} />
      : page === 'garage' ? <Garage {...props} />
        : page === 'records' ? <Records {...props} />
          : page === 'howto' ? <HowTo {...props} />
            : page === 'settings' ? <Settings {...props} onResetDefaults={resetDefaults} />
            : page === 'credits' ? <Credits go={go} />
              : <Home {...props} onDrive={startDrive} />}
    {notice && !session && <div className="wwa-notice" role="status">{notice}</div>}
  </main>;
}
