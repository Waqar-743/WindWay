import type { ReactNode } from 'react';

export type AppPage = 'home' | 'garage' | 'records' | 'settings';
export type AppIconName = 'play' | 'back' | 'car' | 'records' | 'settings' | 'check' | 'continue' | 'flag' | 'help' | 'left' | 'right' | 'tilt' | 'wheel' | 'gate' | 'laps' | 'gauge' | 'paint' | 'sound' | 'eye' | 'info' | 'timer';

export const appAsset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/** Side-on studio art for each car, used on car cards. */
export const carArt = (carId: string) => carId.startsWith('mercedes') ? 'site/car-mercedes.webp' : 'site/car-mclaren.webp';

const ICONS: Record<AppIconName, ReactNode> = {
  play: <path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none" />,
  back: <path d="m14 5-7 7 7 7M7 12h14" />,
  car: <path d="m4 10 2-6h12l2 6v9H4ZM4 11h16M7 19v2m10-2v2M7 15h2m6 0h2" />,
  records: <path d="M8 3h8v5a4 4 0 0 1-8 0ZM8 5H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v6m-5 3h10" />,
  settings: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="8" cy="6" r="2" fill="currentColor" /><circle cx="16" cy="12" r="2" fill="currentColor" /><circle cx="10" cy="18" r="2" fill="currentColor" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  continue: <path d="M4 9a8 8 0 1 1 0 7M4 3v6h6M12 7v5l3 2" />,
  flag: <path d="M5 22V3m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9 9a3 3 0 1 1 5 2c-1 .7-2 1.2-2 3m0 3h.01" /></>,
  left: <path d="m15 5-7 7 7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  tilt: <><rect x="4" y="7" width="16" height="10" rx="2" transform="rotate(-14 12 12)" /><path d="M2 5c2-2 4-2 6-1m14 15c-2 2-4 2-6 1" /></>,
  wheel: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /><path d="M3.5 10.5h6M14.5 10.5h6M12 14.5V21" /></>,
  gate: <path d="M5 21V5h14v16M5 9h14M9 5v4m6-4v4" />,
  laps: <><path d="M20 12a8 8 0 1 1-3-6.2" /><path d="M20 4v5h-5" /></>,
  gauge: <><path d="M4.5 18a9 9 0 1 1 15 0" /><path d="m12 14 4-5" /><circle cx="12" cy="14" r="1.6" fill="currentColor" /></>,
  paint: <><path d="M4 15c0-5 4-9 8.5-9S20 9 20 12c0 2-1.5 3-3 3h-1.5a1.5 1.5 0 0 0-1 2.6c.6.6.3 2.4-1.5 2.4C7.5 20 4 18 4 15Z" /><circle cx="8.5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="9" r="1" fill="currentColor" /><circle cx="16" cy="10" r="1" fill="currentColor" /></>,
  sound: <><path d="M4 9h4l5-4v14l-5-4H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-9.5h.01" /></>,
  timer: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9.5 2.5h5" /></>,
};

export function AppIcon({ name }: { name: AppIconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>;
}

/** A row of large, mutually exclusive choices. */
export function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: ReactNode }[]; onChange: (value: T) => void;
}) {
  return <fieldset className="wwa-field">
    <legend>{label}</legend>
    <div className="wwa-segments">
      {options.map((option) => <button type="button" key={String(option.value)} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </fieldset>;
}

export function Toggle({ title, detail, value, onChange }: { title: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  return <label className="wwa-toggle">
    <span><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    <input type="checkbox" role="switch" checked={value} onChange={(event) => onChange(event.target.checked)} />
  </label>;
}

export function Slider({ title, value, min, max, step, display, onChange }: {
  title: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void;
}) {
  return <label className="wwa-slider">
    <span><strong>{title}</strong><b>{display}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
  </label>;
}
