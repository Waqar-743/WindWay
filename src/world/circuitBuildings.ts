import * as T from 'three';
import { nearestTrackPoint, seededRandom } from '../game/track';
import { Kit, white } from './kit';
import { Signs, teams, video } from './circuitSigns';

const steel = '#384b5e',
  trim = '#e9e7da',
  glass = '#355672',
  red = '#da302c',
  half = Math.PI / 2;
const crowd = ['#d1e6fd', '#a6b7df', '#82a6ca', '#99c2ee', '#ffe2d9'];

function flag(k: Kit, s: Signs, x: number, y: number, z: number, i: number) {
  k.box(x, y + 2.1, z, 0.09, 4.2, 0.09, trim);
  s.face(20 + (i % 4), x + 1.13, y + 3.45, z - 0.48, 2.5, 1.3, 0.4);
}

// The stand faces its local +Z. Twin cantilevers support each tilted roof panel.
function stand(k: Kit, s: Signs, x: number, z: number, yaw: number, bays: number, main: boolean, dense: boolean) {
  const r = seededRandom(777 + x),
    w = 14 * bays,
    rows = main ? 12 : 8,
    rise = 0.65,
    top = 2 + rise * rows;
  const p = new T.Vector3(x, nearestTrackPoint(x, z).point.y - 0.25, z);
  k.at(p, yaw);
  k.box(0, 0.52, -rows * 0.55, w, 3, rows * 1.1, steel);
  for (let i = 0; i < rows; i++) {
    const y = 2 + i * rise;
    k.box(0, y - 0.35, -i * 1.1 - 0.55, w, 0.7, 1.15, i % 4 === 0 ? trim : '#728799');
    for (let j = 0; j < bays; j++) {
      const mid = (j - bays * 0.5 + 0.5) * 14;
      if (!dense && i % 3 === 1) continue;
      for (let a = -4.8; a < 6; a += 3.12)
        k.card(mid + a, y + 0.82, -i * 1.1 - 0.48, 3.12, 1.85 + r() * 0.32, 19, 0, crowd[Math.floor(r() * crowd.length)]);
    }
  }
  k.box(0, 2.22, 0.1, w, 1.22, 0.28, trim);
  k.box(0, 2.93, 0.1, w, 0.09, 0.15, steel);
  k.box(0, top * 0.5, -rows * 1.1, w, top, 0.25, '#97a9b5', 25);
  const roof = top + 4.6,
    depth = rows * 1.1 + 4;
  for (let i = 0; i <= bays; i++) {
    const a = -w / 2 + i * 14;
    k.box(a, top * 0.5, -rows * 0.55, 0.84, 0.24, rows * 1.29, trim, 0, 0, 0.536);
    k.box(a, roof * 0.5, -rows * 1.1, 0.34, roof + 3.5, 0.42, trim);
    k.box(a, roof - 0.6, -depth * 0.5 + 2, 0.24, 0.45, depth, steel, 0, 0, -0.103);
    k.box(a, roof - 2, -depth * 0.55, 0.19, 0.24, depth * 0.74, trim, 0, 0, -0.36);
    k.box(a, roof + 1, -depth * 0.45, 0.08, 0.1, depth * 0.64, steel, 0, 0, 0.14);
    if (i === bays) continue;
    k.box(a + 7, roof, -depth * 0.5 + 2, 13.95, 0.36, depth, trim, 0, 0, -0.103);
    k.box(a + 7, roof + depth * 0.05, 2, 14, 0.7, 0.27, main ? red : '#237589');
    k.box(a + 7, roof + depth * 0.05 + 0.4, 2, 14, 0.11, 0.37, trim);
    if (i % 2 === 0) flag(k, s, a, roof + 0.55, 1, i / 2);
    for (const d of [3.5, 10.5]) s.face((Math.floor(i / 3) + 1) % 6, a + d, 2.22, 0.26, 6.86, 1.12, 0);
  }
}

function paddock(k: Kit, s: Signs, dense: boolean) {
  // Garage fronts and pit boxes face north toward the grid.
  k.at(new T.Vector3(-30, 1.55, 117), Math.PI);
  const width = 200;
  k.box(0, -0.34, 4, width + 16, 0.72, 19, '#71777b');
  for (const z of [6.3, 7, 12.5]) k.box(0, 0.05, z, width, 0.024, 0.14, z === 7 ? '#ffd64f' : white);
  k.box(0, 1.6, -5, width, 4.8, 10, steel);
  for (const y of [4.3, 8.3, 12.2]) {
    k.box(0, y, -4.8, width + 0.5, 0.56, 13, trim);
    k.box(0, y - 0.23, 1.78, width, 0.26, 0.36, y === 4.3 ? red : steel);
    if (y > 5) k.box(0, y - 2, -5, width, 3.78, 11, glass);
  }
  for (let i = 0; i < 20; i++) {
    const x = -95 + i * 10,
      col = teams[Math.floor(i * 0.5) % 6];
    k.box(x, 1.9, 0.08, 8.88, 3.8, 0.15, '#182535');
    k.box(x, 3.53, 0.2, 8.91, 0.82, 0.2, col);
    k.box(x + 4.81, 1.89, 0.42, 0.81, 4, 0.94, trim);
    k.box(x, 2.96, 0.2, 7.44, 0.09, 0.1, '#fff5cc');
    k.box(x, 0.047, 3.6, 7.4, 0.024, 0.15, col);
    for (const a of [-3.7, 3.7]) k.box(x + a, 0.047, 1.8, 0.13, 0.024, 3.65, col);
    for (let a = -5; a < 5; a += 2.5) k.box(x + a, 8.2, 0.54, 0.12, 7.8, 0.21, '#b1bfc3');
    k.box(x, 5, 1.5, 10, 0.8, 0.1, '#7295a5');
    k.box(x, 8.96, 1.5, 10, 0.96, 0.1, '#789aaa');
    k.box(x + 4.83, 8.5, 1.51, 0.31, 7.63, 0.47, trim);
    k.box(x + 4.82, 12.8, -4, 0.28, 0.4, 13, trim, 0, 0, -0.092);
    if (i % 2 === 0) {
      s.face(Math.floor(i * 0.5) % 6, x, 3.55, 0.32, 5.2, 0.78, 0);
      flag(k, s, x, 12.55, -0.83, i / 2);
      // Pit wall timing desks with glazed screens and a team-coloured canopy.
      k.box(x, 1, 12.45, 6.9, 1.92, 1.65, steel);
      k.box(x, 2.12, 13.19, 6.85, 1.26, 0.1, glass);
      k.box(x, 2.88, 12.5, 7.6, 0.24, 2.9, col, 0, 0, -0.09);
      for (const a of [-3.3, 0, 3.3]) k.box(x + a, 2.07, 13.25, 0.1, 1.71, 0.1, trim);
      s.face(Math.floor(i * 0.5) % 6, x, 2.17, 13.26, 4.55, 0.9, 0);
    }
    if (dense || i % 2) k.card(x, 5.45, 1.12, 3.4, 2.1, 19);
    // Transporters behind the garage block.
    k.box(x, 1.8, -19, 3.6, 3.45, 13.7, trim);
    k.box(x, 1.24, -26.7, 3.5, 2.6, 2.7, col);
    k.box(x, 2.64, -27, 3.3, 0.92, 2.1, glass);
    k.box(x, 2, -19, 3.64, 1, 12.95, col);
    for (const b of [-25, -16]) k.box(x, 0.37, b, 3.75, 0.91, 1.48, steel);
  }
  // Race control with a cantilevered, stepped glass crown and rooftop aerials.
  k.at(new T.Vector3(86, 1.7, 120), Math.PI);
  k.box(0, 10, 0, 13, 22, 13, trim);
  k.box(0, 10, 6.6, 6, 21, 0.35, red);
  for (let i = 0; i < 4; i++) {
    const y = 11 + i * 3.75,
      w = 16 + 2 * i;
    k.box(0, y, 0, w, 3.55, w * 0.88, glass);
    k.box(0, y + 1.83, 0, w + 2, 0.51, w * 0.88 + 1.8, trim);
    k.box(0, y + 1.45, 0, w + 0.3, 0.3, w * 0.88 + 0.3, steel);
    for (let j = -3; j <= 3; j++) {
      k.box((j * w) / 7, y, w * 0.44, 0.12, 3.5, 0.17, trim);
      k.box(w * 0.5, y, j * w * 0.12, 0.18, 3.52, 0.12, '#a0b8bf');
    }
    k.box(w * 0.5, y - 1.39, 0, 0.19, 0.42, w * 0.88, '#68869a');
  }
  for (let i = -1; i <= 1; i++) {
    k.box(4 * i, 25, 0, 0.19, 9 - i * 3, 0.19, steel);
    k.box(4 * i, 29.5 - i * 1.5, 0, 0.3, 0.33, 0.3, red);
  }
  s.face(4, 7, 6, 0, 10, 2.3, half);
}

function display(k: Kit, s: Signs, x: number, z: number, yaw: number) {
  k.at(new T.Vector3(x, nearestTrackPoint(x, z).point.y, z), yaw);
  for (const side of [-1, 1]) k.box(side * 5, 4, 0, 0.84, 9, 0.86, steel);
  k.box(0, 9, 0, 23, 6.42, 1.25, steel);
  k.box(0, 12.31, 0, 23, 0.25, 1.36, red);
  s.face(video, 0, 9, 0.66, 22.1, 5.65, 0);
}

function observationWheel(k: Kit) {
  const hub = new T.Vector3(55, 37, 334),
    yaw = -0.91;
  const radius = 27,
    step = Math.PI / 24;
  for (const side of [-1, 1]) {
    for (const foot of [-1, 1]) {
      k.at(hub, yaw);
      k.beam(k.point(foot * 13, -36, side * 7), k.point(0, 0, side * 2.5), 1.23, trim);
    }
    k.at(hub, yaw);
    k.box(0, 0, side * 3, 4.2, 4.2, 1.2, red, 0, 0, 0, Math.PI / 4);
    for (let i = 0; i < 48; i++) {
      const a = i * step;
      const node = (angle: number, r: number) => k.point(r * Math.cos(angle), r * Math.sin(angle), side * 1.7);
      k.at(hub, yaw);
      k.beam(node(a, radius), node(a + step, radius), 0.53, red);
      k.at(hub, yaw);
      k.beam(node(a, radius - 2), node(a + step, radius - 2), 0.31, trim);
      k.at(hub, yaw);
      k.beam(node(a, radius), node(a + step, radius - 2), 0.23, trim);
      if (i % 2) continue;
      k.at(hub, yaw);
      k.beam(node(0, 0), node(a, radius), 0.18, steel);
    }
  }
  k.at(hub, yaw);
  k.box(0, 0, 0, 3, 3, 8, steel);
  for (let j = 0; j < 24; j++) {
    const x = Math.cos(j * step * 2) * radius,
      y = Math.sin(j * step * 2) * radius;
    k.box(x, y, 0, 0.3, 0.3, 4.2, steel);
    k.box(x, y - 1, 0, 2.95, 1.8, 2.98, glass);
    k.box(x, y - 2, 0, 3.1, 0.55, 3.1, j % 2 ? red : '#feb735');
    k.box(x, y - 0.1, 0, 3.28, 0.32, 3.28, trim);
  }
}

export function buildings(k: Kit, s: Signs, dense: boolean) {
  paddock(k, s, dense);
  observationWheel(k);
  for (const [x, z, yaw] of [
    [-149, 59, 0],
    [86, 57, 0],
    [330, 81, -half],
    [326, 436, -half],
    [175, 467, Math.PI],
    [-302, 464, Math.PI],
    [-358, 265, half],
    [-362, 83, half],
  ]) {
    k.at(new T.Vector3(x, 1, z), yaw);
    k.box(0, 13, 0, 0.48, 27, 0.48, steel);
    k.box(0, 26, 0, 7, 2.93, 0.5, steel, 0, 0, 0.32);
    for (let i = -3; i <= 3; i++)
      for (const side of [-1, 1])
        k.box(i * 0.95, 25.84 + side * 0.62, 0.34 + side * 0.2, 0.81, 1.12, 0.16, '#f7f1d4', 0, 0, 0.32);
  }
  stand(k, s, -25, 71, 0, 15, true, dense);
  stand(k, s, 336, 148, -half, 7, false, dense);
  stand(k, s, 239, 458, Math.PI, 7, false, dense);
  stand(k, s, -335, 365, half, 6, false, dense);
  stand(k, s, -362, 140, half, 5, false, dense);
  display(k, s, 110, 64, -1.02);
  display(k, s, 99, 208, -0.16);
  display(k, s, -93, 411, 1.94);
  display(k, s, -265, 216, 1.92);

  // Hospitality marquees and spectator parking. Keep the plots well clear of the hairpins.
  const r = seededRandom(234);
  for (const [x, z, yaw] of [
    [208, 46, 0],
    [248, 267, 0.12],
    [58, 201, 0],
    [69, 387, half],
    [-211, 389, Math.PI],
    [-109, 244, -half],
    [-215, 44, 0],
  ]) {
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 11 * Math.cos(yaw),
        b = z - i * 11 * Math.sin(yaw);
      k.at(new T.Vector3(a, nearestTrackPoint(a, b).point.y - 0.35, b), yaw);
      const color = teams[(i + 3) % 6];
      k.box(0, 1, -1, 9.24, 2.67, 6.95, trim);
      k.box(0, 2.82, 0, 9.9, 0.55, 9, color);
      for (const side of [-1, 1]) {
        k.box(side * 2.5, 3.97, 0, 5.4, 0.23, 9.1, white, 0, 0, 0, -side * 0.37);
        k.box(side * 4.63, 1.2, 4.1, 0.14, 3.4, 0.14, steel);
      }
      k.box(0, 1.64, 2.57, 8.6, 1.52, 0.1, glass);
      if (i % 2) flag(k, s, 4, 1.6, 4, i + 3);
      for (let j = 0; j < (dense ? 6 : 3); j++) {
        const u = ((j % 3) - 1) * 3.3,
          v = -10 - 7 * Math.floor(j / 3);
        const paint = r() < 0.45 ? trim : teams[Math.floor(r() * 6)];
        k.box(u, 0.66, v, 2.16, 0.73, 4.65, paint);
        k.box(u, 1.3, v - 0.2, 1.94, 0.61, 2.21, glass);
        k.box(u, 1.63, v - 0.2, 1.94, 0.1, 2.32, paint);
        k.box(u, 1.29, v - 0.33, 1.97, 0.67, 0.13, steel);
        for (const end of [-1, 1]) {
          k.box(u, 0.34, v + end * 1.51, 2.23, 0.71, 0.77, '#212631');
          k.box(u, 1.19, v - 0.2 + end * 1.24, 1.9, 0.72, 0.47, glass, 0, 0, -end * 0.66);
          k.box(u, 0.5, v + end * 2.31, 2.15, 0.23, 0.17, steel);
          for (const side of [-1, 1])
            k.box(u + side * 0.78, 0.84, v + end * 2.33, 0.49, 0.19, 0.06, end > 0 ? white : red);
        }
      }
    }
  }
}
