import { createRoadProbe } from './road';
import { Euler, Vector3 } from 'three';

// Input is the interpolated rigid body centre, 0.58 m above the road.
export function chasePose(p: { x: number; y: number; z: number }, yaw: number,
  out = { position: new Vector3(), target: new Vector3(), fov: 52 }, phoneAspect = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  // Clear the thumb controls and preserve horizontal sight lines in portrait.
  const portrait = phoneAspect > 0 && phoneAspect < 1;
  const distance = portrait ? 9.5 : phoneAspect ? 8.6 : 7.2;
  const height = portrait ? 3.6 : phoneAspect ? 3 : 2.1;
  out.position.set(p.x - s * distance, p.y + height, p.z - c * distance);
  out.target.set(p.x + s * 10, p.y + (phoneAspect ? -0.85 : 0.05), p.z + c * 10);
  out.fov = portrait ? 68 : phoneAspect ? 54 : 52;
  return out;
}

export function createChaseRig() {
  const follow = new Vector3();
  return {
    pose:chasePose(follow,0), follow, heading:new Euler(), road:createRoadProbe(),
    lead:0, slide:0, initialized:false, recovery:0, hood:false, yaw:0, height:0, grade:0,
    roll:0, boost:0, load:0, lastSpeed:0, phase:0, kick:0, kerb:false,
  };
}
