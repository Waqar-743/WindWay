import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: Object.fromEntries(Object.entries({
  url: 'http://127.0.0.1:4175/WindWay/', cpu: '4', quality: 'auto',
  maps: 'alpine,town,jungle,snow,circuit', 'chrome-args': '',
}).map(([key, value]) => [key, { type: 'string', default: value }])) });
const cpu = Number(values.cpu), quality = values.quality;
if (!Number.isFinite(cpu) || cpu < 1 || !['low', 'auto', 'high'].includes(quality)) throw Error('Expected --cpu=1 or higher and --quality=low|auto|high');
const executablePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const browser = await puppeteer.launch({
  executablePath, headless: true, protocolTimeout: 300000,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), ...values['chrome-args'].split(/\s+/).filter(Boolean)],
  defaultViewport: { width: 844, height: 390, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, isLandscape: true },
});

async function measure(map, page) {
  page.on('pageerror', e => console.error(map, e.message));
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36');
  await page.evaluateOnNewDocument(quality => {
    localStorage.clear();
    localStorage.setItem('wildway-preferences-v1', JSON.stringify({ settings: { quality } }));
  }, quality);
  const url = new URL(values.url);
  for (const key of ['go', 'skipIntro', 'three', 'testDrive']) url.searchParams.set(key, '');
  url.searchParams.set('map', map);
  await page.goto(url.href, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => ['countdown', 'running'].includes(window.useGame?.getState().status) && window.roots?.size, { timeout: 180000 });
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  await page.waitForFunction(() => useGame.getState().status === 'running', { timeout: 60000 });
  const start = await metrics();
  const result = await page.evaluate(() => new Promise(resolve => {
    const { store, fiber } = roots.values().next().value;
    const { gl, internal } = store.getState();
    // Time blocks of Fiber callbacks with markers so React can still replace their refs.
    const list = internal.subscribers;
    // The Rapier provider exposes both sides of each fixed step in the dev tree.
    function provider(node) {
      if (!node) return;
      const value = node.memoizedProps?.value;
      return value?.beforeStepCallbacks ? value : provider(node.child) || provider(node.sibling);
    }
    const context = provider(fiber?.current);
    let ticks = 0, engine = 0, before = 0, firstTick = 0;
    context?.beforeStepCallbacks.add({ current() { before = performance.now(); } });
    context?.afterStepCallbacks.add({ current() { engine += performance.now() - before; ticks++; } });
    const physics = list.find(s => /\bonStep\w*\(/.test(String(s.ref.current)));
    let begin = 0, step = 0, simulation = 0, updates = 0, render = 0, calls = 0, triangles = 0;
    const marker = (current, priority = 0) => ({ ref: { current }, priority, store });
    list.unshift(marker(() => { begin = performance.now(); }, -Infinity));
    if (physics) list.splice(list.indexOf(physics), 1, marker(() => { step = performance.now(); }), physics,
      marker(() => { simulation += performance.now() - step; }));
    const draw = gl.render, times = [], initialDetail = gl.domElement.dataset.detail;
    let first, previous, firstSim;
    gl.info.autoReset = false;
    gl.render = function (...args) {
      const now = performance.now();
      updates += now - begin;
      gl.info.reset();
      draw.apply(this, args);
      const end = performance.now();
      render += end - now;
      if (!first) { first = end; firstTick = ticks; firstSim = useGame.getState().telemetry.elapsed; }
      else times.push(end - previous);
      previous = end;
      calls += gl.info.render.calls;
      triangles += gl.info.render.triangles;
      if (end - first < 20000) return;
      gl.render = draw;
      const state = useGame.getState(), frames = times.length, seconds = (end - first) / 1000;
      times.sort((a, b) => a - b);
      const mean = sum => +(sum / (frames + 1)).toFixed(2);
      const percentile = q => +times[Math.ceil(frames * q) - 1].toFixed(2);
      resolve({
        map: state.selectedMap, status: state.status, frames, fps: +(frames / seconds).toFixed(2),
        p95Ms: percentile(.95), p99Ms: percentile(.99), longestMs: percentile(1),
        steps: ticks - firstTick, worldStepMs: ticks ? mean(engine) : null, msPerStep: ticks ? +(engine / ticks).toFixed(3) : null,
        physicsMs: physics ? mean(simulation) : null, otherUpdatesMs: mean(updates - simulation), renderMs: mean(render),
        calls: Math.round(mean(calls)), triangles: Math.round(mean(triangles)),
        tier: gl.domElement.dataset.tier || (state.settings.quality === 'high' ? 'high' : gl.shadowMap.enabled ? 'medium' : 'low'),
        resolution: [gl.domElement.width, gl.domElement.height], dpr: gl.getPixelRatio(),
        simulatedSecondsPerSecond: +((ticks ? (ticks - firstTick) / 60 : state.telemetry.elapsed - firstSim) / seconds).toFixed(3),
        initialDetail, detail: gl.domElement.dataset.detail, raceSecondsPerSecond: +((state.telemetry.elapsed - firstSim) / seconds).toFixed(3),
      });
    };
  }));
  const end = await metrics();
  const ms = key => +((end[key] - start[key]) * 1000 / result.frames).toFixed(2);
  if (map !== result.map) throw Error('Unknown map ' + map);
  console.log(JSON.stringify({ cpu, quality, ...result, scriptMs: ms('ScriptDuration'), taskMs: ms('TaskDuration'), layoutMs: ms('LayoutDuration'), styleMs: ms('RecalcStyleDuration') }));
}

try {
  for (const map of values.maps.split(',')) {
    const page = await browser.newPage();
    try { await measure(map, page); } finally { await page.close(); }
  }
} finally { await browser.close(); }
