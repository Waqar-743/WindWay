import type { BufferGeometry } from 'three';

// A ribbon has two vertices per station. Adjacent sections share their end
// vertices, never a triangle. Keep the rendered road in one draw call.
export function roadSections(road: BufferGeometry) {
  const positions = road.getAttribute('position').array;
  const indices = road.index!.array;
  // Flat roads already have tight vertical bounds.
  if (positions.every((v, i) => i % 3 !== 1 || v === positions[1])) {
    return [[new Float32Array(positions), new Uint32Array(indices)] as [Float32Array, Uint32Array]];
  }
  const sections: [Float32Array, Uint32Array][] = [];
  for (let start = 0; start < indices.length; start += 12 * 6) {
    const end = Math.min(indices.length, start + 12 * 6);
    sections.push([
      new Float32Array(positions.slice(start, end + 6)),
      Uint32Array.from(indices.slice(start, end), i => i - start / 3),
    ]);
  }
  return sections;
}

type Box = { position: number[]; halfExtents: number[] };
type Collider = { setEnabled: (enabled: boolean) => void };

// Only the player's car is a dynamic body. Keep at least 32 m of clearance
// in every direction, including at bridge joints and across hairpins.
export function collisionWindow(boxes: Box[]) {
  let cx = Infinity, cz = Infinity;
  const bounds = boxes.map(({position, halfExtents}) => ({
    x: position[0], z: position[2], range: (48 + Math.hypot(halfExtents[0], halfExtents[2])) ** 2,
  }));
  const refs = boxes.map(() => {
    const slot = { collider: null as Collider | null, enabled: true, bind };
    function bind(collider: Collider | null) {
      slot.collider = collider;
      slot.enabled = true;
      cx = Infinity;
    }
    return slot;
  });
  return {
    refs,
    update(x: number, z: number) {
      if ((cx - x) ** 2 + (cz - z) ** 2 < 16 ** 2) return;
      cx = x; cz = z;
      for (let i = 0; i < bounds.length; i++) {
        const b = bounds[i], slot = refs[i];
        const enabled = (x - b.x) ** 2 + (z - b.z) ** 2 <= b.range;
        if (enabled === slot.enabled || !slot.collider) continue;
        slot.collider.setEnabled(enabled);
        slot.enabled = enabled;
      }
    },
  };
}
