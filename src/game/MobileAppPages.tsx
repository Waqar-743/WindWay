import { lazy, Suspense, useEffect, useState } from 'react';
import { GAME_CARS, PAINTS, carById, formatTime } from './config';
import { LEVELS } from './levels';
import {
  APP_MAPS,
  browserRecordKey,
  countTotalCompletions,
  type BrowserAppState,
  type BrowserGameConfig,
  type SteeringMode,
} from './mobileAppPreferences';
import { Icon, type SymbolName } from '../ui/Icon';
import PlayButton from '../ui/PlayButton';
import { posters } from '../ui/posters';
import mark from '../ui/mark.svg?url';
import word from '../ui/word.svg?url';

const MobileShowroom = lazy(() => import('./MobileShowroom'));

export type AppPage = 'home' | 'setup' | 'garage' | 'records' | 'howto' | 'settings' | 'credits';
export interface PageProps {
  app: BrowserAppState;
  hasTiltSensor: boolean;
  patch: (value: Partial<BrowserGameConfig>) => void;
  go: (page: AppPage) => void;
  onHaptic?: (kind: string) => void;
}

function Heading({ title, go, back = 'home' }: { title: string; go: PageProps['go']; back?: AppPage }) {
  return <header>
    <button type="button" aria-label="Back" onClick={() => go(back)}><Icon name="left" /></button>
    <h1 tabIndex={-1} data-page-title>{title}</h1>
  </header>;
}

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return <label>{label}
    <select value={value} onChange={(event) => onChange(options.find((option) => String(option.value) === event.target.value)!.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}
const cars = GAME_CARS.map((car) => ({ value: car.id, label: car.nickname }));
/** A newly chosen car arrives in its own colour, as on the website. */
const withCar = (carId: string) => ({ carId, paint: carById(carId).color });

export function Home({ app, go, onDrive }: PageProps & { onDrive: (resume: boolean) => void }) {
  const saved = app.savedRun, map = APP_MAPS.find((item) => item.id === saved?.mapId);
  return <div className="titleScreen">
    <h1><img src={mark} alt="" /><img src={word} alt="WindWay" /></h1>
    <nav>
      <PlayButton click={() => go('setup')}>Race</PlayButton>
      {saved && <button type="button" className="continue" onClick={() => onDrive(true)}>
        <Icon name="restart" /><span>Continue<small>{map?.name} · Level {saved.level ?? 0} · {formatTime(saved.elapsed)}</small></span>
      </button>}
      <button type="button" onClick={() => go('garage')}><Icon name="garage" />Garage</button>
      <button type="button" onClick={() => go('records')}><Icon name="trophy" />Records</button>
      <button type="button" onClick={() => go('howto')}><Icon name="steering" />How to play</button>
      <button type="button" onClick={() => go('settings')}><Icon name="settings" />Settings</button>
    </nav>
  </div>;
}

export function Setup({ app, patch, go, onHaptic, onDrive }: PageProps & { onDrive: (resume: boolean) => void }) {
  const c = app.config, set = (value: Partial<BrowserGameConfig>) => { onHaptic?.('tap'); patch(value); };
  return <div className="paper setup">
    <Heading title="Race setup" go={go} />
    <div className="posters">
      {APP_MAPS.map((map) => <button key={map.id} type="button" aria-pressed={map.id === c.mapId} onClick={() => set({ mapId: map.id })}>
        <img src={posters[map.id]} alt="" /><span>{map.name}</span>{map.id === c.mapId && <Icon name="check" />}
      </button>)}
    </div>
    <div className="choices">
      <Choice label="Difficulty" value={c.difficulty} options={(['Easy', 'Medium', 'Hard'] as const).map((value) => ({ value, label: value }))} onChange={(difficulty) => set({ difficulty })} />
      <Choice label="Course level" value={c.level} options={LEVELS.map((level) => ({ value: level.id, label: `${level.id} · ${level.name}${app.completedLevels[c.mapId]?.includes(level.id) ? ' ✓' : ''}` }))} onChange={(level) => set({ level })} />
      <Choice label="Car" value={c.carId} options={cars} onChange={(carId) => set(withCar(carId))} />
    </div>
    <PlayButton click={() => onDrive(false)}>Start race</PlayButton>
  </div>;
}

export function Garage({ app, patch, go, onHaptic }: PageProps) {
  const c = app.config, car = carById(c.carId), set = (value: Partial<BrowserGameConfig>) => { onHaptic?.('tap'); patch(value); };
  const stats = [['Top speed', Math.round(car.topSpeed * 3.6), 200, 'km/h'], ['Acceleration', car.acceleration, 18, 'm/s²'], ['Grip', car.grip, 12, '/ 12']] as const;
  return <>
    <div className="scene"><Suspense fallback={null}><MobileShowroom key={car.id} carId={car.id} paint={c.paint} quality={c.quality} interactive /></Suspense></div>
    <div className="paper garage">
      <Heading title="Garage" go={go} />
      <Choice label="Car" value={c.carId} options={cars} onChange={(carId) => set(withCar(carId))} />
      <div className="paint">
        {PAINTS.map((paint) => <button key={paint.hex} type="button" aria-label={'Paint ' + paint.name} aria-pressed={paint.hex === c.paint} style={{ background: paint.hex }} onClick={() => set({ paint: paint.hex })}>
          {paint.hex === c.paint && <Icon name="check" />}
        </button>)}
      </div>
      <div className="stats">{stats.map(([name, value, max, unit]) => <div key={name}>{name}<b>{value} {unit}</b><progress value={value} max={max} /></div>)}</div>
      <PlayButton click={() => go('setup')}>Race</PlayButton>
    </div>
  </>;
}

export function Records({ app, go }: Pick<PageProps, 'app' | 'go'>) {
  const [mapId, setMapId] = useState(app.config.mapId), done = app.completedLevels[mapId] ?? [];
  return <div className="paper records">
    <Heading title="Records" go={go} />
    <div className="choices">
      <Choice label="Track" value={mapId} options={APP_MAPS.map((map) => ({ value: map.id, label: map.name }))} onChange={setMapId} />
      <p><strong>{countTotalCompletions(app)} / {APP_MAPS.length * LEVELS.length}</strong> levels cleared</p>
    </div>
    <div className="scroll"><table>
      <thead><tr><th scope="col">Level</th>{GAME_CARS.map((car) => <th scope="col" key={car.id}>{car.nickname}</th>)}</tr></thead>
      <tbody>{LEVELS.map((level) => <tr key={level.id} className={done.includes(level.id) ? 'is-done' : ''}>
        <th scope="row">{level.id} · {level.name}{done.includes(level.id) && <Icon name="check" />}</th>
        {GAME_CARS.map((car) => { const best = app.bestTimes[browserRecordKey(mapId, car.id, level.id)]; return <td key={car.id}>{best ? formatTime(best) : '—'}</td>; })}
      </tr>)}</tbody>
    </table></div>
  </div>;
}

const steeringModes = (hasTiltSensor: boolean) => ([
  { value: 'arrows', label: 'Buttons', icon: 'left' }, { value: 'wheel', label: 'Wheel', icon: 'steering' }, { value: 'tilt', label: 'Tilt', icon: 'tilt' },
] as { value: SteeringMode; label: string; icon: SymbolName }[]).filter((mode) => hasTiltSensor || mode.value !== 'tilt');

/** Also the first thing a new player sees: pick a way to steer, then race. */
export function HowTo({ app, hasTiltSensor, patch, go, onHaptic, racing }: PageProps & { racing?: boolean }) {
  return <div className="paper how">
    <Heading title="How to play" go={go} />
    <div>
      {([['steering', 'Drive', 'Hold Go to speed up and Brake to slow. Hold Drift through a tight turn.'],
        ['energy', 'Boost', 'Hold Boost and let go in the green zone. Tap your item to fire it.'],
        ['gate', 'Pass each gate', 'Follow the road in order. Your last gate is saved when you stop.']] as const)
        .map(([icon, title, text]) => <article key={title}><Icon name={icon} /><h2>{title}</h2>{text}</article>)}
    </div>
    <div className="steering" role="group" aria-label="Steering">
      {steeringModes(hasTiltSensor).map((mode) => <button key={mode.value} type="button" aria-pressed={app.config.steeringMode === mode.value} onClick={() => { onHaptic?.('tap'); patch({ steeringMode: mode.value }); }}><Icon name={mode.icon} />{mode.label}</button>)}
      {!racing && <PlayButton click={() => go('setup')}>Race</PlayButton>}
    </div>
  </div>;
}

export function Settings({ app, hasTiltSensor, patch, go, onHaptic, onResetDefaults }: PageProps & { onResetDefaults: () => void }) {
  const c = app.config, set = (value: Partial<BrowserGameConfig>) => { onHaptic?.('tap'); patch(value); };
  const slider = (key: 'sound' | 'music' | 'voice' | 'sensitivity', label: string, icon: SymbolName, min = 0, max = 1) =>
    <label key={key}><Icon name={icon} />{label}<input type="range" min={min} max={max} step=".05" value={c[key]} onChange={(event) => patch({ [key]: Number(event.target.value) })} /></label>;
  const toggle = (key: 'effects' | 'reducedMotion' | 'haptics' | 'invertTilt', label: string) =>
    <label key={key}>{label}<input type="checkbox" checked={c[key]} onChange={(event) => set({ [key]: event.target.checked })} /></label>;
  return <div className="paper settings">
    <Heading title="Settings" go={go} />
    {slider('sound', 'Sound', 'sound')}{slider('music', 'Music', 'music')}{slider('voice', 'Voice', 'voice')}{c.steeringMode !== 'arrows' && slider('sensitivity', 'Sensitivity', 'steering', .5, 1.5)}
    <Choice label="Steering" value={c.steeringMode === 'tilt' && !hasTiltSensor ? 'arrows' : c.steeringMode} options={steeringModes(hasTiltSensor)} onChange={(steeringMode) => set({ steeringMode })} />
    <Choice label="Quality" value={c.quality} options={[{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'high', label: 'High' }]} onChange={(quality) => set({ quality })} />
    <Choice label="Camera" value={c.cameraMode} options={[{ value: 'chase', label: 'Chase' }, { value: 'hood', label: 'Hood' }]} onChange={(cameraMode) => set({ cameraMode })} />
    {toggle('haptics', 'Vibration')}{toggle('effects', 'Effects')}{toggle('reducedMotion', 'Reduced motion')}
    {hasTiltSensor && c.steeringMode === 'tilt' && toggle('invertTilt', 'Invert tilt')}
    <button type="button" onClick={() => { onHaptic?.('tap'); onResetDefaults(); }}><Icon name="restart" />Reset settings</button>
    <p className="credit">WindWay by Waqar Ahmed. Car models by <a href="https://sketchfab.com/MattsActuallyUsefulModels" target="_blank" rel="noreferrer">MattsActuallyUsefulModels</a>, licensed <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a> (<a href={`${import.meta.env.BASE_URL}MODEL_CREDITS.md`} onClick={(event) => { event.preventDefault(); go('credits'); }}>full credits</a>).</p>
  </div>;
}

/** Opened inside the app: a plain file in the Android window would leave no way back. */
export function Credits({ go }: Pick<PageProps, 'go'>) {
  const [text, setText] = useState('');
  useEffect(() => { void fetch(`${import.meta.env.BASE_URL}MODEL_CREDITS.md`).then((file) => file.text()).then(setText, () => setText('The credits could not be opened.')); }, []);
  return <div className="paper credits">
    <Heading title="Credits" go={go} back="settings" />
    <div className="scroll">{text.replace(/[*#`]/g, '').trim()}</div>
  </div>;
}
