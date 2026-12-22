import * as T from 'three';
import {
  TRACK_LENGTH,
  TRACK_SEGMENTS,
  RUN_OFF,
  nearestTrackPoint,
  roadHalfWidthAt,
  seededRandom,
  trackFrame,
} from '../game/track';
import { Kit } from './kit';
import { paint, grain } from './paint';
import { grid } from './surface';

// Lap positions follow the 90 evenly spaced control points of the GP layout.
// Each apex controls the rubber, brake boards and outside impact protection together.
export const turns = [
  { apex: 14, side: -1, heavy: true },
  { apex: 20.5, side: 1, heavy: true },
  { apex: 26.8, side: -1, heavy: false },
  { apex: 31.3, side: -1, heavy: false },
  { apex: 41, side: 1, heavy: true },
  { apex: 48.5, side: -1, heavy: false },
  { apex: 60.5, side: -1, heavy: true },
  { apex: 69, side: 1, heavy: true },
  { apex: 78, side: -1, heavy: true },
];
export function corner(t: number) {
  const u = t * 90;
  let near = turns[0];
  for (const turn of turns) if (Math.abs(turn.apex - u) < Math.abs(near.apex - u)) near = turn;
  return { ...near, delta: u - near.apex };
}

// Interpolate between clips of the inside kerb and the outside setup for the following turn.
export function rubber(road: T.BufferGeometry) {
  const path = [[0, 0], [9, 0.68], ...turns.map(({ apex, side }) => [apex, side * 0.67]), [81, 0.56], [87, 0], [90, 0]];
  const values = [];
  for (let i = 0; i <= TRACK_SEGMENTS; i++) {
    const u = (i / TRACK_SEGMENTS) * 90;
    let j = 1;
    while (u > path[j][0]) j++;
    const [a, x] = path[j - 1],
      [b, y] = path[j];
    const offset = T.MathUtils.lerp(x, y, T.MathUtils.smoothstep(u, a, b));
    values.push(-1 - offset, 1 - offset);
  }
  road.setAttribute('racingLine', new T.Float32BufferAttribute(values, 1));
}
export function rubberShader(s: { vertexShader: string; fragmentShader: string }) {
  s.vertexShader =
    'attribute float racingLine; varying float vLine;\n' +
    s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine=racingLine;');
  s.fragmentShader =
    'varying float vLine;\n' +
    s.fragmentShader.replace(
      '#include <map_fragment>',
      `
    #include <map_fragment>
    float d=abs(vLine);
    float rubber=.15*(1.-smoothstep(.13,.42,d))+.12*(1.-smoothstep(.012,.14,abs(d-.13)));
    diffuseColor.rgb*=1.-rubber;
  `,
    );
}

function apron() {
  const r = seededRandom(83);
  return paint(1024, 512, (c) => {
    function rect(color: string, x: number, y: number, w: number, h: number) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    // V repeats along the circuit. Leave a gutter between the four cross sections.
    rect('#fffaf2', 0, 0, 256, 512);
    for (let i = 0; i < 4; i++) {
      rect('#e3282e', 0, 128 * i, 256, 64);
      for (let n = 0; n < 4; n++) {
        rect('#15233156', 0, 128 * i + 32 * n, 256, 3);
        rect('#ffffff33', 0, 128 * i + 32 * n + 3, 256, 2);
      }
    }
    rect('#22283146', 210, 0, 46, 512);
    rect('#74777a', 256, 0, 256, 512);
    rect('#218879', 256, 0, 43, 512);
    rect('#eeeeea', 299, 0, 5, 512);
    rect('#048577', 512, 0, 256, 512);
    for (let i = -2; i < 5; i++) {
      c.fillStyle = '#49b69b';
      c.beginPath();
      c.moveTo(530, i * 128);
      c.lineTo(766, i * 128 + 115);
      c.lineTo(766, i * 128 + 177);
      c.lineTo(530, i * 128 + 62);
      c.fill();
    }
    rect('#fffbe4', 522, 0, 6, 512);
    rect('#c8a57e', 768, 0, 256, 512);
    for (let i = 0; i < 25000; i++)
      rect(i % 2 ? '#fff5d973' : '#70543f77', 768 + r() * 256, r() * 512, 1 + r() * 4, 1 + r() * 3);
    for (let i = 0; i < 256; i += 12) rect('#5d473c32', 768 + i, 0, 3, 512);
    grain(c, 56);
  });
}

export function ground(k: Kit) {
  const turf = new T.CanvasTexture(k.shade.canvas);
  turf.colorSpace = T.SRGBColorSpace;
  turf.anisotropy = 4;
  const grass = grid(78, 62, (i, j) => {
    const x = (i - 39) * 14,
      z = 265 + (j - 31) * 14,
      n = nearestTrackPoint(x, z);
    const hills = T.MathUtils.smoothstep(n.distance, 30, 128) * (7 + 4 * Math.sin(z * 0.046) + 4 * Math.cos(x * 0.039));
    return [x, n.point.y - 0.39 + hills, z, 0.5 + x / 1024, 0.5 + (z - 265) / 1024];
  });
  k.add(new T.Mesh(grass, new T.MeshLambertMaterial({ map: turf })));
  const ridge = grid(312, 11, (i, j) => {
    const a = (i / 312) * Math.PI * 2,
      f = j / 11,
      r = 424 + f * 255;
    const y =
      -17 +
      Math.sin(f * 3.14) *
        (76 +
          18 * Math.sin(7 * a) +
          16 * Math.sin(13 * a + f) +
          8 * Math.sin(27 * a + 4 * f) +
          4 * Math.cos(68 * a + 11 * f) +
          2 * Math.cos(106 * a + 21 * f));
    const col = new T.Color('#d5d3bf').lerp(new T.Color('#7897a3'), T.MathUtils.smoothstep(y, 0, 104));
    return [r * Math.cos(a), y, 265 + r * Math.sin(a), i, j, col.r, col.g, col.b];
  });
  k.add(
    new T.Mesh(
      ridge,
      new T.MeshLambertMaterial({ vertexColors: true, fog: false, side: T.DoubleSide, emissive: '#587a84' }),
    ),
  );

  const frames = Array.from({ length: TRACK_SEGMENTS + 1 }, (_, i) => trackFrame(i / TRACK_SEGMENTS));
  const positions: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (const side of [-1, 1]) {
    let length = 0;
    for (let i = 0; i < TRACK_SEGMENTS; i++) {
      const { delta, side: inside, heavy } = corner((i + 0.5) / TRACK_SEGMENTS);
      const outer = side !== inside;
      const kerb = outer ? delta > 0.85 && delta < 3.85 : Math.abs(delta) < 2;
      const tile = outer && heavy && Math.abs(delta) < 1.5 ? 3 : kerb || (outer && Math.abs(delta) < 3) ? 2 : 1;
      const next = length + frames[i].point.distanceTo(frames[i + 1].point);
      function strip(patch: number, profile: number[][]) {
        const start = positions.length / 3;
        for (const j of [i, i + 1]) {
          const { point, right } = frames[j],
            edge = roadHalfWidthAt(j / TRACK_SEGMENTS);
          for (const [d, h, u] of profile) {
            const p = point.clone().addScaledVector(right, side * (edge + d));
            positions.push(p.x, p.y + h, p.z);
            uv.push(
              (patch * 256 + 7 + u * 242) / 1024,
              ((j === i ? length : next) * Math.round(TRACK_LENGTH / 10)) / TRACK_LENGTH,
            );
          }
        }
        for (let q = 0; q < profile.length - 1; q++) {
          const a = start + q,
            b = a + profile.length;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      if (kerb)
        strip(0, [
          [0, 0, 0],
          [0.11, 0.055, 0.12],
          [0.95, 0.063, 0.84],
          [1.1, 0, 1],
        ]);
      strip(tile, [
        [kerb ? 1.1 : 0, 0, 0],
        [RUN_OFF + 0.52, 0, 1],
      ]);
      length = next;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ map: apron(), side: T.DoubleSide }));
  mesh.receiveShadow = true;
  k.add(mesh);
}
