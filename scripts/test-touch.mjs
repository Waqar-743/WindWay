import assert from 'node:assert/strict';
import { browserTest } from './test-ui.mjs';

// Exercise real pointer capture, including non-primary touches, in the race HUD.
await browserTest(async (page) => {
  await page.evaluate(() => {
    document.head.insertAdjacentHTML('beforeend', '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">');
    useGame.setState({ page: 'race', status: 'running', telemetry: { ...useGame.getState().telemetry, held: 'Spikes' } });
    window.samples = [];
    document.addEventListener('pointerdown', (e) => { window.lastPointer = e.pointerId; });
    const sample = () => { samples.push(drivingInput.steering ?? 0); requestAnimationFrame(sample); };
    sample();
  });
  await page.waitForSelector('.touch-throttle');
  const point = (selector, x = 0, y = 0) => page.$eval(selector, (node, x, y) => {
    const box = node.getBoundingClientRect();
    return [box.left + (x + .5) * box.width, box.top + (y + .5) * box.height];
  }, x, y);
  const hold = async (...args) => page.touchscreen.touchStart(...await point(...args));
  // Chrome coalesces moves until the next animation frame.
  async function slide(finger, ...args) {
    await finger.move(...(typeof args[0] === 'string' ? await point(...args) : args));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  const tap = async (selector) => (await hold(selector)).end();
  const input = () => page.evaluate(() => drivingInput);
  const neutral = { throttle: false, brake: false, handbrake: false, left: false, right: false };
  const settled = (value) => page.waitForFunction((target) => samples.at(-1) === target, { timeout: 3000 }, value);
  const go = '.throttle', left = '.touch-steer.left', right = '.touch-steer.right';

  // Start just beyond the visible rim. Check intermediate frames, independent of the host's FPS.
  const steer = await hold(left, -.6);
  assert.equal((await input()).left, true);
  await settled(1);
  assert(await page.evaluate(() => samples.some((s) => s > 0 && s < 1)));
  await slide(steer, right);
  await settled(-1);
  assert.equal(await page.$eval(left, (node) => node.getAttribute('aria-pressed')), 'false');
  assert.equal((await input()).right, true);
  await page.evaluate(() => { samples.length = 0; });
  await steer.end();
  await settled(0);
  assert(await page.evaluate(() => samples.some((s) => s < 0 && s > -1)));
  assert.deepEqual(await input(), neutral);
  console.log('PASS near miss, slide across arrows, gradual steering and return');

  const pedal = await hold(go, .6);
  assert.equal((await input()).throttle, true);
  // Drift and Boost keep the gas from the same thumb. Braking lets go of it.
  for (const [action, gas] of [['handbrake', true], ['boost', true], ['brake', false], ['handbrake', false], ['throttle', true]]) {
    await slide(pedal, '[data-action="' + action + '"]');
    assert.deepEqual(await input(), { ...neutral, throttle: gas, [action]: true });
  }
  await slide(pedal, 420, 220);
  assert.deepEqual(await input(), neutral);
  await slide(pedal, go);
  const second = await hold(go, -.25);
  await pedal.end();
  assert.equal((await input()).throttle, true);
  const arrow = await hold(left), drift = await hold('.handbrake');
  await settled(1);
  const camera = await page.evaluate(() => useGame.getState().cameraMode);
  await tap('[aria-label="Camera"]');
  assert.notEqual(await page.evaluate(() => useGame.getState().cameraMode), camera);
  await tap('.item');
  assert.equal(await page.evaluate(() => consumeFire()), true);
  assert.deepEqual(await input(), { ...neutral, left: true, steering: 1, throttle: true, handbrake: true });
  await slide(drift, '.boost');
  assert.deepEqual(await input(), { ...neutral, left: true, steering: 1, throttle: true, boost: true });
  await drift.end();
  assert.deepEqual(await input(), { ...neutral, left: true, steering: 1, throttle: true });
  await tap('[aria-label="Recover"]');
  assert.equal(await page.evaluate(() => useGame.getState().resetRequest), 1);
  // The UI harness has no vehicle, so trigger its recovery transition here.
  await page.evaluate(() => useGame.getState().beginRecovery('manual', 0));
  assert.deepEqual(await input(), { ...neutral, throttle: true });
  await page.evaluate(() => useGame.getState().tickRecovery(2));
  assert.deepEqual(await input(), { ...neutral, throttle: true });
  await arrow.end(); await second.end();
  assert.deepEqual(await input(), neutral);
  console.log('PASS sliding pedals, shared Go, independent Drift, Boost, Camera, item and recovery');

  await page.keyboard.down('w');
  await tap(go);
  assert.equal((await input()).throttle, true);
  await page.keyboard.up('w');
  const lost = await hold(go);
  await slide(lost, go, .25); // Dispatch gotpointercapture before releasing it.
  await page.evaluate(() => document.querySelector('.pedals').releasePointerCapture(lastPointer));
  await slide(lost, '.brake');
  assert.deepEqual(await input(), neutral);
  await lost.end();
  const session = await page.createCDPSession();
  const [x, y] = await point(left);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await settled(1);
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  assert.deepEqual(await input(), neutral);
  await session.detach();
  for (const name of ['blur', 'pagehide', 'orientationchange', 'visibilitychange']) {
    const finger = await hold(go);
    assert.equal((await input()).throttle, true);
    await page.evaluate((name) => (name === 'visibilitychange' ? document : window).dispatchEvent(new Event(name)), name);
    assert.deepEqual(await input(), neutral, name);
    await finger.end();
  }
  const throttle = await hold(go);
  await tap('[aria-label="Pause race"]');
  assert.equal(await page.evaluate(() => useGame.getState().status), 'paused');
  await page.evaluate(() => WindwayMobile.command('resume'));
  await page.waitForSelector('.touch-throttle');
  assert.deepEqual(await input(), neutral);
  await throttle.end();
  console.log('PASS keyboard coexistence, lost capture, cancel, interruptions and pause');

  await page.evaluate(() => WindwayMobile.configure({ steeringMode: 'wheel' }));
  const wheel = '.mobile-wheel';
  await page.waitForSelector(wheel);
  const rim = await hold(wheel, 0, -.4);
  await slide(rim, wheel, .4, 0);
  await settled(-1);
  await slide(rim, wheel);
  await slide(rim, wheel, -.4, 0);
  assert.equal((await input()).steering, -1, 'Crossing the hub must not reverse steering');
  await rim.end();
  await settled(0);
  await page.evaluate(() => WindwayMobile.configure({ steeringMode: 'tilt' }));
  await page.waitForSelector('.touch-center');
  await page.evaluate(() => WindwayMobile.steer(.6));
  const held = await hold(go);
  assert.equal((await input()).steering, .6);
  await tap('.touch-center');
  assert(await page.evaluate(() => posted.some((m) => m.type === 'calibrate')));
  assert.deepEqual(await input(), { ...neutral, throttle: true });
  await held.end();
  console.log('PASS wheel lock, hub crossing, release and tilt calibration with Go held');

  await page.evaluate(() => {
    WindwayMobile.configure({ steeringMode: 'arrows' });
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    window.pad = { connected: true, mapping: 'standard', axes: [-1, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await settled(1);
  const key = await hold(right), gas = await hold(go);
  assert.deepEqual(await input(), { ...neutral, steering: 1, throttle: true });
  await page.evaluate(() => { pad.axes[0] = 0; });
  await settled(-1);
  assert.equal((await input()).throttle, true);
  await page.evaluate(() => useGame.setState({ page: 'home', status: 'idle' }));
  await page.waitForSelector('.touch', { hidden: true });
  assert.deepEqual(await input(), neutral);
  await gas.end(); await key.end();
  console.log('PASS controller coexistence, returning to touch and unmount cleanup');
}, { native: true });
