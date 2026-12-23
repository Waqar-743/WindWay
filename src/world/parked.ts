import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { receiveWorldLight } from './light';

/** Each triangle is one of these, so one material draws a whole vehicle in a single call. */
const PAINT = 0, GLASS = 1, CHROME = 2, RUBBER = 3, LAMP = 4, TAIL = 5;
type Point = [number, number];
const tag = (g: T.BufferGeometry, part: number | ((face: number) => number)) => {
  const flat = g.index ? g.toNonIndexed() : g, count = flat.attributes.position.count;
  const kind = Float32Array.from({ length: count }, (_, i) => (typeof part === 'number' ? part : part(Math.floor(i / 3))));
  for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
  flat.setAttribute('part', new T.BufferAttribute(kind, 1));
  return flat;
};
/** A smooth skin through half outlines set along the car; the other half is mirrored. */
function skin(stations: { z: number; outline: Point[] }[], part: (row: number, station: number) => number) {
  const rows = stations[0].outline.length, across = rows * 2 - 1, position: number[] = [], index: number[] = [], kinds: number[] = [];
  stations.forEach(({ z, outline }, j) => {
    for (let i = 0; i < across; i++) {
      const [x, y] = outline[i < rows ? i : across - 1 - i];
      position.push(i < rows ? x : -x, y, z);
      if (j && i) {
        const a = (j - 1) * across + i - 1, b = a + 1, c = j * across + i - 1, row = i < rows ? i - 1 : across - 1 - i;
        index.push(a, c, b, b, c, c + 1);
        kinds.push(part(row, j - 1), part(row, j - 1));
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return tag(g, (face) => kinds[face]);
}
const between = (keys: number[][], z: number, column: number) => {
  const i = Math.max(1, keys.findIndex((k) => k[0] >= z)), a = keys[i - 1], b = keys[i] ?? a;
  const t = T.MathUtils.clamp((z - a[0]) / (b[0] - a[0] || 1), 0, 1), s = t * t * (3 - 2 * t);
  return a[column] + (b[column] - a[column]) * s;
};
const placed = (g: T.BufferGeometry, part: number, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0], size: [number, number, number] = [1, 1, 1]) =>
  tag(g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(...size))), part);
const bar = (w: number, h: number, d: number, part: number, x: number, y: number, z: number) => placed(new T.BoxGeometry(w, h, d), part, x, y, z);
function wheels(half: number, radius: number, axles: number[]) {
  return axles.flatMap((z) => [-1, 1].flatMap((s) => [
    // A dark opening in the bodywork, the tyre and a domed hub.
    placed(new T.CylinderGeometry(radius * 1.2, radius * 1.2, 0.06, 18), RUBBER, s * (half - 0.024), radius * 1.06, z, [0, 0, Math.PI / 2]),
    placed(new T.CylinderGeometry(radius, radius, 0.2, 18), RUBBER, s * (half - 0.07), radius, z, [0, 0, Math.PI / 2]),
    placed(new T.SphereGeometry(radius * 0.6, 12, 6), CHROME, s * (half + 0.012), radius, z, [0, 0, 0], [0.16, 1, 1]),
  ]));
}

/** A 1950s family saloon, 4.6 m long, nose towards +Z. */
function saloon() {
  // z, half width, shoulder height, floor height
  const line = [[-2.32, 0.5, 0.62, 0.5], [-2.25, 0.74, 0.8, 0.36], [-1.95, 0.84, 0.93, 0.28], [-1.3, 0.89, 0.98, 0.24], [0, 0.9, 0.98, 0.22], [0.9, 0.89, 0.98, 0.24], [1.7, 0.86, 0.93, 0.27], [2.12, 0.78, 0.86, 0.33], [2.26, 0.62, 0.74, 0.42], [2.32, 0.4, 0.64, 0.5]];
  const steps = [-2.32, -2.29, -2.25, -2.14, -1.95, -1.7, -1.42, -1, -0.5, 0, 0.5, 0.95, 1.35, 1.7, 1.95, 2.12, 2.21, 2.27, 2.32];
  const body = skin(steps.map((z) => {
    const w = between(line, z, 1), top = between(line, z, 2), low = between(line, z, 3), deep = top - low;
    return { z, outline: [[w * 0.86, low], [w * 0.97, low + deep * 0.16], [w, low + deep * 0.46], [w * 0.985, low + deep * 0.74], [w * 0.93, top - 0.035], [w * 0.84, top + 0.008], [w * 0.7, top - 0.004], [w * 0.45, top + 0.045], [0, top + 0.075]] };
  }), () => PAINT);
  // z, roof height above the shoulder, share of the full roof width
  const roof = [[-1.52, 0.02, 0.86], [-1.08, 0.43, 0.96], [-0.75, 0.53, 1], [-0.1, 0.565, 1], [0.3, 0.52, 1], [0.5, 0.43, 0.98], [0.93, 0.02, 0.9]];
  const spots = [-1.52, -1.42, -1.3, -1.18, -1.08, -0.9, -0.72, -0.36, -0.28, -0.2, 0.16, 0.28, 0.4, 0.5, 0.64, 0.8, 0.93];
  const cabin = skin(spots.map((z) => {
    const h = between(roof, z, 1), w = between(roof, z, 2), base = 0.965;
    return { z, outline: [[0.8 * w, base], [0.775 * w, base + h * 0.12], [0.68 * w, base + h * 0.72], [0.63 * w, base + h * 0.84], [0.52 * w, base + h * 0.95], [0.3 * w, base + h], [0, base + h * 1.015]] };
  }), (row, j) => {
    const z = (spots[j] + spots[j + 1]) / 2;
    if (row === 1) return (z > -0.94 && z < -0.36) || (z > -0.2 && z < 0.4) ? GLASS : z > -0.36 && z < -0.2 ? CHROME : PAINT;
    return row >= 2 && (z > 0.5 && z < 0.86 || z < -1.12 && z > -1.45) ? GLASS : PAINT;
  });
  const bits: T.BufferGeometry[] = [body, cabin, ...wheels(0.875, 0.33, [-1.38, 1.4])];
  for (const end of [-1, 1]) {
    bits.push(placed(new T.CapsuleGeometry(0.075, 1.6, 3, 8), CHROME, 0, 0.45, end * 2.36, [0, 0, Math.PI / 2], [1, 1, 0.8]));
    for (const s of [-1, 1]) bits.push(placed(new T.CapsuleGeometry(0.045, 0.14, 2, 6), CHROME, s * 0.42, 0.49, end * 2.43));
  }
  for (const s of [-1, 1]) {
    bits.push(placed(new T.SphereGeometry(0.105, 12, 8), LAMP, s * 0.6, 0.715, 2.17, [0, s * 0.12, 0], [1, 1, 0.55]));
    bits.push(placed(new T.TorusGeometry(0.108, 0.02, 6, 16), CHROME, s * 0.6, 0.715, 2.19, [0, s * 0.12, 0]));
    bits.push(placed(new T.SphereGeometry(0.06, 8, 6), TAIL, s * 0.66, 0.74, -2.21, [0, 0, 0], [0.8, 1.3, 0.5]));
    bits.push(bar(0.018, 0.026, 3.1, CHROME, s * 0.893, 0.79, -0.02));
    for (const z of [-0.72, 0.1]) bits.push(bar(0.035, 0.026, 0.13, CHROME, s * 0.9, 0.87, z));
    bits.push(bar(0.012, 0.6, 0.012, RUBBER, s * 0.9, 0.62, -0.28));
  }
  bits.push(bar(0.74, 0.2, 0.06, RUBBER, 0, 0.62, 2.31));
  for (let i = 0; i < 4; i++) bits.push(bar(0.78, 0.018, 0.07, CHROME, 0, 0.55 + i * 0.05, 2.325));
  bits.push(bar(0.4, 0.11, 0.02, LAMP, 0, 0.62, -2.335));
  return mergeGeometries(bits)!;
}
/** A modern panel van, 5.6 m long, nose towards +Z. */
function van() {
  const line = [[-2.8, 0.9, 2.3, 0.4], [-2.7, 0.99, 2.42, 0.3], [1.02, 1, 2.42, 0.28], [1.95, 0.99, 1.24, 0.28], [2.6, 0.95, 1.02, 0.3], [2.78, 0.82, 0.86, 0.36], [2.82, 0.6, 0.7, 0.44]];
  const steps = [-2.8, -2.78, -2.7, -1.6, -0.4, 0.2, 0.28, 0.98, 1.06, 1.2, 1.45, 1.7, 1.85, 1.95, 2.3, 2.6, 2.74, 2.8, 2.82];
  const body = skin(steps.map((z) => {
    const w = between(line, z, 1), top = between(line, z, 2), low = between(line, z, 3), rail = Math.min(1.22, top - 0.1);
    return { z, outline: [[w * 0.93, low], [w * 0.99, low + 0.12], [w, rail * 0.75], [w * 0.99, rail], [w * 0.985, rail + 0.02], [w * 0.92, rail + (top - rail) * 0.82], [w * 0.86, top - 0.04], [w * 0.6, top], [0, top + 0.015]] };
  }), (row, j) => {
    const z = (steps[j] + steps[j + 1]) / 2;
    if (row === 4) return z > 0.28 && z < 1.4 ? GLASS : PAINT;
    return row >= 6 && z > 1.06 && z < 1.85 ? GLASS : PAINT;
  });
  const bits: T.BufferGeometry[] = [body, ...wheels(0.98, 0.36, [-1.75, 1.72])];
  bits.push(bar(1.72, 0.26, 0.16, RUBBER, 0, 0.45, 2.78), bar(1.86, 0.2, 0.12, RUBBER, 0, 0.42, -2.8), bar(0.9, 0.16, 0.05, RUBBER, 0, 0.74, 2.8));
  for (const s of [-1, 1]) {
    bits.push(placed(new T.SphereGeometry(0.15, 10, 7), LAMP, s * 0.7, 0.86, 2.66, [0, s * 0.4, 0], [1, 0.75, 0.6]));
    bits.push(bar(0.09, 0.4, 0.04, TAIL, s * 0.89, 1.05, -2.79), bar(0.16, 0.26, 0.1, RUBBER, s * 1.1, 1.36, 1.25));
    bits.push(bar(0.012, 1.6, 0.014, RUBBER, s * 1, 1.15, 0.18), bar(0.02, 0.12, 4, RUBBER, s * 1, 0.62, -0.2));
  }
  bits.push(bar(0.014, 1.75, 0.012, RUBBER, 0, 1.45, -2.805));
  return mergeGeometries(bits)!;
}
export const vehicleShape = { saloon, van };
export type Vehicle = keyof typeof vehicleShape;

/** Lacquer, glass, chrome, rubber and lamps in one material. The instance colour only tints the paint. */
export function vehicleMaterial() {
  const material = new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.1, envMapIntensity: 0.9, side: T.DoubleSide });
  material.customProgramCacheKey = () => 'parked';
  material.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float part; varying float vPart;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part;');
    s.fragmentShader = 'varying float vPart;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        vec3 finish = vPart < .5 ? diffuseColor.rgb : vPart < 1.5 ? vec3(.012, .016, .02) : vPart < 2.5 ? vec3(.72, .73, .74) : vPart < 3.5 ? vec3(.018) : vPart < 4.5 ? vec3(.8, .8, .74) : vec3(.42, .02, .015);
        diffuseColor.rgb = finish;
        if (vPart > .5 && vPart < 1.5) roughnessFactor = .04;
        else if (vPart > 1.5 && vPart < 2.5) roughnessFactor = .16;
        else if (vPart > 2.5 && vPart < 3.5) roughnessFactor = .85;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPart > 1.5 && vPart < 2.5 ? .95 : metalness;');
    receiveWorldLight(s);
  };
  return material;
}
