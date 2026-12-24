import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useGame } from '../game/store';
import { GAME_CARS, PAINTS, carById, formatTime } from '../game/config';
import { GAME_MAPS, mapById } from '../game/maps';
import { PLAYER } from '../game/grid';
import { LEVELS } from '../game/levels';
import { clearInput, installDrivingInput } from '../game/input';
import { installGamepad, padConnected, subscribePad } from '../game/gamepad';
import { gameAudio } from '../audio';
import ViewerErrorBoundary from '../components/PanoramicViewer/ViewerErrorBoundary';
import { installMobileBridge, isNativeGame } from '../game/mobileBridge';
import { Icon, type SymbolName } from './Icon';
import HUD from './HUD';
import mark from './mark.svg?url';
import word from './word.svg?url';
import PlayButton from './PlayButton';
import { posters } from './posters';
import './style.css';

const GameScene = lazy(() => import('../game/GameScene'));
const game = useGame.getState;
const menu = () => game().navigate('home');
function start() {
  void gameAudio.unlock();
  game().startRace();
}
function command(action: string, web: () => void) {
  return () => (isNativeGame() ? window.WindwayMobile?.command(action) : web());
}
function Button({
  icon,
  children,
  click,
  primary = false,
}: {
  icon: SymbolName;
  children: ReactNode;
  click: () => void;
  primary?: boolean;
}) {
  return (
    <button className={primary ? 'primary' : ''} onClick={click}>
      <Icon name={icon} />
      {children}
    </button>
  );
}
function Home() {
  return (
    <main className="titleScreen">
      <h1>
        <img src={mark} alt="" />
        <img src={word} alt="WindWay" />
      </h1>
      <nav>
        <PlayButton click={() => game().openPicker()}>Race</PlayButton>
        <Button icon="garage" click={() => game().navigate('garage')}>
          Garage
        </Button>
        <Button icon="steering" click={() => game().navigate('howto')}>
          How to play
        </Button>
        <Button icon="settings" click={() => game().navigate('settings')}>
          Settings
        </Button>
      </nav>
    </main>
  );
}
function Heading({ title, back = menu }: { title: string; back?: () => void }) {
  return (
    <header>
      <button aria-label="Back" onClick={back}>
        <Icon name="left" />
      </button>
      <h1 tabIndex={-1} data-page-title>
        {title}
      </h1>
    </header>
  );
}
function Cars() {
  const car = useGame((s) => s.selectedCar);
  return (
    <label>
      Car
      <select value={car} onChange={(e) => game().selectCar(e.target.value)}>
        {GAME_CARS.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nickname}
          </option>
        ))}
      </select>
    </label>
  );
}
function Setup() {
  const route = useGame((s) => s.picker ?? s.selectedMap);
  const difficulty = useGame((s) => s.difficulty);
  const level = useGame((s) => s.selectedLevel);
  const close = () => (game().picker ? game().openPicker(null) : menu());
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  return (
    <main className="paper setup">
      <Heading title="Race setup" back={close} />
      <div className="posters">
        {GAME_MAPS.map((m) => (
          <button
            key={m.id}
            aria-pressed={route === m.id}
            onClick={() => (game().picker ? game().openPicker(m.id) : game().selectMap(m.id))}
          >
            <img src={posters[m.id]} alt="" />
            <span>{m.name}</span>
            {route === m.id && <Icon name="check" />}
          </button>
        ))}
      </div>
      <div className="choices">
        <label>
          Difficulty
          <select value={difficulty} onChange={(e) => game().setDifficulty(e.target.value as typeof difficulty)}>
            {['Easy', 'Medium', 'Hard'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Course level
          <select value={level} onChange={(e) => game().selectLevel(+e.target.value)}>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.id} · {l.name}
              </option>
            ))}
          </select>
        </label>
        <Cars />
      </div>
      <PlayButton
        click={() => {
          game().selectMap(route);
          start();
        }}
      >
        Start race
      </PlayButton>
    </main>
  );
}
function Garage() {
  const car = carById(useGame((s) => s.selectedCar)),
    paint = useGame((s) => s.paint);
  return (
    <main className="paper garage">
      <Heading title="Garage" />
      <Cars />
      <div className="paint">
        {PAINTS.map((p) => (
          <button
            key={p.hex}
            aria-label={'Paint ' + p.name}
            aria-pressed={paint === p.hex}
            style={{ background: p.hex }}
            onClick={() => game().setPaint(p.hex)}
          >
            {paint === p.hex && <Icon name="check" />}
          </button>
        ))}
      </div>
      <div className="stats">
        {[
          ['Top speed', Math.round(car.topSpeed * 3.6), 200, 'km/h'],
          ['Acceleration', car.acceleration, 18, 'm/s²'],
          ['Grip', car.grip, 12, '/ 12'],
        ].map(([name, value, max, unit]) => (
          <div key={name}>
            {name}
            <b>
              {value} {unit}
            </b>
            <progress value={value} max={max} />
          </div>
        ))}
      </div>
      <PlayButton click={() => game().openPicker()}>Race</PlayButton>
    </main>
  );
}
function Settings() {
  const s = useGame((g) => g.settings) as ReturnType<typeof game>['settings'] & { voice?: number };
  return (
    <main className="paper settings">
      <Heading title="Settings" back={() => game().navigate(game().returnPage)} />
      {(['sound', 'music', 'voice', 'sensitivity'] as const).map((k) => (
        <label key={k}>
          <Icon name={k === 'sensitivity' ? 'steering' : k} />
          {k[0].toUpperCase() + k.slice(1)}
          <input
            type="range"
            min={k === 'sensitivity' ? 0.5 : 0}
            max={k === 'sensitivity' ? 1.5 : 1}
            step=".05"
            value={s[k] ?? 1}
            onChange={(e) => game().updateSettings({ [k]: +e.target.value })}
          />
        </label>
      ))}
      <label>
        Quality
        <select
          value={s.quality}
          onChange={(e) => game().updateSettings({ quality: e.target.value as typeof s.quality })}
        >
          {['auto', 'low', 'high'].map((q) => (
            <option key={q} value={q}>
              {q[0].toUpperCase() + q.slice(1)}
            </option>
          ))}
        </select>
      </label>
      {(['effects', 'reducedMotion'] as const).map((k) => (
        <label key={k}>
          {k === 'effects' ? 'Effects' : 'Reduced motion'}
          <input type="checkbox" checked={s[k]} onChange={() => game().updateSettings({ [k]: !s[k] })} />
        </label>
      ))}
    </main>
  );
}
function How() {
  const pad = useSyncExternalStore(subscribePad, padConnected);
  return (
    <main className="paper how">
      <Heading title="How to play" back={() => game().navigate(game().returnPage)} />
      <div>
        {(
          [
            [
              'steering',
              'Drive',
              pad
                ? 'Steer with the left stick. Right trigger goes, left trigger brakes. Hold A or Cross through a turn.'
                : 'Use WASD, arrows, the on-screen buttons or a game controller. Hold Space or Drift through a turn.',
            ],
            [
              'boost',
              'Boost',
              pad
                ? 'Hold RB or R1, then release in the green zone. B or Circle uses your item.'
                : 'Hold Shift or Boost, then release in the green zone. Use F or tap your item to fire.',
            ],
            [
              'gate',
              'Pass each gate',
              pad
                ? 'Follow the route in order. View or Share recovers and repairs your car. Y or Triangle changes the camera.'
                : 'Follow the route in order. R recovers and repairs your car, C changes the camera and Esc pauses.',
            ],
          ] as const
        ).map(([icon, title, text]) => (
          <article key={title}>
            <Icon name={icon} />
            <h2>{title}</h2>
            {text}
          </article>
        ))}
      </div>
    </main>
  );
}
function Pause() {
  return (
    <main className="paper pause">
      <h1>Paused</h1>
      <Button primary icon="play" click={command('resume', game().resume)}>
        Resume
      </Button>
      <Button icon="restart" click={command('restart', start)}>
        Restart
      </Button>
      <Button icon="camera" click={command('camera', game().toggleCamera)}>
        Camera
      </Button>
      <Button icon="settings" click={command('settings', () => game().navigate('settings'))}>
        Settings
      </Button>
      <Button icon="steering" click={command('howto', () => game().navigate('howto'))}>
        How to play
      </Button>
      <Button icon="close" click={command('menu', menu)}>
        {isNativeGame() ? 'Stop & save' : 'Main menu'}
      </Button>
    </main>
  );
}
/** Phones show only part of the table, so it opens at the player's own place. */
const showRow = (row: HTMLElement | null) => row?.scrollIntoView({ block: 'nearest' });
function Results() {
  const result = useGame((s) => s.result);
  if (!result) return null;
  const rows = result.standings?.length
    ? result.standings
    : [
        {
          name: PLAYER,
          model: carById(game().selectedCar).nickname,
          paint: game().paint,
          color: game().paint,
          time: result.time,
          splits: game().telemetry.field?.splits ?? [],
        },
      ];
  return (
    <main className="paper results">
      <header>
        <Icon name="trophy" />
        <h1>Results</h1>
        {result.newBest && <strong>New best</strong>}
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {['#', 'Driver', 'Car', 'Time', 'Gap', 'Best lap'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={r.name}
                className={r.name === PLAYER ? 'player' : ''}
                ref={r.name === PLAYER ? showRow : undefined}
              >
                <td>{i + 1}</td>
                <td>{r.name}</td>
                <td>
                  <i title={r.paint} style={{ background: r.color }} />
                  <span>{r.model}</span>
                </td>
                <td>{formatTime(r.time)}</td>
                <td>{i ? '+' + (r.time - rows[0].time).toFixed(2) : '—'}</td>
                <td>{r.splits.length ? formatTime(Math.min(...r.splits)) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer>
        {isNativeGame() && LEVELS[result.level + 1] && (
          <Button icon="play" click={command('nextLevel', start)}>
            Next level
          </Button>
        )}
        <Button primary icon="restart" click={command('restart', start)}>
          Restart
        </Button>
        <Button icon="map" click={command('changeMap', () => game().navigate('map'))}>
          Change map
        </Button>
        <Button icon="garage" click={command('menu', menu)}>
          Main menu
        </Button>
      </footer>
    </main>
  );
}
export default function UI() {
  const page = useGame((state) => state.page);
  const status = useGame((state) => state.status);
  const countdown = useGame((state) => state.countdown);
  const error = useGame((state) => state.error);
  const reducedMotion = useGame((state) => state.settings.reducedMotion);
  const map = mapById(useGame((state) => state.selectedMap));
  const picker = useGame((state) => state.picker);
  useEffect(() => {
    const favicon = document.createElement('link');
    favicon.rel = 'icon';
    favicon.href = mark;
    document.head.append(favicon);
    return () => favicon.remove();
  }, []);

  useEffect(() => {
    if (picker) {
      // A failed speculative load can be retried by the normal scene loader.
      void import('../game/GameScene').then((scene) => scene.preloadGrid()).catch(() => {});
    }
  }, [picker]);
  const [attempt, setAttempt] = useState(0);
  const racing = page === 'race' || page === 'results';
  useEffect(() => {
    // Browsers only allow sound after a press, so the first one anywhere starts the music.
    const unlock = () => void gameAudio.unlock();
    window.addEventListener('pointerup', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerup', unlock);
      window.removeEventListener('keydown', unlock);
      gameAudio.close();
    };
  }, []);
  useEffect(() => installMobileBridge(), []);
  useEffect(() => {
    const pause = () => {
      const state = useGame.getState();
      if (state.page === 'race') {
        if (isNativeGame()) window.WindwayMobile?.command(state.status === 'paused' ? 'resume' : 'pause');
        else if (state.status === 'paused') state.resume();
        else state.pause();
      }
    };
    const recover = () => useGame.getState().resetCar();
    const camera = () => useGame.getState().toggleCamera();
    const driving = () => {
      const state = useGame.getState();
      return state.page === 'race' && ['running', 'countdown'].includes(state.status);
    };
    const keys = installDrivingInput(pause, recover, camera, driving);
    const pad = installGamepad({ pause, recover, camera, driving });
    return () => {
      keys();
      pad();
    };
  }, []);
  useEffect(() => {
    if (status !== 'running') {
      clearInput();
      gameAudio.stop();
    } else if (document.visibilityState === 'hidden') useGame.getState().pause();
  }, [status]);
  useEffect(() => {
    if (status !== 'countdown') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') useGame.getState().tickCountdown();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);
  useEffect(() => {
    if (status !== 'recovering') return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(),
        dt = Math.min(0.2, (now - previous) / 1000);
      previous = now;
      if (document.visibilityState === 'visible') useGame.getState().tickRecovery(dt);
    }, 100);
    return () => window.clearInterval(timer);
  }, [status]);
  useEffect(() => {
    if (status === 'countdown') gameAudio.chime('countdown');
  }, [countdown, status]);
  useEffect(() => {
    const visibility = () => {
      if (document.visibilityState === 'hidden') useGame.getState().pause();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  useEffect(() => {
    document.querySelector<HTMLElement>('[data-page-title]')?.focus({ preventScroll: true });
  }, [page, picker !== null]);

  const paused = status === 'paused';
  return (
    <div className={'ww ' + (reducedMotion ? 'calm ' : '') + (isNativeGame() ? 'native' : '')}>
      {(racing || page === 'garage' || paused) && (
        <div className="scene" aria-label={'Interactive 3D ' + map.region}>
          <ViewerErrorBoundary resetKey={String(attempt)} onError={(issue) => game().setError(issue.message)}>
            <Suspense fallback={page === 'race' ? null : <div className="loading">Opening {map.name}…</div>}>
              <GameScene attempt={attempt} />
            </Suspense>
          </ViewerErrorBoundary>
        </div>
      )}
      {error ? (
        <main className="paper" role="alert">
          <h1>Couldn’t load the track</h1>
          <p>{error}</p>
          <Button
            primary
            icon="restart"
            click={() => {
              game().setError(null);
              game().setReady(false);
              setAttempt((n) => n + 1);
              if (racing) command('restart', start)();
            }}
          >
            Try again
          </Button>
          <Button
            icon="close"
            click={() => {
              game().setError(null);
              command('menu', menu)();
            }}
          >
            Main menu
          </Button>
        </main>
      ) : picker || page === 'map' ? (
        <Setup />
      ) : page === 'home' ? (
        !isNativeGame() && <Home />
      ) : page === 'garage' ? (
        <Garage />
      ) : page === 'howto' ? (
        <How />
      ) : page === 'settings' ? (
        <Settings />
      ) : page === 'results' ? (
        <Results />
      ) : paused ? (
        <Pause />
      ) : status === 'intro' ? null : status === 'loading' ? (
        <div className="loading" role="status">
          <img src={mark} alt="" />
          Opening {map.name}…
        </div>
      ) : (
        <HUD />
      )}
    </div>
  );
}
