import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { activeTier } from './renderTier';

export interface Placement {
  position: readonly [number, number, number];
  scale: readonly [number, number, number];
  rotation?: number | readonly [number, number, number];
  color?: string;
}
interface Entry { item: Placement; index: number }

const CELL = 96;

/**
 * Static repeated scenery split into map cells. A single instanced mesh spanning
 * the whole map is never culled, so it was drawn (twice, with shadows) on every
 * frame. Cells let the camera and the shadow light skip anything off-screen,
 * and anything beyond the tier's draw distance is hidden outright.
 */
export function ChunkedInstances({ items, colors, geometry, castShadow = false, receiveShadow = false, children }: {
  items: readonly Placement[];
  colors?: readonly string[];
  geometry?: THREE.BufferGeometry;
  castShadow?: boolean;
  receiveShadow?: boolean;
  children: ReactNode;
}) {
  const cells = useMemo(() => {
    const grouped = new Map<string, Entry[]>();
    items.forEach((item, index) => {
      const key = `${Math.floor(item.position[0] / CELL)}:${Math.floor(item.position[2] / CELL)}`;
      const list = grouped.get(key);
      if (list) list.push({ item, index }); else grouped.set(key, [{ item, index }]);
    });
    return [...grouped.values()];
  }, [items]);
  return <>{cells.map((entries, cell) => <Cell key={`${cell}-${entries.length}`} entries={entries} colors={colors} geometry={geometry} castShadow={castShadow} receiveShadow={receiveShadow}>{children}</Cell>)}</>;
}

function Cell({ entries, colors, geometry, castShadow, receiveShadow, children }: {
  entries: Entry[]; colors?: readonly string[]; geometry?: THREE.BufferGeometry; castShadow: boolean; receiveShadow: boolean; children: ReactNode;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const sphere = useRef(new THREE.Sphere());
  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const object = new THREE.Object3D(), tint = new THREE.Color();
    entries.forEach(({ item, index }, i) => {
      object.position.set(item.position[0], item.position[1], item.position[2]);
      object.scale.set(item.scale[0], item.scale[1], item.scale[2]);
      const rotation = item.rotation ?? 0;
      if (typeof rotation === 'number') object.rotation.set(0, rotation, 0); else object.rotation.set(rotation[0], rotation[1], rotation[2]);
      object.updateMatrix();
      target.setMatrixAt(i, object.matrix);
      const color = item.color ?? (colors ? colors[index % colors.length] : undefined);
      if (color) target.setColorAt(i, tint.set(color));
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
    target.computeBoundingSphere();
    if (target.boundingSphere) sphere.current.copy(target.boundingSphere);
  }, [entries, colors]);
  useFrame(({ camera }) => {
    const target = mesh.current;
    if (target) target.visible = camera.position.distanceTo(sphere.current.center) - sphere.current.radius < activeTier.drawDistance;
  });
  return <instancedMesh ref={mesh} args={[geometry, undefined, entries.length]} castShadow={castShadow} receiveShadow={receiveShadow}>{children}</instancedMesh>;
}
