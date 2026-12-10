import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { clearInput, drivingInput } from './input';
import { useMobileConfig } from './mobileBridge';
import type { DrivingInput } from './driving';
import { useGame } from './store';

type IconName = 'stop' | 'camera' | 'recover' | 'pause' | 'play' | 'left' | 'right' | 'go' | 'brake';
const PATHS: Record<IconName, ReactNode> = {
  stop: <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="3.5" />,
  play: <path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none" />,
  camera: <><path d="M8 7 10 4h4l2 3h4v13H4V7Z" /><circle cx="12" cy="13" r="3.3" /></>,
  recover: <path d="M4 10a8 8 0 1 1 1.5 8M4 4v6h6" />,
  left: <path d="m15 4-8 8 8 8" strokeWidth="3" />,
  right: <path d="m9 4 8 8-8 8" strokeWidth="3" />,
  go: <path d="m6 13 6-6 6 6M6 19l6-6 6 6" strokeWidth="2.6" />,
  brake: <><rect x="5" y="9" width="14" height="6" rx="2" /><path d="M8 19h8" /></>,
};
export function MobileIcon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

const command = (name: string) => window.WindwayMobile?.command(name);

/** Top-left race actions: pause, camera and recover, plus the chosen co-driver. */
export function MobileDriverBadge() {
  const { character } = useMobileConfig();
  const status = useGame((state) => state.status), camera = useGame((state) => state.cameraMode);
  const running = status === 'running';
  return <div className="mobile-driver-badge" aria-label="Race actions">
    <button className="mobile-pause" aria-label="Pause race" disabled={!['running', 'countdown', 'recovering'].includes(status)} onClick={() => command('pause')}><MobileIcon name="pause" /></button>
    <button aria-label={`Switch to ${camera === 'chase' ? 'hood' : 'chase'} camera`} disabled={!running} onClick={() => command('camera')}><MobileIcon name="camera" /></button>
    <button aria-label="Recover car to the last checkpoint" disabled={!running} onClick={() => command('recover')}><MobileIcon name="recover" /></button>
    <img src={`${import.meta.env.BASE_URL}${character === 'snowman' ? 'snow-pack' : 'jungle-pack'}/${character}.svg`} alt="" width="36" height="36" />
  </div>;
}

/** A held control: pressing sets the input, any release or cancel clears it. */
function Pad({ action, label, className, children }: { action: Exclude<keyof DrivingInput, 'steering'>; label: string; className: string; children: ReactNode }) {
  const [pressed, setPressed] = useState(false);
  const release = () => { drivingInput[action] = false; setPressed(false); };
  useEffect(() => () => { drivingInput[action] = false; }, [action]);
  return <button className={`touch-button ${className}`} aria-label={label} aria-pressed={pressed}
    onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); drivingInput[action] = true; setPressed(true); }}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(event) => event.preventDefault()}>{children}</button>;
}

const LOCK = 1.92;
function SteeringWheel() {
  const { sensitivity } = useMobileConfig();
  const wheel = useRef<SVGSVGElement>(null), last = useRef(0), total = useRef(0), pointer = useRef<number | null>(null);
  const angle = (event: ReactPointerEvent<HTMLDivElement>) => { const box = event.currentTarget.getBoundingClientRect(); return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2); };
  const show = (target: Element | null, value: number) => { target?.setAttribute('aria-valuenow', value.toFixed(2)); if (wheel.current) wheel.current.style.transform = `rotate(${total.current}rad)`; };
  const release = () => { pointer.current = null; total.current = 0; delete drivingInput.steering; show(wheel.current?.parentElement ?? null, 0); };
  useEffect(() => release, []);
  return <div className="mobile-wheel" role="slider" tabIndex={0} aria-label="Steering wheel. Drag to turn; release to center." aria-valuemin={-1} aria-valuemax={1} aria-valuenow={0}
    onPointerDown={(event) => { event.preventDefault(); pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); last.current = angle(event); }}
    onPointerMove={(event) => {
      if (pointer.current !== event.pointerId) return;
      const next = angle(event); let delta = next - last.current;
      if (delta > Math.PI) delta -= 2 * Math.PI; else if (delta < -Math.PI) delta += 2 * Math.PI;
      last.current = next; total.current = Math.max(-LOCK, Math.min(LOCK, total.current + delta));
      drivingInput.steering = Math.max(-1, Math.min(1, -total.current / LOCK * sensitivity));
      show(event.currentTarget, drivingInput.steering);
    }}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
    onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); drivingInput.steering = event.key === 'ArrowLeft' ? .7 : -.7; } }} onKeyUp={release} onBlur={release}>
    <svg ref={wheel} viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" strokeWidth="9" /><path d="M14 44h72M50 54v33" stroke="currentColor" strokeWidth="9" /><circle cx="50" cy="50" r="11" fill="currentColor" /><path d="M50 9v10" stroke="#f2a93b" strokeWidth="9" /></svg>
  </div>;
}

export default function MobileTouchControls() {
  const { steeringMode } = useMobileConfig();
  useEffect(() => () => clearInput(), [steeringMode]);
  return <div className={`touch-controls mobile-controls mobile-controls-${steeringMode}`}>
    <div className="mobile-steering-cluster">
      <Pad action="handbrake" label="Hold to drift" className="touch-drift">DRIFT</Pad>
      {steeringMode === 'wheel' ? <SteeringWheel />
        : steeringMode === 'tilt' ? <div className="mobile-tilt-controls"><span>Tilt to steer</span><button className="touch-button touch-center" onClick={() => command('calibrate')}>Center</button></div>
        : <div className="mobile-arrow-controls"><Pad action="left" label="Steer left" className="touch-steer"><MobileIcon name="left" /></Pad><Pad action="right" label="Steer right" className="touch-steer"><MobileIcon name="right" /></Pad></div>}
    </div>
    <div className="touch-pedals">
      <Pad action="brake" label="Brake or reverse" className="touch-brake"><MobileIcon name="brake" /><span>BRAKE</span></Pad>
      <Pad action="throttle" label="Accelerate" className="touch-throttle"><MobileIcon name="go" /><span>GO</span></Pad>
    </div>
  </div>;
}
