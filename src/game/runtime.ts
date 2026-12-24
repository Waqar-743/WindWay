import * as THREE from 'three';
export const vehicleFrame = {
  position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0,
  speed: 0, steer: 0, drifting: false, grounded: true, boosting: false, shake: 0,
  /** Angle between where the nose points and where the car is going, while drifting. */
  slip: 0,
  checkpointFlash: 0, resets: 0,
  /** The car as drawn this frame: physics-interpolated, so followers stay in step with it. */
  rendered: null as THREE.Object3D | null,
};

const heading = new THREE.Euler();
/** Smooth position and heading for cameras and lights; raw physics steps judder on 90/120 Hz screens. */
export function renderedVehicle(target: THREE.Vector3) {
  const body = vehicleFrame.rendered;
  if (!body || body.position.lengthSq() < 1) return { position: target.copy(vehicleFrame.position), yaw: vehicleFrame.yaw };
  return { position: target.copy(body.position), yaw: heading.setFromQuaternion(body.quaternion, 'YXZ').y };
}
