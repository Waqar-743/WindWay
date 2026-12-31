import { useLayoutEffect, useRef } from 'react';
import { useMobileConfig, touchTick } from './mobileBridge';
import { installTouchControls } from './touchControls';
import { useGame } from './store';
import type { HeldAction } from './input';
import { Icon, type SymbolName } from '../ui/Icon';

function Pad({ action, label, icon, text }: { action: HeldAction; label: string; icon: SymbolName; text?: string }) {
  const style = action === 'handbrake' ? 'drift' : text ? action : 'steer';
  return <button className={`touch-button touch-${style} ${action}`} data-action={action} aria-label={label} aria-pressed={false}>
    <Icon name={icon} />{text && <span>{text}</span>}
  </button>;
}

function SteeringWheel() {
  return <div className="mobile-wheel" role="slider" tabIndex={0} aria-label="Steering wheel. Drag to turn; release to center." aria-valuemin={-1} aria-valuemax={1} aria-valuenow={0}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" strokeWidth="9" /><path d="M14 44h72M50 54v33" stroke="currentColor" strokeWidth="9" /><circle cx="50" cy="50" r="11" fill="currentColor" /><path d="M50 9v10" stroke="#f2a93b" strokeWidth="9" /></svg>
  </div>;
}

const calibrate = () => window.WindwayMobile?.command('calibrate');

export default function MobileTouchControls({ native }: { native: boolean }) {
  const config = useMobileConfig(), browserSensitivity = useGame((s) => s.settings.sensitivity);
  const steeringMode = native ? config.steeringMode : 'arrows';
  const sensitivity = native ? config.sensitivity : browserSensitivity;
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => installTouchControls(root.current!, sensitivity, touchTick), [steeringMode, sensitivity]);
  return <div ref={root} className={`touch mobile-controls mobile-controls-${steeringMode}`} onContextMenu={(event) => event.preventDefault()}>
    {steeringMode === 'wheel' ? <SteeringWheel />
      : steeringMode === 'tilt' ? <div className="mobile-tilt-controls"><span>Tilt to steer</span><button className="touch-button touch-center" aria-label="Center tilt steering" onPointerDown={(event) => { event.preventDefault(); calibrate(); }} onClick={(event) => { if (event.detail === 0) calibrate(); }}>Center</button></div>
      : <div className="steer">
        <Pad action="left" label="Steer left" icon="left" />
        <Pad action="right" label="Steer right" icon="right" />
      </div>}
    <div className="pedals touch-pedals">
      <Pad action="boost" label="Boost" icon="energy" text="Boost" />
      <Pad action="handbrake" label="Hold to drift" icon="drift" text="Drift" />
      <Pad action="brake" label="Brake or reverse" icon="brake" text="Brake" />
      <Pad action="throttle" label="Accelerate" icon="boost" text="Go" />
    </div>
  </div>;
}
