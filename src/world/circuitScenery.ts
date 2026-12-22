import * as T from 'three';
import {
  CHECKPOINTS,
  CHECKPOINT_PROGRESS,
  ROAD_WIDTH,
  RUN_OFF,
  START,
  TRACK_LENGTH,
  TRACK_SEGMENTS,
  nearestTrackPoint,
  roadHalfWidthAt,
  seededRandom,
  trackFrame,
} from '../game/track';
import { GRID_SIZE, gridSlot } from '../game/grid';
import { TRACK_BARRIERS } from '../game/trackBarriers';
import { Kit, white } from './kit';
import { Signs, fence, tyre, teams } from './circuitSigns';
import { buildings } from './circuitBuildings';
import { corner, ground, turns } from './circuitSurface';

export const CIRCUIT_VIEW = 286;
const steel = '#354656',
  ivory = '#f7f6ea',
  red = '#d53234',
  half = Math.PI / 2;

function grid(k: Kit, s: Signs) {
  for (let i = 0; i < GRID_SIZE; i++) {
    const { distance, offset } = gridSlot(i);
    const { point, yaw } = trackFrame(distance / TRACK_LENGTH);
    k.at(point, yaw);
    k.box(offset, 0.016, 2.73, 3.32, 0.016, 0.17, white);
    for (const side of [-1, 1]) {
      k.box(offset + side * 1.58, 0.016, 1.7, 0.14, 0.016, 2, white);
      k.box(offset + side * 1.58, 0.016, -2.1, 0.14, 0.016, 1.1, white);
    }
    k.box(offset, 0.016, 1.92, 1.36, 0.016, 0.14, '#ffc73d');
  }
  k.at(START.point, START.yaw);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 28; i++)
      k.box(((i - 13.5) * ROAD_WIDTH) / 28, 0.018, j * 0.42, ROAD_WIDTH / 28, 0.014, 0.42, (i + j) % 2 ? '#182437' : white);
  for (const side of [-1, 1]) {
    k.box(side * 13.54, 3.92, 0, 1.21, 8.1, 1.5, steel);
    k.box(side * 13.54, 4.2, -0.8, 0.84, 7.37, 0.16, red);
    k.box(side * 10.29, 7.05, -0.61, 5.79, 1.55, 0.12, white, 26);
  }
  k.box(0, 7.04, 0.08, 28, 2.26, 1.28, steel);
  k.box(0, 8.26, 0.08, 28.4, 0.19, 1.46, red);
  k.box(0, 5.93, 0.08, 28, 0.1, 1.4, ivory);
  s.face(6, 0, 7.05, -0.6, 14.6, 2.16);
  k.box(0, 5.46, 0.03, 4.24, 0.83, 0.42, '#151e26');
  for (const side of [-1, 1]) k.box(side * 1.78, 5.85, 0, 0.17, 0.52, 0.24, steel);
}

function walls(k: Kit, s: Signs) {
  for (const {
    position,
    yaw,
    halfExtents: [w, h, d],
    side,
    progress,
    kind,
  } of TRACK_BARRIERS) {
    k.at(new T.Vector3(...position), yaw);
    if (kind !== 'wall') {
      k.box(0, 0, 0, w * 2, h * 2, d * 2, white, side === 1 ? 20 : 21, Math.PI);
      continue;
    }
    const i = Math.floor(progress * TRACK_SEGMENTS),
      u = progress * 90;
    const turn = corner(progress),
      impact = turn.side !== side && Math.abs(turn.delta) < 2.4;
    const straight = u < 8 || u > 83;
    const color = impact ? (i % 6 < 3 ? red : ivory) : '#c1c5c4';
    k.box(0, 0, 0, w * 2, h * 2, d * 2, color);
    if (straight || (!impact && i % 24 < 13)) {
      s.face(Math.floor((i + 12) / 24) % 6, -side * w, 0.01, 0, 2 * d - 0.19, 1, -side * half);
    }
    if (impact) {
      k.box(side * 0.81, 0.36, 0, 1, 2, d * 2, '#222b34');
      s.face(tyre, side * 0.25, 1, 0, 2 * d - 0.2, 0.69, -side * half);
      if (i % 4 === 0) {
        k.box(side * 1.36, 2.1, 0, 2.6, 1.26, 0.14, white, side === 1 ? 20 : 21, Math.PI + side * 0.58);
        k.box(side * 1.31, 1.55, 0, 0.14, 0.59, 0.14, steel);
      }
    }
    if (straight || impact) {
      const x = side * (impact ? 1.44 : 0.16);
      k.box(x, 2.04, d - 0.1, 0.095, 3.1, 0.09, steel);
      k.box(x, 3.51, 0, 0.08, 0.09, d * 2, steel);
      s.face(fence, x, 2.04, 0, d * 2 - 0.15, 2.9, half);
    }
  }
}

function raceFurniture(k: Kit, s: Signs) {
  function board(t: number, side: number, tile: number) {
    const { point, yaw } = trackFrame(t);
    k.at(point, yaw);
    const x = side * 14.34;
    k.box(x, 1.39, 0, 0.15, 3.05, 0.18, steel);
    k.box(x, 2.68, 0, 2.88, 1.74, 0.2, steel);
    s.face(tile, x, 2.68, -0.13, 2.77, 1.62);
  }
  turns.forEach(({ apex, side, heavy }, i) => {
    const t = apex / 90;
    board(t - 18 / TRACK_LENGTH, side, 11 + i);
    if (heavy) for (const d of [150, 100, 50]) board(t - d / TRACK_LENGTH, -side, 11 - d / 50);
  });
  board(0.929, 1, 7);
  board(0.567, -1, 7);
  // The checkpoint's changing status strip runs along the bottom of each timing truss.
  CHECKPOINTS.forEach(({ point, yaw }, i) => {
    if (!i) return;
    const w = roadHalfWidthAt(CHECKPOINT_PROGRESS[i]) + RUN_OFF + 0.32;
    k.at(point, yaw);
    k.box(0, 7.72, 0, 2 * w + 0.35, 0.14, 0.28, steel);
    for (let j = 0; j < 24; j++) {
      k.box(((j - 11.5) * w) / 12, 7.32, 0, 0.095, 0.11, Math.hypot(w / 12, 0.8), steel, 0, half, j % 2 ? 0.65 : -0.65);
    }
    for (const side of [-1, 1]) {
      k.box(side * w, 4, 0, 0.32, 7.51, 0.4, steel);
      k.box(side * w, 5.52, 0, 0.39, 1.28, 0.62, ivory);
      k.box(side * w * 0.78, 7.29, -0.13, 4.46, 0.94, 0.3, steel);
      s.face(i % 6, side * w * 0.78, 7.29, -0.31, 4.34, 0.87);
    }
  });
  for (const [u, tile] of [
    [9, 1],
    [37, 2],
    [54, 0],
    [73, 3],
  ]) {
    const { point, yaw } = trackFrame(u / 90);
    k.at(point, yaw);
    k.box(0, 7.76, 0, 30, 3.14, 4, steel);
    k.box(0, 9.45, 0, 30, 0.25, 4.3, ivory);
    k.box(0, 6.17, 0, 30, 0.22, 4.1, teams[tile]);
    for (const side of [-1, 1]) {
      k.box(14 * side, 3.09, 0, 1.56, 6.72, 3.79, ivory);
      k.box(14 * side, 3, -1.92, 0.8, 6.13, 0.18, teams[tile]);
      s.face(tile, 7.45 * side, 7.77, -2.04, 14.84, 2.94);
      s.face(tile, 7.45 * side, 7.77, 2.04, 14.84, 2.94, 0);
    }
  }
  for (let i = 0; i < 18; i++) {
    const { point, yaw } = trackFrame(0.091 + i * 0.045);
    const side = i % 2 ? 1 : -1;
    k.at(point, yaw);
    const x = side * 16;
    k.box(x, 0.85, 0, 3.16, 2.45, 3.64, ivory);
    k.box(x, 2.43, 0, 3.04, 1.25, 3.47, glass);
    k.box(x, 3.26, 0, 3.81, 0.4, 4.2, '#ff6921');
    k.card(x - side * 1.69, 1.23, 0, 2.48, 1.9, 19, half, '#ff8637');
    k.box(x, 5, 1.34, 0.11, 5.2, 0.11, steel);
    s.face(20 + (i % 4), x + 1.1, 6.8, 1.13, 2.21, 1.21, 0.19);
  }
}
const glass = '#425a6b';
function trees(k: Kit, dense: boolean) {
  const r = seededRandom(135);
  const c = k.shade;
  c.fillStyle = '#668e48';
  c.fillRect(0, 0, 1024, 1024);
  c.save();
  c.transform(1, 0, -0.32, 1, 0, 0);
  c.fillStyle = '#759f4c';
  for (let i = 0; i < 1400; i += 16) c.fillRect(i, 0, 8, 1024);
  c.restore();
  // Bake soft directional shade into the grass even when dynamic shadows are disabled.
  function shade(x: number, z: number, h: number) {
    const a = x + 512 - 0.24 * h,
      b = 777 - z + 0.16 * h;
    const shadow = c.createRadialGradient(a, b, 0, a, b, h * 0.61);
    shadow.addColorStop(0, '#142737c0');
    shadow.addColorStop(0.64, '#1427376b');
    shadow.addColorStop(1, '#14273700');
    c.fillStyle = shadow;
    c.fillRect(a - h, b - h, h * 2, h * 2);
  }
  for (let i = 0; i < (dense ? 1350 : 830); i++) {
    const f = trackFrame(r()),
      p = f.point.clone().addScaledVector(f.right, (r() < 0.5 ? -1 : 1) * (27 + 85 * r()));
    const n = nearestTrackPoint(p.x, p.z);
    if (n.distance < 23 || n.distance > 107 || (p.x > -157 && p.x < 142 && p.z < 153 && p.z > 33)) continue;
    if (((p.x > 310 || p.x < -310) && n.distance < 50) || (p.z > 440 && p.x > 175 && n.distance < 50)) continue;
    p.y = n.point.y - 1;
    const h = 7 + 13 * r(),
      a = r() * Math.PI;
    shade(p.x, p.z, h);
    k.at(p, a);
    k.box(0, h * 0.21, 0, 0.37, h * 0.58, 0.37, '#604c33');
    const pine = i % 5 === 1;
    for (const b of [0, half])
      k.card(0, h * 0.56, 0, h * (pine ? 0.69 : 1.09), h * 0.87, pine ? 16 : 17, b, i % 3 ? '#c6d7c3' : '#94b6ac');
    if (i % 3 === 0) k.card(1.4, 2.23, 1, 8, 5.6, 17, 0.7, '#96ae74');
  }
}
export function grandPrix(k: Kit, dense: boolean) {
  const s = new Signs(k);
  ground(k);
  grid(k, s);
  walls(k, s);
  raceFurniture(k, s);
  buildings(k, s, dense);
  trees(k, dense);
  s.finish();
}
