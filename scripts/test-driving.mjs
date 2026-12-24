import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (contents) => {
  const bundle = await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, define: { 'import.meta.env.DEV': 'false', 'import.meta.env.BASE_URL': '"/"' }, loader: { '.mp3': 'empty', '.webp': 'empty' } });
  return import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
};
const { createDrift, updateDrift, slide, DRIFT, driveVelocity, GAME_CARS, readPad, stickCurve } = await load(`
  export * from './src/game/drift'; export { driveVelocity } from './src/game/driving';
  export { GAME_CARS } from './src/game/config';
  export { readPad, stickCurve } from './src/game/gamepad';`);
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
const pad = (down, axes = [0, 0]) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: Number(down.includes(i)) })) });
check('controller buttons, triggers and stick map to the car', () => {
  assert.deepEqual(readPad(pad([])), { actions: [], steering: undefined });
  assert.deepEqual(readPad(pad([7, 0, 5])).actions, ['throttle', 'handbrake', 'boost']);
  assert(readPad(pad([], [-1, 0])).steering === 1, 'Left is positive');
  assert.equal(stickCurve(0.1), 0); assert.equal(stickCurve(1), 1); assert(stickCurve(0.4) < 0.4);
});
console.log(checks + ' driving checks passed');
