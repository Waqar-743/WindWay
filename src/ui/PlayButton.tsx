import type { ReactNode } from 'react';

/** The one button that starts a race: a round play sign on a glossy red bar. */
export default function PlayButton({ children, note, click }: { children: ReactNode; note?: string; click: () => void }) {
  return (
    <button type="button" className="primary play" onClick={click}>
      <span className="disc">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M8 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 8 4.6Z"
            fill="currentColor"
          />
        </svg>
      </span>
      <span>
        {children}
        {note && <small>{note}</small>}
      </span>
    </button>
  );
}
