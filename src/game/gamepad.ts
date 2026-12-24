import { applyPad, requestFire, type HeldAction } from './input';
import { useGame } from './store';

/** Standard controller layout: the names in brackets are Xbox / PlayStation. */
const BUTTON = {
  accept: 0, // A / Cross: drift while racing, choose in menus
  back: 1, // B / Circle: use the item while racing, go back in menus
  boost: 2, // X / Square
  camera: 3, // Y / Triangle
  boostShoulder: 5, // RB / R1
  brake: 6, // LT / L2
  throttle: 7, // RT / R2
  recover: 8, // View / Share
  pause: 9, // Menu / Options
  up: 12, down: 13, left: 14, right: 15,
} as const;

const DEAD_ZONE = 0.14;
/** Small movements stay small, so the stick is calm on a straight and still reaches full lock. */
export function stickCurve(value: number) {
  const size = Math.min(1, (Math.abs(value) - DEAD_ZONE) / (1 - DEAD_ZONE));
  return size > 0 ? Math.sign(value) * size ** 1.5 : 0;
}

type Buttons = readonly { pressed: boolean; value: number }[];
/** What the driver is holding. Steering is positive to the left, like the rest of the game. */
export function readPad(pad: { buttons: Buttons; axes: readonly number[] }) {
  const on = (index: number) => Boolean(pad.buttons[index]?.pressed) || (pad.buttons[index]?.value ?? 0) > 0.2;
  const actions: HeldAction[] = [];
  if (on(BUTTON.throttle)) actions.push('throttle');
  if (on(BUTTON.brake)) actions.push('brake');
  if (on(BUTTON.accept)) actions.push('handbrake');
  if (on(BUTTON.boost) || on(BUTTON.boostShoulder)) actions.push('boost');
  if (on(BUTTON.left)) actions.push('left');
  if (on(BUTTON.right)) actions.push('right');
  const stick = stickCurve(pad.axes[0] ?? 0);
  return { actions, steering: stick ? -stick : undefined };
}

let connected = false;
const listeners = new Set<() => void>();
export const padConnected = () => connected;
export const subscribePad = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function setConnected(value: boolean) { if (connected !== value) { connected = value; listeners.forEach((listener) => listener()); } }

const pads = () => Array.from(navigator.getGamepads?.() ?? []).filter((pad): pad is Gamepad => Boolean(pad?.connected && pad.mapping === 'standard'));

/** A short shake in the hands when the car hits something. */
export function rumble(strength: number) {
  const { settings } = useGame.getState();
  if (!connected || !settings.effects || settings.reducedMotion) return;
  for (const pad of pads()) {
    void pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90 + 190 * strength, strongMagnitude: strength, weakMagnitude: strength * 0.6 })?.catch(() => {});
  }
}

const visible = (element: HTMLElement) => element.getClientRects().length > 0 && !(element as HTMLButtonElement).disabled;
const choices = () => [...document.querySelectorAll<HTMLElement>('.ww main button, .ww main select, .ww main input')].filter(visible);

/** Lists and sliders change on the spot; React only notices values written through the native setter. */
function adjust(element: HTMLElement, step: number) {
  if (element instanceof HTMLSelectElement) {
    const index = Math.max(0, Math.min(element.options.length - 1, element.selectedIndex + step));
    if (index === element.selectedIndex) return true;
    element.selectedIndex = index;
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (element instanceof HTMLInputElement && element.type === 'range') {
    const value = Math.max(Number(element.min), Math.min(Number(element.max), Number(element.value) + step * (Number(element.max) - Number(element.min)) / 10));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, String(value));
    element.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  return false;
}

/** Moves to the closest choice in that direction, as seen on screen. */
function move(x: number, y: number) {
  const list = choices(), from = document.activeElement as HTMLElement | null;
  if (!from || !list.includes(from)) { (list.find((e) => e.classList.contains('primary')) ?? list[0])?.focus(); return; }
  if (x && adjust(from, x)) return;
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | undefined, score = Infinity;
  for (const element of list) {
    if (element === from) continue;
    const b = element.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
    const along = dx * x + dy * y, across = Math.abs(dx * y) + Math.abs(dy * x);
    if (along < 4 || along + across * 2.2 >= score) continue;
    score = along + across * 2.2; best = element;
  }
  best?.focus(); best?.scrollIntoView({ block: 'nearest' });
}

function choose() {
  const skip = document.querySelector<HTMLButtonElement>('[data-skip-film]');
  if (skip) { skip.click(); return; }
  const list = choices(), current = document.activeElement as HTMLElement | null;
  if (current && list.includes(current)) { if (!adjust(current, 1)) current.click(); } else move(0, 1);
}

const goBack = () => document.querySelector<HTMLButtonElement>('.ww main header button[aria-label="Back"]')?.click();

/** Reads the controller once per picture, and only while one is connected. */
export function installGamepad(actions: { pause: () => void; recover: () => void; camera: () => void; driving: () => boolean }) {
  let frame = 0, before = new Set<number>(), direction = '', repeatAt = 0, wasDriving = false;
  const poll = () => {
    const list = pads();
    if (!list.length) { frame = 0; before.clear(); applyPad([]); setConnected(false); return; }
    frame = requestAnimationFrame(poll);
    // The controller being used wins when several are connected.
    const pad = list.find((p) => p.buttons.some((b) => b.pressed) || Math.abs(p.axes[0] ?? 0) > DEAD_ZONE) ?? list[0];
    const now = new Set<number>();
    pad.buttons.forEach((button, index) => { if (button.pressed) now.add(index); });
    const pressed = (index: number) => now.has(index) && !before.has(index);
    const driving = actions.driving();
    if (driving) {
      const { actions: held, steering } = readPad(pad);
      applyPad(held, steering);
      // A button that closed a menu must not also act on the track.
      if (wasDriving) {
        if (pressed(BUTTON.back)) requestFire();
        if (pressed(BUTTON.camera)) actions.camera();
        if (pressed(BUTTON.recover)) actions.recover();
      }
      if (pressed(BUTTON.pause)) actions.pause();
      direction = '';
    } else {
      applyPad([]);
      const x = now.has(BUTTON.right) || pad.axes[0] > 0.6 ? 1 : now.has(BUTTON.left) || pad.axes[0] < -0.6 ? -1 : 0;
      const y = now.has(BUTTON.down) || pad.axes[1] > 0.6 ? 1 : now.has(BUTTON.up) || pad.axes[1] < -0.6 ? -1 : 0;
      const wanted = y ? `0,${y}` : x ? `${x},0` : '';
      const time = performance.now();
      if (wanted && (wanted !== direction || time > repeatAt)) {
        repeatAt = time + (wanted === direction ? 130 : 380);
        if (y) move(0, y); else move(x, 0);
      }
      direction = wanted;
      if (pressed(BUTTON.accept)) choose();
      else if (pressed(BUTTON.back)) goBack();
      else if (pressed(BUTTON.pause)) actions.pause();
    }
    wasDriving = driving;
    before = now;
  };
  const connect = () => { if (pads().length) { setConnected(true); if (!frame) frame = requestAnimationFrame(poll); } };
  const disconnect = () => {
    if (pads().length) return;
    applyPad([]); setConnected(false);
    // A flat battery should not cost the race.
    if (actions.driving()) actions.pause();
  };
  window.addEventListener('gamepadconnected', connect);
  window.addEventListener('gamepaddisconnected', disconnect);
  connect();
  return () => {
    window.removeEventListener('gamepadconnected', connect);
    window.removeEventListener('gamepaddisconnected', disconnect);
    cancelAnimationFrame(frame); frame = 0; applyPad([]); setConnected(false);
  };
}
