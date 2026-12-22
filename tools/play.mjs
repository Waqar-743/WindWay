// Drives one whole race by itself, listens to the sound and pictures the finish: node tools/play.mjs [map] [url]
import puppeteer from 'puppeteer-core';
const map = process.argv[2] ?? 'alpine', base = process.argv[3] ?? 'http://127.0.0.1:4175/WindWay/';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 900000, defaultViewport: { width: 1280, height: 720 }, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(), errors = new Set();
page.on('pageerror', error => errors.add(error.message)); page.on('console', message => { if (['error', 'warn'].includes(message.type())) errors.add(message.text().slice(0, 200)); });
await page.evaluateOnNewDocument(() => {
  // Taps whatever reaches the speakers.
  window.sound = { rows: [], captions: [] };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination) { const tap = this.context.createAnalyser(); tap.fftSize = 8192; connect.call(this, tap); sound.tap = tap; }
    return connect.call(this, to, ...rest);
  };
  const data = new Float32Array(8192);
  setInterval(() => {
    const state = window.useGame?.getState(), text = document.querySelector('.caption')?.textContent;
    if (text && sound.captions.at(-1) !== text) sound.captions.push(text);
    if (!sound.tap || !state) return;
    sound.tap.getFloatTimeDomainData(data); let peak = 0, power = 0;
    for (const value of data) { peak = Math.max(peak, Math.abs(value)); power += value * value; }
    sound.rows.push([state.status, peak, power / data.length]);
  }, 150);
});
await page.goto(`${base}?go&testDrive&map=${map}`, { waitUntil: 'load' });
await new Promise(done => setTimeout(done, 1500)); await page.keyboard.press('KeyQ'); // The first press turns the sound on.
await page.evaluate(async source => { const { subscribeCaption, getCaption } = await import(source); sound.said = []; subscribeCaption(() => { if (getCaption()) sound.said.push(`${useGame.getState().status}: ${getCaption()}`); }); }, new URL('src/audio/voice.ts', base).href).catch(() => {}); // Development builds only.
const wait = status => page.waitForFunction(want => window.useGame?.getState().status === want, { timeout: 800000, polling: 200 }, status);
await wait('running'); await new Promise(done => setTimeout(done, 1200)); await page.screenshot({ path: `.shots/play-${map}-go.png` });
await wait('finished');
for (const [name, delay] of [['podium', 2500], ['results', 6000]]) { await new Promise(done => setTimeout(done, delay)); await page.screenshot({ path: `.shots/play-${map}-${name}.png` }); }
console.log(JSON.stringify(await page.evaluate(() => {
  const levels = {};
  for (const [status, peak, power] of sound.rows) { const row = levels[status] ??= { peak: 0, power: 0, n: 0 }; row.peak = Math.max(row.peak, peak); row.power += power; row.n++; }
  for (const key in levels) { const { peak, power, n } = levels[key]; levels[key] = { peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(power / n || 1e-9)).toFixed(1), n }; }
  const { result, page, status } = useGame.getState(); return { levels, captions: sound.said ?? sound.captions, page, status, table: result?.standings.map(row => `${row.name} ${row.time.toFixed(1)}`).join(', '), resets: result?.resets };
})));
console.log('errors:', [...errors].join(' | ') || 'none');
await browser.close();
