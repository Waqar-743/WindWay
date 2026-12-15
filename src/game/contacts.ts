import { TRACK_CLOSED, TRACK_LENGTH } from './track';
import { BOOST_JUMP, jumpDistance } from './trackFeatures';

export function contactState() {
  return { speed: 0, sideSpeed: 0, angle: 0, height: 0, impact: 0, kick: 0 };
}

export function rampHeight(distance: number) {
  const d = jumpDistance(distance / TRACK_LENGTH);
  return TRACK_CLOSED && d >= 0 && d < 32 ? BOOST_JUMP.height * Math.min(d / BOOST_JUMP.length, (32 - d) / 20) : 0;
}
