import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ChunkedInstances, type Placement } from './ChunkedInstances';
import { seededRandom, TRACK_LENGTH, trackFrame } from './track';
import { CheckpointGates, JumpRamp, TrackSurface } from './World';

function shopFront(sign: string, wall: string, seed: number) {
  const random = seededRandom(seed);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  function rect(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  }
  rect('#786358', 0, 0, 512, 512);
  for (let y = 0; y < 512; y += 10) {
    for (let x = y % 20 ? -14 : 0; x < 512; x += 28) {
      rect(random() < 0.09 ? '#90503c' : wall, x, y, 27, 9);
      rect('rgba(50,24,14,' + random() * 0.26 + ')', x, y, 27, 9);
    }
  }
  for (const y of [30, 170, 377]) {
    for (let x = 26; x < 490; x += 123) {
      rect('#d7bd95', x, y, 86, 110);
      for (let pane = 0; pane < 4; pane++) {
        const px = x + 6 + pane % 2 * 39, py = y + 6 + Math.floor(pane / 2) * 50;
        rect(random() > 0.87 ? '#c4844a' : '#324043', px, py, 35, 46);
        if (random() < 0.28) {
          ctx.fillStyle = '#100f13'; ctx.beginPath(); ctx.moveTo(px, py);
          ctx.lineTo(px + 18, py + 24); ctx.lineTo(px + 23, py + 9);
          ctx.lineTo(px + 35, py + 46); ctx.lineTo(px, py + 46); ctx.fill();
        }
      }
      rect('#58483e', x - 5, y + 108, 96, 7);
    }
  }
  rect('#49352d', 215, 370, 84, 142); rect('#302522', 223, 378, 68, 134);
  rect('#4a3932', 0, 295, 512, 75); rect('#384d48', 5, 300, 502, 60);
  ctx.fillStyle = '#eccb91'; ctx.textAlign = 'center'; ctx.font = 'bold 50px Georgia';
  ctx.fillText(sign, 256, 347);
  for (let i = 0; i < 4500; i++) rect(i % 2 ? '#eedabb38' : '#36241435', random() * 512, random() * 512, random() * 6, random() * 9);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function OldTown({ low }: { low: boolean }) {
  const shops = useMemo(() => [['GRAND HOTEL', '#b2654e'], ['CAFÉ  1936', '#c5a275'], ['RADIO • TV', '#92a79a'], ['MOTOR WORKS', '#a47861']].map(
    ([sign, wall], i) => ({ texture: shopFront(sign, wall, 18 + i), lots: [] as Placement[] })), []);
  useEffect(() => () => shops.forEach(shop => shop.texture.dispose()), [shops]);
  const details = useMemo(() => {
    const parts: Placement[] = [], random = seededRandom(1946);
    const count = Math.floor(TRACK_LENGTH / 15);
    shops.forEach(shop => { shop.lots.length = 0; });
    for (let i = 0; i < count; i++) {
      const frame = trackFrame(i / count);
      for (const side of [-1, 1]) {
        const at = (x: number, y: number, z: number): [number, number, number] => {
          const p = frame.point.clone().addScaledVector(frame.right, side * x).addScaledVector(frame.tangent, z);
          return [p.x, p.y + y, p.z];
        };
        const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) =>
          parts.push({ position: at(x, y, z), scale: [w, h, d], rotation: frame.yaw, color });
        const height = 10 + random() * 10, setback = 19 + random() * 2;
        shops[Math.floor(random() * shops.length)].lots.push({ position: at(setback, height / 2 - 0.1, 0), scale: [12, height, 14.9], rotation: frame.yaw });
        box(setback, height, 0, 12.6, 0.55, 15.3, '#493d35');
        box(setback + 3, height + 1.1, -4, 1.2, 2.8, 1.2, '#8f523e');
        box(12, 0, 0, 2, 0.23, 15.2, '#a1927e');
        if (i % 2 === 0) {
          box(11.6, 2.3, 5, 0.16, 4.6, 0.16, '#3b3732');
          box(11.6, 4.7, 5, 0.53, 0.76, 0.53, '#ffcf80');
          box(11.6, 5.12, 5, 0.73, 0.13, 0.73, '#483a30');
        }
        if (i % 3 === 1) {
          for (const y of [0.4, 1.28]) box(12, y, 0, 0.11, 0.09, 11, '#8a492d');
          for (let j = -5; j <= 5; j += low ? 1 : 0.5) box(12, 0.8, j, 0.07, 1.52, 0.07, '#704534');
        }
        if ((i + side) % 5 === 0) {
          const paint = random() > 0.5 ? '#784733' : '#697868';
          box(11.9, 0.64, -2, 1.87, 0.78, 4.85, paint);
          box(11.9, 1.24, -2, 1.68, 0.64, 2.66, '#393736');
          box(11.9, 1.6, -2, 1.78, 0.14, 2.77, paint);
          for (const z of [-3.5, -0.5]) box(11, 0.41, z, 0.26, 0.75, 0.79, '#282422');
          for (const z of [-4.45, 0.45]) box(11.9, 0.45, z, 1.96, 0.16, 0.19, '#a39984');
        }
      }
    }
    return parts;
  }, [shops, low]);
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.8, 240]} receiveShadow><planeGeometry args={[1300, 1300]} /><meshStandardMaterial color="#877466" /></mesh>
    {shops.map(({ texture, lots }) => <ChunkedInstances key={texture.uuid} items={lots} castShadow receiveShadow>
      <boxGeometry /><meshStandardMaterial map={texture} roughness={0.96} />
    </ChunkedInstances>)}
    <ChunkedInstances items={details} castShadow={!low}><boxGeometry /><meshLambertMaterial /></ChunkedInstances>
    <TrackSurface /><JumpRamp /><CheckpointGates />
  </>;
}
