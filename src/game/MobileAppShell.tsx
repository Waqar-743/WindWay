import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { carById } from './config';
import { LEVELS } from './levels';
import {
  APP_MAPS,
  countTotalCompletions,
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
import { AppIcon, appAsset, type AppIconName, type AppPage } from './MobileAppElements';
import { Garage, Lobby, QuickStart, Records, Settings } from './MobileAppPages';
import './mobile-app-shell.css';

interface GameSession { id: number; config: BrowserGameConfig; resume: BrowserSavedRun | null }

const NAV: { page: AppPage; icon: AppIconName; label: string }[] = [
  { page: 'home', icon: 'play', label: 'Play' },
  { page: 'garage', icon: 'car', label: 'Garage' },
  { page: 'records', icon: 'records', label: 'Records' },
  { page: 'settings', icon: 'settings', label: 'Settings' },
];
const PAGE_TITLES: Record<Exclude<AppPage, 'home'>, { title: string; note: string }> = {
  garage: { title: 'Garage', note: 'Pick your car and give it a fresh coat of paint.' },
  records: { title: 'Records', note: 'Your fastest drives, kept on this phone.' },
  settings: { title: 'Settings', note: 'Steering, graphics and sound.' },
};
const LOADING_TIPS: Record<string, string> = {
  alpine: 'Tip: hit the orange ramp straight on for a speed boost.',
  jungle: 'Tip: the finish only counts after two full laps.',
  snow: 'Tip: brake before the ice and keep your steering gentle.',
};
const ACTIVE = ['countdown', 'running', 'paused', 'recovering', 'finished'];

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
  const [page, setPage] = useState<AppPage>('home');
  const [showGuide, setShowGuide] = useState(() => !app.onboardingCompleted);
  const [session, setSession] = useState<GameSession | null>(null);
  const [gameStatus, setGameStatus] = useState('idle');
  const [gameError, setGameError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const isAndroidHost = Boolean(host());
  const [hasTiltSensor] = useState(() => isAndroidHost && hostHasTilt());

  const iframe = useRef<HTMLIFrameElement>(null);
  const live = useRef({ app, page, showGuide, session, lastBackAt: 0, handshake: -1, lastSave: null as BrowserSavedRun | null, nextId: 0 });
  useLayoutEffect(() => {
    Object.assign(live.current, { app, page, showGuide, session });
    if (!persistBrowserAppState(app)) setNotice('Storage is unavailable, so progress may not be saved.');
  }, [app, page, showGuide, session]);

  const update = useCallback((transform: (state: BrowserAppState) => BrowserAppState) => setApp(transform), []);
  const patch = useCallback((value: Partial<BrowserGameConfig>) => update((state) => updateBrowserConfig(state, value)), [update]);
  const haptic = useCallback((kind: string) => { if (live.current.app.config.haptics) callHost((api) => api.haptic(kind)); }, []);
  const post = useCallback((message: Record<string, unknown>) => iframe.current?.contentWindow?.postMessage({ source: 'windway-app', ...message }, window.location.origin), []);
  const sendCommand = useCallback((command: string) => post({ type: 'command', command }), [post]);
  const go = (next: AppPage) => { haptic('tap'); setPage(next); };

  const startDrive = useCallback((resume = false) => {
    haptic('boost');
    setGameError(null); setGameStatus('loading');
    live.current.handshake = -1; live.current.lastSave = null;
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
    setSession(null); setGameError(null); setGameStatus('idle'); setPage('home');
    callHost((api) => { api.setTiltActive(false, 1, false); api.setKeepScreenOn(false); });
  }, []);

  const closeGuide = useCallback((drive = false) => {
    update((state) => setOnboardingCompleted(state, true));
    setShowGuide(false); setPage('home');
    if (drive) startDrive(false);
  }, [startDrive, update]);

  // Screen wake lock and tilt streaming follow the drive.
  const { steeringMode, sensitivity, invertTilt } = app.config;
  useEffect(() => {
    const tilt = Boolean(session) && gameStatus === 'running' && steeringMode === 'tilt' && hasTiltSensor;
    callHost((api) => { api.setKeepScreenOn(Boolean(session)); api.setTiltActive(tilt, sensitivity, invertTilt); });
  }, [session, gameStatus, steeringMode, sensitivity, invertTilt, hasTiltSensor]);

  // Android host callbacks: tilt samples, lifecycle and the hardware Back button.
  useEffect(() => {
    const back = () => {
      const state = live.current;
      if (state.session) return sendCommand('pause');
      if (state.showGuide) return closeGuide();
      if (state.page !== 'home') return setPage('home');
      if (Date.now() - state.lastBackAt < 2400) return callHost((api) => api.exitApp());
      state.lastBackAt = Date.now();
      setNotice('Press Back again to exit.');
    };
    const pause = () => { persistBrowserAppState(live.current.app); if (live.current.session) sendCommand('pause'); };
    window.onWindwayTilt = (value) => { if (live.current.session && Number.isFinite(value)) post({ type: 'steer', value }); };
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
  }, [closeGuide, post, sendCommand]);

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
          return;
        case 'state':
          if (typeof message.status === 'string') setGameStatus(message.status);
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
        case 'calibrate': return callHost((api) => api.calibrateTilt());
        case 'haptic': if (typeof message.kind === 'string') haptic(message.kind); return;
        case 'exit': return leaveDrive();
        case 'error': setGameError('The drive could not load. Try again, or pick Low graphics in Settings. Your last gate is saved.');
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [haptic, leaveDrive, patch, post, update]);

  const loaded = ACTIVE.includes(gameStatus);
  useEffect(() => {
    if (!session || loaded || gameError) return;
    const timer = setTimeout(() => setGameError('The drive is taking too long to open. Try again, or pick Low graphics in Settings.'), 45000);
    return () => clearTimeout(timer);
  }, [session, loaded, gameError]);

  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3200); return () => clearTimeout(timer); }, [notice]);

  const map = APP_MAPS.find((item) => item.id === app.config.mapId) ?? APP_MAPS[0];
  const level = LEVELS[app.config.level] ?? LEVELS[0];
  const view = session ? 'game' : showGuide ? 'starter' : page;
  const props = { app, hasTiltSensor, patch, onHaptic: haptic };

  return <main className={`wwa wwa-map-${map.id}${app.config.reducedMotion ? ' wwa-calm' : ''}`} data-app-page={view} style={{ '--wwa-art': `url("${new URL(appAsset(map.art), window.location.href).href}")` } as React.CSSProperties}>
    {session ? <div className="wwa-game">
      <iframe key={session.id} ref={iframe} title="Windway drive" src={`${import.meta.env.BASE_URL}index.html?native=1&previewGame=1`} allow="autoplay; fullscreen" />
      {(!loaded || gameError) && <div className="wwa-loading" role={gameError ? 'alert' : 'status'}>
        <img className="wwa-loading-art" src={appAsset(map.art)} alt="" />
        <div className="wwa-loading-card">
          <img className="wwa-loading-mark" src={appAsset('branding/windway-mark.svg')} alt="" width="48" height="48" />
          <span className="wwa-kicker">{gameError ? 'Drive paused' : `${map.difficulty} · ${map.laps === 2 ? 'Two laps' : map.id === 'snow' ? 'Summit climb' : 'One lap'}`}</span>
          <h1>{gameError ? 'Let’s try that again' : map.name}</h1>
          <p>{gameError ?? `Level ${level.id} ${level.name} · ${carById(app.config.carId).name}`}</p>
          {!gameError && <><div className="wwa-progress"><span /></div><p className="wwa-loading-tip">{LOADING_TIPS[map.id]}</p></>}
          <div className="wwa-loading-actions">
            {gameError && <button type="button" className="wwa-button wwa-primary" onClick={retryDrive}>Try again</button>}
            <button type="button" className="wwa-text-button" onClick={leaveDrive}><AppIcon name="back" />Back to menu</button>
          </div>
        </div>
      </div>}
    </div> : showGuide ? <QuickStart {...props} isFirstLaunch={!app.onboardingCompleted} onDone={closeGuide} /> : <div className="wwa-frame">
      <aside className="wwa-rail">
        <span className="wwa-brand"><img src={appAsset('branding/windway-mark.svg')} alt="" width="34" height="34" /></span>
        <nav aria-label="Menu">
          {NAV.map((item) => <button key={item.page} type="button" aria-current={page === item.page ? 'page' : undefined} onClick={() => go(item.page)}><AppIcon name={item.icon} /><span>{item.label}</span></button>)}
        </nav>
        <span className="wwa-progress-chip" aria-label={`${countTotalCompletions(app)} of 18 levels cleared`}>
          <i style={{ '--done': countTotalCompletions(app) / 18 } as React.CSSProperties} aria-hidden="true" /><b>{countTotalCompletions(app)}/18</b><small>cleared</small>
        </span>
      </aside>
      <div className="wwa-main">
        {page !== 'home' && <header className="wwa-page-head">
          <div><h1>{PAGE_TITLES[page].title}</h1><p>{PAGE_TITLES[page].note}</p></div>
          <button type="button" className="wwa-button wwa-primary wwa-header-drive" onClick={() => startDrive(false)}><AppIcon name="play" /><span>Drive<small>{map.name}</small></span></button>
        </header>}
        <div className="wwa-body" key={page}>
          {page === 'home' && <Lobby {...props} onDrive={startDrive} />}
          {page === 'garage' && <Garage {...props} />}
          {page === 'records' && <Records app={app} />}
          {page === 'settings' && <Settings {...props} isAndroidHost={isAndroidHost} onOpenGuide={() => setShowGuide(true)} onResetDefaults={() => { patch(defaultBrowserAppState().config); setNotice('Settings restored.'); }} />}
        </div>
      </div>
    </div>}
    {notice && !session && <div className="wwa-notice" role="status">{notice}</div>}
  </main>;
}
