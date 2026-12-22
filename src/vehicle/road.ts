import { Object3D, Vector3 } from 'three';
import { TRACK_POINTS, TRACK_SEGMENTS, TRACK_LENGTH, TRACK_CLOSED } from '../game/track';

const tangent = new Vector3();
const right = new Vector3();
export function placeOnRoad(object: Object3D, distance: number, offset: number) {
  const u = distance / TRACK_LENGTH;
  const t = (TRACK_CLOSED ? u - Math.floor(u) : Math.min(1, Math.max(0,u))) * TRACK_SEGMENTS;
  const i = Math.min(TRACK_SEGMENTS - 1, Math.floor(t));
  const a = TRACK_POINTS[i], b = TRACK_POINTS[(i+1) % TRACK_POINTS.length];
  tangent.lerpVectors(a.tangent,b.tangent,t-i).normalize();
  right.set(tangent.z,0,-tangent.x).normalize();
  object.position.lerpVectors(a.point,b.point,t-i).addScaledVector(right,offset);
  object.rotation.set(-Math.asin(tangent.y),Math.atan2(tangent.x,tangent.z),0,'YXZ');
}
