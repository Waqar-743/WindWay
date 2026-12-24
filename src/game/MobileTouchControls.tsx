import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { clearInput, drivingInput, holdTouch } from './input';
import { useMobileConfig } from './mobileBridge';
import type { DrivingInput } from './driving';
import { Icon } from '../ui/Icon';

const command = (name: string) => window.WindwayMobile?.command(name);

/** A held control: pressing sets the input, any release or cancel clears it. */
function Pad({ action, label, className, children }: { action: Exclude<keyof DrivingInput, 'steering'>; label: string; className: string; children: ReactNode }) {
  const [pressed, setPressed] = useState(false);
  const release = () => { holdTouch(action, false); setPressed(false); };
  useEffect(() => () => holdTouch(action, false), [action]);
  return <button className={`touch-button ${className}`} aria-label={label} aria-pressed={pressed}
    onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); holdTouch(action, true); setPressed(true); }}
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
      <Pad action="handbrake" label="Hold to drift" className="touch-drift"><Icon name="drift" /><span>Drift</span></Pad>
      {steeringMode === 'wheel' ? <SteeringWheel />
        : steeringMode === 'tilt' ? <div className="mobile-tilt-controls"><span>Tilt to steer</span><button className="touch-button touch-center" onPointerDown={(event) => { event.preventDefault(); command('calibrate'); }} onClick={(event) => { if (event.detail === 0) command('calibrate'); }}>Center</button></div>
        : <div className="mobile-arrow-controls"><Pad action="left" label="Steer left" className="touch-steer"><Icon name="left" /></Pad><Pad action="right" label="Steer right" className="touch-steer"><Icon name="right" /></Pad></div>}
    </div>
    <div className="touch-pedals">
      <Pad action="brake" label="Brake or reverse" className="touch-brake"><Icon name="brake" /><span>Brake</span></Pad>
      <Pad action="throttle" label="Accelerate" className="touch-throttle"><Icon name="boost" /><span>Go</span></Pad>
    </div>
  </div>;
}
