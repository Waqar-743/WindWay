import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import type { Race } from '../game/race';
import { PART } from '../game/damage';
import { vehicleFrame } from '../game/runtime';
import { activeTier } from '../game/renderTier';
import { useGame } from '../game/store';
import { nearestTrackPoint } from '../game/track';
import { receiveWorldLight } from '../world/light';
import { placeOnRoad } from './road';

/** Middle of each part on the car, which is also the point it tumbles around. */
const CENTRE: Record<number, T.Vector3> = {
  [PART.frontLeft]: new T.Vector3(0.6, 0.28, 2.3), [PART.frontRight]: new T.Vector3(-0.6, 0.28, 2.3), [PART.rear]: new T.Vector3(0, 0.75, -2.65),
};
const LIFE = 7;
const loose: { pieces: T.Mesh[]; car: T.Matrix4; part: number; speed: number }[] = [];
/** Called by a car when a wing breaks off; the piece is thrown on the next picture. */
export function shed(pieces: T.Mesh[], car: T.Matrix4, part: number, speed: number) {
  if (loose.length < 12) loose.push({ pieces, car: car.clone(), part, speed });
}

/** The road under a crash is close enough to a flat slope for the second or two that parts fly. */
class Ground {
  y = 0; x = 0; z = 0; sx = 0; sz = 0;
  constructor(at: T.Vector3) {
    const { point, tangent } = nearestTrackPoint(at.x, at.z), flat = Math.max(0.2, tangent.x ** 2 + tangent.z ** 2);
    this.x = point.x; this.y = point.y; this.z = point.z;
    this.sx = tangent.x * tangent.y / flat; this.sz = tangent.z * tangent.y / flat;
  }
  height(p: T.Vector3) { return this.y + (p.x - this.x) * this.sx + (p.z - this.z) * this.sz; }
}
interface Flying { p: T.Vector3; v: T.Vector3; q: T.Quaternion; axis: T.Vector3; spin: number; life: number; ground: Ground; rest: number }
const spin = new T.Quaternion();
/** Falls, bounces and slides to a stop. */
function fly(f: Flying, dt: number) {
  f.life -= dt;
  f.v.y -= 18 * dt;
  f.p.addScaledVector(f.v, dt);
  const floor = f.ground.height(f.p) + f.rest;
  if (f.p.y < floor) {
    f.p.y = floor;
    f.v.y = f.v.y < -1.4 ? -f.v.y * 0.34 : 0;
    const drag = Math.exp(-dt * 60 * 0.09); f.v.x *= drag; f.v.z *= drag; f.spin *= Math.exp(-dt * 60 * 0.13);
  }
  if (f.spin > 0.02) f.q.premultiply(spin.setFromAxisAngle(f.axis, f.spin * dt));
}
const random = (size: number) => (Math.random() - 0.5) * 2 * size;

function wreckage(race: Race) {
  const group = new T.Group();
  // Bent, uneven splinters look like torn carbon from any side.
  const splinter = new T.BufferGeometry();
  splinter.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, -0.4, 0.55, 0.05, -0.1, -0.1, 0.12, 0.6, 0.55, 0.05, -0.1, 0.35, -0.1, 0.5, -0.1, 0.12, 0.6], 3));
  splinter.computeVertexNormals();
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  material.customProgramCacheKey = () => 'splinters';
  material.onBeforeCompile = receiveWorldLight;
  const limit = 90;
  const shards = new T.InstancedMesh(splinter, material, limit);
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shards.instanceColor = new T.InstancedBufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage);
  shards.count = 0; shards.frustumCulled = false; shards.visible = false;
  group.add(shards);
  const chips: (Flying & { size: number; color: T.Color })[] = [];
  const wings: (Flying & { object: T.Group })[] = [];
  const o = new T.Object3D(), at = new T.Vector3(), forward = new T.Vector3(), place = new T.Object3D();

  function throwWing({ pieces, car, part, speed }: typeof loose[number]) {
    const object = new T.Group(), centre = CENTRE[part];
    for (const piece of pieces) { piece.position.sub(centre); piece.castShadow = activeTier.richMaterials; object.add(piece); }
    const p = centre.clone().applyMatrix4(car), q = new T.Quaternion().setFromRotationMatrix(car);
    forward.set(0, 0, 1).applyQuaternion(q);
    const side = part === PART.frontLeft ? 1 : part === PART.frontRight ? -1 : random(1);
    // Whatever was hit throws the front wing back past the car, where the driver sees it.
    const v = new T.Vector3(side * (3 + Math.random() * 2), 5 + Math.random() * 2.4, 0).applyQuaternion(q).addScaledVector(forward, speed * 0.42 - (part === PART.rear ? 0 : 3));
    wings.push({ object, p, v, q, axis: new T.Vector3(random(1), random(0.5), random(1)).normalize(), spin: 5 + Math.random() * 5, life: LIFE, ground: new Ground(p), rest: 0.13 });
    group.add(object);
    if (wings.length > 6) group.remove(wings.shift()!.object);
  }

  function burst(hit: Race['hits'][number]) {
    const rival = race.rivals.find((r) => r === hit.car);
    let yaw = vehicleFrame.yaw, speed = vehicleFrame.speed;
    if (rival) { placeOnRoad(place, rival.distance, rival.offset); at.copy(place.position); yaw = place.rotation.y + rival.angle; speed = rival.speed; }
    else { at.copy(vehicleFrame.position); at.y -= 0.58; }
    if (at.distanceToSquared(vehicleFrame.position) > 90 ** 2) return;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    // The point on the car's outline that was hit.
    const z = 2.5 * Math.sign(hit.along) * (Math.abs(hit.along) > Math.abs(hit.side) * 0.35 ? 1 : 0.4), x = Math.max(-0.9, Math.min(0.9, hit.side * 0.15));
    at.x += s * z + c * x; at.z += c * z - s * x;
    const ground = new Ground(at), paint = new T.Color(rival?.color ?? useGame.getState().paint);
    const amount = Math.round(Math.min(26, 4 + hit.force * 1.1 + (hit.lost ? 8 : 0)) * (activeTier.detail >= 2 ? 0.35 : activeTier.richMaterials ? 1 : 0.55));
    for (let i = 0; i < amount; i++) {
      const out = random(5.5), ahead = speed * (0.1 + Math.random() * 0.5) - Math.sign(hit.along) * (1 + Math.random() * 5);
      if (chips.length >= limit) chips.shift();
      chips.push({
        p: new T.Vector3(at.x + random(0.5), at.y + 0.2 + Math.random() * 0.4, at.z + random(0.5)),
        v: new T.Vector3(s * ahead + c * out, 2.2 + Math.random() * 5.5, c * ahead - s * out),
        q: new T.Quaternion().random(), axis: new T.Vector3(random(1), random(1), random(1)).normalize(), spin: 6 + Math.random() * 14,
        life: 2.6 + Math.random() * 2.2, ground, rest: 0.03, size: 0.12 + Math.random() ** 2 * 0.34,
        color: i % 3 ? new T.Color(0x15181d) : paint,
      });
    }
  }

  return {
    group,
    update(delta: number) {
      const { settings, status } = useGame.getState();
      const show = settings.effects && !settings.reducedMotion;
      if (status !== 'running' && status !== 'recovering') { loose.length = 0; race.hits.length = 0; if (status !== 'paused' || !show) return; }
      if (!race.hits.length && !loose.length && !wings.length && !chips.length) return;
      if (show) { race.hits.forEach(burst); loose.forEach(throwWing); }
      race.hits.length = loose.length = 0;
      const dt = Math.min(0.05, delta);
      for (let i = wings.length - 1; i >= 0; i--) {
        const wing = wings[i]; fly(wing, dt);
        if (wing.life <= 0) { group.remove(wing.object); wings.splice(i, 1); continue; }
        wing.object.position.copy(wing.p); wing.object.quaternion.copy(wing.q); wing.object.scale.setScalar(Math.min(1, wing.life * 2));
      }
      for (let i = chips.length - 1; i >= 0; i--) { fly(chips[i], dt); if (chips[i].life <= 0) chips.splice(i, 1); }
      shards.count = chips.length; shards.visible = chips.length > 0;
      if (!shards.visible) return;
      chips.forEach((chip, i) => {
        o.position.copy(chip.p); o.quaternion.copy(chip.q); o.scale.setScalar(chip.size * Math.min(1, chip.life * 3)); o.updateMatrix();
        shards.setMatrixAt(i, o.matrix); shards.setColorAt(i, chip.color);
      });
      shards.instanceMatrix.needsUpdate = true; shards.instanceColor!.needsUpdate = true;
    },
    dispose() { loose.length = 0; splinter.dispose(); material.dispose(); shards.dispose(); },
  };
}

/** Everything that comes off the cars: wings that tumble down the road and a spray of splinters. */
export default function Wreckage({ race }: { race: Race }) {
  const parts = useMemo(() => wreckage(race), [race]);
  useEffect(() => () => parts.dispose(), [parts]);
  useFrame((_, delta) => parts.update(delta));
  return <primitive object={parts.group} />;
}
