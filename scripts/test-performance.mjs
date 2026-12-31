import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: `
    export * from './src/game/mobilePerformance';
    export * from './src/game/renderTier';
    export * from './src/utils/renderQuality';
    export * from './src/world/collisions';
    export * from './src/game/track';
    export * from './src/game/maps';
    export * from './src/game/trackBarriers';
  `, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const game = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
globalThis.window = { matchMedia: () => ({ matches: true }), devicePixelRatio: 2.6 };
const device = { hardwareConcurrency: 8, userAgent: 'Android Mobile' };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: device });
for (const memory of [undefined, 2, 4]) {
  device.deviceMemory = memory;
  const auto = game.tierProfile('auto');
  assert(!auto.shadows && !auto.dense && !auto.antialias && auto.dpr[1] <= 1.1);
  assert.equal(game.tierProfile('high').tier, 'high');
}
device.deviceMemory = 8;
assert(game.tierProfile('auto').richMaterials);
assert(!game.tierProfile('low').shadows);
window.WindwayAndroidHost = { getDeviceInfo: () => '{"budgetDevice":true}' };
assert(!game.tierProfile('auto').shadows, 'Native memory hint overrides rounded-up memory');
device.userAgent = 'Desktop';
assert.equal(game.tierProfile('auto').tier, 'medium');
console.log('PASS Android first drive, manual settings and desktop');

const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key), setItem: (key, data) => storage.set(key, data) };
const detail = game.phoneDetail(0);
const drive = (fps, seconds) => { for (let i = 0; i < fps * seconds; i++) detail.sample(1 / fps); };
drive(35, 2);
assert.equal(detail.nextDrive(), 0);
drive(35, 1);
assert.equal(detail.nextDrive(), 1);
drive(20, 5);
assert.equal(detail.nextDrive(), 3);
drive(60, 18);
assert.equal(detail.sample(1 / 60), 3);
assert.equal(detail.nextDrive(), 2);
game.rememberDetail('town', 2);
assert.equal(game.readDetail('town', 0), 2);
assert.equal(game.readDetail('snow', 0), 0);
for (const data of ['bad', '{"detail":2,"until":1}', '{"detail":-1,"until":9999999999999}']) {
  storage.set('town', data);
  assert.equal(game.readDetail('town', 0), 0);
}
console.log('PASS sustained slow frames, recovery on next drive and expired or corrupt settings');

for (const hz of [20, 30, 60, 90, 120]) {
  const tick = game.phoneClock(0);
  let elapsed = 0, draws = 0;
  for (let i = 1; i <= hz * 10; i++) {
    const dt = tick(i * 1000 / hz);
    elapsed += dt;
    if (dt) draws++;
  }
  assert(Math.abs(elapsed - 10) < 1e-8);
  assert.equal(draws, hz > 60 ? hz * 5 : hz * 10);
}
const tick = game.phoneClock(0);
let elapsed = tick(700);
assert(elapsed <= 5 / 60);
for (let i = 1; i <= 60; i++) elapsed += tick(700 + i * 1000 / 60);
assert(Math.abs(elapsed - 1.7) < 1e-8);
console.log('PASS fixed step time at 20 to 120 Hz and after a 700 ms stall');

for (const { id } of game.GAME_MAPS) {
  game.activateMap(id, 5);
  const road = game.ribbonGeometry(game.ROAD_WIDTH);
  let index = 0;
  for (const [vertices, indices] of game.roadSections(road)) {
    for (const local of indices) {
      const original = road.index.array[index++];
      for (let k = 0; k < 3; k++) assert.equal(vertices[local * 3 + k], road.attributes.position.array[original * 3 + k]);
    }
  }
  assert.equal(index, road.index.count);
  const boxes = [...game.TRACK_BARRIERS, ...game.BRIDGE_DECK_SEGMENTS];
  const walls = game.collisionWindow(boxes);
  const active = boxes.map(() => true);
  walls.refs.forEach((slot, i) => slot.bind({ setEnabled: value => { active[i] = value; } }));
  for (const {point} of [...game.TRACK_POINTS, ...game.CHECKPOINTS]) {
    walls.update(point.x, point.z);
    for (let i = 0; i < boxes.length; i++) {
      const {position: [x,,z], halfExtents: [w,,d]} = boxes[i];
      if (!active[i]) assert((x - point.x) ** 2 + (z - point.z) ** 2 > (32 + Math.hypot(w, d)) ** 2);
    }
  }
  assert(active.some(v => !v));
  console.log('PASS ' + id + ' road triangles and nearby barriers, including respawn jumps');
}

// Exercise the actual engine's broad phase as a previously distant wall returns.
const require = createRequire(import.meta.url);
const R = createRequire(require.resolve('@react-three/rapier'))('@dimforge/rapier3d-compat');
await R.init();
const world = new R.World({ x: 0, y: 0, z: 0 });
try {
  const walls = game.collisionWindow([{ position: [0, 0, 0], halfExtents: [.35, 1, 2] }]);
  const wall = world.createCollider(R.ColliderDesc.cuboid(.35, 1, 2), world.createRigidBody(R.RigidBodyDesc.fixed()));
  walls.refs[0].bind(wall);
  const car = world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true));
  world.createCollider(R.ColliderDesc.cuboid(.88, .2, 2.12), car);
  walls.update(-100, 0);
  world.step();
  assert(!wall.isEnabled());
  car.setTranslation({ x: -5, y: 0, z: 0 }, true);
  car.setLinvel({ x: 30, y: 0, z: 0 }, true);
  walls.update(-5, 0);
  for (let i = 0; i < 22; i++) world.step();
  assert(car.translation().x < 0);
  console.log('PASS reactivated wall stops a moving car');
} finally { world.free(); }
