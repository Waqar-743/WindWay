import * as T from 'three';
import { PART } from '../game/damage';

/**
 * The car models have no separate wings, so their triangles are sorted by where they sit on the car.
 * An undamaged car draws exactly what it always did; a broken one draws a shorter list of the same triangles.
 */
interface Sorted { parts: Uint8Array; shapes: Map<number, T.BufferGeometry> }
const sorted = new WeakMap<T.BufferGeometry, Sorted>();

function partAt(x: number, y: number, z: number) {
  // The nose cone stays on, and so does the rear light with its crash structure.
  if (z > 2 && Math.abs(x) > 0.165) return x > 0 ? PART.frontLeft : PART.frontRight;
  if (z < -2.35 && (y > 0.6 || (Math.abs(x) > 0.3 && z < -2.5))) return PART.rear;
  return 0;
}

function sort(geometry: T.BufferGeometry, matrix: T.Matrix4) {
  let entry = sorted.get(geometry);
  if (entry) return entry;
  const index = geometry.index!, { position } = geometry.attributes, p = new T.Vector3(), centre = new T.Vector3();
  const parts = new Uint8Array(index.count / 3);
  for (let i = 0; i < parts.length; i++) {
    centre.setScalar(0);
    for (let k = 0; k < 3; k++) centre.add(p.fromBufferAttribute(position, index.getX(i * 3 + k)));
    centre.divideScalar(3).applyMatrix4(matrix);
    parts[i] = partAt(centre.x, centre.y, centre.z);
  }
  entry = { parts, shapes: new Map() };
  sorted.set(geometry, entry);
  return entry;
}

function pick(geometry: T.BufferGeometry, entry: Sorted, key: number, keep: (part: number) => boolean) {
  let shape = entry.shapes.get(key);
  if (shape) return shape;
  const index = geometry.index!, list: number[] = [];
  entry.parts.forEach((part, i) => { if (keep(part)) list.push(index.getX(i * 3), index.getX(i * 3 + 1), index.getX(i * 3 + 2)); });
  shape = new T.BufferGeometry();
  for (const name in geometry.attributes) shape.setAttribute(name, geometry.attributes[name]);
  shape.setIndex(new T.BufferAttribute(new Uint16Array(list), 1));
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  shape.boundingSphere = geometry.boundingSphere!.clone();
  entry.shapes.set(key, shape);
  return shape;
}

/** The car without the parts it has lost. `matrix` places the geometry on the car. */
export function wingless(geometry: T.BufferGeometry, matrix: T.Matrix4, broken: number) {
  const entry = sort(geometry, matrix);
  return broken ? pick(geometry, entry, broken, (part) => !(part & broken)) : geometry;
}
/** Only the part that broke off. */
export const wingShape = (geometry: T.BufferGeometry, matrix: T.Matrix4, part: number) =>
  pick(geometry, sort(geometry, matrix), 8 + part, (own) => own === part);
