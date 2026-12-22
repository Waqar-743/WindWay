// Frame rate and scene cost while the car drives itself: node tools/measure.mjs [map ...]
import puppeteer from 'puppeteer-core';
const maps = process.argv.slice(2).length ? process.argv.slice(2) : ['alpine', 'town', 'jungle', 'snow', 'circuit'];
for (const map of maps) {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 1280, height: 720 }, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(); const errors = new Set();
  page.on('pageerror', error => errors.add(error.message)); page.on('console', message => { if (['error', 'warn'].includes(message.type())) errors.add(message.text().slice(0, 160)); });
  await page.evaluateOnNewDocument(() => {
    window.cost = { calls: 0, triangles: 0, last: null };
    for (const kind of [WebGL2RenderingContext.prototype]) for (const [name, count, copies] of [['drawElements', 1, 0], ['drawArrays', 2, 0], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) {
      const draw = kind[name]; kind[name] = function (...args) { cost.calls++; cost.triangles += args[count] / 3 * (copies ? args[copies] : 1); return draw.apply(this, args); };
    }
  });
  const started = Date.now();
  await page.goto(`http://127.0.0.1:4175/WindWay/?go&skipIntro&testDrive&map=${map}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.useGame?.getState().status === 'running', { timeout: 90000 }).catch(() => {});
  const ready = (Date.now() - started) / 1000; await new Promise(done => setTimeout(done, 6000));
  const result = await page.evaluate(() => new Promise(done => {
    const times = []; let first = 0, previous = 0; cost.calls = cost.triangles = 0;
    requestAnimationFrame(function frame(now) { if (!first) first = now; else times.push(now - previous); previous = now;
      if (now - first < 10000) return requestAnimationFrame(frame);
      times.sort((a, b) => a - b);
      done({ fps: +(times.length / 10).toFixed(1), slowest5pc: +times[Math.floor(times.length * 0.95)].toFixed(1), calls: Math.round(cost.calls / times.length), triangles: Math.round(cost.triangles / times.length), status: useGame.getState().status, speed: Math.round(useGame.getState().telemetry.speed) }); });
  }));
  await page.screenshot({ path: `.shots/measure-${map}.png` });
  console.log(map, JSON.stringify({ ready, ...result }), [...errors].slice(0, 4).join(' | '));
  await browser.close();
}
