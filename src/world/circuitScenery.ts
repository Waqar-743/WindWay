import * as T from 'three';
import { RUN_OFF, ROAD_WIDTH, START, TRACK_LENGTH, TRACK_SEGMENTS, nearestTrackPoint, roadHalfWidthAt, trackFrame } from '../game/track';
import { TRACK_BARRIERS } from '../game/trackBarriers';
import { grain, paint } from './paint';
import { grid } from './surface';
import { Kit, white } from './kit';

export const CIRCUIT_VIEW = 330;

function ground(k: Kit) {
  const map = paint(512, 512, (c) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 512, 512); grain(c, 60); });
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide });
  const add = (g: T.BufferGeometry) => { const m = new T.Mesh(g, mat); m.receiveShadow = true; k.add(m); };
  add(grid(110, 90, (i, j) => {
    const x = (i / 110 - 0.5) * 1100, z = 265 + (j / 90 - 0.5) * 900, n = nearestTrackPoint(x, z);
    return [x, n.point.y - 0.3, z, x / 6, z / 6, 0.3, 0.5, 0.18];
  }));
  const frames = Array.from({ length: TRACK_SEGMENTS + 1 }, (_, i) => trackFrame(i / TRACK_SEGMENTS));
  for (const side of [-1, 1]) {
    // Kerb, then the flat run-off the car can really drive on.
    const cross = [[0, 0], [0.12, 0.05], [0.95, 0.05], [1, -0.02]];
    add(grid(3, TRACK_SEGMENTS, (j, i) => {
      const { point, right } = frames[i], p = point.clone().addScaledVector(right, side * (roadHalfWidthAt(i / TRACK_SEGMENTS) + cross[j][0]));
      return [p.x, p.y + cross[j][1], p.z, j, i, ...(i % 2 ? [0.85, 0.1, 0.08] : [0.95, 0.95, 0.92])];
    }));
    add(grid(1, TRACK_SEGMENTS, (j, i) => {
      const { point, right } = frames[i], p = point.clone().addScaledVector(right, side * (roadHalfWidthAt(i / TRACK_SEGMENTS) + (j ? RUN_OFF + 0.8 : 0.9)));
      return [p.x, p.y - 0.03, p.z, p.x / 6, p.z / 6, 0.68, 0.6, 0.46];
    }));
  }
}

export function grandPrix(k: Kit, _dense: boolean) {
  ground(k);
  for (const { position, yaw, halfExtents: [w, h, d], kind, side } of TRACK_BARRIERS) {
    k.at(new T.Vector3(...position), yaw);
    if (kind === 'challenge') k.box(0, 0, 0, w * 2, h * 2, d * 2, white, side === 1 ? 20 : 21, Math.PI);
    else k.box(0, 0, 0, w * 2, h * 2, d * 2, '#c9ccce', 2);
  }
  k.at(START.point, START.yaw);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 28; i++) k.box(((i - 13.5) * ROAD_WIDTH) / 28, 0.028, j * 0.4, ROAD_WIDTH / 28, 0.012, 0.4, (i + j) % 2 ? '#20272c' : white);
  void TRACK_LENGTH;
}
