import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_WIDTH, nearestTrackPoint, seededRandom, trackFrame } from './track';

/*
 * Roadside animals. Each species is one merged, vertex-coloured mesh drawn
 * with a single instanced draw call, however many animals there are. They
 * graze, wander and hop by moving whole instances, and a herd out of view
 * or far away is skipped entirely.
 */

type Vec3 = [number, number, number];
type Shape = 'box' | 'ball' | 'cone';
type Part = { shape: Shape; color: string; at: Vec3; size: Vec3; tilt?: Vec3 };

const unit = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(0.5, 9, 7), cone: new THREE.ConeGeometry(0.5, 1, 7) };

function buildAnimal(parts: Part[]) {
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler(), tint = new THREE.Color();
  const pieces = parts.map(({ shape, color, at, size, tilt = [0, 0, 0] }) => {
    const piece = unit[shape].clone().toNonIndexed();
    piece.deleteAttribute('uv');
    matrix.compose(new THREE.Vector3(...at), quaternion.setFromEuler(euler.set(...tilt)), new THREE.Vector3(...size));
    piece.applyMatrix4(matrix);
    tint.set(color);
    const colors = new Float32Array(piece.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) { colors[i] = tint.r; colors[i + 1] = tint.g; colors[i + 2] = tint.b; }
    piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return piece;
  });
  const merged = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  merged.computeBoundingSphere();
  return merged;
}

const legs = (color: string, hoof: string, x: number, front: number, back: number, height: number, width = 0.16): Part[] =>
  [-x, x].flatMap((side) => [front, back].flatMap((z) => [
    { shape: 'box' as const, color, at: [side, height / 2 + 0.06, z] as Vec3, size: [width, height, width] as Vec3 },
    { shape: 'box' as const, color: hoof, at: [side, 0.06, z] as Vec3, size: [width + 0.02, 0.12, width + 0.04] as Vec3 },
  ]));

export const SPECIES = {
  cow: () => buildAnimal([
    { shape: 'ball', color: '#f1ebe0', at: [0, 1.2, 0], size: [1.05, 0.95, 1.9] },
    { shape: 'ball', color: '#3b3029', at: [0.3, 1.35, 0.2], size: [0.6, 0.55, 0.7] },
    { shape: 'ball', color: '#3b3029', at: [-0.28, 1.15, -0.45], size: [0.62, 0.6, 0.6] },
    { shape: 'box', color: '#f1ebe0', at: [0, 1.4, 1.1], size: [0.42, 0.5, 0.6], tilt: [0.5, 0, 0] },
    { shape: 'box', color: '#3b3029', at: [0, 1.32, 1.42], size: [0.46, 0.5, 0.5] },
    { shape: 'box', color: '#d9a58a', at: [0, 1.17, 1.68], size: [0.4, 0.28, 0.16] },
    { shape: 'cone', color: '#e8dcc0', at: [-0.24, 1.66, 1.38], size: [0.08, 0.26, 0.08], tilt: [0, 0, 0.9] },
    { shape: 'cone', color: '#e8dcc0', at: [0.24, 1.66, 1.38], size: [0.08, 0.26, 0.08], tilt: [0, 0, -0.9] },
    { shape: 'box', color: '#3b3029', at: [0, 1.1, -0.98], size: [0.06, 0.7, 0.06], tilt: [0.25, 0, 0] },
    ...legs('#e9e0d2', '#2d2621', 0.3, 0.6, -0.6, 0.85, 0.2),
  ]),
  sheep: () => buildAnimal([
    { shape: 'ball', color: '#efe8da', at: [0, 0.9, 0], size: [0.9, 0.78, 1.2] },
    { shape: 'ball', color: '#e6dccb', at: [0, 1.15, -0.1], size: [0.7, 0.4, 0.9] },
    { shape: 'ball', color: '#3a332d', at: [0, 1.0, 0.68], size: [0.34, 0.4, 0.46] },
    { shape: 'box', color: '#3a332d', at: [-0.22, 1.08, 0.6], size: [0.18, 0.06, 0.1], tilt: [0, 0, -0.4] },
    { shape: 'box', color: '#3a332d', at: [0.22, 1.08, 0.6], size: [0.18, 0.06, 0.1], tilt: [0, 0, 0.4] },
    ...legs('#3a332d', '#2a2420', 0.22, 0.32, -0.32, 0.55, 0.11),
  ]),
  deer: () => buildAnimal([
    { shape: 'ball', color: '#a0703f', at: [0, 1.25, 0], size: [0.58, 0.62, 1.25] },
    { shape: 'ball', color: '#f1e6d2', at: [0, 1.06, 0.05], size: [0.42, 0.3, 0.9] },
    { shape: 'box', color: '#a0703f', at: [0, 1.62, 0.55], size: [0.22, 0.65, 0.24], tilt: [0.45, 0, 0] },
    { shape: 'ball', color: '#a0703f', at: [0, 1.95, 0.78], size: [0.3, 0.3, 0.5] },
    { shape: 'ball', color: '#2b231d', at: [0, 1.9, 1.02], size: [0.1, 0.1, 0.1] },
    { shape: 'cone', color: '#a0703f', at: [-0.16, 2.12, 0.7], size: [0.12, 0.22, 0.06], tilt: [0, 0, 0.8] },
    { shape: 'cone', color: '#a0703f', at: [0.16, 2.12, 0.7], size: [0.12, 0.22, 0.06], tilt: [0, 0, -0.8] },
    { shape: 'box', color: '#d8c8a8', at: [-0.12, 2.35, 0.68], size: [0.04, 0.5, 0.04], tilt: [0, 0, 0.3] },
    { shape: 'box', color: '#d8c8a8', at: [0.12, 2.35, 0.68], size: [0.04, 0.5, 0.04], tilt: [0, 0, -0.3] },
    { shape: 'box', color: '#d8c8a8', at: [-0.2, 2.5, 0.78], size: [0.03, 0.26, 0.03], tilt: [0.6, 0, 0.2] },
    { shape: 'box', color: '#d8c8a8', at: [0.2, 2.5, 0.78], size: [0.03, 0.26, 0.03], tilt: [0.6, 0, -0.2] },
    { shape: 'ball', color: '#f7f1e6', at: [0, 1.4, -0.62], size: [0.16, 0.2, 0.1] },
    ...legs('#8a5f35', '#2b231d', 0.17, 0.4, -0.4, 0.9, 0.09),
  ]),
  reindeer: () => buildAnimal([
    { shape: 'ball', color: '#8d7a64', at: [0, 1.25, 0], size: [0.66, 0.7, 1.35] },
    { shape: 'ball', color: '#f2ede4', at: [0, 1.45, 0.5], size: [0.5, 0.5, 0.42] },
    { shape: 'box', color: '#8d7a64', at: [0, 1.62, 0.6], size: [0.26, 0.6, 0.28], tilt: [0.45, 0, 0] },
    { shape: 'ball', color: '#7a6754', at: [0, 1.92, 0.84], size: [0.32, 0.32, 0.55] },
    { shape: 'ball', color: '#2b231d', at: [0, 1.86, 1.1], size: [0.12, 0.1, 0.1] },
    ...([-1, 1] as const).flatMap((s) => [
      { shape: 'box' as const, color: '#d9c9a6', at: [s * 0.16, 2.3, 0.7] as Vec3, size: [0.05, 0.6, 0.05] as Vec3, tilt: [-0.3, 0, -s * 0.35] as Vec3 },
      { shape: 'box' as const, color: '#d9c9a6', at: [s * 0.3, 2.62, 0.62] as Vec3, size: [0.04, 0.38, 0.04] as Vec3, tilt: [-0.6, 0, -s * 0.7] as Vec3 },
      { shape: 'box' as const, color: '#d9c9a6', at: [s * 0.2, 2.55, 0.86] as Vec3, size: [0.04, 0.3, 0.04] as Vec3, tilt: [0.7, 0, -s * 0.2] as Vec3 },
    ]),
    { shape: 'ball', color: '#f2ede4', at: [0, 1.38, -0.68], size: [0.2, 0.2, 0.1] },
    ...legs('#6e5d4b', '#2b231d', 0.19, 0.42, -0.42, 0.85, 0.11),
  ]),
  rabbit: () => buildAnimal([
    { shape: 'ball', color: '#9b8466', at: [0, 0.24, 0], size: [0.34, 0.34, 0.48] },
    { shape: 'ball', color: '#9b8466', at: [0, 0.42, 0.22], size: [0.24, 0.24, 0.26] },
    { shape: 'box', color: '#9b8466', at: [-0.06, 0.64, 0.18], size: [0.06, 0.3, 0.04], tilt: [-0.2, 0, 0.12] },
    { shape: 'box', color: '#9b8466', at: [0.06, 0.64, 0.18], size: [0.06, 0.3, 0.04], tilt: [-0.2, 0, -0.12] },
    { shape: 'ball', color: '#f7f1e6', at: [0, 0.3, -0.25], size: [0.12, 0.12, 0.1] },
    { shape: 'ball', color: '#2b231d', at: [0, 0.42, 0.35], size: [0.05, 0.05, 0.05] },
  ]),
  snowHare: () => buildAnimal([
    { shape: 'ball', color: '#f4f1ea', at: [0, 0.24, 0], size: [0.34, 0.34, 0.48] },
    { shape: 'ball', color: '#f4f1ea', at: [0, 0.42, 0.22], size: [0.24, 0.24, 0.26] },
    { shape: 'box', color: '#f4f1ea', at: [-0.06, 0.64, 0.18], size: [0.06, 0.3, 0.04], tilt: [-0.2, 0, 0.12] },
    { shape: 'box', color: '#f4f1ea', at: [0.06, 0.64, 0.18], size: [0.06, 0.3, 0.04], tilt: [-0.2, 0, -0.12] },
    { shape: 'box', color: '#2b231d', at: [0, 0.8, 0.18], size: [0.13, 0.05, 0.03] },
    { shape: 'ball', color: '#2b231d', at: [0, 0.42, 0.35], size: [0.05, 0.05, 0.05] },
  ]),
  fox: () => buildAnimal([
    { shape: 'ball', color: '#f0ede6', at: [0, 0.55, 0], size: [0.36, 0.38, 0.85] },
    { shape: 'ball', color: '#f0ede6', at: [0, 0.72, 0.5], size: [0.3, 0.28, 0.3] },
    { shape: 'cone', color: '#f0ede6', at: [0, 0.68, 0.72], size: [0.16, 0.26, 0.16], tilt: [Math.PI / 2, 0, 0] },
    { shape: 'ball', color: '#2b231d', at: [0, 0.68, 0.86], size: [0.06, 0.06, 0.06] },
    { shape: 'cone', color: '#f0ede6', at: [-0.1, 0.92, 0.46], size: [0.1, 0.18, 0.06] },
    { shape: 'cone', color: '#f0ede6', at: [0.1, 0.92, 0.46], size: [0.1, 0.18, 0.06] },
    { shape: 'ball', color: '#f7f5f0', at: [0, 0.62, -0.62], size: [0.26, 0.26, 0.6], tilt: [-0.5, 0, 0] },
    ...legs('#e4ded3', '#c9c1b4', 0.11, 0.26, -0.26, 0.38, 0.07),
  ]),
  monkey: () => buildAnimal([
    { shape: 'ball', color: '#6b4a30', at: [0, 0.48, 0], size: [0.52, 0.66, 0.46] },
    { shape: 'ball', color: '#6b4a30', at: [0, 1.0, 0.05], size: [0.42, 0.4, 0.4] },
    { shape: 'ball', color: '#d9b58e', at: [0, 0.98, 0.2], size: [0.28, 0.26, 0.14] },
    { shape: 'ball', color: '#d9b58e', at: [-0.24, 1.02, 0.02], size: [0.14, 0.16, 0.06] },
    { shape: 'ball', color: '#d9b58e', at: [0.24, 1.02, 0.02], size: [0.14, 0.16, 0.06] },
    { shape: 'ball', color: '#2b231d', at: [-0.06, 1.04, 0.27], size: [0.05, 0.05, 0.04] },
    { shape: 'ball', color: '#2b231d', at: [0.06, 1.04, 0.27], size: [0.05, 0.05, 0.04] },
    { shape: 'box', color: '#5c3f29', at: [-0.3, 0.5, 0.14], size: [0.1, 0.5, 0.1], tilt: [-0.5, 0, 0.2] },
    { shape: 'box', color: '#5c3f29', at: [0.3, 0.5, 0.14], size: [0.1, 0.5, 0.1], tilt: [-0.5, 0, -0.2] },
    { shape: 'ball', color: '#5c3f29', at: [-0.16, 0.16, 0.2], size: [0.18, 0.16, 0.36] },
    { shape: 'ball', color: '#5c3f29', at: [0.16, 0.16, 0.2], size: [0.18, 0.16, 0.36] },
    { shape: 'box', color: '#5c3f29', at: [0, 0.3, -0.36], size: [0.06, 0.06, 0.5], tilt: [0.6, 0, 0] },
    { shape: 'box', color: '#5c3f29', at: [0, 0.6, -0.56], size: [0.06, 0.5, 0.06] },
  ]),
  boar: () => buildAnimal([
    { shape: 'ball', color: '#5a4636', at: [0, 0.68, 0], size: [0.62, 0.66, 1.15] },
    { shape: 'box', color: '#3f3127', at: [0, 0.98, -0.05], size: [0.08, 0.16, 0.9] },
    { shape: 'ball', color: '#5a4636', at: [0, 0.72, 0.62], size: [0.42, 0.42, 0.46] },
    { shape: 'box', color: '#7a6250', at: [0, 0.64, 0.9], size: [0.22, 0.2, 0.16] },
    { shape: 'cone', color: '#efe6d2', at: [-0.12, 0.6, 0.94], size: [0.04, 0.16, 0.04], tilt: [-0.6, 0, 0] },
    { shape: 'cone', color: '#efe6d2', at: [0.12, 0.6, 0.94], size: [0.04, 0.16, 0.04], tilt: [-0.6, 0, 0] },
    { shape: 'cone', color: '#3f3127', at: [-0.14, 0.96, 0.58], size: [0.1, 0.16, 0.05] },
    { shape: 'cone', color: '#3f3127', at: [0.14, 0.96, 0.58], size: [0.1, 0.16, 0.05] },
    ...legs('#3f3127', '#2b231d', 0.18, 0.34, -0.34, 0.4, 0.1),
  ]),
} as const;
export type Species = keyof typeof SPECIES;

/** How an animal moves: grazing animals sway and drift, wanderers walk a loop, hoppers bound. */
type Motion = 'graze' | 'wander' | 'hop' | 'sit';
const MOTION: Record<Species, Motion> = { cow: 'graze', sheep: 'graze', deer: 'wander', reindeer: 'wander', rabbit: 'hop', snowHare: 'hop', fox: 'wander', monkey: 'sit', boar: 'wander' };

export interface Animal { position: Vec3; yaw: number; scale: number; phase: number }

/** Spots beside the road: outside the walls, on the ground, facing roughly along it. */
export function roadsideAnimals({ count, seed, from, to, near = 9, far = 24, scale = [0.9, 1.1], ground, blocked }: {
  count: number; seed: number; from: number; to: number; near?: number; far?: number; scale?: [number, number];
  ground: (x: number, z: number, trackY: number, distance: number) => number;
  blocked?: (x: number, z: number) => boolean;
}): Animal[] {
  const random = seededRandom(seed), animals: Animal[] = [];
  for (let attempt = 0; attempt < count * 40 && animals.length < count; attempt++) {
    const progress = from + random() * (to - from), side = random() < 0.5 ? -1 : 1;
    const frame = trackFrame(progress), offset = ROAD_WIDTH / 2 + near + random() * (far - near);
    const p = frame.point.clone().addScaledVector(frame.right, side * offset);
    const nearest = nearestTrackPoint(p.x, p.z);
    if (nearest.distance < ROAD_WIDTH / 2 + near * 0.8 || blocked?.(p.x, p.z)) continue;
    // Keep them near road height: an animal down the embankment hides behind the wall.
    const y = ground(p.x, p.z, nearest.point.y, nearest.distance);
    if (y < nearest.point.y - 1.4 || y > nearest.point.y + 3) continue;
    animals.push({ position: [p.x, y, p.z], yaw: frame.yaw + (random() - 0.5) * 2.4, scale: scale[0] + random() * (scale[1] - scale[0]), phase: random() * Math.PI * 2 });
  }
  return animals;
}

/** A group of nearby animals around a centre spot, like a grazing herd. */
export function herdAround(center: Animal, count: number, spread: number, seed: number, ground: (x: number, z: number) => number): Animal[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, index) => {
    if (index === 0) return center;
    const angle = random() * Math.PI * 2, radius = spread * (0.4 + random() * 0.6);
    const x = center.position[0] + Math.cos(angle) * radius, z = center.position[2] + Math.sin(angle) * radius;
    return { position: [x, ground(x, z), z] as Vec3, yaw: center.yaw + (random() - 0.5) * 1.6, scale: center.scale * (0.85 + random() * 0.3), phase: random() * Math.PI * 2 };
  });
}

const VIEW_RANGE = 150;

export const Herd = memo(function Herd({ species, animals, shadows = true }: { species: Species; animals: Animal[]; shadows?: boolean }) {
  const geometry = useMemo(() => SPECIES[species](), [species]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const center = useMemo(() => {
    const box = new THREE.Box3();
    animals.forEach(({ position }) => box.expandByPoint(new THREE.Vector3(...position)));
    return { point: box.getCenter(new THREE.Vector3()), radius: box.getSize(new THREE.Vector3()).length() / 2 + 6 };
  }, [animals]);
  const scratch = useMemo(() => ({ object: new THREE.Object3D() }), []);
  const motion = MOTION[species];
  const place = (time: number) => {
    const target = mesh.current;
    if (!target) return;
    const { object } = scratch;
    animals.forEach(({ position, yaw, scale, phase }, index) => {
      const t = time + phase;
      object.position.set(position[0], position[1], position[2]);
      object.rotation.set(0, yaw, 0);
      if (motion === 'graze') {
        object.rotation.y = yaw + Math.sin(t * 0.15) * 0.5;
        object.rotation.x = 0.06 + Math.sin(t * 0.6) * 0.05;
      } else if (motion === 'wander') {
        const angle = t * 0.12, radius = 1.2;
        object.position.x += Math.cos(angle) * radius;
        object.position.z += Math.sin(angle) * radius;
        object.rotation.y = -angle;
        object.position.y += Math.abs(Math.sin(t * 3.2)) * 0.04;
      } else if (motion === 'hop') {
        // Bound around a small loop: move during each hop, pause between hops.
        const beat = t * 0.9 / Math.PI, hop = Math.floor(beat), within = beat - hop;
        const step = Math.min(1, within * 2), along = (hop + step) * 0.55;
        object.position.x += Math.cos(along) * 1.6;
        object.position.z += Math.sin(along) * 1.6;
        object.position.y += within < 0.5 ? Math.sin(step * Math.PI) * 0.28 : 0;
        object.rotation.y = -along;
      } else {
        object.position.y += Math.abs(Math.sin(t * 1.4)) * 0.05;
        object.rotation.y = yaw + Math.sin(t * 0.4) * 0.35;
      }
      object.scale.setScalar(scale);
      object.updateMatrix();
      target.setMatrixAt(index, object.matrix);
    });
    target.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => {
    place(0);
    const target = mesh.current;
    if (target) { target.boundingSphere = new THREE.Sphere(center.point.clone(), center.radius); target.frustumCulled = true; }
  });
  useFrame(({ camera, clock }) => {
    const target = mesh.current;
    if (!target) return;
    target.visible = camera.position.distanceTo(center.point) - center.radius < VIEW_RANGE;
    if (target.visible) place(clock.elapsedTime);
  });
  if (!animals.length) return null;
  return <instancedMesh ref={mesh} args={[geometry, undefined, animals.length]} castShadow={shadows} receiveShadow={false}>
    <meshLambertMaterial vertexColors flatShading />
  </instancedMesh>;
});

type Ground = (x: number, z: number, trackY: number, distance: number) => number;
const groundAt = (ground: Ground) => (x: number, z: number) => { const near = nearestTrackPoint(x, z); return ground(x, z, near.point.y, near.distance); };

function useWildlife(build: () => [Species, Animal[]][]) { return useMemo(build, []); } // eslint-disable-line react-hooks/exhaustive-deps

/** Herds for one map: cattle and sheep grazing, deer wandering, rabbits hopping, all beside the road. */
export const RoadsideWildlife = memo(function RoadsideWildlife({ map, low, ground, blocked }: { map: 'alpine' | 'jungle' | 'snow'; low: boolean; ground: Ground; blocked?: (x: number, z: number) => boolean }) {
  const herds = useWildlife(() => {
    const at = groundAt(ground), n = (high: number) => (low ? Math.ceil(high / 2) : high);
    const spot = (seed: number, from: number, to: number, near?: number, far?: number) => roadsideAnimals({ count: 1, seed, from, to, near, far, ground, blocked })[0];
    const herd = (seed: number, from: number, to: number, count: number, spread: number) => { const lead = spot(seed, from, to, 3, 9); return lead ? herdAround({ ...lead, scale: 1.2 }, count, spread, seed + 1, at).filter(({ position }) => nearestTrackPoint(position[0], position[2]).distance > ROAD_WIDTH / 2 + 2) : []; };
    const scatter = (seed: number, count: number, near = 3, far = 10, scale: [number, number] = [1.1, 1.35]) => roadsideAnimals({ count, seed, from: 0.01, to: 0.99, near, far, scale, ground, blocked });
    // A herd near the start, so the first thing you pass is wildlife, then more along the lap.
    if (map === 'alpine') return [
      ['cow', [...herd(11, 0.02, 0.08, n(4), 6), ...herd(12, 0.35, 0.45, n(4), 6), ...herd(16, 0.7, 0.8, n(3), 5)]],
      ['sheep', [...herd(13, 0.15, 0.25, n(6), 5), ...herd(17, 0.55, 0.65, n(5), 5)]],
      ['deer', scatter(14, n(8), 3, 10)],
      ['rabbit', scatter(15, n(12), 2.5, 7, [1.4, 1.7])],
    ];
    if (map === 'jungle') return [
      ['monkey', scatter(21, n(12), 2.5, 7, [1.3, 1.6])],
      ['boar', [...herd(22, 0.02, 0.1, n(3), 4), ...herd(23, 0.4, 0.5, n(3), 4), ...herd(25, 0.75, 0.85, n(3), 4)]],
      ['deer', scatter(24, n(8), 3, 10)],
    ];
    return [
      ['reindeer', [...herd(31, 0.02, 0.08, n(4), 5), ...herd(32, 0.35, 0.45, n(3), 5), ...herd(35, 0.7, 0.8, n(3), 5)]],
      ['fox', scatter(33, n(6), 2.5, 8, [1.3, 1.6])],
      ['snowHare', scatter(34, n(10), 2.5, 7, [1.4, 1.7])],
    ];
  });
  return <>{herds.map(([species, animals]) => <Herd key={species} species={species} animals={animals} shadows={!low} />)}</>;
});
