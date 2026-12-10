import type { ReactNode } from 'react';

export type AppPage = 'home' | 'garage' | 'records' | 'settings';
export type AppIconName = 'play' | 'back' | 'car' | 'records' | 'settings' | 'check' | 'continue' | 'flag' | 'help' | 'left' | 'right' | 'tilt' | 'wheel';

export const appAsset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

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
