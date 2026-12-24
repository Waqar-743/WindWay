import assert from 'node:assert/strict';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

// Exercise the actual React tree and store in Chrome without requiring WebGL or a dev server.
// With native set, the page believes it runs inside the Android app.
export async function browserTest(test, { native = false } = {}) {
  const executablePath =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find((p) => existsSync(p));
  const bundle = await build({
    stdin: {
      contents: `
 import {createRoot} from 'react-dom/client'
 import {StrictMode} from 'react'
 import UI from './src/ui'
 import {useGame} from './src/game/store'
 import {drivingInput,consumeFire} from './src/game/input'
 Object.assign(window,{useGame,drivingInput,consumeFire})
 createRoot(document.querySelector('main')).render(<StrictMode><UI/></StrictMode>)
 `,
      resolveDir: resolve('.'),
      loader: 'tsx',
    },
    bundle: true,
    write: false,
    outdir: 'unused',
    jsx: 'automatic',
    define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false' },
    loader: { '.svg': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl', '.mp3': 'empty' },
    plugins: [
      {
        name: 'scene',
        setup(b) {
          b.onResolve({ filter: /\/GameScene$/ }, () => ({ path: 'scene', namespace: 'stub' }));
          b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export default function Scene(){return null} export function preloadGrid(){}',
          }));
        },
      },
    ],
  });
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--mute-audio', '--disable-gpu'],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (native) {
      await page.setRequestInterception(true);
      page.on('request', (request) =>
        request.isNavigationRequest() ? request.respond({ contentType: 'text/html', body: '<!doctype html>' }) : request.continue(),
      );
      await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
      await page.goto('http://windway.test/?native=1');
      await page.evaluate(() => {
        window.posted = [];
        window.WindwayNative = { postMessage: (message) => window.posted.push(JSON.parse(message)) };
      });
    }
    await page.setContent(
      '<style>body,h1,p{margin:0} img,svg{display:block}table{border-collapse:collapse}</style><main></main>',
    );
    for (const file of bundle.outputFiles)
      if (file.path.endsWith('.css')) await page.addStyleTag({ content: file.text });
    await page.addScriptTag({ content: bundle.outputFiles.find((f) => f.path.endsWith('.js')).text });
    if (errors.length) throw new Error(errors[0]);
    await page.waitForSelector(native ? '.ww' : '.titleScreen', { timeout: 5000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await test(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  await browserTest(async (p) => {
    await p.click('nav .primary');
    await p.click('.posters button:nth-child(3)');
    await p.select('.choices select', 'Hard');
    await p.select('.choices label:nth-child(2) select', '3');
    await p.click('.setup>.primary');
    await p.waitForSelector('.loading');
    assert.deepEqual(
      await p.evaluate(() => {
        const s = useGame.getState();
        return [s.page, s.selectedMap, s.difficulty, s.selectedLevel, s.picker];
      }),
      ['race', 'snow', 'Hard', 3, null],
    );
    await p.evaluate(() => useGame.getState().beginIntro());
    assert.equal(await p.$('.hud'), null);
    await p.evaluate(() => useGame.getState().finishIntro());
    await p.waitForSelector('.lights');
    await p.waitForSelector('.lights', { hidden: true, timeout: 5000 });
    await p.keyboard.down('w');
    assert.equal(await p.evaluate(() => drivingInput.throttle), true);
    await p.keyboard.up('w');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.pause');
    await p.click('.pause .primary');
    await p.keyboard.press('f');
    assert.equal(await p.evaluate(() => consumeFire()), true);
    await p.evaluate(() => useGame.getState().beginRecovery('water', 1));
    assert.equal(await p.$('output'), null, 'Recovery needs no message');
    await p.waitForFunction(() => useGame.getState().status === 'running', { timeout: 3000 });
    await p.evaluate(() =>
      useGame.getState().finish(80, 1, [{ name: 'Waqar', model: 'Runner', color: 'red', time: 80, splits: [80] }]),
    );
    await p.waitForSelector('.results .player');
    assert.match(await p.$eval('.results', (e) => e.innerText), /New best/);
    await p.click('footer button:nth-child(2)');
    await p.waitForSelector('.setup');

    // A controller drives the menus and the car. The browser reports it as a list that is read every frame.
    await p.evaluate(() => {
      const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    const hold = (button, on) => p.evaluate((b, v) => { window.pad.buttons[b] = { pressed: v, value: Number(v) }; }, button, on);
    const frames = () => p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const tap = async (button) => { await hold(button, true); await frames(); await hold(button, false); await frames(); };
    await tap(1);
    await p.waitForSelector('.titleScreen');
    await tap(13);
    assert.match(await p.evaluate(() => document.activeElement.innerText), /Race/, 'The first press lands on Race');
    await tap(0);
    await p.waitForSelector('.setup');
    await p.focus('.choices select');
    const level = await p.$eval('.choices select', (e) => e.selectedIndex);
    await tap(level ? 14 : 15);
    assert.notEqual(await p.$eval('.choices select', (e) => e.selectedIndex), level, 'Left and right change a list');
    await p.focus('.setup>.primary');
    await tap(0);
    await p.waitForSelector('.loading');
    await p.evaluate(() => useGame.setState({ status: 'running' }));
    await p.waitForSelector('.hud');
    await hold(7, true);
    await p.evaluate(() => { window.pad.axes[0] = -1; });
    await frames();
    assert.deepEqual(await p.evaluate(() => [drivingInput.throttle, drivingInput.steering]), [true, 1]);
    await p.keyboard.down('Shift');
    await frames();
    assert.deepEqual(await p.evaluate(() => [drivingInput.throttle, drivingInput.boost]), [true, true], 'Keys and controller work together');
    await p.keyboard.up('Shift');
    await hold(7, false);
    await p.evaluate(() => { window.pad.axes[0] = 0; });
    await frames();
    assert.deepEqual(await p.evaluate(() => [drivingInput.throttle, drivingInput.steering]), [false, null]);
    assert.equal(await p.$eval('.meter kbd', (e) => e.innerText), 'RB');
    await tap(1);
    assert.equal(await p.evaluate(() => consumeFire()), true);
    // A lost part turns the Recover button red.
    assert.equal(await p.$('.tools .broken'), null);
    await p.evaluate(() => useGame.getState().updateTelemetry({ ...useGame.getState().telemetry, broken: 1 }));
    await p.waitForSelector('.tools .broken[aria-label="Recover"]');
    await tap(9);
    await p.waitForSelector('.pause');
    await tap(9);
    await p.waitForSelector('.hud');
    // Unplugging it in a race pauses instead of leaving the car to itself.
    await p.evaluate(() => {
      window.pad = null;
      window.dispatchEvent(new Event('gamepaddisconnected'));
    });
    await p.waitForSelector('.pause');
  });
