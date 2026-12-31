import { neutralInput, type DrivingInput } from './driving';
export const drivingInput = neutralInput();
export type HeldAction = Exclude<keyof DrivingInput, 'steering'>;
const map: Record<string, HeldAction> = { KeyW: 'throttle', ArrowUp: 'throttle', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake', ShiftLeft: 'boost', ShiftRight: 'boost' };
let fire = false;
export function requestFire() { fire = true; }
export function consumeFire() { const requested = fire; fire = false; return requested; }
const held = new Set<string>();
let pad: readonly HeldAction[] = [], padSteering: number | undefined, tilt: number | undefined;
let touched: readonly HeldAction[] = [], turn = 0, target = 0, ramp = 180, frame = 0, last = 0;

/** Releasing one device must not release another device's hold. */
function sync() {
  Object.assign(drivingInput, neutralInput()); delete drivingInput.boost; delete drivingInput.steering;
  held.forEach((code) => { if (map[code]) drivingInput[map[code]] = true; });
  pad.forEach((action) => { drivingInput[action] = true; });
  if (padSteering !== undefined) drivingInput.steering = padSteering;
  else if (!drivingInput.left && !drivingInput.right) {
    if (turn || target) drivingInput.steering = turn;
    else if (tilt !== undefined) drivingInput.steering = tilt;
    drivingInput.left = touched.includes('left');
    drivingInput.right = touched.includes('right');
  }
  touched.forEach((action) => { if (action !== 'left' && action !== 'right') drivingInput[action] = true; });
}

/** The HUD owns finger lifetimes so a held Go survives recovery. */
export function clearInput() {
  fire = false; held.clear(); pad = []; padSteering = tilt = undefined; sync();
}
export function setTilt(value?: number) { tilt = value; sync(); }

// Only run while changing lock. Cross centre quickly when countersteering.
function approach(now: number) {
  let dt = Math.max(0, Math.min(now - last, 50));
  last = Math.max(last, now);
  if (turn * target < 0) {
    const toCentre = Math.abs(turn) * 75;
    if (dt < toCentre) { turn -= Math.sign(turn) * dt / 75; return; }
    turn = 0;
    dt -= toCentre;
  }
  const step = dt / (target === 0 ? 95 : ramp);
  turn = Math.abs(target - turn) <= step ? target : turn + Math.sign(target - turn) * step;
}
function advance(now: number) {
  approach(now);
  sync();
  frame = turn === target ? 0 : requestAnimationFrame(advance);
}
export function setTouches(actions: readonly HeldAction[], wheel: number | undefined, sensitivity: number, cancel = false) {
  touched = actions;
  const next = wheel ?? (Number(actions.includes('left')) - Number(actions.includes('right')));
  // Account for taps that start and finish between frames on slower phones.
  if (frame && next !== target) approach(performance.now());
  target = next;
  ramp = wheel === undefined ? 180 - 120 * (sensitivity - 1) : 70;
  if (cancel && !target) turn = 0;
  if (turn === target) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  } else if (!frame) {
    last = performance.now();
    frame = requestAnimationFrame(advance);
  }
  sync();
}
/** Called every frame while a controller is connected. An idle one leaves the other controls alone. */
export function applyPad(actions: readonly HeldAction[], steering?: number) {
  const idle = !actions.length && steering === undefined, wasIdle = !pad.length && padSteering === undefined;
  pad = actions; padSteering = steering;
  if (!idle || !wasIdle) sync();
}
export function installDrivingInput(onPause: () => void, onReset: () => void, onCamera: () => void, enabled: () => boolean = () => true) {
  const down = (event: KeyboardEvent) => {
    if ((event.target as HTMLElement)?.matches('input,select,textarea,[contenteditable="true"]')) return;
    if (!enabled()) { clearInput(); if (event.code === 'Escape' || event.code === 'KeyP') onPause(); return; }
    if (map[event.code]) { event.preventDefault(); held.add(event.code); sync(); }
    if (!event.repeat) {
      if (event.code === 'Escape' || event.code === 'KeyP') onPause();
      if (event.code === 'KeyF') requestFire();
      if (event.code === 'KeyR') onReset();
      if (event.code === 'KeyC') onCamera();
    }
  };
  const up = (event: KeyboardEvent) => { held.delete(event.code); if (enabled()) sync(); else clearInput(); };
  const release = clearInput;
  window.addEventListener('keydown', down); window.addEventListener('keyup', up);
  window.addEventListener('blur', release); document.addEventListener('visibilitychange', release);
  return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', release); release(); };
}
