// Real-GPU Chrome capture: node tools/shot.mjs <url> <out.png> [--wait ms] [--size WxH] [--eval js] [--keys "KeyW:3000,KeyA:400"] [--every ms --count n] [--mobile]
import puppeteer from 'puppeteer-core';
const [url, out, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i < 0 ? fallback : rest[i + 1]; };
if (!url || !out) { console.error('Usage: node tools/shot.mjs <url> <out.png> [options]'); process.exit(1); }
const [width, height] = flag('size', '1280x720').split('x').map(Number);
const mobile = rest.includes('--mobile');
const executablePath = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await puppeteer.launch({ executablePath, headless: true, defaultViewport: { width, height, isMobile: mobile, hasTouch: mobile },
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const sleep = ms => new Promise(done => setTimeout(done, ms));
try {
  const page = await browser.newPage();
  page.on('pageerror', error => console.log('PAGE ERROR', error.message));
  page.on('console', message => { if (['error', 'warn'].includes(message.type())) console.log(message.type(), message.text().slice(0, 400)); });
  page.on('requestfailed', request => console.log('FAILED', request.url()));
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await sleep(Number(flag('wait', 3000)));
  const script = flag('eval');
  if (script) console.log('eval:', JSON.stringify(await page.evaluate(script)));
  for (const key of (flag('keys', '') || '').split(',').filter(Boolean)) {
    const [code, hold] = key.split(':'); await page.keyboard.down(code); await sleep(Number(hold ?? 100)); await page.keyboard.up(code);
  }
  if (script || flag('keys')) await sleep(Number(flag('after', 600)));
  const count = Number(flag('count', 1));
  for (let i = 0; i < count; i++) {
    await page.screenshot({ path: count > 1 ? out.replace(/\.png$/, `-${i}.png`) : out });
    if (i < count - 1) await sleep(Number(flag('every', 500)));
  }
} finally { await browser.close(); }
