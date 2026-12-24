import type { Race } from './race';
import { takeHit } from './damage';
import { HAS_JUMP, TRACK_CLOSED, TRACK_LENGTH } from './track';
import { BOOST_JUMP, jumpDistance } from './trackFeatures';

export function contactState() {
  return { speed: 0, sideSpeed: 0, angle: 0, height: 0, impact: 0, kick: 0, broken: 0 };
}

export function rampHeight(distance: number) {
  const d = jumpDistance(distance / TRACK_LENGTH);
  return HAS_JUMP && d >= 0 && d < 32 ? BOOST_JUMP.height * Math.min(d / BOOST_JUMP.length, (32 - d) / 20) : 0;
}

type Car = Race['field'][number];

// Use road-local metres for both the Rapier car and the route-following cars.
// Project each 5.8 x 2 m chassis onto the road axes, including sideways slides.
function extent(angle: number, longitudinal: boolean) {
  const length = Math.abs(Math.cos(angle)), width = Math.abs(Math.sin(angle));
  return longitudinal ? 2.9 * length + width : length + 2.9 * width;
}

/** Turns a push along the road into one along the car, which may be sideways or backwards. */
function crush(race: Race, car: Car, along: number, across: number) {
  const s = Math.sin(car.angle), c = Math.cos(car.angle);
  const hit = takeHit(car, along * c + across * s, across * c - along * s);
  if (hit) race.hits.push(hit);
}

function deflect(car: Car, side: number, force: number) {
  if (car.shield > 0) return;
  car.sideSpeed = side * force;
  car.kick = side * Math.min(0.32, force * 0.044);
  car.impact = 0.42;
}

export function resolveContacts(race: Race, dt: number) {
  const { field, player } = race;
  for (const car of field) {
    car.impact = Math.max(0, car.impact - dt);
    car.kick *= Math.exp(-dt * 5);
  }
  // Repeat the separation pass for pile-ups. Apply restitution only on impact.
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < field.length; i++) {
      const a = field[i];
      if (a.finish) continue;
      for (let j = i + 1; j < field.length; j++) {
        const b = field[j];
        if (b.finish || Math.abs(a.height - b.height) > 1.1) continue;
        let dz = b.distance - a.distance;
        if (TRACK_CLOSED) dz -= Math.round(dz / TRACK_LENGTH) * TRACK_LENGTH;
        if (Math.abs(dz) > 6.2) continue;
        const dx = b.offset - a.offset;
        const depth = extent(a.angle, true) + extent(b.angle, true) - Math.abs(dz);
        const width = extent(a.angle, false) + extent(b.angle, false) - Math.abs(dx);
        if (depth <= 0 || width <= 0) continue;
        const side = dx >= 0 ? 1 : -1, direction = dz >= 0 ? 1 : -1;
        const share = a.shield ? (b.shield ? 0.5 : 0) : b.shield ? 1 : 0.5;
        const closing = Math.max(0, (a.speed - b.speed) * direction);
        if (depth < width) {
          const move = (depth + 0.015) * direction;
          a.distance -= move * share; b.distance += move * (1 - share);
          const impulse = closing * 1.18 * direction;
          a.speed -= impulse * share; b.speed += impulse * (1 - share);
        } else {
          const move = (width + 0.015) * side;
          a.offset -= move * share; b.offset += move * (1 - share);
        }
        if (a.impact || b.impact || (a.shield && b.shield)) continue;
        const force = Math.min(9, 4 + closing * 0.17 + Math.abs(a.sideSpeed - b.sideSpeed) * 0.24);
        if (depth < width) { crush(race, a, closing * direction, 0); crush(race, b, -closing * direction, 0); }
        deflect(a, -side, force); deflect(b, side, force);
        if (a === player || (!player.finish && Math.abs(a.distance - player.distance) < 40)) {
          race.cues.push(a.shield || b.shield ? 'Block' : 'crash');
        }
      }
    }
  }
}
