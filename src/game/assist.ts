import { TRACK_CLOSED, TRACK_LENGTH, TRACK_POINTS, TRACK_SEGMENTS } from './track';

// Use the sampled centreline. The summit has no continuation across the seam.
export function bendAhead(progress: number, yaw: number, metres: number) {
  const index = Math.round((progress + metres / TRACK_LENGTH) * TRACK_SEGMENTS);
  const ahead = TRACK_POINTS[TRACK_CLOSED ? index % TRACK_SEGMENTS : Math.min(TRACK_SEGMENTS, index)];
  const angle = ahead.yaw - yaw;
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Help a thumb follow a bend and soften late corrections. Always leave the
 * player in charge of the direction, centre position and full lock. */
export function assistSteering(wheel: number, speed: number, yaw: number, progress: number, offset: number, steering: number) {
  const lock = Math.abs(wheel);
  if (!lock || speed < 7 || lock >= 1) return wheel;
  // Match the bend's yaw rate, allowing for the steering lost at speed.
  // Fade out at centre and full lock. Even a late correction keeps its sign.
  const aim = bendAhead(progress, yaw, speed * 0.3) - offset / Math.max(9, speed * 0.45);
  const rate = steering * (1 - Math.min(0.65, speed / 100));
  const guide = aim / (0.22 * rate);
  const weight = Math.min(1, lock * 4, (1 - lock) * 4);
  return wheel + weight * Math.max(-0.15, Math.min(0.15, (guide - wheel) * 0.35));
}
