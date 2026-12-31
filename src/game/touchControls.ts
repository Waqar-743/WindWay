import { setTilt, setTouches, type HeldAction } from './input';
import { useGame } from './store';

type Key = { button: HTMLButtonElement; action: HeldAction; x: number; y: number; radius: number };
type Finger = { keys: Key[]; steering: boolean; key?: Key; go?: boolean };

/** Measure on contact, never during a slide. Allow a wider margin once held. */
function keysIn(group: Element) {
  return Array.from(group.querySelectorAll<HTMLButtonElement>('[data-action]'), (button) => {
    const { left, top, width } = button.getBoundingClientRect(), radius = width / 2;
    return { button, action: button.dataset.action as HeldAction, x: left + radius, y: top + radius, radius };
  });
}
function nearest(finger: Finger, event: PointerEvent) {
  let hit: Key | undefined, best = 16;
  for (const key of finger.keys) {
    const distance = Math.hypot(event.clientX - key.x, event.clientY - key.y) - key.radius;
    // A few pixels of hysteresis keep a shaky thumb from chattering between buttons.
    const score = distance - (key === finger.key ? 8 : 0);
    if (score < best) { hit = key; best = score; }
  }
  return hit;
}

function grabWheel(node: HTMLElement, id: number, sensitivity: number) {
  const box = node.getBoundingClientRect(), rim = node.querySelector('svg')!;
  const lock = 1.45 - (sensitivity - 1) * .9;
  let angle = 0, last: number | undefined;
  return {
    id, value: 0,
    move(event: PointerEvent) {
      const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
      // Re-grip after crossing the hub instead of jumping half a revolution.
      if (Math.hypot(x, y) < box.width * .16) { last = undefined; return; }
      const next = Math.atan2(y, x), delta = next - (last ?? next);
      last = next;
      angle = Math.max(-lock, Math.min(lock, angle + Math.atan2(Math.sin(delta), Math.cos(delta))));
      const size = Math.max(0, (Math.abs(angle) - .055) / (lock - .055));
      this.value = -Math.sign(angle) * size ** 1.25;
      rim.style.transform = `rotate(${angle}rad)`;
      node.setAttribute('aria-valuenow', this.value.toFixed(2));
    },
    release() {
      rim.style.transform = '';
      node.setAttribute('aria-valuenow', '0');
    },
  };
}

/** Capturing the cluster lets each pointer change keys independently. */
export function installTouchControls(root: HTMLElement, sensitivity: number, tick: () => void) {
  const fingers = new Map<number, Finger>();
  let wheel: ReturnType<typeof grabWheel> | undefined;
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-action]');
  function update(cancel = false) {
    const actions: HeldAction[] = [];
    fingers.forEach((finger) => {
      const action = finger.key?.action;
      // Sliding from Go to Drift or Boost keeps the gas on: one thumb does both.
      finger.go = action === 'throttle' || !!finger.go && (action === 'handbrake' || action === 'boost');
      if (action) actions.push(action);
      if (finger.go && action !== 'throttle') actions.push('throttle');
    });
    setTouches(actions, wheel?.value, sensitivity, cancel);
    for (const button of buttons) {
      const pressed = actions.includes(button.dataset.action as HeldAction);
      if (button.getAttribute('aria-pressed') !== String(pressed)) button.setAttribute('aria-pressed', String(pressed));
    }
  }
  function move(event: PointerEvent) {
    if (wheel?.id === event.pointerId) { wheel.move(event); update(); return; }
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const key = nearest(finger, event);
    if (key === finger.key) return;
    finger.key = key;
    if (key && key.button.getAttribute('aria-pressed') !== 'true' && (key.action === 'handbrake' || key.action === 'boost')) tick();
    update();
  }
  function down(event: PointerEvent) {
    const group = (event.target as Element).closest<HTMLElement>('.steer, .pedals, .mobile-wheel');
    if (!group || event.button !== 0) return;
    event.preventDefault();
    if (group.matches('.mobile-wheel')) {
      if (wheel) return;
      wheel = grabWheel(group, event.pointerId, sensitivity);
    } else fingers.set(event.pointerId, { keys: keysIn(group), steering: group.matches('.steer') });
    group.setPointerCapture(event.pointerId);
    move(event);
  }
  function end(event: PointerEvent) {
    const steering = wheel?.id === event.pointerId || fingers.get(event.pointerId)?.steering;
    if (wheel?.id === event.pointerId) { wheel.release(); wheel = undefined; }
    else if (!fingers.delete(event.pointerId)) return;
    update(steering && event.type !== 'pointerup');
  }
  function reset(keepGo = false) {
    for (const [id, finger] of fingers) if (!keepGo || finger.key?.action !== 'throttle') fingers.delete(id);
    wheel?.release(); wheel = undefined;
    setTilt();
    update(true);
  }
  const interrupt = () => reset();
  const unsubscribe = useGame.subscribe((state, before) => {
    if (state.status === before.status) return;
    if (state.status === 'recovering') reset(true);
    else if (state.status !== 'running' && state.status !== 'countdown') reset();
  });
  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) root.addEventListener(name, end);
  for (const name of ['blur', 'pagehide', 'orientationchange']) window.addEventListener(name, interrupt);
  screen.orientation?.addEventListener('change', interrupt);
  document.addEventListener('visibilitychange', interrupt);
  return () => {
    unsubscribe();
    root.removeEventListener('pointerdown', down);
    root.removeEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) root.removeEventListener(name, end);
    for (const name of ['blur', 'pagehide', 'orientationchange']) window.removeEventListener(name, interrupt);
    screen.orientation?.removeEventListener('change', interrupt);
    document.removeEventListener('visibilitychange', interrupt);
    reset();
  };
}
