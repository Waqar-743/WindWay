import type { inventory } from './items';
import * as THREE from 'three';
import type { RapierContext, RapierRigidBody } from '@react-three/rapier';
import { assistSteering } from './assist';
import { driveVelocity, type DrivingInput } from './driving';
import { damaged, takeHit } from './damage';
import { createDrift, endDrift, slide, updateDrift } from './drift';
import type { GameCar } from './config';
import { CHECKPOINT_PROGRESS, nearestTrackPoint, ROAD_WIDTH, TRACK_CLOSED, TRACK_LENGTH, trackFrame } from './track';
import { gridSlot, PLAYER_SLOT } from './grid';
import { surfaceAt, SNOW_HURDLES } from './snowCourse';
import { getDriveableHalfWidth, isBridgeProgress, TRACK_BARRIERS } from './trackBarriers';
import { BOOST_JUMP, jumpSample } from './trackFeatures';

export const PHYSICS_STEP = 1 / 60;
export const RIDE_HEIGHT = 0.58;
export const ROAD_EDGE = ROAD_WIDTH / 2 + 0.05;
export const BODY_HALF_EXTENTS: [number, number, number] = [0.88, 0.2, 2.12];
export const BODY_OFFSET_Y = 0.14;
export type RecoveryReason = 'off-road' | 'fall' | 'water' | 'manual';
type Point = { x: number; y: number; z: number };

export function getRespawnPose(checkpoint: number, initial = false, nearest?: number) {
  const earned = Math.max(0, Math.min(CHECKPOINT_PROGRESS.length - 1, Math.floor(checkpoint)));
  // Start from the last grid slot; recover four metres after an earned
  // gate so the player cannot accidentally earn that gate twice.
  let progress = initial || earned === 0 ? (initial ? gridSlot(PLAYER_SLOT).distance : TRACK_CLOSED ? -7 : 8) / TRACK_LENGTH : CHECKPOINT_PROGRESS[earned] + 4 / TRACK_LENGTH;
  // Avoid spawning inside a new slalom block when checkpoint positions change.
  const nextGate = CHECKPOINT_PROGRESS[earned + 1] ?? 1;
  if (nearest !== undefined && Number.isFinite(nearest)) {
    // Stay within the earned sector, leaving room to cross its next gate.
    progress = Math.max(CHECKPOINT_PROGRESS[earned], Math.min(nearest, nextGate - 5 / TRACK_LENGTH));
    if (!earned && TRACK_CLOSED && nearest > 0.9) progress = 0;
  }
  for (let attempt = 0; !initial && (earned > 0 || nearest !== undefined) && attempt < 8; attempt++) {
    const p = trackFrame(progress).point;
    const blocked = [...TRACK_BARRIERS, ...SNOW_HURDLES].some(wall => {
      const dx = p.x - wall.position[0], dz = p.z - wall.position[2], c = Math.cos(wall.yaw), s = Math.sin(wall.yaw);
      return Math.abs(dx * c - dz * s) < wall.halfExtents[0] + BODY_HALF_EXTENTS[0] + 0.3
        && Math.abs(dx * s + dz * c) < wall.halfExtents[2] + BODY_HALF_EXTENTS[2] + 0.5;
    });
    if (!blocked) break;
    progress = progress + 6 / TRACK_LENGTH < nextGate - 4 / TRACK_LENGTH ? progress + 6 / TRACK_LENGTH : CHECKPOINT_PROGRESS[earned] + 4 / TRACK_LENGTH;
  }
  const frame = trackFrame(progress);
  if (initial) frame.point.addScaledVector(frame.right, gridSlot(PLAYER_SLOT).offset);
  return { ...frame, progress: TRACK_CLOSED ? ((progress % 1) + 1) % 1 : Math.min(1, progress), position: { x: frame.point.x, y: frame.point.y + RIDE_HEIGHT, z: frame.point.z } };
}

export function recoveryReason(p: Point, nearest: ReturnType<typeof nearestTrackPoint>, stuckSeconds: number): RecoveryReason | null {
  if (![p.x, p.y, p.z].every(Number.isFinite) || p.y < -2) return 'fall';
  const outside = nearest.distance > getDriveableHalfWidth(nearest.progress);
  if (TRACK_CLOSED && outside && Math.abs(p.z) < 23 && p.y < 0.4) return 'water';
  if (p.y < nearest.point.y - 0.45) return 'fall';
  if (nearest.distance > getDriveableHalfWidth(nearest.progress) + 5 || stuckSeconds >= 2.5) return 'off-road';
  return null;
}

export function createMotionTools(_rapier: RapierContext['rapier']) {
  return {
    quaternion: new THREE.Quaternion(), euler: new THREE.Euler(0, 0, 0, 'YXZ'),
    drift: createDrift(),
    wall: { x: 0, z: 0, sent: false, turn: 0, heading: 0, along: 0, side: 0, cooldown: 0 },
    jump: { previousDistance: null as number | null, primed: false, boostRemaining: 0, airborne: false, airTime: 0, launchCount: 0 },
  };
}

export function clearMotionState(tools: ReturnType<typeof createMotionTools>) {
  endDrift(tools.drift);
  const wall = tools.wall;
  wall.sent = false; wall.turn = wall.along = wall.side = wall.cooldown = 0;
  Object.assign(tools.jump, { previousDistance: null, primed: false, boostRemaining: 0, airborne: false, airTime: 0, launchCount: 0 });
}

export function resetVehicleBody(body: RapierRigidBody, checkpoint: number, tools?: ReturnType<typeof createMotionTools>, nearest?: number) {
  if (tools) clearMotionState(tools);
  const pose = getRespawnPose(checkpoint, false, nearest);
  body.setTranslation(pose.position, true);
  body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw), true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  return pose;
}

export function readHeading(body: RapierRigidBody, tools: ReturnType<typeof createMotionTools>) {
  const q = body.rotation();
  tools.quaternion.set(q.x, q.y, q.z, q.w);
  return tools.euler.setFromQuaternion(tools.quaternion).y;
}

// Compare only the velocity Rapier received with the one it returned. Player
// controls, item kicks and the separate rival impulses must never count as hits.
export function sentVelocity(tools: ReturnType<typeof createMotionTools>, velocity: { x: number; z: number }) {
  tools.wall.x = velocity.x; tools.wall.z = velocity.z; tools.wall.sent = true;
}

/** Stable arcade ground adhesion, shared by the live game and physics tests. */
export function stepVehicleMotion(body: RapierRigidBody, _world: RapierContext['world'], tools: ReturnType<typeof createMotionTools>, car: GameCar, input: DrivingInput, dt = PHYSICS_STEP, effects?: ReturnType<typeof inventory>, touch = false) {
  const position = body.translation(), velocity = body.linvel();
  const yaw = readHeading(body, tools), sin = Math.sin(yaw), cos = Math.cos(yaw);
  const nearest = nearestTrackPoint(position.x, position.z);
  const surface = surfaceAt(nearest.progress);
  const onRoad = nearest.distance <= getDriveableHalfWidth(nearest.progress);
  const ramp = jumpSample(position, nearest), jump = tools.jump;
  jump.boostRemaining = Math.max(0, jump.boostRemaining - dt);
  const surfaceHeight = nearest.point.y + ramp.height;
  const aboveSurface = position.y - surfaceHeight;
  const supported = onRoad || (!isBridgeProgress(nearest.progress) && nearest.distance <= getDriveableHalfWidth(nearest.progress) + 5);
  let grounded = supported && aboveSurface >= 0.1 && aboveSurface <= RIDE_HEIGHT + 0.65;
  let normalX = -nearest.tangent.x * nearest.tangent.y;
  let normalY = nearest.tangent.x ** 2 + nearest.tangent.z ** 2;
  let normalZ = -nearest.tangent.z * nearest.tangent.y;

  if (ramp.onRamp) {
    const slope = BOOST_JUMP.height / BOOST_JUMP.length;
    normalX -= nearest.tangent.x * slope;
    normalZ -= nearest.tangent.z * slope;
  }

  const wall = tools.wall, dx = wall.x - velocity.x, dz = wall.z - velocity.z;
  const fade = Math.exp(-dt * 18);
  wall.along *= fade; wall.side *= fade;
  wall.cooldown = Math.max(0, wall.cooldown - dt);
  let hit = null;
  if (wall.sent && dx * dx + dz * dz > 0.01) {
    if (effects && !effects.shield && !wall.cooldown) {
      wall.along += dx * sin + dz * cos; wall.side += dx * cos - dz * sin;
      hit = takeHit(effects, wall.along, wall.side);
      if (hit) { wall.cooldown = 0.35; wall.along = wall.side = 0; }
    }
    // Clear the nose before the next overlapping rail joint can catch it.
    const t = nearest.tangent, r = nearest.right;
    const along = wall.x * t.x + wall.z * t.z, across = wall.x * r.x + wall.z * r.z;
    const sideHit = Math.abs(dx * r.x + dz * r.z) > Math.abs(dx * t.x + dz * t.z);
    if (grounded && !jump.airborne && !input.brake && wall.x * sin + wall.z * cos > 0 && !wall.turn) {
      const sign = Math.sign(sideHit ? across : ramp.lateral || across);
      const scrape = sideHit && Math.abs(along) > 3;
      if (scrape || input.throttle) {
        const direction = Math.abs(along) > 3 ? Math.sign(along) : 1;
        // Even a light rub costs speed. Repeatedly leaning on the rail
        // must be slower than carrying a clean line.
        const ahead = scrape ? along * 0.89 : sideHit ? 0 : -3;
        const away = -sign * (scrape ? Math.min(3, Math.abs(across) * 0.45) : 5);
        velocity.x = ahead * t.x + away * r.x; velocity.z = ahead * t.z + away * r.z;
        wall.heading = nearest.yaw + (direction < 0 ? Math.PI : 0) - sign * direction * (sideHit ? 0.09 : 0.52);
        wall.turn = scrape ? 0.3 : 0.55;
        endDrift(tools.drift);
      }
    }
  }
  const forward = velocity.x * sin + velocity.z * cos;
  const lateral = velocity.x * cos - velocity.z * sin;
  const facingForward = sin * nearest.tangent.x + cos * nearest.tangent.z > 0.65;
  let boostStarted = false, launched = false;
  if (ramp.onRamp && ramp.distance > 0.2 && forward > 5 && facingForward && grounded && !jump.primed && !jump.airborne) {
    jump.primed = true; jump.boostRemaining = BOOST_JUMP.boostDuration; boostStarted = true;
  }
  if (jump.primed && !jump.airborne && jump.previousDistance !== null && jump.previousDistance <= BOOST_JUMP.length && jump.previousDistance > BOOST_JUMP.length - 4
    && ramp.distance > BOOST_JUMP.length && ramp.distance < BOOST_JUMP.length + 4 && ramp.withinWidth && forward > 5 && facingForward) {
    jump.airborne = true; jump.airTime = 0; jump.launchCount++; launched = true;
    position.y = Math.max(position.y, nearest.point.y + RIDE_HEIGHT + BOOST_JUMP.height);
    body.setTranslation(position, true);
  }
  if (jump.airborne) {
    jump.airTime += dt;
    const landing = !launched && jump.airTime > 0.15 && velocity.y <= 0 && supported && aboveSurface <= RIDE_HEIGHT + 0.14 && aboveSurface > 0.05;
    if (landing) { jump.airborne = false; jump.airTime = 0; grounded = true; }
    else grounded = false;
  }
  const boosting = jump.boostRemaining > 0 || !!effects?.boost;
  const boostedForward = effects?.boostKick ? Math.min(car.topSpeed * 1.28, Math.max(0, forward) + 11) : boostStarted ? Math.min(car.topSpeed * 1.28, Math.max(BOOST_JUMP.minimumBoostSpeed, forward + BOOST_JUMP.speedGain)) : forward;
  if (effects) effects.boostKick = false;
  const speedLimit = effects?.slow ? Math.max(car.topSpeed * 0.46, forward - 28 * dt) : boosting ? car.topSpeed * 1.28 : Math.max(car.topSpeed * surface.speed, forward - dt * 8);
  const wear = damaged(effects?.broken ?? 0);
  const tuned = { ...car, topSpeed: speedLimit * wear.pace,
    grip: car.grip * surface.grip * wear.grip * (effects?.skid ? 0.07 : 1), braking: car.braking * surface.braking, acceleration: car.acceleration * surface.acceleration * (effects?.boost ? 2.6 : 1), steering: car.steering * surface.steering * wear.steering };
  let wheel = input.steering !== undefined && Number.isFinite(input.steering) ? input.steering : Number(input.left) - Number(input.right);
  const push = updateDrift(tools.drift, input, wheel, Math.hypot(forward, lateral) * Math.sign(forward), grounded && !wall.turn, dt, touch);
  if (touch && grounded && onRoad && !wall.turn && !input.handbrake && !effects?.skid && !effects?.swerve && !effects?.impact) {
    wheel = assistSteering(wheel, forward, yaw, nearest.progress, ramp.lateral, tuned.steering);
  }
  const plain = driveVelocity(push ? Math.max(boostedForward, Math.min(tuned.topSpeed, Math.hypot(forward, lateral) + push)) : boostedForward, push ? lateral * 0.5 : lateral, input, tuned, onRoad, grounded, dt, wheel);
  const driving = tools.drift.direction && grounded
    ? { ...plain, ...slide(tools.drift, boostedForward, lateral, input, tuned, onRoad, dt) } : { ...plain, wheels: plain.steer };
  if (wall.turn) {
    const difference = wall.heading - yaw;
    const angle = Math.atan2(Math.sin(difference), Math.cos(difference));
    if (!grounded || input.brake || Math.abs(angle) < 0.025) wall.turn = 0;
    else {
      wall.turn = Math.max(0, wall.turn - dt);
      driving.yawRate = Math.max(-4, Math.min(4, angle * 14)) + (angle * driving.yawRate > 0 ? driving.yawRate : 0);
      // Let the body rotate over the sliding tyres without bleeding road speed.
      driving.lateral = lateral;
    }
  }
  if (effects?.swerve) { driving.lateral += 34 * dt; driving.yawRate += 0.82; }
  if (effects?.skid) driving.yawRate += Math.sin(effects.skid * 5.4) * 2.8;
  const vx = sin * driving.forward + cos * driving.lateral;
  const vz = cos * driving.forward - sin * driving.lateral;
  let vy = launched ? BOOST_JUMP.launchVelocity : velocity.y;
  if (grounded) {
    // No springy sphere contacts: constrain height smoothly to the actual
    // road plane, keep uphill/downhill velocity, and cancel one gravity step.
    position.y = surfaceHeight + RIDE_HEIGHT;
    body.setTranslation(position, true);
    vy = -(normalX * vx + normalZ * vz) / Math.max(0.1, normalY) + 18 * dt;
  }
  const given = { x: vx, y: vy, z: vz };
  body.setLinvel(given, true);
  sentVelocity(tools, given);
  body.setAngvel({ x: 0, y: driving.yawRate, z: 0 }, true);
  jump.previousDistance = ramp.distance;
  if (!jump.airborne && (ramp.distance < -4 || ramp.distance > BOOST_JUMP.length + 12)) jump.primed = false;
  return {
    hit, position, velocity, yaw, nearest, onRoad, grounded, driving, boosting, boostStarted, launched, surface: surface.kind,
    drifting: grounded && Math.abs(forward) > 5 && (tools.drift.direction !== 0 || (Math.abs(forward) > 8 && Math.abs(lateral) > 2.8)),
    slip: tools.drift.direction ? Math.atan2(driving.lateral, Math.max(0.1, driving.forward)) : 0, driftPush: push,
  };
}
