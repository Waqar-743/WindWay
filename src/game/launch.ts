/** Hold to charge, release in the green zone. Pure rules, shared by the game and its tests. */
export const LAUNCH = {
  greenFrom: 0.72, greenTo: 0.88,
  /** Seconds to fill the meter, and the charge at which it overheats by itself. */
  chargeTime: 1.05, overheat: 1.12,
  cost: 0.45, startEnergy: 0.5,
  perfect: 2.3, good: 0.9,
  gain: { drift: 0.24, slipstream: 0.16, cruise: 0.018, gate: 0.14, pickup: 0.18 },
} as const;

export type LaunchResult = 'perfect' | 'good' | 'miss';
export interface LaunchState { energy: number; charge: number; result: LaunchResult | ''; notice: number; spent: boolean }
export const createLaunch = (): LaunchState => ({ energy: LAUNCH.startEnergy, charge: 0, result: '', notice: 0, spent: false });

export function addEnergy(state: LaunchState, amount: number) { state.energy = Math.min(1, state.energy + amount); }
export function cancelCharge(state: LaunchState) { state.charge = 0; state.spent = true; }

/** Advance one step. Returns a result only on the step where the driver lets go or overheats. */
export function stepLaunch(state: LaunchState, hold: boolean, drifting: boolean, slipstream: boolean, dt: number): LaunchResult | null {
  state.notice = Math.max(0, state.notice - dt);
  if (!state.notice) state.result = '';
  addEnergy(state, dt * (LAUNCH.gain.cruise + (drifting ? LAUNCH.gain.drift : 0) + (slipstream ? LAUNCH.gain.slipstream : 0)));
  // After overheating or a pause the key must be let go before charging again.
  if (!hold) state.spent = false;
  let result: LaunchResult | null = null;
  if (hold && !state.spent && (state.charge > 0 || state.energy >= LAUNCH.cost)) {
    state.charge += dt / LAUNCH.chargeTime;
    if (state.charge >= LAUNCH.overheat) { result = 'miss'; state.spent = true; }
  } else if (!hold && state.charge > 0) {
    // A brush of the key costs nothing.
    if (state.charge < 0.16) { state.charge = 0; return null; }
    result = state.charge >= LAUNCH.greenFrom && state.charge <= LAUNCH.greenTo ? 'perfect' : state.charge <= 1 ? 'good' : 'miss';
  }
  if (!result) return null;
  state.energy = Math.max(0, state.energy - LAUNCH.cost); state.charge = 0; state.result = result; state.notice = 1.3;
  return result;
}
