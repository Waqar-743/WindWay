import assert from 'node:assert/strict';
import { browserTest } from './test-ui.mjs';

// The Android race cockpit in a real browser at real phone sizes: every control must be big enough,
// on screen, clear of the others, and working. Touch on hardware is still tested by hand.
let checks = 0;
await browserTest(async (page) => {
  for (const steeringMode of ['arrows', 'wheel', 'tilt'])
    for (const [width, height] of [[568, 320], [640, 360], [844, 390], [960, 432]]) {
      await page.setViewport({ width, height, isMobile: true, hasTouch: true });
      const issues = await page.evaluate(async (steeringMode) => {
        window.WindwayMobile.configure({ steeringMode });
        const { telemetry } = useGame.getState();
        useGame.setState({ page: 'race', status: 'running', telemetry: { ...telemetry, speed: 145, energy: 0.9, held: 'Spikes', position: 5 } });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const found = [], name = (item) => item.getAttribute('aria-label') || item.className || item.textContent;
        const controls = [...document.querySelectorAll('.hud button, .hud [role=slider]')].filter((item) => item.getBoundingClientRect().width);
        for (const need of ['GO|Accelerate|Go', 'Brake', 'Drift|Handbrake', 'Boost'])
          if (!controls.some((item) => new RegExp(need, 'i').test(name(item) + item.textContent))) found.push('missing ' + need);
        const boxes = [...controls, ...document.querySelectorAll('.hud .score, .hud .mini, .hud .speed, .hud .meter')].map((item) => [name(item), item.getBoundingClientRect(), item]);
        for (const [label, box, item] of boxes) {
          if (box.left < 0 || box.top < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) found.push(label + ' leaves the screen');
          if (item.matches('button') && (box.width < 44 || box.height < 44)) found.push(label + ' is too small');
          for (const [other, area, node] of boxes)
            if (item !== node && !item.contains(node) && !node.contains(item) && label < other && box.left < area.right - 1 && area.left < box.right - 1 && box.top < area.bottom - 1 && area.top < box.bottom - 1) found.push(`${label} overlaps ${other}`);
        }
        return found;
      }, steeringMode);
      assert.deepEqual(issues, [], `${steeringMode} at ${width}×${height}`);
      checks++; console.log(`PASS ${steeringMode} ${width}×${height}: controls are large, on screen and apart`);
    }
  await page.evaluate(() => window.WindwayMobile.configure({ steeringMode: 'arrows' }));
  const spot = await page.evaluate(() => { const box = document.querySelector('.touch-throttle').getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
  await page.touchscreen.touchStart(...spot);
  assert.equal(await page.evaluate(() => drivingInput.throttle), true, 'Holding GO must accelerate');
  await page.touchscreen.touchEnd();
  assert.equal(await page.evaluate(() => Boolean(drivingInput.throttle)), false, 'Letting go must release the throttle');
  checks++; console.log('PASS holding and releasing GO drives the car input');
}, { native: true });
console.log(`${checks} Android cockpit checks passed.`);
