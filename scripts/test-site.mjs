import assert from 'node:assert/strict';
import { statSync, readdirSync } from 'node:fs';
import { browserTest } from './test-ui.mjs';

const files = readdirSync('src/ui');
const size = (name) => statSync('src/ui/' + name).size;
assert.ok(files.reduce((sum, name) => sum + size(name), 0) <= 700000);
assert.ok(files.filter((f) => f.endsWith('.woff2')).reduce((sum, f) => sum + size(f), 0) <= 70000);
for (const name of ['hero', 'hero-portrait']) assert.ok(size(name + '.webp') <= 170000);
for (const map of ['alpine', 'jungle', 'snow', 'town', 'circuit']) assert.ok(size('poster-' + map + '.webp') <= 70000);
await browserTest(async (p) => {
  assert.equal(await p.$('.scene'), null);
  assert.deepEqual(await p.$$eval('nav button', (list) => list.map((b) => b.innerText.trim())), [
    'Race',
    'Garage',
    'How to play',
    'Settings',
  ]);
  await p.click('nav button:nth-child(2)');
  await p.waitForSelector('.garage');
  await p.click('.paint button:nth-child(3)');
  assert.equal(await p.$eval('.paint button:nth-child(3)', (b) => b.ariaPressed), 'true');
  assert.equal((await p.$$('progress')).length, 3);
  await p.click('header button');
  await p.click('nav button:nth-child(3)');
  assert.equal((await p.$$('article')).length, 3);
  await p.click('header button');
  await p.click('nav button:nth-child(4)');
  await p.click('label:last-child input');
  assert.equal(await p.evaluate(() => useGame.getState().settings.reducedMotion), true);
  await p.click('header button');
  await p.click('nav button');
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  assert.equal((await p.$$('.posters img')).length, 4);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.titleScreen');
});
