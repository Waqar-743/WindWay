/** Conservative resolution changes only; physics and interface pixels stay intact. */
export function mobileResolution(current: number, fps: number, healthyWindows: number, maximum = 1, minimum = 0.65) {
  if (!Number.isFinite(fps) || fps <= 0) return { dpr: current, healthyWindows: 0 };
  if (fps < 42) return { dpr: Math.max(minimum, Math.round(current * 0.9 * 100) / 100), healthyWindows: 0 };
  const healthy = fps > 57 ? healthyWindows + 1 : 0;
  return healthy >= 3 ? { dpr: Math.min(maximum, Math.round((current + 0.1) * 100) / 100), healthyWindows: 0 }
    : { dpr: current, healthyWindows: healthy };
}

/** Carry stalls into later frames. Rapier consumes this time in exact 1/60 steps.
 * Allow sustained slow frames to pay their own way without growing a backlog. */
export function phoneClock(start: number) {
  let last = start, debt = 0, previous = 1 / 60;
  return (now: number) => {
    const elapsed = (now - last) / 1000;
    if (elapsed < 0.014) return 0; // 60 Hz, or every second frame at 90/120 Hz.
    last = now;
    debt += elapsed;
    const delta = Math.min(debt, 0.5, Math.max(5 / 60, Math.min(previous, elapsed) + 1 / 60));
    previous = Math.min(elapsed, 0.5);
    debt -= delta;
    return delta;
  };
}

export function phoneDetail(initial: number) {
  let detail = initial, warmup = .75, seconds = 0, frames = 0, slow = 0, healthy = 0;
  return {
    sample(delta: number) {
      if (warmup > 0) { warmup -= delta; return detail; }
      seconds += delta; frames++;
      if (seconds < 1) return detail;
      const fps = frames / seconds;
      frames = seconds = 0;
      slow = fps < 42 ? slow + 1 : 0;
      healthy = fps >= 55 ? healthy + 1 : 0;
      if (detail < 3 && (slow >= 2 || fps < 28)) {
        detail++; slow = 0;
      }
      return detail;
    },
    // Try one better setting next drive only after a long, steady run.
    nextDrive: () => healthy >= 15 ? Math.max(0, detail - 1) : detail,
  };
}

export function readDetail(key: string, fallback: number) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    if (value && Number.isInteger(value.detail) && value.detail >= 0 && value.detail <= 3 &&
        value.until > Date.now()) return value.detail as number;
  } catch { /* Storage can be unavailable in private tabs. */ }
  return fallback;
}

export function rememberDetail(key: string, detail: number) {
  try { localStorage.setItem(key, JSON.stringify({ detail, until: Date.now() + 7 * 86400000 })); }
  catch { /* The current drive still adapts. */ }
}
