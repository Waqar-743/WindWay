import { createRoadProbe } from './road';
import { Euler, Vector3 } from 'three';

// Input is the interpolated rigid body centre, 0.58 m above the road.
export function chasePose(p: { x: number; y: number; z: number }, yaw: number,
  out = { position: new Vector3(), target: new Vector3(), fov: 52 }) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  out.position.set(p.x - s * 7.2, p.y + 2.1, p.z - c * 7.2);
  out.target.set(p.x + s * 10, p.y + 0.05, p.z + c * 10);
  out.fov = 52;
  return out;
}

export function createChaseRig() {
  const follow = new Vector3();
  return {
    pose:chasePose(follow,0), follow, heading:new Euler(), road:createRoadProbe(),
    slide:0, initialized:false, recovery:0, hood:false, yaw:0, height:0, grade:0,
    roll:0, boost:0, load:0, lastSpeed:0, phase:0, kick:0, kerb:false,
  };
}
