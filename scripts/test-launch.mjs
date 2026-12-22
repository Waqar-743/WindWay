import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ entryPoints: ['src/game/launch.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const { LAUNCH, createLaunch, stepLaunch, cancelCharge, addEnergy } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const dt = 1 / 60;
let checks = 0;
const check = (name, run) => { run(); checks++; console.log('PASS ' + name); };
/** Hold until the meter reaches a level, then let go. */
function release(level, state = createLaunch()) {
  let result = null;
  while (state.charge < level && !result) result = stepLaunch(state, true, false, false, dt);
  return { state, result: result ?? stepLaunch(state, false, false, false, dt) };
}
check('green, early and late releases are perfect, good and missed', () => {
  assert.equal(release(LAUNCH.greenFrom + 0.02).result, 'perfect');
  assert.equal(release(0.4).result, 'good');
  assert.equal(release(1.03).result, 'miss');
});
check('holding too long overheats once and needs a fresh press', () => {
  const { state, result } = release(9);
  assert.equal(result, 'miss');
  state.energy = 1;
  for (let i = 0; i < 60; i++) assert.equal(stepLaunch(state, true, false, false, dt), null);
  assert.equal(state.charge, 0);
  stepLaunch(state, false, false, false, dt); stepLaunch(state, true, false, false, dt);
  assert(state.charge > 0);
});
check('a brush of the key is free and an empty meter cannot charge', () => {
  const { state, result } = release(0.08);
  assert.equal(result, null); assert(state.energy >= LAUNCH.startEnergy);
  state.energy = 0.1; stepLaunch(state, true, false, false, dt);
  assert.equal(state.charge, 0);
});
check('drifting and slipstreaming fill the meter, which never overflows', () => {
  const plain = createLaunch(), busy = createLaunch();
  for (let i = 0; i < 60; i++) { stepLaunch(plain, false, false, false, dt); stepLaunch(busy, false, true, true, dt); }
  assert(busy.energy > plain.energy + 0.3);
  addEnergy(busy, 5); assert.equal(busy.energy, 1);
});
check('pausing during a charge never fires it on resume', () => {
  const state = createLaunch(); for (let i = 0; i < 50; i++) stepLaunch(state, true, false, false, dt);
  cancelCharge(state); assert.equal(stepLaunch(state, false, false, false, dt), null);
});
console.log(`${checks} launch boost checks passed.`);
