import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: ['grid', 'race', 'items', 'contacts', 'track', 'maps', 'difficulty', 'vehiclePhysics'].map(file => "export * from './src/game/" + file + "';").join('\n'), resolveDir: process.cwd() },
  bundle: true, platform: 'node', packages: 'external', format: 'cjs', write: false,
});
const compiled = { exports: {} };
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const g = compiled.exports;
const dt = 1 / 60;
for (const map of g.GAME_MAPS) {
  g.activateMap(map.id);
  if (g.TRACK_CLOSED) assert(g.createItems().boxes.every(box => g.TRACK_LENGTH - box.distance > 70), 'A pickup row stands on the starting grid');
  const sector = 2, progress = g.CHECKPOINT_PROGRESS[sector] + 0.012;
  const pose = g.getRespawnPose(sector, false, progress);
  assert(Math.abs(pose.progress - progress) < 0.001);
  const times = [];
  for (const difficulty of Object.keys(g.DIFFICULTY)) {
    Math.random = g.seededRandom(823);
    const race = g.createRace(0, 1, 0, difficulty);
    assert(race.rivals.every(r => /^(Firecracker|Arrow) /.test(r.model)));
    const rows = g.classify(race, { name: g.PLAYER, model: 'F1', paint: 'Gold', color: '#ebb53b', time: 1 });
    assert.equal(new Set(rows.map(row => row.color)).size, g.GRID_SIZE);
    assert.equal(new Set(rows.map(row => row.model)).size, g.GRID_SIZE);
    for (const [i, row] of rows.entries()) {
      if (!i) continue;
      assert.equal(row.splits.length, map.laps);
      assert.equal(row.splits.reduce((a, b) => a + b), row.time);
      assert(row.time >= rows[i - 1].time);
    }
    times.push(rows[1].time);
  }
  console.log(map.name, times.map(time => time.toFixed(2)));
  assert(times[0] > times[1] && times[1] > times[2] * 1.15);
}
g.activateMap('jungle');
const pickup = g.createRace(0, 1, 0, 'Medium');
const resumed = g.createRace(0, 1, 0, 'Medium', g.saveField(pickup, 'Medium'));
assert(resumed.rivals.every((r, i) => Math.abs(r.distance - pickup.rivals[i].distance) < 1e-8));
const box = pickup.boxes[1];
Math.random = () => 0;
pickup.rivals[0].distance = box.distance; pickup.rivals[0].offset = 0;
g.stepItems(pickup, dt);
assert.equal(pickup.rivals[0].points, 100);
assert.equal(box.ready[0], 0);
pickup.player.distance = box.distance; pickup.player.offset = 0;
g.stepItems(pickup, dt);
assert(pickup.player.held && box.ready[0] > 0);
pickup.player.held = null;
g.stepItems(pickup, dt);
assert.equal(pickup.player.held, null);
assert.equal(pickup.player.points, 100);
pickup.player.distance += 10; g.stepItems(pickup, dt);
pickup.player.distance = box.distance; pickup.elapsed = 5;
g.stepItems(pickup, dt);
assert.equal(pickup.player.held, 'Ball');
assert.equal(pickup.player.points, 200);
pickup.player.distance = pickup.boxes[4].distance;
g.stepItems(pickup, dt);
assert.equal(pickup.player.held, 'Ball');
assert.equal(pickup.player.points, 300);
assert(pickup.player.boost && pickup.player.boostKick);
Math.random = () => 0.99;
pickup.player.distance = pickup.boxes[7].distance;
g.stepItems(pickup, dt);
assert(pickup.player.shield);
pickup.effects.push({ kind: 'Ball', distance: pickup.player.distance - 1, offset: 0, owner: 'Ahmed', life: 1 });
g.stepItems(pickup, dt);
assert.equal(pickup.player.swerve, 0);
assert(pickup.cues.includes('Block'));
Math.random = g.seededRandom(123);
for (let i = 0; i < g.GRID_SIZE; i++) for (let j = i + 1; j < g.GRID_SIZE; j++) {
  for (const side of [true, false]) {
    const race = g.createRace(0, 1, 0, 'Hard');
    const a = race.field[i], b = race.field[j];
    Object.assign(a, { distance: 100, offset: 0, speed: 43 });
    Object.assign(b, { distance: side ? 100 : 105, offset: side ? 1.7 : 0, speed: 24 });
    g.resolveContacts(race, dt);
    assert(a.kick * b.kick < 0 && a.sideSpeed * b.sideSpeed < 0);
    if (side) assert(b.offset - a.offset >= 2);
    else assert(b.distance - a.distance >= 5.8 && b.speed > a.speed);
  }
}
const seam = g.createRace(0, 1, 0, 'Hard');
seam.player.distance = g.TRACK_LENGTH - 2; seam.player.shield = 1; seam.player.offset = 0;
seam.rivals[0].distance = 2; seam.rivals[0].offset = 0;
g.resolveContacts(seam, dt);
assert.equal(seam.player.kick, 0);
assert(seam.rivals[0].impact > 0);

for (const ai of [true, false]) for (const kind of g.items) {
  const race = g.createRace(0, 1, 0, 'Hard');
  race.config = { ...race.config, fireRate: 1000 };
  race.boxes.length = 0;
  const [source, target] = ai ? [race.rivals[0], race.player] : [race.player, race.rivals[0]];
  source.held = kind; race.fire = !ai;
  source.distance = 55; source.offset = target.offset = 0;
  target.distance = kind === 'Ball' ? 65 : 52;
  for (let step = 0; step < 10; step++) g.stepItems(race, dt);
  assert.equal(source.held, null);
  assert(kind === 'Shield' ? source.shield : kind === 'Boost' ? source.boost : kind === 'Ball' ? target.swerve : kind === 'Oil' ? target.skid : target.slow);
  for (let step = 0; step < 320; step++) g.stepItems(race, dt);
  assert.equal(source.shield + source.boost + target.skid + target.swerve + target.slow, 0);
}
console.log('Passed all race, item, difficulty and recovery cases.');
