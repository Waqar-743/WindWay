import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { build } from 'esbuild';

const load = async (contents) => {
  const bundle = await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"' }, loader: { '.mp3': 'empty', '.webp': 'empty' } });
  return import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
};
const game = await load(`
  export * from './src/game/drift'; export * from './src/game/damage'; export * from './src/game/driving';
  export * from './src/game/config'; export * from './src/game/race'; export { resolveContacts } from './src/game/contacts';
  export * from './src/game/gamepad'; export * from './src/game/track'; export * from './src/game/maps';
  export * from './src/game/trackBarriers'; export * from './src/game/trackFeatures'; export * from './src/game/snowCourse';
  export * from './src/game/vehiclePhysics'; export * from './src/game/assist'; export * from './src/vehicle/camera';`);
const { createDrift, updateDrift, slide, DRIFT, driveVelocity, takeHit, damaged, PART, FRONT, CRUSH, GAME_CARS, createRace, resolveContacts, readPad, stickCurve } = game;
let checks = 0;
const check = (name, run) => { run(); checks++; console.log('PASS ' + name); };
const dt = 1 / 60, held = { throttle: true, brake: false, left: false, right: false, handbrake: true };

/** Drives in open space with the same rules as the game and reports the path of the car. */
function drive(car, steerAt, seconds, { start = 34, handbrake = () => true } = {}) {
  const state = createDrift();
  let yaw = 0, vx = 0, vz = start, course = 0, push = 0, widest = 0;
  for (let t = 0; t < seconds; t += dt) {
    const s = Math.sin(yaw), c = Math.cos(yaw), forward = vx * s + vz * c, lateral = vx * c - vz * s;
    const input = { ...held, handbrake: handbrake(t), steering: steerAt(t) };
    const kick = updateDrift(state, input, steerAt(t), Math.hypot(forward, lateral) * Math.sign(forward), true, dt);
    push = Math.max(push, kick);
    const next = state.direction ? slide(state, forward, lateral, input, car, true, dt) : driveVelocity(kick ? Math.hypot(forward, lateral) + kick : forward, lateral, input, car, true, true, dt);
    const before = Math.atan2(vx, vz);
    vx = s * next.forward + c * next.lateral; vz = c * next.forward - s * next.lateral;
    const after = Math.atan2(vx, vz); course += Math.atan2(Math.sin(after - before), Math.cos(after - before));
    yaw += next.yawRate * dt;
    if (state.direction) widest = Math.max(widest, Math.abs(Math.atan2(next.lateral, next.forward)));
    assert([vx, vz, yaw].every(Number.isFinite));
  }
  return { speed: Math.hypot(vx, vz), course, push, widest, slip: Math.atan2(vx * Math.cos(yaw) - vz * Math.sin(yaw), vx * Math.sin(yaw) + vz * Math.cos(yaw)), state };
}
for (const car of GAME_CARS) {
  check(`${car.name}: a held drift stays at a steady angle and never spins`, () => {
    for (const steer of [1, -1]) {
      const run = drive(car, () => steer, 6);
      assert(run.widest < 0.75, `widest angle ${run.widest}`);
      assert(Math.abs(run.slip) > 0.45, `slip ${run.slip}`);
      assert.equal(Math.sign(run.course), steer); assert(run.speed > 22, `speed ${run.speed}`);
    }
  });
  check(`${car.name}: steering shapes the drift`, () => {
    const after = (steer) => drive(car, (t) => (t < 0.4 ? 1 : steer), 2.5).course;
    const [open, neutral, tight] = [after(-1), after(0), after(1)];
    assert(open > 0 && open < neutral * 0.7 && neutral < tight * 0.8, [open, neutral, tight].join());
  });
  check(`${car.name}: letting go straightens the car and gives a push`, () => {
    const run = drive(car, (t) => (t < 1.6 ? 1 : 0), 2.6, { handbrake: (t) => t < 1.6 });
    assert(run.push >= DRIFT.push && run.push <= DRIFT.maxPush); assert(Math.abs(run.slip) < 0.08, `slip ${run.slip}`);
    assert.equal(run.state.direction, 0);
  });
}
check('a tap gives no push, and a slow car does not drift', () => {
  assert.equal(drive(GAME_CARS[0], () => 1, 1, { handbrake: (t) => t < 0.3 }).push, 0);
  const slow = createDrift(); updateDrift(slow, held, 1, 5, true, dt); assert.equal(slow.direction, 0);
  updateDrift(slow, held, 0, 30, true, dt); assert.equal(slow.direction, 0, 'Drift needs a direction');
});
const intact = () => ({ broken: 0, shield: 0 });
check('small touches are free, harder ones take one side, then the whole front wing', () => {
  assert.equal(takeHit(intact(), 3, 1), null);
  assert.equal(takeHit(intact(), CRUSH.mark + 0.5, 0).lost, 0);
  assert.equal(takeHit(intact(), 8, 2).lost, PART.frontLeft);
  assert.equal(takeHit(intact(), 3, -9).lost, PART.frontRight);
  assert.equal(takeHit(intact(), 18, 0).lost, FRONT);
  assert.equal(takeHit(intact(), -12, 0).lost, PART.rear);
});
check('a part breaks once, and a shield prevents damage', () => {
  const car = intact(); takeHit(car, 8, 2);
  assert.equal(takeHit(car, 8, 2).lost, 0); assert.equal(takeHit(car, 20, 0).lost, PART.frontRight); assert.equal(car.broken, FRONT);
  assert.equal(takeHit({ broken: 0, shield: 2 }, 30, 0), null);
});
check('damage makes the car worse but always leaves it raceable', () => {
  const all = damaged(FRONT | PART.rear), none = damaged(0);
  assert.deepEqual(none, { steering: 1, grip: 1, pace: 1 });
  for (const key of Object.keys(all)) assert(all[key] < 1 && all[key] > 0.75, key);
});
check('running into the car ahead breaks its rear and your nose', () => {
  const race = createRace(0, 1, 0, 'Medium'), other = race.rivals[0];
  race.field.forEach((car, i) => { car.distance = 200 + i * 60; car.offset = 0; });
  race.player.distance = 100; other.distance = 105.5; race.player.offset = other.offset = 0; race.player.speed = 40; other.speed = 18;
  resolveContacts(race, dt);
  assert.equal(race.player.broken, FRONT); assert.equal(other.broken, PART.rear); assert.equal(race.hits.length, 2);
});
check('a gentle nudge and side-by-side rubbing break nothing', () => {
  const race = createRace(0, 1, 0, 'Medium'), other = race.rivals[0];
  race.field.forEach((car, i) => { car.distance = 200 + i * 60; car.offset = 0; });
  race.player.distance = 100; other.distance = 105.5; race.player.speed = 30; other.speed = 27;
  resolveContacts(race, dt); assert.equal(race.player.broken + other.broken, 0);
  other.distance = 100; other.offset = 1.8; race.player.offset = 0; race.player.speed = 40; other.speed = 20; race.player.impact = other.impact = 0;
  resolveContacts(race, dt); assert.equal(race.player.broken + other.broken, 0);
});
const pad = (down, axes = [0, 0]) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: Number(down.includes(i)) })) });
check('controller buttons, triggers and stick map to the car', () => {
  assert.deepEqual(readPad(pad([])), { actions: [], steering: undefined });
  assert.deepEqual(readPad(pad([7, 0, 5])).actions, ['throttle', 'handbrake', 'boost']);
  assert(readPad(pad([], [-1, 0])).steering === 1, 'Left is positive');
  assert.equal(stickCurve(0.1), 0); assert.equal(stickCurve(1), 1); assert(stickCurve(0.4) < 0.4);
});

const require = createRequire(import.meta.url);
const R = createRequire(require.resolve('@react-three/rapier'))('@dimforge/rapier3d-compat');
await R.init();
const rotation = yaw => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
const gas = { ...held, handbrake: false };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function fixture() {
  const world = new R.World({ x: 0, y: -18, z: 0 }); world.timestep = dt;
  // Height is constrained by stepVehicleMotion. Stream nearby solid obstacles
  // into Rapier so the long climb needn't step thousands of distant boxes.
  const boxes = [...game.TRACK_BARRIERS, ...game.BRIDGE_DECK_SEGMENTS, ...game.SNOW_HURDLES];
  const active = new Map();
  let centre;
  function step() {
    const p = body.translation();
    if (!centre || Math.hypot(p.x - centre.x, p.z - centre.z) > 24) {
      centre = p;
      for (const box of boxes) {
        const [x, , z] = box.position;
        const near = (x - p.x) ** 2 + (z - p.z) ** 2 < 48 ** 2;
        if (near && !active.has(box)) {
          active.set(box, world.createCollider(R.ColliderDesc.cuboid(...box.halfExtents).setTranslation(...box.position).setRotation(rotation(box.yaw))));
        } else if (!near && active.has(box)) {
          world.removeCollider(active.get(box), false); active.delete(box);
        }
      }
    }
    world.step();
  }
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().enabledRotations(false, true, false)
    .setLinearDamping(0.02).setAngularDamping(2).setCanSleep(false).setCcdEnabled(true));
  world.createCollider(R.ColliderDesc.cuboid(...game.BODY_HALF_EXTENTS).setTranslation(0, game.BODY_OFFSET_Y, 0)
    .setMass(1).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min), body);
  const tools = game.createMotionTools(R);
  function place(position, yaw, speed = 0) {
    game.clearMotionState(tools);
    body.setTranslation(position, true); body.setRotation(rotation(yaw), true);
    body.setLinvel({ x: speed * Math.sin(yaw), y: 0, z: speed * Math.cos(yaw) }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  return { world, body, tools, place, advance: step };
}

game.activateMap('alpine');
check('glances slide, steep hits cost speed and a pinned nose comes free', () => {
  const { world, body, tools, place, advance } = fixture();
  const rail = game.TRACK_BARRIERS.find(b => b.kind === 'bridge' && b.side === 1 && Math.abs(b.position[2]) < 3);
  for (const [angle, min, max, shield = 0] of [[10, 0.8, 0.98], [20, 0.72, 0.96], [40, 0.3, 0.8], [90, 0, 0.25], [90, 0, 0.25, 1]]) {
    const yaw = rail.yaw + angle * Math.PI / 180;
    const p = new Vector3(...rail.position).addScaledVector(new Vector3(Math.cos(rail.yaw), 0, -Math.sin(rail.yaw)), -rail.halfExtents[0]);
    p.addScaledVector(new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), -11);
    p.y = game.nearestTrackPoint(p.x, p.z).point.y + game.RIDE_HEIGHT;
    place(p, yaw, 130 / 3.6);
    let hit, kept, free, impact;
    const local = game.createRace(0, 1, 0, 'Easy').player; local.shield = shield;
    for (let step = 0; step < 180; step++) {
      game.stepVehicleMotion(body, world, tools, GAME_CARS[0], gas, dt, local);
      const velocity = body.linvel();
      advance();
      const now = body.linvel(), speed = Math.hypot(now.x, now.z);
      if (hit === undefined && Math.hypot(now.x - velocity.x, now.z - velocity.z) > 0.5) {
        hit = step; impact = Math.hypot(velocity.x, velocity.z);
      }
      if (step === hit + 30) {
        kept = speed / impact;
        if (angle === 90) assert.equal(local.broken & FRONT, shield ? 0 : FRONT);
        if (angle === 10) assert.equal(local.broken, 0);
      }
      if (step > hit && !free && game.nearestTrackPoint(body.translation().x, body.translation().z).distance < 5 && speed > 3) free = (step - hit) * dt;
    }
    assert(kept > min && kept < max && free < 0.8, 'angle ' + angle + ', fraction ' + kept + ', free ' + free);
    console.log(shield ? 'Shielded rail' : 'Rail', angle, (kept * 100).toFixed(1) + '% kept after 0.5s, clear in', free.toFixed(2) + 's');
  }
  world.free();
});

check('phone view frames the rear wheels and both edges of the bend ahead', () => {
  for (const aspect of [844 / 390, 390 / 844]) {
    const { position, target, fov } = game.chasePose(new Vector3(0, game.RIDE_HEIGHT, 0), 0, undefined, aspect);
    const camera = new PerspectiveCamera(fov, aspect, 0.1, 1000);
    camera.position.copy(position); camera.lookAt(target); camera.updateMatrixWorld();
    const rear = new Vector3(1, 0, -2.88).project(camera);
    const nose = new Vector3(1, 0, 2.88).project(camera);
    assert(Math.abs(rear.x) < 0.5 && rear.y > -0.8 && nose.y - rear.y > 0.32);
    assert(Math.abs(new Vector3(7, 0, 20).project(camera).x) < 0.9);
  }
});

check('a thumb can trim a bend, hold full lock, countersteer and release', () => {
  const f = game.trackFrame(0.732), steer = GAME_CARS[0].steering;
  const aid = (wheel, speed = 42) => game.assistSteering(wheel, speed, f.yaw, 0.732, -2, steer);
  assert.equal(aid(0), 0); assert.equal(aid(-1), -1); assert.equal(aid(1), 1);
  assert.equal(aid(0.15, 4), 0.15); assert.equal(aid(-0.2, -10), -0.2);
  assert(aid(0.15) > 0.15 && aid(-0.15) < 0 && aid(-0.15) > -0.15);
  for (let i = -99; i <= 99; i++) {
    const wheel = i / 100;
    assert(Math.abs(aid(wheel) - wheel) <= 0.151 && Math.sign(aid(wheel)) === Math.sign(wheel));
  }
  const { world, body, tools, place } = fixture();
  const p = f.point.addScaledVector(f.right, -2); p.y += game.RIDE_HEIGHT;
  for (const touch of [false, true]) {
    place(p, f.yaw, 42);
    const drive = wheel => game.stepVehicleMotion(body, world, tools, GAME_CARS[0], { ...gas, steering: wheel }, dt, undefined, touch).driving;
    const small = drive(0.15);
    if (touch) assert(small.steer > 0.15);
    else assert.equal(small.steer, 0.15);
    assert.equal(drive(0).yawRate, 0);
  }
  world.free();
});

check('a tap or small steering correction cannot start a touch drift', () => {
  const state = createDrift();
  for (let i = 0; i < 4; i++) updateDrift(state, held, 0.6, 24, true, dt, true);
  for (let i = 0; i < 20; i++) updateDrift(state, held, 0.3, 24, true, dt, true);
  assert.equal(state.direction, 0);
  updateDrift(state, held, 0.3, 24, true, dt);
  assert.equal(state.direction, 1);
});

function bridgeRun(offset) {
  const { world, body, tools, place, advance } = fixture();
  const rail = game.TRACK_BARRIERS.find(b => b.kind === 'bridge' && b.side === 1 && Math.abs(b.position[2]) < 3);
  const start = rail.progress - 26 / game.TRACK_LENGTH;
  const f = game.trackFrame(start), p = f.point.addScaledVector(f.right, Math.min(6, offset));
  p.y += game.RIDE_HEIGHT;
  place(p, f.yaw, 36);
  let contacts = 0, elapsed = 0;
  for (let i = 0; i < 360; i++) {
    const { x, z } = body.translation(), near = game.nearestTrackPoint(x, z);
    if ((near.progress - start) * game.TRACK_LENGTH >= 52) { elapsed = i * dt; break; }
    const aim = game.trackFrame(near.progress + 13 / game.TRACK_LENGTH);
    const target = aim.point.addScaledVector(aim.right, offset);
    const steering = 4 * wrap(Math.atan2(target.x - x, target.z - z) - game.readHeading(body, tools));
    const turning = tools.wall.turn;
    game.stepVehicleMotion(body, world, tools, GAME_CARS[0], { ...gas, steering }, dt);
    if (!turning && tools.wall.turn) contacts++;
    advance();
  }
  world.free();
  return { elapsed, contacts };
}

check('riding the bridge rail costs time against a clean line', () => {
  const clean = bridgeRun(0), ride = bridgeRun(9);
  assert(clean.elapsed && !clean.contacts && ride.contacts >= 2 && ride.elapsed > clean.elapsed);
  console.log('Bridge seconds', clean.elapsed.toFixed(2), ride.elapsed.toFixed(2));
});

// Enter a real bend at 86 km/h. Start the slide, ease the wheel back,
// then release Drift and settle onto the exit without a second turn.
function driftBend(map) {
  const { world, body, tools, place, advance } = fixture();
  const [progress, steer] = { alpine: [0.732, -0.65], jungle: [0.834, 0.6], snow: [0.094, 0.65], town: [0.811, 0.55], circuit: [0.218, -0.1] }[map.id];
  const start = game.trackFrame(progress);
  const turn = Math.sign(wrap(game.trackFrame(progress + 23 / game.TRACK_LENGTH).yaw - start.yaw));
  const p = start.point; p.y += game.RIDE_HEIGHT; place(p, start.yaw, 24);
  let widest = 0, slip = 0, push = 0, error = 0, peak = 0;
  for (let i = 0; i < 78; i++) {
    const input = { ...gas, steering: turn * (i < 6 ? 0.55 : i < 47 ? steer : 0), handbrake: i < 50 };
    const m = game.stepVehicleMotion(body, world, tools, GAME_CARS[0], input, dt, undefined, true);
    widest = Math.max(widest, m.nearest.distance);
    peak = Math.max(peak, Math.abs(m.slip));
    push = Math.max(push, m.driftPush);
    error = wrap(m.yaw - m.nearest.yaw);
    slip = Math.abs(wrap(Math.atan2(m.velocity.x, m.velocity.z) - m.yaw));
    advance();
  }
  world.free();
  assert(widest < game.ROAD_WIDTH / 2 - 1.5 && peak > 0.15 && peak < 0.45);
  assert(push >= DRIFT.push && Math.abs(error) < 0.3 && slip < 0.1);
}

// A thumb makes a new decision every 100 ms, with nine physics steps of delay.
function thumbRace(map, difficulty) {
  const { world, body, tools, place, advance } = fixture(), pose = game.getRespawnPose(0, true);
  place(pose.position, pose.yaw);
  const random = game.seededRandom(631);
  const originalRandom = Math.random;
  Math.random = game.seededRandom(823);
  const race = game.createRace(0, 1, 0, difficulty), car = GAME_CARS[0], local = race.player;
  let previous = pose.position, checkpoint = 0, lap = 1, resets = 0, stuck = 0, steering = 0, lastGate = 0;
  let command = { ...gas, steering: 0 }, pending = command, queued = command;
  try {
    for (let step = 0; step < 42000; step++) {
      const p = body.translation(), v = body.linvel(), yaw = game.readHeading(body, tools), time = (step + 1) * dt + resets * 1.2;
      const speed = Math.hypot(v.x, v.z);
      if (step % 6 === 3) command = queued;
      if (step % 6 === 0) {
        queued = pending;
        const near = game.nearestTrackPoint(p.x, p.z);
        const aim = near.progress + Math.max(12, speed * 0.73) / game.TRACK_LENGTH;
        const frame = game.trackFrame(aim), target = frame.point.addScaledVector(frame.right, game.snowDrivingOffset(aim));
        const error = wrap(Math.atan2(target.x - p.x, target.z - p.z) - yaw);
        const bend = near.tangent.angleTo(game.trackFrame(near.progress + Math.max(24, speed * 1.05) / game.TRACK_LENGTH).tangent);
        const pace = game.TRACK_CLOSED ? 46 : 33;
        const limit = Math.max(10, pace - 23 * bend - 12 * Math.max(0, Math.abs(error) - 0.25));
        pending = { ...gas, throttle: speed < limit, brake: speed > limit + 3,
          steering: Math.max(-1, Math.min(1, Math.round((error * 3.2 + (random() - 0.5) * 0.2) * 8) / 8)) };
      }
      const rate = dt / (steering * command.steering < 0 ? 0.075 : command.steering ? 0.07 : 0.095);
      steering += Math.max(-rate, Math.min(rate, command.steering - steering));
      const input = { ...command, steering };
      const { position, nearest: n, driving } = game.stepVehicleMotion(body, world, tools, car, input, dt, local, true);
      const before = body.linvel(), t = n.tangent, r = n.right;
      const offset = local.offset = (position.x - n.point.x) * r.x + (position.z - n.point.z) * r.z;
      local.angle = yaw - n.yaw; local.height = position.y - n.point.y - game.RIDE_HEIGHT;
      const along = local.speed = before.x * t.x + before.z * t.z, across = local.sideSpeed = before.x * r.x + before.z * r.z;
      race.fire = step % 60 === 0;
      game.updateField(race, time, lap, checkpoint, n.progress);
      const dz = local.distance - n.progress * game.TRACK_LENGTH, dx = local.offset - offset;
      if (dx || dz) {
        position.x += t.x * dz + r.x * dx; position.z += t.z * dz + r.z * dx;
        body.setTranslation(position, true);
      }
      before.x += t.x * (local.speed - along) + r.x * (local.sideSpeed - across);
      before.z += t.z * (local.speed - along) + r.z * (local.sideSpeed - across);
      body.setLinvel(before, true);
      if (local.impact) body.setAngvel({ x: 0, y: driving.yawRate + local.kick * 5, z: 0 }, true);
      game.sentVelocity(tools, body.linvel());
      stuck = speed < 1.2 && (input.throttle || input.brake) ? stuck + dt : 0;
      if (game.recoveryReason(position, n, stuck)) {
        previous = game.resetVehicleBody(body, checkpoint, tools, n.progress).position;
        stuck = local.broken = 0; resets++; continue;
      }
      const next = (checkpoint + 1) % game.CHECKPOINTS.length, gate = game.CHECKPOINTS[next];
      if (game.crossedGate(previous, position, gate, game.roadHalfWidthAt(game.CHECKPOINT_PROGRESS[next]) + 5.1) && Math.abs(position.y - gate.point.y) < 3) {
        const result = game.advanceRaceGate(checkpoint, lap, map.laps, game.TRACK_CLOSED, game.CHECKPOINTS.length);
        if (result.finished) return [1 + race.rivals.filter(d => d.finish && d.finish < time).length, time.toFixed(1), resets];
        checkpoint = result.checkpoint; lap = result.lap; lastGate = time;
      }
      assert(time - lastGate < 90, map.id + ' stalled at gate ' + checkpoint);
      previous = position;
      advance();
    }
  } finally { Math.random = originalRandom; world.free(); }
}
for (const map of game.GAME_MAPS) {
  game.activateMap(map.id);
  check(map.name + ' touch drift stays on the road and hooks up on exit', () => driftBend(map));
  check(map.name + ' delayed thumb completes all difficulties', () => {
    const places = ['Easy', 'Medium', 'Hard'].map(difficulty => {
      const [place, seconds, resets] = thumbRace(map, difficulty);
      console.log(map.id, difficulty, place, seconds + 's', resets + ' recoveries');
      assert(resets <= 2);
      return place;
    });
    assert.equal(places[0], 1);
    assert(places[0] <= places[1] && places[1] <= places[2] && places[2] > 1);
  });
}
console.log(checks + ' driving checks passed');
