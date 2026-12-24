import { chasePose, createChaseRig } from '../vehicle/camera';
import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, RigidBody, useBeforePhysicsStep, useRapier, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import RaceItems from './RaceItems';
import Rivals from './Rivals';
import Wreckage from '../vehicle/Wreckage';
import { takeHit } from './damage';
import { rumble } from './gamepad';
import { classify, createRace, saveField, updateField } from './race';
import CarVisual, { type CarMotion } from './CarVisual';
import { PAINTS, carById } from './config';
import { CHECKPOINTS, CHECKPOINT_PROGRESS, roadHalfWidthAt, TRACK_CLOSED, TRACK_LENGTH, nearestTrackPoint, trackFrame } from './track';
import { snowDrivingOffset, surfaceAt } from './snowCourse';
import { advanceRaceGate, crossedGate } from './driving';
import { currentMap } from './maps';
import { BODY_HALF_EXTENTS, BODY_OFFSET_Y, createMotionTools, getRespawnPose, PHYSICS_STEP, readHeading, recoveryReason, resetVehicleBody, RIDE_HEIGHT, stepVehicleMotion, type RecoveryReason } from './vehiclePhysics';
import { PLAYER } from './grid';
import { BOOST_JUMP, jumpSample } from './trackFeatures';
import { addEnergy, cancelCharge, createLaunch, LAUNCH, stepLaunch } from './launch';
import { consumeFire, clearInput, drivingInput } from './input';
import { useGame } from './store';
import { vehicleFrame } from './runtime';
import { gameAudio } from '../audio';
import { getUpcomingPaceCallout } from './trackAnalysis';

const testDrive = import.meta.env.DEV && new URLSearchParams(window.location.search).has('testDrive');

export default function Vehicle() {
  const initialRun = useMemo(() => ({ ...useGame.getState().telemetry }), []);
  const race = useMemo(() => createRace(initialRun.elapsed, initialRun.lap, initialRun.checkpoint, useGame.getState().difficulty, initialRun.field), [initialRun]);
  const initialPose = useMemo(() => getRespawnPose(initialRun.checkpoint, initialRun.elapsed === 0 && initialRun.checkpoint === 0), [initialRun]);
  const spawn = initialPose.position;
  const initialPosition: [number, number, number] = [spawn.x, spawn.y, spawn.z];
  const body = useRef<RapierRigidBody>(null); const visual = useRef<THREE.Group>(null);
  const { world, rapier } = useRapier();
  const selectedCar = useGame((state) => state.selectedCar); const paint = useGame((state) => state.paint);
  const resetRequest = useGame((state) => state.resetRequest);
  const car = carById(selectedCar);
  const motion = useRef<CarMotion>({ speed: 0, steer: 0, lean: 0, bounce: 0 });
  const tailLight = useRef<THREE.MeshBasicMaterial>(null);
  const simulation = useRef({ elapsed: initialRun.elapsed, lap: initialRun.lap, checkpoint: initialRun.checkpoint, resets: initialRun.resets, publish: 0, previous: { x: spawn.x, z: spawn.z }, airTime: 0, stuckTime: 0, sent: null as { x: number; z: number } | null, crush: { along: 0, side: 0 }, wasGrounded: true, lastRail: -10, lastCrash: -10, lastHit: -10, topSpeed: 0, driftTime: 0 });
  const vectors = useRef(createMotionTools(rapier));
  const launch = useRef(createLaunch());
  const status = useGame((state) => state.status);
  useEffect(() => { if (status !== 'running') cancelCharge(launch.current); }, [status]);
  const ready = useCallback(() => {
    const game = useGame.getState();
    game.updateTelemetry({ ...game.telemetry, x: initialPose.position.x, z: initialPose.position.z, yaw: initialPose.yaw, progress: initialPose.progress, altitude: initialPose.point.y, surface: surfaceAt(initialPose.progress).kind });
    game.setReady(true); game.beginIntro();
  }, [initialPose]);

  const resetToRoad = useCallback((reason: RecoveryReason = 'manual') => {
    const rb = body.current; if (!rb) return;
    const game = useGame.getState(); if (game.status !== 'running') return;
    const state = simulation.current;
    const { x, z } = rb.translation();
    const near = Number.isFinite(x + z) ? nearestTrackPoint(x, z).progress : undefined;
    const frame = resetVehicleBody(rb, state.checkpoint, vectors.current, reason === 'manual' ? undefined : near);
    // The crew puts the car back in one piece.
    race.player.broken = 0; state.sent = null; state.crush.along = state.crush.side = 0;
    state.previous = { x: frame.point.x, z: frame.point.z }; state.resets++; state.airTime = 0; state.stuckTime = 0; state.wasGrounded = true;
    vehicleFrame.position.set(frame.position.x, frame.position.y, frame.position.z); vehicleFrame.velocity.set(0, 0, 0);
    vehicleFrame.yaw = frame.yaw; vehicleFrame.speed = 0; vehicleFrame.steer = 0; vehicleFrame.shake = 0; vehicleFrame.slip = 0;
    vehicleFrame.drifting = false; vehicleFrame.grounded = true; vehicleFrame.boosting = false; vehicleFrame.resets = state.resets;
    Object.assign(motion.current, { speed: 0, steer: 0, lean: 0, bounce: 0 }); clearInput();
    game.updateTelemetry({ position: race.position, field: saveField(race, game.difficulty), points: race.player.points, held: race.player.held ?? '', speed: 0, elapsed: state.elapsed, lap: state.lap, checkpoint: state.checkpoint, broken: 0, progress: frame.progress, x: frame.position.x, z: frame.position.z, yaw: frame.yaw, drifting: false, airborne: false, boosting: false, resets: state.resets, altitude: frame.point.y, surface: surfaceAt(frame.progress).kind, topSpeed: state.topSpeed, driftTime: state.driftTime, paceNote: null });
    game.beginRecovery(reason, state.checkpoint);
    game.react('Back on the road. You’ve got this.', currentMap.id === 'snow' ? 'snowman' : currentMap.id === 'jungle' ? 'imran' : 'crying-driver'); gameAudio.chime('crash');
  }, []);

  useEffect(() => { if (resetRequest > 0) resetToRoad(); }, [resetRequest, resetToRoad]);
  useEffect(() => {
    vehicleFrame.position.set(...initialPosition); vehicleFrame.yaw = initialPose.yaw;
    vehicleFrame.speed = 0; vehicleFrame.drifting = false; vehicleFrame.grounded = true; vehicleFrame.boosting = false; vehicleFrame.shake = 0; vehicleFrame.resets = initialRun.resets;
  }, []);
  useEffect(() => () => { clearInput(); gameAudio.stop(); }, []);
  useEffect(() => {
    const drawn = visual.current?.parent ?? null;
    vehicleFrame.rendered = drawn;
    return () => { if (vehicleFrame.rendered === drawn) vehicleFrame.rendered = null; };
  }, []);

  useBeforePhysicsStep(() => {
    const game = useGame.getState(); const rb = body.current;
    if (!rb || game.status !== 'running') return;
    const dt = PHYSICS_STEP; const state = simulation.current;
    state.elapsed = Math.max(state.elapsed, game.telemetry.elapsed) + dt;
    let input = drivingInput;
    // Development-only test driver uses the same steering, grip and physics
    // as a player, and still has to cross every physical checkpoint in order.
    if (testDrive) {
      const position = rb.translation(), velocity = rb.linvel(), yaw = readHeading(rb, vectors.current);
      const nearest = nearestTrackPoint(position.x, position.z);
      const forward = velocity.x * Math.sin(yaw) + velocity.z * Math.cos(yaw);
      const targetProgress = nearest.progress + (TRACK_CLOSED ? Math.max(0.014, Math.abs(forward) * 0.00065) : Math.max(14, Math.abs(forward) * 0.8) / TRACK_LENGTH);
      const targetFrame = trackFrame(targetProgress);
      const target = targetFrame.point.clone().addScaledVector(targetFrame.right, snowDrivingOffset(targetProgress));
      const desired = Math.atan2(target.x - position.x, target.z - position.z);
      const error = Math.atan2(Math.sin(desired - yaw), Math.cos(desired - yaw));
      const bend = nearest.tangent.angleTo(trackFrame(nearest.progress + 28 / TRACK_LENGTH).tangent);
      const targetSpeed = !TRACK_CLOSED ? (bend > 0.3 || Math.abs(error) > 0.25 ? 7 : surfaceAt(nearest.progress).kind === 'black-ice' ? 11 : 16) : Math.abs(error) > 0.45 ? 22 : 33;
      input = { throttle: forward < targetSpeed, brake: forward > targetSpeed + 2, left: error > 0.025, right: error < -0.025, handbrake: false };
    }
    // Only a collision changes the speed the car was given on the previous step.
    if (state.sent) {
      const now = rb.linvel(), heading = readHeading(rb, vectors.current), s = Math.sin(heading), c = Math.cos(heading);
      const dx = now.x - state.sent.x, dz = now.z - state.sent.z, crush = state.crush, fade = Math.exp(-dt * 18);
      crush.along = crush.along * fade - (dx * s + dz * c); crush.side = crush.side * fade - (dx * c - dz * s);
      const hit = state.elapsed - state.lastHit > 0.35 ? takeHit(race.player, crush.along, crush.side) : null;
      if (hit) { state.lastHit = state.elapsed; race.hits.push(hit); crush.along = crush.side = 0; vehicleFrame.shake = Math.max(vehicleFrame.shake, Math.min(0.6, hit.force * 0.035)); if (hit.lost) gameAudio.chime('crash'); }
    }
    const { position, velocity, yaw, nearest, grounded, driving, drifting, boosting, boostStarted, launched, surface, slip, driftPush } = stepVehicleMotion(rb, world, vectors.current, car, input, dt, race.player);
    race.player.offset = (position.x - nearest.point.x) * nearest.right.x + (position.z - nearest.point.z) * nearest.right.z;
    const local = race.player, before = rb.linvel();
    local.angle = yaw - nearest.yaw;
    local.height = position.y - nearest.point.y - RIDE_HEIGHT;
    const along = local.speed = before.x * nearest.tangent.x + before.z * nearest.tangent.z;
    const across = local.sideSpeed = before.x * nearest.right.x + before.z * nearest.right.z;
    const offset = local.offset;
    race.fire = consumeFire();
    const pointsBefore = local.points;
    updateField(race, state.elapsed, state.lap, state.checkpoint, nearest.progress);
    for (const hit of race.hits) if (hit.car === local && hit.force > 0 && !hit.felt) { hit.felt = true; rumble(Math.min(1, hit.force / 16)); }
    if (driftPush) { addEnergy(launch.current, 0.04 * driftPush); gameAudio.chime('boost'); }
    if (local.points > pointsBefore) addEnergy(launch.current, LAUNCH.gain.pickup);
    const slipstream = along > 18 && race.rivals.some(rival => {
      const ahead = rival.distance - local.distance;
      return !rival.finish && ahead > 5 && ahead < 18 && Math.abs(rival.offset - offset) < 1.7;
    });
    const release = stepLaunch(launch.current, Boolean(input.boost), drifting, slipstream, dt);
    if (release === 'perfect') { local.boost = Math.max(local.boost, LAUNCH.perfect); local.boostKick = true; gameAudio.chime('boost'); }
    else if (release === 'good') local.boost = Math.max(local.boost, LAUNCH.good);
    const dz = local.distance - nearest.progress * TRACK_LENGTH, dx = local.offset - offset;
    if (dz || dx) {
      position.x += nearest.tangent.x * dz + nearest.right.x * dx;
      position.z += nearest.tangent.z * dz + nearest.right.z * dx;
      rb.setTranslation(position, true);
    }
    if (local.speed !== along || local.sideSpeed !== across) {
      before.x += nearest.tangent.x * (local.speed - along) + nearest.right.x * (local.sideSpeed - across);
      before.z += nearest.tangent.z * (local.speed - along) + nearest.right.z * (local.sideSpeed - across);
      rb.setLinvel(before, true);
      vehicleFrame.shake = 0.42;
    }
    if (local.impact) rb.setAngvel({ x: 0, y: driving.yawRate + local.kick * 5, z: 0 }, true);
    for (const cue of race.cues) gameAudio.chime(cue);
    race.cues.length = 0;
    state.stuckTime = (input.throttle || input.brake) && !input.handbrake && Math.hypot(velocity.x, velocity.z) < 1.2 ? state.stuckTime + dt : 0;
    // A flat end cap can pin the nose before the car has enough speed to steer.
    // Back away once, towards the lane. Leave normal steering and reverse alone.
    if (state.stuckTime >= 0.25 && state.elapsed - state.lastRail < 0.85 && input.throttle && !input.brake && grounded) {
      const side = Math.sign(offset);
      const facing = Math.cos(yaw - nearest.yaw);
      rb.setLinvel({
        x: -side * nearest.right.x * 5 - nearest.tangent.x * facing * 2,
        y: before.y,
        z: -side * nearest.right.z * 5 - nearest.tangent.z * facing * 2,
      }, true);
      state.lastRail = -10;
    }
    const given = rb.linvel(); state.sent = { x: given.x, z: given.z };
    const failure = recoveryReason(position, nearest, state.stuckTime);
    if (failure) { resetToRoad(failure); return; }
    motion.current.speed = driving.forward; motion.current.steer += (driving.wheels - motion.current.steer) * 0.15; motion.current.broken = local.broken;
    motion.current.lean += (-driving.steer * Math.min(0.055, Math.abs(driving.forward) * 0.002) - motion.current.lean) * 0.08;
    vehicleFrame.position.set(position.x, position.y, position.z); vehicleFrame.velocity.set(velocity.x, velocity.y, velocity.z);
    vehicleFrame.yaw = yaw; vehicleFrame.speed = driving.forward; vehicleFrame.steer = driving.steer; vehicleFrame.slip = slip; vehicleFrame.drifting = drifting; vehicleFrame.grounded = grounded; vehicleFrame.boosting = boosting; vehicleFrame.resets = state.resets;
    const kmh = Math.abs(driving.forward) * 3.6;
    if (kmh > state.topSpeed) state.topSpeed = kmh;
    if (drifting) state.driftTime += dt;
    if (boostStarted) { game.react('A little more wild. Boost engaged.'); gameAudio.chime('boost'); }
    if (launched) { game.react('Air mail. Express delivery.', currentMap.id === 'jungle' ? 'toucan' : 'eagle-soaring'); gameAudio.chime('jump'); }
    if (!grounded) state.airTime += dt;
    if (grounded && !state.wasGrounded) {
      if (state.airTime > 0.35) vehicleFrame.shake = Math.min(0.6, state.airTime * 0.2);
      if (state.airTime > 0.6) { game.react('Air mail. Special delivery.', currentMap.id === 'jungle' ? 'tatheer' : 'eagle-soaring'); gameAudio.chime('jump'); }
      state.airTime = 0;
    }
    state.wasGrounded = grounded;
    const gateIndex = TRACK_CLOSED ? (state.checkpoint + 1) % CHECKPOINTS.length : Math.min(CHECKPOINTS.length - 1, state.checkpoint + 1);
    if (crossedGate(state.previous, position, CHECKPOINTS[gateIndex], roadHalfWidthAt(CHECKPOINT_PROGRESS[gateIndex]) + 5.1) && Math.abs(position.y - CHECKPOINTS[gateIndex].point.y) < 3) {
      const next = advanceRaceGate(state.checkpoint, state.lap, currentMap.laps, TRACK_CLOSED, CHECKPOINTS.length);
      const newLap = next.lap !== state.lap;
      state.checkpoint = next.checkpoint; state.lap = next.lap;
      if (next.finished) {
        game.updateTelemetry({ position: race.position, points: race.player.points, speed: kmh, elapsed: state.elapsed, lap: state.lap, checkpoint: state.checkpoint, progress: nearest.progress, x: position.x, z: position.z, yaw, drifting, airborne: false, boosting, resets: state.resets, altitude: nearest.point.y, surface, topSpeed: state.topSpeed, driftTime: state.driftTime, paceNote: null });
        const standings = classify(race, { name: PLAYER, model: car.name, color: paint, paint: PAINTS.find(p => p.hex === paint)?.name ?? paint, time: state.elapsed });
        game.finish(state.elapsed, state.resets, standings); gameAudio.chime('finish'); gameAudio.stop();
      } else {
        vehicleFrame.checkpointFlash = 1; addEnergy(launch.current, LAUNCH.gain.gate);
        gameAudio.chime('checkpoint');
        if (newLap) { race.splits.push(state.elapsed - race.lastLap); race.lastLap = state.elapsed; state.publish = 1; game.react(`Lap ${state.lap} of ${currentMap.laps}. Bring it home!`, 'tatheer'); }
        else if (!TRACK_CLOSED) game.react(state.checkpoint === CHECKPOINTS.length - 2 ? 'The summit is right there. Keep it tidy.' : `Gate ${state.checkpoint}. Higher, colder, a little wilder.`, 'snowman');
        else if (state.checkpoint === 1 || state.checkpoint === 4 || state.checkpoint === 7) game.react(state.checkpoint === 7 ? 'Last stretch. Make it a good one.' : state.checkpoint === 4 ? 'Half a lap. Whole lot of attitude.' : 'That’s the spirit. Keep it rolling.');
      }
    }
    state.previous.x = position.x; state.previous.z = position.z;
    state.publish += dt;
    if (state.publish > (launch.current.charge ? 0.03 : 0.1)) {
      state.publish = 0;
      const pace = getUpcomingPaceCallout(nearest.progress, currentMap.id, driving.forward);
      const { held, skid, swerve, slow, boost } = race.player;
      const effect = local.impact ? 'Contact!' : skid ? 'Skidding' : swerve ? 'Ball hit' : slow ? 'Puncture' :
        local.shield ? 'Shield ' + Math.ceil(local.shield) + 's' : boost ? 'Boost' : '';
      const reward = local.notice ? (local.reward === 'Blocked' ? 'Blocked!' : '+100 · ' + local.reward) : '';
      game.updateTelemetry({ broken: local.broken, energy: launch.current.energy, charge: launch.current.charge, launch: launch.current.result, position: race.position, field: saveField(race, game.difficulty), held: held ?? '', points: local.points, reward, effect, speed: kmh, elapsed: state.elapsed, lap: state.lap, checkpoint: state.checkpoint, progress: nearest.progress, x: position.x, z: position.z, yaw, drifting, airborne: !grounded && state.airTime > 0.1, boosting, resets: state.resets, altitude: nearest.point.y, surface, topSpeed: state.topSpeed, driftTime: state.driftTime, paceNote: pace ? { label: pace.label, detail: pace.detail, kind: pace.kind } : null });
      gameAudio.update(driving.forward, input.throttle, drifting, true, car.topSpeed, boosting);
    }
  });

  useFrame((_, delta) => {
    if (!visual.current) return;
    motion.current.brake = !!(drivingInput.brake || drivingInput.handbrake);
    motion.current.bounce += ((vehicleFrame.grounded ? -Math.min(0.065,vehicleFrame.shake*0.24) : 0.045)-motion.current.bounce)*(1-Math.exp(-delta*18));
    visual.current.position.y = -RIDE_HEIGHT;
    const nearest = nearestTrackPoint(vehicleFrame.position.x, vehicleFrame.position.z);
    const ramp = jumpSample(vehicleFrame.position, nearest);
    const grade = Math.atan2(nearest.tangent.y, Math.hypot(nearest.tangent.x, nearest.tangent.z)) + (ramp.onRamp ? Math.atan2(BOOST_JUMP.height, BOOST_JUMP.length) : 0);
    const pitch = vehicleFrame.grounded ? -grade * Math.cos(vehicleFrame.yaw - nearest.yaw)
      : -THREE.MathUtils.clamp(Math.atan2(vehicleFrame.velocity.y, Math.max(8, Math.abs(vehicleFrame.speed))) * 0.65, -0.16, 0.16);
    visual.current.rotation.x += (pitch - visual.current.rotation.x) * (1 - Math.exp(-delta * (vehicleFrame.grounded ? 12 : 5)));
    if (tailLight.current) {
      const braking = drivingInput.brake || drivingInput.handbrake;
      if (vehicleFrame.boosting) {
        tailLight.current.color.set('#ff522c');
        tailLight.current.opacity = 0.95;
      } else if (braking) {
        tailLight.current.color.set('#ff2a2a');
        tailLight.current.opacity = 1;
      } else {
        tailLight.current.color.set('#ff3b30');
        tailLight.current.opacity = 0.25 + 0.15 * Math.sin(performance.now() * 0.012);
      }
    }
  });

  return <><RaceItems race={race} /><Rivals race={race} /><Wreckage race={race} /><RigidBody
    ref={body} name="player" position={initialPosition} rotation={[0, initialPose.yaw, 0]}
    colliders={false} enabledRotations={[false, true, false]} linearDamping={0.02}
    angularDamping={2} canSleep={false} ccd
    onCollisionEnter={({ other }) => {
      const state = simulation.current;
      if (other.colliderObject?.name === 'roadside' || other.colliderObject?.name === 'wall') state.lastRail = state.elapsed;
      if (other.rigidBodyObject?.name === 'barriers' && Math.abs(vehicleFrame.speed) > 6 && state.elapsed - state.lastCrash > 2) {
        state.lastCrash = state.elapsed; vehicleFrame.shake = 0.35; gameAudio.chime('crash'); useGame.getState().react('The barrier says hello.', currentMap.id === 'snow' ? 'snowman' : currentMap.id === 'jungle' ? 'imran' : 'crying-driver');
      }
    }}
  >
    <CuboidCollider args={BODY_HALF_EXTENTS} position={[0, BODY_OFFSET_Y, 0]} mass={1} friction={0} frictionCombineRule={rapier.CoefficientCombineRule.Min} restitution={0} restitutionCombineRule={rapier.CoefficientCombineRule.Min} />
    <group ref={visual} position={[0, -RIDE_HEIGHT, 0]}>
      <Suspense fallback={null}><CarVisual carId={selectedCar} paint={paint} motion={motion} onReady={ready} /></Suspense>
      {/* F1-style rear rain/brake light indicator */}
      <mesh position={[0, 0.45, -2.88]}>
        <boxGeometry args={[0.14, 0.24, 0.06]} />
        <meshBasicMaterial ref={tailLight} color="#ff3b30" transparent opacity={0.35} toneMapped={false} />
      </mesh>
    </group>
  </RigidBody></>;
}

export function ChaseCamera() {
  const camera = useThree(s=>s.camera);
  const rig = useMemo(createChaseRig,[]);
  useFrame((_,delta)=>{
    const {settings,cameraMode,status,page,telemetry} = useGame.getState();
    if(status==='intro'||page==='results'){rig.initialized=false;return;}
    const {rendered,grounded,resets} = vehicleFrame;
    // Follow the interpolated pose without allocating a fresh pose each frame.
    const interpolated = rendered && rendered.position.lengthSq()>=1;
    const p = rig.follow.copy(interpolated ? rendered.position : vehicleFrame.position);
    const yaw = interpolated ? rig.heading.setFromQuaternion(rendered.quaternion,'YXZ').y : vehicleFrame.yaw;
    const hood = cameraMode==='hood';
    const snap = !rig.initialized || rig.recovery!==resets || rig.hood!==hood || status==='countdown';
    const dt = Math.min(delta,.06);
    const animate = !settings.reducedMotion && settings.effects && !hood && !snap;
    const speed = Math.abs(vehicleFrame.speed);
    const pace = THREE.MathUtils.smoothstep(speed,2,55);
    rig.road.update(p,yaw,telemetry.progress);

    // Keep translation locked to the car. Give the boom a little inertia,
    // but let the lens lead it around the bend, even across the +/-pi seam.
    const turn = Math.atan2(Math.sin(yaw-rig.yaw),Math.cos(yaw-rig.yaw));
    const lag = animate ? THREE.MathUtils.clamp(turn*Math.exp(-dt*(7+settings.sensitivity*3)),-.15,.15) : 0;
    rig.yaw = yaw-lag;
    rig.height += (p.y-rig.height)*(snap ? 1 : 1-Math.exp(-dt*16));
    rig.grade += (rig.road.slope-rig.grade)*(snap ? 1 : 1-Math.exp(-dt*6));
    // Look into the slide, so the car hangs across the screen while it drifts.
    rig.slide += ((animate ? vehicleFrame.slip*.55 : 0)-rig.slide)*(snap ? 1 : 1-Math.exp(-dt*5));
    const {position,target,fov} = chasePose(p,rig.yaw+rig.slide,rig.pose);
    const s=Math.sin(yaw), c=Math.cos(yaw);
    const kerb = grounded && rig.road.onKerb;
    if(animate){
      const decel = (rig.lastSpeed-speed)/Math.max(dt,.008);
      const load = grounded ? THREE.MathUtils.clamp(decel/24,-.56,1) : 0;
      rig.load += (load-rig.load)*(1-Math.exp(-dt*8));
      rig.boost += (Number(vehicleFrame.boosting)-rig.boost)*(1-Math.exp(-dt*8));
      rig.roll += (vehicleFrame.steer*pace*.011-rig.roll)*(1-Math.exp(-dt*5));
      rig.kick = Math.max(rig.kick*Math.exp(-dt*12),vehicleFrame.shake,kerb&&!rig.kerb ? .20*pace : 0);
      rig.phase += dt*(52+19*pace);
    }else{
      rig.load=rig.boost=rig.roll=rig.kick=0;
    }
    vehicleFrame.shake *= Math.exp(-dt*7);
    rig.kerb=kerb; rig.lastSpeed=speed;
    if(hood){
      position.set(p.x+s*1.4,p.y+1.4,p.z+c*1.4);
      target.set(p.x+s*12,p.y+.5+rig.grade*10,p.z+c*12);
    }else{
      const vibration = animate ? pace*(kerb ? .016 : .006) : 0;
      const lateral = vibration*Math.sin(rig.phase*.81);
      const heave = vibration*(Math.sin(rig.phase)+.45*Math.sin(rig.phase*1.57));
      const travel = .24*rig.boost-.115*rig.load+.19*rig.kick;
      position.x += c*lateral-s*travel;
      position.z -= s*lateral+c*travel;
      position.y += rig.height-p.y-rig.grade*6.5+heave+.22*rig.kick-.065*rig.load;
      const look=yaw-.26*lag+rig.slide;
      target.set(p.x+10*Math.sin(look),rig.height+.05+rig.grade*9-.22*rig.load,p.z+10*Math.cos(look));
    }
    rig.initialized=true; rig.hood=hood; rig.recovery=resets;
    camera.position.copy(position);
    camera.lookAt(target); camera.rotateZ(rig.roll);
    if(camera instanceof THREE.PerspectiveCamera){
      const goal = fov+(animate ? pace*7+rig.boost*3 : 0);
      if(Math.abs(camera.fov-goal)>.01){
        camera.fov += (goal-camera.fov)*(snap?1:1-Math.exp(-dt*5)); camera.updateProjectionMatrix();
      }
    }
  });
  return null;
}
export { DrivingEffects } from '../vehicle/Effects';
