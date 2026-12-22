// Plays the production build once online, then with the network off. Needs Chrome: npm run build && node scripts/test-offline.mjs
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4199, strictPort: true, open: false } });
const url = 'http://localhost:4199/WindWay/';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
  const problems = []; page.on('pageerror', error => problems.push(error.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(async () => {
    const names = await caches.keys(); const name = names.find(key => key.startsWith('windway-')); if (!name) return false;
    const text = await (await fetch('./sw.js')).text(); const total = JSON.parse(text.match(/const FILES = (\[.*?\]);/)[1]).length;
    return (await (await caches.open(name)).keys()).length >= total;
  }, { timeout: 120000, polling: 1000 });
  console.log('PASS the whole game is stored after one visit');
  await server.httpServer.close(); server.httpServer.closeAllConnections?.();
  await page.setOfflineMode(true);
  await page.goto(url + '?map=town', { waitUntil: 'load' });
  await page.waitForSelector('nav button', { timeout: 20000 });
  const press = async pattern => page.evaluate(source => { const button = [...document.querySelectorAll('button')].find(item => new RegExp(source, 'i').test(item.textContent)); if (!button) throw new Error('Missing button ' + source); button.click(); }, pattern);
  await press('^\\s*Race'); await new Promise(done => setTimeout(done, 700)); await press('Start race');
  await page.waitForSelector('canvas', { timeout: 60000 });
  await new Promise(done => setTimeout(done, 9000)); await page.keyboard.press('Escape');
  await page.waitForFunction(() => /km\/h/.test(document.body.innerText), { timeout: 60000 });
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  assert.deepEqual(problems, []);
  console.log('PASS a race opens with no connection at all');
} finally { await browser.close(); await server.httpServer.close?.(); }
process.exit(0);
