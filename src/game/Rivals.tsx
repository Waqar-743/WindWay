import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TRACK_LENGTH, trackFrame } from './track';
import type { Race } from './race';

import CarVisual from './CarVisual';
import { GAME_CARS } from './config';

function Rival({ driver, index }: { driver: Race['rivals'][number]; index: number }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef({ speed: 0, steer: 0, lean: 0, bounce: 0 });
  const nameplate = useRef<THREE.Sprite>(null);
  const label = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 72;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#111b29'; ctx.fillRect(0, 0, 256, 72);
    ctx.fillStyle = driver.color; ctx.fillRect(0, 64, 256, 8);
    ctx.fillStyle = 'white'; ctx.textAlign = 'center'; ctx.font = 'bold 46px sans-serif';
    ctx.fillText(driver.name, 128, 49);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [driver]);
  useEffect(() => () => { label.dispose(); }, [label]);
  useFrame(({ camera }) => {
    const car = group.current!;
    car.visible = !driver.finish;
    if (!car.visible) return;
    const t = driver.distance / TRACK_LENGTH, frame = trackFrame(t);
    car.position.copy(frame.point).addScaledVector(frame.right, driver.offset);
    car.position.y += driver.height;
    car.rotation.set(-Math.asin(frame.tangent.y), frame.yaw + driver.angle, driver.kick * 0.22, 'YXZ');
    const distance = camera.position.distanceTo(car.position);
    car.visible = distance < 130;
    motion.current.speed = driver.speed;
    const scale = THREE.MathUtils.clamp(distance * 0.09, 2.5, 9);
    nameplate.current!.visible = distance > 9;
    nameplate.current!.scale.set(scale, scale * 0.28, 1);
  });
  return <group ref={group} name="race-rival">
    <mesh position={[0, 0.053, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.2, 2.85, 1]}>
      <circleGeometry args={[1, 18]} /><meshBasicMaterial color="#171319" transparent opacity={0.45} depthWrite={false} />
    </mesh>
    <CarVisual carId={GAME_CARS[index % 2].id} paint={driver.color} motion={motion} rival />
    {/* Each team has its own rear aero profile and contrasting wing stripe. */}
    <group position={[0, 0.98, -2.38]}>
      <mesh rotation={[0.06 + index * 0.055, 0, 0]}>
        <boxGeometry args={[1.52 + 0.09 * index, 0.12, 0.38]} />
        <meshStandardMaterial color={driver.color} emissive={driver.color} emissiveIntensity={0.34} />
      </mesh>
      {[-1, 1].map(side => <mesh key={side} position={[side * (0.72 + index * 0.045), -0.11, 0]}>
        <boxGeometry args={[0.07, 0.29 + index * 0.06, 0.46]} />
        <meshStandardMaterial color={index < 2 ? '#171925' : '#f8f5e9'} />
      </mesh>)}
    </group>
    <sprite ref={nameplate} position={[0, 2.5, 0]}><spriteMaterial map={label} toneMapped={false} /></sprite>
  </group>;
}

export default function Rivals({ race }: { race: Race }) {
  return <>{race.rivals.map((driver, i) => <Rival key={driver.name} driver={driver} index={i} />)}</>;
}
