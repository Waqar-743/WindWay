// RaceIntro advances the clock before the car and scenery frame callbacks.
export let gridTime = -1;
export function setGridTime(seconds: number) { gridTime = seconds; }

export function starter(t: number) {
  const age = t - 11.16;
  return age < 0 ? 0 : Math.exp(-age*3.3) * Math.sin(age*38);
}
