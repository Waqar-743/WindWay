import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Race } from './race';
import { TRACK_LENGTH, trackFrame } from './track';

const colors = { Ball: '#ff553b', Oil: '#281542', Spikes: '#ffcc44', Boost: '#ffd046', Shield: '#5eb5ff' };

function rewardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gold = ctx.createLinearGradient(0, 0, 32, 128);
  gold.addColorStop(0, '#fff5b2'); gold.addColorStop(0.42, '#ffc23c'); gold.addColorStop(1, '#ed6516');
  ctx.fillStyle = gold; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#542619'; ctx.beginPath(); ctx.roundRect(8, 8, 112, 112, 22); ctx.fill();
  ctx.fillStyle = gold; ctx.beginPath(); ctx.roundRect(13, 13, 102, 102, 18); ctx.fill();
  ctx.fillStyle = '#401d12'; ctx.textAlign = 'center'; ctx.font = '900 104px Arial';
  ctx.fillText('?', 64, 102);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function RaceItems({ race }: { race: Race }) {
  const boxes = useRef<THREE.InstancedMesh>(null), cores = useRef<THREE.InstancedMesh>(null);
  const balls = useRef<THREE.InstancedMesh>(null), spikes = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const shields = useRef<THREE.InstancedMesh>(null), flashes = useRef<THREE.InstancedMesh>(null);
  const texture = useMemo(rewardTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const object = useMemo(() => new THREE.Object3D(), []);
  const locations = useMemo(() => race.boxes.map(box => {
    const f = trackFrame(box.distance / TRACK_LENGTH);
    return f.point.addScaledVector(f.right, box.offset);
  }), [race]);
  const tint = useMemo(() => new THREE.Color(), []);
  useFrame(({ camera }) => {
    const batches = [boxes.current!, cores.current!, balls.current!, spikes.current!, rings.current!, shields.current!, flashes.current!];
    for (const mesh of batches) mesh.count = 0;
    const draw = (mesh: THREE.InstancedMesh, color?: string) => {
      object.updateMatrix();
      if (color) mesh.setColorAt(mesh.count, tint.set(color));
      mesh.setMatrixAt(mesh.count++, object.matrix);
    };
    race.boxes.forEach((box, i) => {
      if (box.ready[0] > race.elapsed || camera.position.distanceToSquared(locations[i]) > 170 ** 2) return;
      object.position.copy(locations[i]); object.position.y += 1.13 + Math.sin(race.elapsed * 3 + i) * 0.16;
      object.rotation.set(0, race.elapsed * 1.45 + i, 0.08); object.scale.setScalar(1.36);
      draw(boxes.current!);
      object.position.y = locations[i].y + 0.09;
      object.rotation.set(-Math.PI / 2, 0, 0); object.scale.setScalar(1.04 + 0.1 * Math.sin(race.elapsed * 5));
      draw(cores.current!);
    });
    function place(distance: number, offset: number) {
      const f = trackFrame(distance / TRACK_LENGTH);
      object.position.copy(f.point).addScaledVector(f.right, offset);
      object.rotation.set(-Math.asin(f.tangent.y), f.yaw, 0, 'YXZ');
    }
    for (const e of race.effects) {
      place(e.distance, e.offset);
      if (e.kind === 'Spikes') {
        object.scale.set(0.3, 0.55, 0.3); object.position.y += 0.27;
        const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(object.quaternion);
        object.position.addScaledVector(dir, -1.5);
        for (let i = 0; i < 7; i++) { draw(spikes.current!); object.position.addScaledVector(dir, 0.5); }
      } else {
        const oil = e.kind === 'Oil';
        object.position.y += oil ? 0.08 : 1;
        if (oil) object.scale.set(1.76, 0.07, 2.4); else object.scale.setScalar(0.66);
        draw(balls.current!, colors[e.kind]);
      }
    }
    for (const racer of race.field) {
      if (racer.finish || !(racer.shield || racer.impact || racer.notice || racer.swerve || racer.skid || racer.slow || racer.boost)) continue;
      place(racer.distance, racer.offset);
      object.position.y += racer.height;
      if (racer.shield) {
        object.position.y += 0.58; object.scale.set(1.56, 1.34, 3.32); draw(shields.current!);
        object.position.y -= 0.58;
      }
      if (racer.impact || racer.notice > 1) {
        const age = racer.impact ? 0.42 - racer.impact : 1.45 - racer.notice;
        const center = object.position.clone();
        for (let i = 0; i < 12; i++) {
          const angle = i * Math.PI / 6;
          object.position.copy(center);
          object.position.x += Math.cos(angle) * (1 + age * 5);
          object.position.z += Math.sin(angle) * (1 + age * 5);
          object.position.y += 0.45 + age * (2 + i % 4);
          object.scale.set(0.09, 0.25, 0.09).multiplyScalar(Math.max(0, 1 - age * 2));
          draw(flashes.current!, racer.impact ? '#ff6224' : '#ffe08a');
        }
        object.position.copy(center);
      }
      object.position.y += 0.32 + Math.abs(Math.sin(race.elapsed * 8)) * 0.65;
      object.rotateX(Math.PI / 2); object.scale.set(1.63, 2.98, 1);
      draw(rings.current!, racer.impact ? '#ff5614' : racer.shield ? colors.Shield : racer.swerve ? colors.Ball : racer.skid ? '#ce70ff' : racer.slow ? colors.Spikes : colors.Boost);
    }
    for (const mesh of batches) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });
  return <>
    <instancedMesh ref={boxes} args={[undefined, undefined, locations.length]} frustumCulled={false}>
      <boxGeometry /><meshBasicMaterial map={texture} toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={cores} args={[undefined, undefined, locations.length]} frustumCulled={false}>
      <ringGeometry args={[0.84, 1, 24]} /><meshBasicMaterial color="#ffbb3b" toneMapped={false} side={THREE.DoubleSide} />
    </instancedMesh>
    <instancedMesh ref={flashes} args={[undefined, undefined, 60]} frustumCulled={false}>
      <octahedronGeometry /><meshBasicMaterial toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={shields} args={[undefined, undefined, 5]} frustumCulled={false}>
      <sphereGeometry args={[1, 20, 12]} /><meshBasicMaterial color={colors.Shield} transparent opacity={0.24} depthWrite={false} toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={balls} args={[undefined, undefined, 32]} frustumCulled={false}>
      <sphereGeometry args={[1, 12, 8]} /><meshStandardMaterial roughness={0.23} />
    </instancedMesh>
    <instancedMesh ref={spikes} args={[undefined, undefined, 224]} frustumCulled={false}>
      <coneGeometry args={[1, 1, 6]} /><meshBasicMaterial color={colors.Spikes} />
    </instancedMesh>
    <instancedMesh ref={rings} args={[undefined, undefined, 5]} frustumCulled={false}>
      <torusGeometry args={[1, 0.055, 5, 26]} /><meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  </>;
}
