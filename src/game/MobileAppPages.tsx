import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { GAME_CARS, PAINTS, carById, formatTime } from './config';
import { LEVELS, levelFacts } from './levels';
import {
  APP_CREW,
  APP_MAPS,
  browserRecordKey,
  countTotalCompletions,
  type BrowserAppState,
  type BrowserGameConfig,
  type BrowserMapId,
  type SteeringMode,
} from './mobileAppPreferences';
import { AppIcon, Segmented, Slider, Toggle, appAsset, carArt, type AppIconName } from './MobileAppElements';

const MobileShowroom = lazy(() => import('./MobileShowroom'));

export interface PageProps {
  app: BrowserAppState;
  hasTiltSensor: boolean;
  patch: (value: Partial<BrowserGameConfig>) => void;
  onHaptic?: (kind: string) => void;
}

const Showroom = ({ app, interactive = false }: { app: BrowserAppState; interactive?: boolean }) =>
  <Suspense fallback={<span className="wwa-preview-note">Preparing your car…</span>}>
    <MobileShowroom key={app.config.carId} carId={app.config.carId} paint={app.config.paint} interactive={interactive} />
  </Suspense>;

function steeringOptions(hasTiltSensor: boolean) {
  const modes: { value: SteeringMode; icon: AppIconName; title: string; note: string }[] = [
    { value: 'arrows', icon: 'left', title: 'Buttons', note: 'Tap ◀ ▶ to turn' },
    { value: 'wheel', icon: 'wheel', title: 'Wheel', note: 'Drag to turn' },
  ];
  if (hasTiltSensor) modes.push({ value: 'tilt', icon: 'tilt', title: 'Tilt', note: 'Turn the phone' });
  return modes;
}

const MAP_TAGS: Record<BrowserMapId, string> = { alpine: 'Valley loop', jungle: 'Jungle circuit', snow: 'Summit climb' };

/** One screen to choose path, level and car, then drive. The selected path fills the screen. */
export function Lobby({ app, patch, onHaptic, onDrive }: PageProps & { onDrive: (resume: boolean) => void }) {
  const { mapId, level, carId } = app.config;
  const map = APP_MAPS.find((item) => item.id === mapId) ?? APP_MAPS[0];
  const lvl = LEVELS[level] ?? LEVELS[0], facts = levelFacts(map.id, lvl.id);
  const done = app.completedLevels[map.id] ?? [];
  const best = app.bestTimes[browserRecordKey(map.id, carId, lvl.id)];
  const saved = app.savedRun, savedMap = APP_MAPS.find((item) => item.id === saved?.mapId);
  const pick = (value: Partial<BrowserGameConfig>) => { onHaptic?.('tap'); patch(value); };
  return <section className="wwa-lobby" aria-label="Choose your drive">
    <img key={map.id} className="wwa-hero-art" src={appAsset(map.art)} alt="" decoding="async" />
    <div className="wwa-setup">
      <div className="wwa-paths" role="group" aria-label="Path">
        {APP_MAPS.map((item) => <button key={item.id} type="button" className="wwa-path" aria-pressed={item.id === mapId} onClick={() => pick({ mapId: item.id })}>
          <img src={appAsset(item.art)} alt="" width="160" height="90" decoding="async" />
          <span><strong>{item.name}</strong><small>{item.difficulty} · {app.completedLevels[item.id]?.length ?? 0}/6</small></span>
        </button>)}
      </div>
      <div className="wwa-hero-copy">
        <span className="wwa-kicker"><i className={`wwa-difficulty wwa-difficulty-${map.difficulty.toLowerCase()}`} aria-hidden="true" />{map.difficulty} · {MAP_TAGS[map.id]}</span>
        <h1 className="wwa-hero-title">{map.name}</h1>
        <p className="wwa-hero-text">{map.description}</p>
        <ul className="wwa-facts" aria-label="This drive">
          <li><AppIcon name="laps" />{map.id === 'snow' ? 'One way' : map.laps === 2 ? '2 laps' : '1 lap'}</li>
          <li><AppIcon name="gate" />{facts.gates} gates</li>
          <li><AppIcon name="timer" />{best ? formatTime(best) : 'No time yet'}</li>
        </ul>
      </div>
      <div className="wwa-level-block">
        <h2 className="wwa-label">Level <small>{lvl.description}</small></h2>
        <div className="wwa-levels" role="group" aria-label="Level">
          {LEVELS.map((item) => <button key={item.id} type="button" className={done.includes(item.id) ? 'is-cleared' : undefined} aria-pressed={item.id === level} aria-label={`Level ${item.id}: ${item.name}${done.includes(item.id) ? ', cleared' : ''}`} onClick={() => pick({ level: item.id })}>
            <b>{item.id}</b><span>{item.name}</span>{done.includes(item.id) && <AppIcon name="check" />}
          </button>)}
        </div>
      </div>
    </div>
    <div className="wwa-stage">
      <div className="wwa-cars" role="group" aria-label="Car">
        {GAME_CARS.map((car) => <button key={car.id} type="button" aria-pressed={car.id === carId} onClick={() => pick({ carId: car.id })}>
          <strong>{car.name}</strong><small>{car.nickname}</small>
        </button>)}
      </div>
      <Showroom app={app} />
      <div className="wwa-go">
        {saved && <button type="button" className="wwa-button wwa-continue" onClick={() => onDrive(true)}>
          <AppIcon name="continue" /><span>Continue<small>{savedMap?.name} · L{saved.level ?? 0} · Gate {saved.checkpoint + 1} · {formatTime(saved.elapsed)}</small></span>
        </button>}
        <button type="button" className="wwa-button wwa-primary wwa-drive" onClick={() => onDrive(false)}>
          <AppIcon name="play" /><span>Drive<small>{map.name} · Level {lvl.id} {lvl.name}</small></span>
        </button>
      </div>
    </div>
  </section>;
}

export function Garage({ app, patch, onHaptic }: PageProps) {
  const car = carById(app.config.carId);
  const pick = (value: Partial<BrowserGameConfig>) => { onHaptic?.('tap'); patch(value); };
  const stats = [['Top speed', `${Math.round(car.topSpeed * 3.6)} km/h`, car.topSpeed / 56], ['Acceleration', `${car.acceleration} m/s²`, car.acceleration / 18], ['Grip', `${car.grip} / 12`, car.grip / 12], ['Braking', `${car.braking} m/s²`, car.braking / 30]] as const;
  return <div className="wwa-garage">
    <div className="wwa-garage-side">
      <div className="wwa-car-cards" role="group" aria-label="Car">
        {GAME_CARS.map((item) => <button key={item.id} type="button" aria-pressed={item.id === car.id} onClick={() => pick({ carId: item.id })}>
          <img src={appAsset(carArt(item.id))} alt="" width="160" height="90" decoding="async" />
          <span><strong>{item.name}</strong><small>{item.nickname}</small></span>
        </button>)}
      </div>
      <section className="wwa-panel">
        <h2><AppIcon name="gauge" />Performance</h2>
        <p className="wwa-note">{car.description}</p>
        <dl className="wwa-stats">{stats.map(([label, value, ratio]) => <div key={label}><dt>{label}</dt><dd>{value}</dd><i><em style={{ width: `${Math.min(1, ratio) * 100}%` }} /></i></div>)}</dl>
      </section>
      <section className="wwa-panel">
        <fieldset className="wwa-field">
          <legend><AppIcon name="paint" />Paint · {PAINTS.find((paint) => paint.hex === app.config.paint)?.name}</legend>
          <div className="wwa-paints">
            {PAINTS.map((paint) => <button key={paint.hex} type="button" aria-label={paint.name} aria-pressed={paint.hex === app.config.paint} style={{ '--paint': paint.hex } as CSSProperties} onClick={() => pick({ paint: paint.hex })}>
              {paint.hex === app.config.paint && <AppIcon name="check" />}
            </button>)}
          </div>
        </fieldset>
      </section>
    </div>
    <div className="wwa-stage wwa-garage-stage">
      <span className="wwa-car-number" aria-hidden="true">{car.number}</span>
      <Showroom app={app} interactive />
    </div>
  </div>;
}

export function Records({ app }: { app: BrowserAppState }) {
  const [mapId, setMapId] = useState<BrowserMapId>(app.config.mapId);
  const done = app.completedLevels[mapId] ?? [];
  const total = countTotalCompletions(app);
  return <div className="wwa-records">
    <div className="wwa-records-side">
      <p className="wwa-total" style={{ '--done': total / 18 } as CSSProperties}><strong>{total} / 18</strong> levels cleared</p>
      <div className="wwa-record-paths" role="group" aria-label="Path">
        {APP_MAPS.map((map) => { const count = app.completedLevels[map.id]?.length ?? 0; return <button key={map.id} type="button" aria-pressed={map.id === mapId} onClick={() => setMapId(map.id)} style={{ '--done': count / 6 } as CSSProperties}>
          <img src={appAsset(map.art)} alt="" width="160" height="90" decoding="async" />
          <span><strong>{map.name}</strong><small>{count}/6 cleared</small></span><i aria-hidden="true" />
        </button>; })}
      </div>
      <p className="wwa-note">Best times and cleared levels stay on this device.</p>
    </div>
    <div className="wwa-table-wrap">
      <table>
        <thead><tr><th scope="col">Level</th>{GAME_CARS.map((car) => <th scope="col" key={car.id}>{car.name}</th>)}</tr></thead>
        <tbody>{LEVELS.map((lvl) => <tr key={lvl.id} className={done.includes(lvl.id) ? 'is-done' : ''}>
          <th scope="row"><span className="wwa-level-dot"><AppIcon name="check" /><b>{lvl.id}</b></span>{lvl.name}</th>
          {GAME_CARS.map((car) => { const best = app.bestTimes[browserRecordKey(mapId, car.id, lvl.id)]; return <td key={car.id} className={best ? 'has-time' : undefined}>{best ? formatTime(best) : '—'}</td>; })}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}

const GRAPHICS_HINT = {
  low: 'Fastest. Shorter view, no shadows, fewer trees. Best for older phones.',
  auto: 'Smooth. Shadows on; sharpness steps down if your phone needs it.',
  high: 'Sharpest. Full resolution, long views, mist and light effects, glossy paint. Needs a fast phone.',
} as const;

export function Settings({ app, hasTiltSensor, isAndroidHost, patch, onHaptic, onOpenGuide, onResetDefaults }: PageProps & { isAndroidHost: boolean; onOpenGuide: () => void; onResetDefaults: () => void }) {
  const c = app.config, set = (value: Partial<BrowserGameConfig>) => { onHaptic?.('tap'); patch(value); };
  const steering = hasTiltSensor || c.steeringMode !== 'tilt' ? c.steeringMode : 'arrows';
  return <div className="wwa-settings">
    <section className="wwa-panel">
      <h2><AppIcon name="wheel" />Controls</h2>
      <Segmented label="Steering" value={steering} options={steeringOptions(hasTiltSensor).map((mode) => ({ value: mode.value, label: <><AppIcon name={mode.icon} />{mode.title}</> }))} onChange={(steeringMode) => set({ steeringMode })} />
      <Slider title="Steering sensitivity" value={c.sensitivity} min={.5} max={1.5} step={.05} display={`${c.sensitivity.toFixed(2)}×`} onChange={(sensitivity) => patch({ sensitivity })} />
      {hasTiltSensor && c.steeringMode === 'tilt' && <Toggle title="Invert tilt" value={c.invertTilt} onChange={(invertTilt) => set({ invertTilt })} />}
      <Segmented label="Camera" value={c.cameraMode} options={[{ value: 'chase', label: 'Chase' }, { value: 'hood', label: 'Hood' }]} onChange={(cameraMode) => set({ cameraMode })} />
      <Toggle title="Vibration" detail={isAndroidHost ? 'Buzz on gates, boosts and taps' : 'Works in the Android app'} value={c.haptics} onChange={(haptics) => { patch({ haptics }); if (haptics) onHaptic?.('tap'); }} />
    </section>
    <section className="wwa-panel">
      <h2><AppIcon name="eye" />Graphics &amp; sound</h2>
      <Segmented label="Graphics" value={c.quality} options={[{ value: 'low', label: 'Low' }, { value: 'auto', label: 'Auto' }, { value: 'high', label: 'High' }]} onChange={(quality) => set({ quality })} />
      <p className="wwa-hint">{GRAPHICS_HINT[c.quality]}</p>
      <Toggle title="Extra effects" detail="Dust, tyre marks and particles" value={c.effects} onChange={(effects) => set({ effects })} />
      <Toggle title="Reduce motion" value={c.reducedMotion} onChange={(reducedMotion) => set({ reducedMotion })} />
      <Slider title="Engine sound" value={c.sound} min={0} max={1} step={.05} display={`${Math.round(c.sound * 100)}%`} onChange={(sound) => patch({ sound })} />
      <Segmented label="Co-driver" value={c.character} options={APP_CREW.map((crew) => ({ value: crew.id, label: <><img src={appAsset(crew.art)} alt="" width="28" height="28" />{crew.name}</> }))} onChange={(character) => set({ character })} />
    </section>
    <section className="wwa-panel">
      <h2><AppIcon name="info" />Help &amp; about</h2>
      <button type="button" className="wwa-button" onClick={() => { onHaptic?.('tap'); onOpenGuide(); }}><AppIcon name="help" />Show quick guide</button>
      <p className="wwa-note wwa-keys">Keyboard: W / ↑ accelerate · S / ↓ brake · A D steer · Space drift · C camera · R recover · Esc pause.</p>
      <p className="wwa-note wwa-about"><strong>Windway</strong> by Waqar Ahmed. Offline, with progress saved on this device. Car models by <a href="https://sketchfab.com/MattsActuallyUsefulModels" target="_blank" rel="noreferrer">MattsActuallyUsefulModels</a>, licensed <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a> (<a href={appAsset('MODEL_CREDITS.md')} target="_blank" rel="noreferrer">full credits</a>). An independent, unofficial project.</p>
      <button type="button" className="wwa-button wwa-quiet" onClick={() => { onHaptic?.('tap'); onResetDefaults(); }}>Restore default settings</button>
    </section>
  </div>;
}

const GUIDE = ['Hold it sideways', 'Pick your steering', 'Ready to drive'] as const;

/** Three short cards shown on first launch, and on demand from Settings. */
export function QuickStart({ app, hasTiltSensor, patch, onHaptic, isFirstLaunch, onDone }: PageProps & { isFirstLaunch: boolean; onDone: (drive: boolean) => void }) {
  const [step, setStep] = useState(0);
  const map = APP_MAPS.find((item) => item.id === app.config.mapId) ?? APP_MAPS[0];
  const go = (next: number) => { onHaptic?.('tap'); setStep(next); };
  return <section className="wwa-guide" aria-label="Quick start guide" data-guide-step={step}>
    <header>
      <span className="wwa-kicker">Quick start · {step + 1} of 3</span>
      <ol aria-hidden="true">{GUIDE.map((title, index) => <li key={title} className={index <= step ? 'is-on' : ''} />)}</ol>
      <button type="button" className="wwa-text-button" onClick={() => onDone(false)}>{isFirstLaunch ? 'Skip' : 'Close'}</button>
    </header>
    <div className="wwa-guide-body">
      <h1>{GUIDE[step]}</h1>
      {step === 0 && <div className="wwa-guide-layout" aria-label="Controls layout">
        <span className="wwa-zone wwa-zone-top">Pause · Camera · Recover</span>
        <span className="wwa-zone wwa-zone-info">Time &amp; gates</span>
        <span className="wwa-zone wwa-zone-left"><AppIcon name="left" /><AppIcon name="right" /><b>Left thumb steers</b><small>Hold DRIFT for tight turns</small></span>
        <span className="wwa-zone wwa-zone-right"><b>Right thumb drives</b><small>Hold GO to speed up, BRAKE to slow</small></span>
      </div>}
      {step === 1 && <div className="wwa-guide-choices">
        {steeringOptions(hasTiltSensor).map((mode) => <button key={mode.value} type="button" aria-pressed={app.config.steeringMode === mode.value} onClick={() => { onHaptic?.('tap'); patch({ steeringMode: mode.value }); }}>
          <AppIcon name={mode.icon} /><strong>{mode.title}</strong><small>{mode.note}</small>
        </button>)}
      </div>}
      {step === 2 && <img className="wwa-guide-art" src={appAsset(map.art)} alt="" width="320" height="180" decoding="async" />}
      {step === 2 && <ul className="wwa-guide-tips">
        <li><AppIcon name="flag" /><span><strong>Drive through the gates in order.</strong> The glowing gate is your next one.</span></li>
        <li><AppIcon name="continue" /><span><strong>Pause any time.</strong> Stop saves your last gate so you can Continue later.</span></li>
        <li><AppIcon name="records" /><span><strong>Finish to clear a level.</strong> Six levels per path, each a little tighter.</span></li>
      </ul>}
    </div>
    <footer>
      {step > 0 ? <button type="button" className="wwa-button" onClick={() => go(step - 1)}><AppIcon name="back" />Back</button> : <span />}
      {step < 2
        ? <button type="button" className="wwa-button wwa-primary" onClick={() => go(step + 1)}>Next<AppIcon name="right" /></button>
        : <div className="wwa-guide-end">
          <button type="button" className="wwa-button" onClick={() => onDone(false)}>Look around first</button>
          <button type="button" className="wwa-button wwa-primary" onClick={() => { onHaptic?.('boost'); onDone(true); }}><AppIcon name="play" />Drive {map.name}</button>
        </div>}
    </footer>
  </section>;
}
