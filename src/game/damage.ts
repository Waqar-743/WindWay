/** Parts that can break off. Left is the driver's left. Pure rules, shared by the game and its tests. */
export const PART = { frontLeft: 1, frontRight: 2, rear: 4 } as const;
export const FRONT = PART.frontLeft | PART.frontRight;

/** Speed lost in the hit, in m/s. Rubbing along a wall or another car stays below all of these. */
export const CRUSH = { mark: 4.5, half: 7.5, front: 14, rear: 9 } as const;

/** What a hit of this strength takes off. `along` is positive when the nose hits, `side` when the left does. */
export function crushed(along: number, side: number) {
  const force = Math.hypot(along, side);
  if (along < 0 && -along >= Math.abs(side)) return force >= CRUSH.rear ? PART.rear : 0;
  if (along <= 0) return 0;
  if (along >= CRUSH.front) return FRONT;
  return force >= CRUSH.half ? (side >= 0 ? PART.frontLeft : PART.frontRight) : 0;
}

export interface Hit { car: { broken: number }; lost: number; force: number; along: number; side: number; felt?: boolean }
/** Takes the parts off and returns what the picture has to show, or null for a harmless touch. */
export function takeHit(car: { broken: number; shield: number }, along: number, side: number): Hit | null {
  const force = Math.hypot(along, side);
  if (car.shield > 0 || force < CRUSH.mark) return null;
  const lost = crushed(along, side) & ~car.broken;
  car.broken |= lost;
  return { car, lost, force, along, side };
}

/** A broken car still races, a little worse: the front wing turns it, the rear wing holds it. */
export function damaged(broken: number) {
  const halves = Number(Boolean(broken & PART.frontLeft)) + Number(Boolean(broken & PART.frontRight));
  const rear = broken & PART.rear ? 1 : 0;
  return { steering: 1 - halves * 0.06, grip: 1 - halves * 0.03 - rear * 0.14, pace: 1 - halves * 0.015 - rear * 0.02 };
}
