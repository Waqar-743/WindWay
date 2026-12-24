import { neutralInput, type DrivingInput } from './driving';
export const drivingInput = neutralInput();
export type HeldAction = Exclude<keyof DrivingInput, 'steering'>;
const map: Record<string, HeldAction> = { KeyW: 'throttle', ArrowUp: 'throttle', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake', ShiftLeft: 'boost', ShiftRight: 'boost' };
let fire = false;
export function requestFire() { fire = true; }
export function consumeFire() { const requested = fire; fire = false; return requested; }
const held = new Set<string>();
/** On-screen controls a finger is still on: a recovery resets the car, not the player's fingers. */
const touched = new Set<HeldAction>();
export function holdTouch(action: HeldAction, on: boolean) { if (on) touched.add(action); else touched.delete(action); drivingInput[action] = on; }
export function clearInput() { fire = false; held.clear(); Object.assign(drivingInput, neutralInput()); delete drivingInput.boost; delete drivingInput.steering; touched.forEach((action) => { drivingInput[action] = true; }); }
/** Everything that is held right now: keys, fingers and the controller. */
let pad: readonly HeldAction[] = [], padSteering: number | undefined;
function sync() {
  Object.assign(drivingInput, neutralInput()); delete drivingInput.boost; delete drivingInput.steering;
  held.forEach((code) => { if (map[code]) drivingInput[map[code]] = true; });
  touched.forEach((action) => { drivingInput[action] = true; });
  pad.forEach((action) => { drivingInput[action] = true; });
  if (padSteering !== undefined) drivingInput.steering = padSteering;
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
    if (!enabled()) { release(); if (event.code === 'Escape' || event.code === 'KeyP') onPause(); return; }
    if (map[event.code]) { event.preventDefault(); held.add(event.code); sync(); }
    if (!event.repeat) {
      if (event.code === 'Escape' || event.code === 'KeyP') onPause();
      if (event.code === 'KeyF') requestFire();
      if (event.code === 'KeyR') onReset();
      if (event.code === 'KeyC') onCamera();
    }
  };
  const up = (event: KeyboardEvent) => { held.delete(event.code); if (enabled()) sync(); else clearInput(); };
  const release = () => { touched.clear(); clearInput(); };
  window.addEventListener('keydown', down); window.addEventListener('keyup', up);
  window.addEventListener('blur', release); document.addEventListener('visibilitychange', release);
  return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', release); release(); };
}
