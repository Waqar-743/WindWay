/**
 * Arcade drift: hold Drift and steer to swing the tail out, then steer to shape the slide.
 * Into the bend tightens it, the other way opens it, and letting go hooks up and shoots the car out.
 */
export const DRIFT = {
  minSpeed: 9, endSpeed: 6,
  /** How far the tail hangs out, in radians: opened up, neutral and full lock. */
  open: 0.2, neutral: 0.4, tight: 0.62,
  /** Share of the car's normal turning, for the same three. */
  turn: { open: 0.16, neutral: 0.66, tight: 1.18 },
  /** Seconds of sliding before letting go gives a push, and the push in m/s. */
  payoff: 0.7, push: 3, pushPerSecond: 1.6, maxPush: 6,
} as const;

export const createDrift = () => ({ direction: 0, time: 0, steer: 0, hold: 0, touch: false });
export type DriftState = ReturnType<typeof createDrift>;
export const endDrift = (state: DriftState) => { state.direction = state.time = state.steer = state.hold = 0; state.touch = false; };

const between = (steer: number, open: number, neutral: number, tight: number) =>
  steer < 0 ? neutral + (neutral - open) * steer : neutral + (tight - neutral) * steer;

interface Drive { throttle: boolean; brake: boolean; handbrake: boolean }
interface Car { topSpeed: number; acceleration: number; braking: number; steering: number }

/** Decides whether the car is sliding this step. Returns the push, in m/s, on the step the driver lets go. */
export function updateDrift(state: DriftState, input: Drive, steer: number, speed: number, grounded: boolean, dt: number, touch = false) {
  if (!state.direction) {
    const ready = input.handbrake && grounded && speed > DRIFT.minSpeed && Math.abs(steer) > (touch ? 0.36 : 0.25);
    state.hold = ready ? state.hold + dt : 0;
    if (ready && (!touch || state.hold >= 0.08)) {
      state.touch = touch; state.direction = Math.sign(steer); state.steer = Math.abs(steer); state.time = 0;
    }
    return 0;
  }
  if (input.handbrake && speed > DRIFT.endSpeed) {
    if (grounded) state.time += dt;
    // Keys are all or nothing, so the slide follows them gently.
    state.steer += (Math.max(-1, Math.min(1, steer * state.direction)) - state.steer) * (1 - Math.exp(-dt * 7));
    return 0;
  }
  const push = grounded && speed > DRIFT.endSpeed && state.time >= DRIFT.payoff
    ? Math.min(DRIFT.maxPush, DRIFT.push + (state.time - DRIFT.payoff) * DRIFT.pushPerSecond) : 0;
  endDrift(state);
  return push;
}

/** Forward and sideways speed, as seen from the car, for one step of an active slide. */
export function slide(state: DriftState, forward: number, lateral: number, input: Drive, car: Car, onRoad: boolean, dt: number) {
  const angle = Math.atan2(lateral, Math.max(0.1, forward)), tail = -angle * state.direction;
  let speed = Math.hypot(forward, lateral);
  if (input.brake) speed -= car.braking * 0.7 * dt;
  else if (input.throttle) speed += car.acceleration * dt * Math.max(0.05, 1 - speed / car.topSpeed);
  // Sliding rubber costs a little speed, and more on the grass.
  speed = Math.max(0, Math.min(car.topSpeed, speed)) * Math.exp(-dt * (0.1 + 0.3 * Math.max(0, tail) + (input.throttle ? 0 : 0.2) + (onRoad ? 0 : 0.55)));
  const reach = Math.min(1, speed / 9) * (1 - Math.min(0.65, speed / 100));
  const path = state.direction * car.steering * reach * between(state.steer, DRIFT.turn.open, DRIFT.turn.neutral, DRIFT.turn.tight);
  const wanted = between(state.steer, DRIFT.open, DRIFT.neutral, DRIFT.tight) * (state.touch ? 0.72 : 1);
  const turned = angle + path * dt;
  return {
    forward: speed * Math.cos(turned), lateral: speed * Math.sin(turned),
    yawRate: path + state.direction * (wanted - tail) * 5,
    // The front wheels point where the car is going, not where its nose is.
    wheels: Math.max(-1, Math.min(1, angle * 1.7 + state.direction * state.steer * 0.25)),
  };
}
