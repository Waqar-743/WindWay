import { Object3D, Vector3 } from 'three';
import { roadHalfWidthAt, TRACK_POINTS, TRACK_SEGMENTS, TRACK_LENGTH, TRACK_CLOSED } from '../game/track';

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
  if (object.name === 'race-rival') object.userData.roadY = object.position.y;
  object.rotation.set(-Math.asin(tangent.y),Math.atan2(tangent.x,tangent.z),0,'YXZ');
}

// Sample the same local road frame as the tyre audio. Cache variable widths
// at scene creation, since roadHalfWidthAt can allocate and query the curve.
let layout: typeof TRACK_POINTS | undefined;
let widths: Float32Array;
export function createRoadProbe() {
  if (layout !== TRACK_POINTS) {
    layout = TRACK_POINTS;
    widths = Float32Array.from(layout, (_, i) => roadHalfWidthAt(i / TRACK_SEGMENTS));
  }
  return {
    onKerb:false, offRoad:false, slope:0,
    update(p: Vector3, yaw: number, progress: number) {
      const i = Math.round(progress * TRACK_SEGMENTS) % TRACK_POINTS.length;
      const {point,right,tangent} = TRACK_POINTS[i];
      const side = (p.x-point.x)*right.x + (p.z-point.z)*right.z;
      const edge = Math.abs(side) - widths[i];
      const along = tangent.x*Math.sin(yaw) + tangent.z*Math.cos(yaw);
      this.slope = tangent.y*along;
      this.onKerb = TRACK_CLOSED && Math.abs(Math.abs(edge)-.81*Math.abs(along)) < .42;
      this.offRoad = edge > .5;
    },
  };
}
