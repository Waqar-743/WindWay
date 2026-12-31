import assert from 'node:assert/strict';
import { browserTest } from './test-ui.mjs';

// The Android race cockpit in a real browser at real phone sizes: every control must be big enough,
// on screen, clear of the others, and working. Touch on hardware is still tested by hand.
let checks = 0;
await browserTest(async (page) => {
  await page.evaluate(() => {
    const viewport = document.createElement('meta');
    viewport.name = 'viewport'; viewport.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    document.head.append(viewport);
  });
  for (const steeringMode of ['arrows', 'wheel', 'tilt'])
    for (const [width, height, inset] of [[568, 320], [640, 320], [640, 320, 36], [640, 360], [667, 375], [844, 390], [932, 430], [932, 430, 44], [960, 432], [320, 568], [360, 640], [390, 844]]) {
      await page.setViewport({ width, height, isMobile: true, hasTouch: true });
      assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [width, height]);
      const issues = await page.evaluate(async (steeringMode, inset) => {
        const style = document.querySelector('.ww').style;
        style.setProperty('--left', inset ? inset + 'px' : '');
        style.setProperty('--bottom', inset ? '24px' : '');
        window.WindwayMobile.configure({ steeringMode });
        const { telemetry } = useGame.getState();
        useGame.setState({ page: 'race', status: 'running', telemetry: { ...telemetry, speed: 145, progress: .5, energy: 0.9, held: 'Spikes', position: 5 } });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const found = [], name = (item) => item.getAttribute('aria-label') || item.className || item.textContent;
        const controls = [...document.querySelectorAll('.hud button, .hud [role=slider]')].filter((item) => item.getBoundingClientRect().width);
        const steering = steeringMode === 'arrows' ? ['Steer left', 'Steer right'] : [steeringMode === 'wheel' ? 'Steering wheel' : 'Center'];
        for (const need of ['Accelerate', 'Brake', 'drift', 'Boost', 'Camera', 'Recover', 'Pause race', ...steering])
          if (!controls.some((item) => name(item).includes(need))) found.push('missing ' + need);
        const boxes = [...controls, ...document.querySelectorAll('.hud .score, .hud .mini, .hud .speed, .hud .meter, .hud output, .mobile-tilt-controls span')].map((item) => [name(item), item.getBoundingClientRect(), item]);
        for (const [label, box, item] of boxes) {
          if (box.left < 0 || box.top < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) found.push(label + ' leaves the screen');
          if (item.matches('button') && (box.width < 44 || box.height < 44)) found.push(label + ' is too small');
          if (item.matches('button, [role=slider]') && !item.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))) found.push(label + ' cannot be pressed');
          if (box.left < innerWidth * .64 && box.right > innerWidth * .36 && box.bottom > innerHeight * .36 && box.top < innerHeight * .78) found.push(label + ' covers road');
          for (const [other, area, node] of boxes)
            if (item !== node && !item.contains(node) && !node.contains(item) && label < other && box.left < area.right - 1 && area.left < box.right - 1 && box.top < area.bottom - 1 && area.top < box.bottom - 1) found.push(`${label} overlaps ${other}`);
        }
        return found;
      }, steeringMode, inset);
      assert.deepEqual(issues, [], `${steeringMode} at ${width}×${height}`);
      checks++; console.log(`PASS ${steeringMode} ${width}×${height}${inset ? ' inset' : ''}: controls are large, on screen and apart`);
    }
  await page.evaluate(() => window.WindwayMobile.configure({ steeringMode: 'arrows' }));
  await page.waitForSelector('.touch-steer');
  const spot = await page.evaluate(() => { const box = document.querySelector('.touch-throttle').getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
  await page.touchscreen.touchStart(...spot);
  assert.equal(await page.evaluate(() => drivingInput.throttle), true, 'Holding GO must accelerate');
  await page.touchscreen.touchEnd();
  assert.equal(await page.evaluate(() => Boolean(drivingInput.throttle)), false, 'Letting go must release the throttle');
  checks++; console.log('PASS holding and releasing GO drives the car input');
}, { native: true });
console.log(`${checks} Android cockpit checks passed.`);
