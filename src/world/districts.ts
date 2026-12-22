import * as T from 'three';
import { seededRandom, trackFrame, TRACK_LENGTH, roadHalfWidthAt, nearestTrackPoint } from '../game/track';
import { Kit, white } from './kit';
import { height } from './surface';
const cream = '#fae5bf',
  iron = '#3d3734',
  oak = '#80462e',
  red = '#b73d29';
const half = Math.PI / 2;
function vintage(k: Kit, paint: string) {
  k.box(0, 0.69, 0, 1.95, 0.87, 4.78, paint, 0, 0, 0, 0, 'round');
  k.box(0, 1.23, -0.16, 1.7, 0.88, 2.82, '#364447', 0, 0, 0, 0, 'round');
  k.box(0, 1.65, -0.16, 1.63, 0.18, 2.59, cream, 0, 0, 0, 0, 'round');
  for (const s of [-1, 1]) {
    k.box(s * 0.85, 1.33, 0, 0.065, 0.6, 0.11, paint);
    k.box(s * 0.967, 0.84, 0, 0.034, 0.05, 4.22, cream);
    k.box(0, 0.47, s * 2.38, 1.93, 0.16, 0.19, '#b5b5ac');
    for (const j of [-1, 1]) {
      k.box(s * 0.95, 0.39, j * 1.54, 0.76, 0.24, 0.76, '#222023', 0, 0, 0, half, 'trunk');
      k.box(s * 1.067, 0.39, j * 1.54, 0.38, 0.061, 0.38, '#bdb4a8', 0, 0, 0, half, 'trunk');
      k.box(s * 0.63, 0.8, j * 2.38, 0.29, 0.24, 0.06, j === 1 ? cream : red);
    }
  }
}
export function townscape(k: Kit, dense: boolean) {
  const r = seededRandom(1927),
    count = Math.floor(TRACK_LENGTH / 14);
  const wires: T.Vector3[][] = [[], []];
  for (let i = 0; i < count; i++) {
    const t = i / count,
      f = trackFrame(t);
    if (i % 2 === 0) {
      k.at(f.point, f.yaw);
      const a = k.point(-11.2, 6.2, 0),
        b = k.point(11.2, 6.2, 0);
      for (const s of [-1, 1]) wires[s === 1 ? 1 : 0].push(k.point(s * 1.36, 6.2, 0));
      k.beam(a, b, 0.042, iron);
    }
    for (const s of [-1, 1]) {
      const floors = 2 + Math.floor(r() * 4),
        h = 4 + floors * 3.24,
        w = 13.6 + r() * 0.8;
      const col = ['#c17857', '#ebc394', '#eccba8', '#9bbaa9', '#cf9369', '#b16446'][Math.floor(r() * 6)];
      const front = 13.8 + r() * 1.2;
      const p = f.point.clone().addScaledVector(f.right, s * front);
      k.at(p, f.yaw - s * half);
      const safe = [-7, 0, 7].every((x) => {
        const v = k.point(x, 0, 1.6);
        return nearestTrackPoint(v.x, v.z).distance > 8;
      });
      if (!safe) continue;
      k.box(0, h / 2 - 0.2, -6, w, h + 0.4, 12, col, i % 3 ? 27 : 1);
      k.box(0, h + 0.17, -6, w + 0.56, 0.42, 12.8, iron);
      k.box(0, h - 0.22, 0.14, w + 0.24, 0.34, 0.58, cream);
      k.box(-4, h + 1, -3, 1.1, 2.15, 1.4, oak, 1);
      k.box(-4, h + 2.1, -3, 1.36, 0.24, 1.62, iron);
      const trim = ['#315953', '#694638', '#4b3939', '#938065'][i % 4];
      for (let j = 0; j < floors; j++) {
        const y = 5.5 + j * 3.24;
        k.box(0, y - 1.29, 0.12, w, 0.19, 0.34, cream);
        for (let n = 0; n < 4; n++) {
          const x = (n - 1.5) * 3.21;
          k.box(x, y, 0.062, 1.64, 2.19, 0.124, white, r() < 0.22 ? 4 : n === 2 && i % 4 === 1 ? 3 : 28);
          if (j === 0 && i % 4 === 1) {
            k.box(x, y - 0.73, 0.58, 2.66, 0.78, 0.14, iron, 29);
            k.box(x, y - 1.12, 0.33, 2.84, 0.19, 0.81, cream);
          }
          k.box(x, y + 1.1, 0.16, 1.94, 0.19, 0.45, cream);
          for (const side of [-1, 1]) k.box(x + side * 0.999, y, 0.17, 0.38, 2.18, 0.28, trim, 25);
        }
      }
      k.box(0, 3.45, 0.2, w - 0.13, 1.04, 0.38, trim);
      k.box(0, 3.45, 0.407, 6.9, 0.97, 0.05, white, 9 + Math.floor(r() * 7));
      for (const x of [-4.5, 0, 4.5]) {
        k.box(x, 1.37, 0.11, x ? 3.92 : 2, 2.72, 0.21, x ? white : trim, x ? (i % 3 ? 28 : 4) : 25);
        if (x && i % 3 !== 1) {
          k.box(x, 2.66, 0.85, 4.23, 0.14, 1.63, i % 2 ? white : '#91bebb', 24, 0, 0.27);
          k.box(x, 2.29, 1.61, 4.23, 0.31, 0.1, white, 24);
        }
      }
      k.at(f.point, f.yaw);
      const x = s * 11.2;
      if (i % 2 === 0) {
        k.box(x, 2.52, 0, 0.16, 5.2, 0.16, iron);
        k.box(x, 0.59, 0, 0.36, 1.14, 0.36, iron);
        k.box(x - s * 0.61, 4.89, 0, 1.28, 0.09, 0.1, iron);
        k.box(x - s * 1.2, 4.57, 0, 0.42, 0.67, 0.42, '#ffcf70');
        const head=x-s*1.2;
        k.box(head,5.05,0,.9,.32,.9,iron,0,0,0,0,'trunk');
        k.box(head,5.26,0,.13,.23,.13,iron);
        k.box(head,4.21,0,.56,.09,.56,iron);
        for(const dx of [-.216,.216])for(const dz of [-.216,.216])k.box(head+dx,4.57,dz,.042,.71,.042,iron);
        k.box(x-s*.39,4.57,0,.08,.91,.08,iron,0,0,0,s*.94);
        k.card(x - s * 1.2, 4.57, 0, 3, 3, 23);
        k.card(x - s * 1.2, 4.57, 0, 3, 3, 23, half);
      }
      const chainage = t * TRACK_LENGTH;
      const gap = (chainage + 290 - 70) % 290;
      if ((i + s) % 4 === 0 && chainage > 55 && gap > 15 && gap < 280) {
        k.at(k.point(s * 10.95, 0, -2), f.yaw);
        vintage(k, [red, '#598080', '#dcaf64', '#746350'][Math.floor(i / 2) % 4]);
      } else if (i % 3 === 0) {
        for (const y of [0.39, 1.19]) k.box(x, y, 0, 0.1, 0.11, 10, '#804832');
        for (let n = -5; n <= 5; n += dense ? 0.45 : 0.8) k.box(x, 0.62, n, 0.072, 1.42, 0.072, '#723d28');
      }
    }
  }
  for (const line of wires) line.forEach((p, i) => k.beam(p, line[(i + 1) % line.length], 0.045, iron));
}
export function valley(k: Kit, dense: boolean) {
  const r = seededRandom(376);
  const lots: T.Vector3[] = [];
  for (const t of [
    0.009, 0.023, 0.067, 0.081, 0.094, 0.303, 0.319, 0.33, 0.348, 0.362, 0.605, 0.62, 0.91, 0.93, 0.97,
  ]) {
    for (const side of [-1, 1]) {
      if (side === -1 && r() < 0.56) continue;
      const f = trackFrame(t),
        p = f.point.clone().addScaledVector(f.right, side * (18 + r() * 3));
      p.y = height(p.x, p.z, false);
      if (Math.abs(p.z) < 39 || nearestTrackPoint(p.x, p.z).distance < 16) continue;
      lots.push(p);
      k.at(p, f.yaw - side * half);
      if (t === 0.023 && side === 1) {
        k.box(0, 2, -4, 13, 5, 6, cream, 1);
        k.box(0, 4.6, 1, 14, 0.6, 9, red);
        k.box(0, 4.6, 5.55, 6, 1, 0.21, white, 8);
        k.box(6, 3, 5.3, 0.21, 6, 0.21, iron);
        k.box(6, 6, 5.3, 3, 1.6, 0.25, white, 8, half);
        for (const x of [-4, 4]) {
          k.box(x, 2.17, 3, 0.34, 4.42, 0.31, cream);
          k.box(x, 1, 4, 1.1, 2, 0.7, red);
          k.box(x, 1.35, 4.35, 0.83, 0.67, 0.1, cream);
          k.box(x, 0.76, 4.38, 0.63, 0.57, 0.11, iron);
          k.box(x, 1.46, 4.42, 0.53, 0.16, 0.08, iron);
        }
        continue;
      }
      const h = 6 + r() * 3;
      k.box(0, h / 2 - 1, 0, 11, h + 2, 9, cream, 27);
      k.box(0, h - 1.43, 0, 11.1, 3, 9.17, oak, 25);
      for (const s of [-1, 1]) {
        k.box(s * 3.14, h + 0.95, 0, 7.15, 0.46, 11.1, t > 0.32 ? '#764635' : '#ac4f34', 1, 0, 0, -s * 0.38);
        for (const z of [-1, 1]) {
          k.box(s * 2.6, h + 0.71, z * 4.39, 5.5, 2.63, 0.24, oak, 25, 0, 0, -s * 0.38);
          for (const x of [-3.5, 0, 3.5]) {
            k.box(x, s === 1 ? h - 1.55 : 1.72, z * 4.62, 1.73, 1.93, 0.22, white, 28);
          }
        }
      }
      k.box(0, h - 2.4, 5.26, 10, 0.83, 0.18, oak, 25);
      k.box(0, h - 2.93, 5, 10, 0.22, 1.5, oak);
      k.box(3.8, h + 1.83, -2, 0.86, 3, 1, oak, 1);
    }
  }
  for (let i = 0; i < (dense ? 2900 : 1850); i++) {
    const t = r(),
      f = trackFrame(t),
      s = r() < 0.5 ? -1 : 1,
      d = roadHalfWidthAt(t) + 5 + r() ** 1.42 * 104;
    const p = f.point.clone().addScaledVector(f.right, s * d);
    if (
      Math.abs(p.z) < 35 ||
      lots.some((v) => v.distanceToSquared(p) < 120) ||
      nearestTrackPoint(p.x, p.z).distance < 10
    )
      continue;
    p.y = height(p.x, p.z, false) - 0.49;
    k.at(p, r() * 6);
    if (i % 8 === 0) k.box(0, 0.31, 0, 2 + r() * 4, 1 + r() * 3, 3, '#a49e91', 27, 0, 0, 0, 'rock');
    else k.tree(0, 0, 0, i % 7 === 1 ? 2.56 : 6 + r() * 11, i % 7 !== 1 && i % 4 !== 1, dense && d < 42);
  }
  for (let i = 0; i < (dense ? 5100 : 2800); i++) {
    const t = r(),
      f = trackFrame(t),
      s = r() < 0.5 ? -1 : 1;
    if (Math.abs(f.point.z) < 39) continue;
    k.at(f.point, f.yaw);
    k.card(s * (roadHalfWidthAt(t) + 0.73 + r() * 4), 0.13, 0, 1.29, 0.48 + r() * 0.51, 18, r() * 3);
  }
}
