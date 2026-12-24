import { useEffect, useSyncExternalStore, type MouseEvent, type PointerEvent } from 'react';
import { getCaption, subscribeCaption } from '../audio';
import { useGame, type Telemetry } from '../game/store';
import { carById, formatTime } from '../game/config';
import { mapById } from '../game/maps';
import { GRID_SIZE } from '../game/grid';
import {
  CHECKPOINT_PROGRESS,
  MAP_PATH,
  TRACK_LENGTH,
  TRACK_CLOSED,
  trackMapPoint,
  TRACK_POINTS,
  TRACK_SEGMENTS,
} from '../game/track';
import { computeTransmission } from '../game/trackAnalysis';
import { holdTouch, requestFire } from '../game/input';
import { padConnected, subscribePad } from '../game/gamepad';
import { isNativeGame } from '../game/mobileBridge';
import MobileTouchControls from '../game/MobileTouchControls';
import { Icon, type SymbolName } from './Icon';


// Match updateField at the starting grid, where the last metres of the loop
// are still behind the start line.
function progress(t: Telemetry) {
  return TRACK_CLOSED && t.checkpoint === 0 && t.progress > 0.9 ? t.progress - 1 : t.progress;
}
function gap(t: Telemetry) {
  if (!t.field?.rivals.length) return '';
  let first = -Infinity;
  for (const r of t.field.rivals) first = Math.max(first, r.lap + r.progress);
  const distance = Math.round(
    (first - t.lap - Math.min(progress(t), CHECKPOINT_PROGRESS[t.checkpoint + 1] ?? 1)) * TRACK_LENGTH,
  );
  return (distance > 0 ? '+' : '') + distance + ' m';
}
function Rank() {
  const pos = useGame((s) => s.telemetry.position),
    lap = useGame((s) => s.telemetry.lap);
  const laps = useGame((s) => mapById(s.selectedMap).laps);
  const distance = useGame((s) => gap(s.telemetry));
  return (
    <div className="rank">
      <strong>
        {pos ?? GRID_SIZE}
        <small>/{GRID_SIZE}</small>
      </strong>
      <div>
        Lap {lap}/{laps}
        <br />
        {distance}
      </div>
    </div>
  );
}
function Time() {
  const time = useGame((s) => formatTime(s.telemetry.elapsed));
  return <time>{time}</time>;
}
function Dot() {
  const x = useGame((s) => Math.round(s.telemetry.x)),
    z = useGame((s) => Math.round(s.telemetry.z));
  const p = trackMapPoint(x, z);
  return <circle cx={p.x} cy={p.y} r="10" fill="#ffcf48" stroke="#103750" strokeWidth="4" />;
}
function Speed() {
  const v = useGame((s) => Math.round(s.telemetry.speed));
  const max = useGame((s) => carById(s.selectedCar).topSpeed);
  return (
    <div className="speed">
      {v}
      <small>km/h</small>
      <b>G{computeTransmission(v / 3.6, max).gear}</b>
    </div>
  );
}
/** The key to press, or the matching controller button while one is connected. */
function Key({ name, pad }: { name: string; pad: string }) {
  return <kbd>{useSyncExternalStore(subscribePad, padConnected) ? pad : name}</kbd>;
}
function Meter() {
  const energy = useGame((s) => Math.round((s.telemetry.energy ?? 0) * 100));
  const charge = useGame((s) => Math.round((s.telemetry.charge ?? 0) * 100));
  return (
    <div className="meter">
      <Icon name="energy" />
      <div>
        <div style={{ width: energy + '%' }} />
        <div className="zone" />
        <i style={{ left: Math.min(charge, 100) + '%', background: charge > 100 ? 'red' : 'white' }} />
      </div>
      <Key name="Shift" pad="RB" />
    </div>
  );
}
function warning(t: Telemetry) {
  const next = CHECKPOINT_PROGRESS[t.checkpoint + 1] ?? 1;
  if (progress(t) > next + 0.015) return 'Missed gate · Recover';
  if (
    t.speed > 10 &&
    t.yaw != null &&
    Math.cos(
      t.yaw - TRACK_POINTS[Math.max(0, Math.min(TRACK_SEGMENTS - 1, Math.round(t.progress * TRACK_SEGMENTS)))].yaw,
    ) < -0.45
  )
    return 'Wrong way';
  return '';
}
/** Only what the player must act on. Effects, pick-ups and boosts are seen and heard instead. */
function Notice() {
  const message = useGame((s) => (s.recovery ? '' : warning(s.telemetry)));
  return message ? <output>{message}</output> : null;
}
/** What the announcer is saying, for players with the sound off. */
function Caption() {
  const line = useSyncExternalStore(subscribeCaption, getCaption);
  return line ? <p className="caption">{line}</p> : null;
}
/**
 * Phones send no click for a second finger, so anything used while GO is held acts on touch.
 * Keyboard and screen reader presses still arrive as clicks without a pointer.
 */
const press = (act: () => void) => ({
  onPointerDown: (e: PointerEvent) => {
    e.preventDefault();
    act();
  },
  onClick: (e: MouseEvent) => {
    if (e.detail === 0) act();
  },
});
function Item() {
  const item = useGame((s) => s.telemetry.held);
  return item ? (
    <button className="item" aria-label={'Fire ' + item} {...press(requestFire)}>
      <Icon name={item.toLowerCase() as SymbolName} />
      {item}
      <Key name="F" pad="B" />
    </button>
  ) : null;
}
function Pad({
  action,
  label,
  icon,
}: {
  action: 'left' | 'right' | 'throttle' | 'brake' | 'handbrake' | 'boost';
  label: string;
  icon: SymbolName;
}) {
  const release = () => holdTouch(action, false);
  useEffect(() => () => holdTouch(action, false), [action]);
  return (
    <button
      className={action}
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        holdTouch(action, true);
      }}
      onPointerUp={release}
      onLostPointerCapture={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
}
/** Turns red when the car has lost a part: recovering also repairs it. */
function Recover({ act }: { act: () => void }) {
  const broken = useGame((s) => Boolean(s.telemetry.broken));
  return (
    <button
      className={broken ? 'broken' : ''}
      aria-label="Recover"
      title={broken ? 'Recover and repair' : 'Recover'}
      {...press(act)}
    >
      <Icon name={broken ? 'repair' : 'recover'} />
    </button>
  );
}
export default function HUD() {
  const count = useGame((s) => (s.status === 'countdown' ? s.countdown : 0));
  const running = useGame((s) => s.status === 'running');
  // The controls stay up while the car is put back, so a held Go keeps working.
  const driving = useGame((s) => ['running', 'countdown', 'recovering'].includes(s.status));
  const native = isNativeGame();
  const action = (key: string, fn: () => void) => () => (native ? window.WindwayMobile?.command(key) : fn());
  return (
    <section className="hud">
      <div className="score">
        <Rank />
        <Time />
      </div>
      <svg className="mini" viewBox="0 0 200 200" aria-label="Route map">
        <path d={MAP_PATH} fill="none" stroke="#103750" strokeWidth="13" />
        <path d={MAP_PATH} fill="none" stroke="white" strokeWidth="6" />
        <Dot />
      </svg>
      <div className="tools">
        <Recover act={action('recover', useGame.getState().resetCar)} />
        <button aria-label="Camera" {...press(action('camera', useGame.getState().toggleCamera))}>
          <Icon name="camera" />
        </button>
        <button
          aria-label="Pause race"
          disabled={!native && !running}
          {...press(action('pause', useGame.getState().pause))}
        >
          <Icon name="pause" />
        </button>
      </div>
      <div className="dash">
        <Item />
        <Speed />
        <Meter />
      </div>
      {count ? (
        <div className="lights" role="status" aria-label={'Starting in ' + count}>
          {[3, 2, 1].map((n) => (
            <i key={n} className={count <= n ? 'lit' : ''} />
          ))}
        </div>
      ) : (
        <>
          <Notice />
          <Caption />
        </>
      )}
      {driving && (
        <div className="touch">
          {native ? (
            <MobileTouchControls />
          ) : (
            <>
              <div className="steer">
                <Pad action="left" label="Steer left" icon="left" />
                <Pad action="right" label="Steer right" icon="right" />
              </div>
              <div className="pedals">
                <Pad action="handbrake" label="Drift" icon="drift" />
                <Pad action="brake" label="Brake" icon="brake" />
                <Pad action="throttle" label="Go" icon="boost" />
              </div>
            </>
          )}
          <Pad action="boost" label="Boost" icon="energy" />
        </div>
      )}
    </section>
  );
}
