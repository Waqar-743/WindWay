// Steps through the opening film at exact times and makes one contact sheet: node tools/film.mjs <map> [out.png] [--size WxH] [--car id] [--times 0.5,1,...]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const map = process.argv[2] ?? 'alpine', out = process.argv[3]?.endsWith('.png') ? process.argv[3] : `.shots/film-${map}.png`;
const flag = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const [width, height] = flag('size', '1280x720').split('x').map(Number), car = flag('car', '');
const times = flag('times', '0.3,1.2,2.1,2.9,3.5,4.3,5,5.6,6.2,6.7,7.4,8,8.6,9.2,9.8,10.4,11,11.5,12.2,12.9,13.4,14,14.6,14.99').split(',').map(Number);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width, height }, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => console.log('PAGE ERROR', error.message));
  page.on('console', message => { if (['error', 'warn'].includes(message.type())) console.log(message.type(), message.text().slice(0, 300)); });
  await page.evaluateOnNewDocument(() => {
    const now = performance.now.bind(performance), wait = window.setTimeout.bind(window); window.held = null;
    performance.now = () => window.held ?? now();
    window.setTimeout = (run, delay, ...rest) => wait(run, delay > 16000 ? 1e8 : delay, ...rest); // The film's own time limit.
  });
  await page.goto(`http://127.0.0.1:4175/WindWay/?map=${map}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.useGame);
  await page.evaluate(id => { if (id) useGame.getState().selectCar(id); useGame.getState().startRace(); }, car);
  await page.waitForFunction(() => { if (useGame.getState().status !== 'intro') return false; held ??= performance.now(); return true; }, { timeout: 90000 });
  const frames = count => page.evaluate(async n => { while (n--) await new Promise(requestAnimationFrame); }, count);
  await frames(6); const start = await page.evaluate(() => held), shots = [];
  for (const time of times) {
    await page.evaluate(at => { held = at; }, start + time * 1000); await frames(4);
    shots.push(await sharp(await page.screenshot()).resize({ width: width > height ? 480 : 240 }).toBuffer());
  }
  const { width: w, height: h } = await sharp(shots[0]).metadata(), columns = width > height ? 4 : 8;
  await sharp({ create: { width: w * columns, height: h * Math.ceil(shots.length / columns), channels: 3, background: '#000' } })
    .composite(shots.map((input, i) => ({ input, left: i % columns * w, top: Math.floor(i / columns) * h }))).png().toFile(out);
  console.log(map, out, await page.evaluate(() => useGame.getState().status));
} finally { await browser.close(); }
