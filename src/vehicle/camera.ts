import { Vector3 } from 'three';

// Input is the interpolated rigid body centre, 0.58 m above the road.
export function chasePose(p: { x: number; y: number; z: number }, yaw: number,
  out = { position: new Vector3(), target: new Vector3(), fov: 52 }) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  out.position.set(p.x - s * 7.2, p.y + 2.1, p.z - c * 7.2);
  out.target.set(p.x + s * 10, p.y + 0.05, p.z + c * 10);
  out.fov = 52;
  return out;
}
