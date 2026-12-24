// Plays the installed app on a real Android system (a phone or emulator reached with adb).
// Usage: node scripts/test-android-device.mjs <debug.apk> [release.apk] [screenshot folder]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const [debugApk, releaseApk, out = 'device-shots'] = process.argv.slice(2);
const APP = 'com.waqar.windway', PORT = 9333, wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** An emulator sometimes never answers a command, so each one gets two minutes and a second try. */
const adb = (...args) => {
  const ask = () => execFileSync('adb', args, { maxBuffer: 1 << 26, timeout: 120000, killSignal: 'SIGKILL' });
  try { return ask(); } catch (problem) {
    if (problem.code !== 'ETIMEDOUT') throw problem;
    results.push(`NOTE  the phone did not answer "${args.slice(0, 4).join(' ')}", trying again`); console.log(results.at(-1));
    execFileSync('adb', ['kill-server'], { timeout: 30000 }); execFileSync('adb', ['wait-for-device'], { timeout: 120000 });
    return ask();
  }
};
const sh = (...args) => adb('shell', ...args).toString().trim();
const failures = [], results = [], details = [];
const check = (ok, name, detail = '') => {
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`;
  console.log(line); results.push(line); if (!ok) failures.push(line); return ok;
};
/** Puts the results on the GitHub build page as well. */
function finish(error) {
  if (error) {
    check(false, 'the test ran to the end', error.stack);
    for (const [name, ...command] of [['window', 'dumpsys window | grep mCurrentFocus'], ['crash', 'logcat -d -b crash | cut -c1-220 | tail -40'], ['log', 'logcat -d | grep -iE "windway|chromium|lowmemorykiller|am_kill|has died|webview" | grep -vE "hidden method|AppsFilter|Ime|variations|ziparchive" | cut -c7-200 | tail -20']]) {
      try { details.push(`${name}: ${sh(...command)}`); } catch (problem) { details.push(`${name}: ${problem.message}`); }
    }
    try { adb('exec-out', 'screencap', '-p').length && shot('failure').catch(() => {}); } catch { /* No screen to save. */ }
  }
  const note = (kind, lines) => { if (process.env.GITHUB_ACTIONS && lines.length) console.log(`::${kind} title=Android device test::${lines.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`); };
  note('error', failures); note('notice', results); note('warning', details);
  console.log(failures.length ? `\n${failures.length} failed.` : '\nEverything passed.');
  process.exit(failures.length ? 1 : 0);
}
process.on('unhandledRejection', finish); process.on('uncaughtException', finish);
mkdirSync(out, { recursive: true });

let shots = 0;
/** Saves the screen and says how varied it is, so a black or blank screen fails. */
async function shot(name) {
  const png = adb('exec-out', 'screencap', '-p'), file = `${out}/${String(shots++).padStart(2, '0')}-${name}.jpg`;
  const image = sharp(png), { channels } = await image.stats();
  await image.jpeg({ quality: 80 }).toFile(file);
  const spread = Math.round(channels.slice(0, 3).reduce((sum, c) => sum + c.stdev, 0) / 3);
  check(spread > 12, `the ${name} screen is drawn`, `contrast ${spread}`);
}
const crashes = () => adb('logcat', '-d', '-b', 'crash').toString().split('\n').filter((line) => line.includes(APP));
const pid = () => { try { return sh('pidof', APP).split(' ')[0]; } catch { return ''; } };
const launch = () => sh('am', 'start', '-W', '-n', `${APP}/.MainActivity`);
const install = (apk) => { try { adb('uninstall', APP); } catch { /* Not installed yet. */ } adb('install', apk); };

/** A plain DevTools connection to the app's WebView. */
async function connect() {
  let id = '', page;
  for (let i = 0; i < 60 && !page; i++) {
    await wait(1000);
    if (!(id = pid())) continue;
    try {
      adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${id}`);
      page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((target) => target.url.includes('/assets/game/'));
    } catch { /* The WebView is still starting. */ }
  }
  if (!page) throw new Error('The app opened no WebView.');
  const socket = new WebSocket(page.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]*/, `ws://127.0.0.1:${PORT}`)), pending = new Map(), errors = [];
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('DevTools refused the connection.')); });
  let next = 0;
  socket.onclose = () => { for (const [, answer] of pending) answer({ error: { message: 'the app closed' } }); pending.clear(); };
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) errors.push(`${message.params.response.status} ${message.params.response.url}`);
    if (message.method === 'Network.requestWillBeSent' && !/^(data|blob):|^https:\/\/appassets\.androidplatform\.net\//.test(message.params.request.url)) errors.push(`outside request ${message.params.request.url}`);
    pending.get(message.id)?.(message); pending.delete(message.id);
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    const key = ++next, timer = setTimeout(() => fail(new Error(`${method} got no answer`)), 240000);
    pending.set(key, (message) => { clearTimeout(timer); if (message.error) fail(new Error(message.error.message)); else done(message.result); });
    socket.send(JSON.stringify({ id: key, method, params }));
  });
  await send('Runtime.enable'); await send('Network.enable');
  const run = async (code) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(() => { const game = document.querySelector('iframe')?.contentDocument; ${code} })()`, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** The middle of a button in the menus or the race, in page pixels. */
  const find = (text) => run(`
    const frame = document.querySelector('iframe')?.getBoundingClientRect();
    for (const [doc, x, y] of [[game, frame?.x ?? 0, frame?.y ?? 0], [document, 0, 0]]) for (const b of doc?.querySelectorAll('button') ?? []) {
      const r = b.getBoundingClientRect(), name = ((b.ariaLabel ?? '') + ' ' + b.innerText).trim();
      if (r.width && !b.disabled && new RegExp(${JSON.stringify(text)}, 'i').test(name)) return { x: x + r.x + r.width / 2, y: y + r.y + r.height / 2 };
    } return null;`);
  const until = async (test, seconds = 60) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(500)) { const value = await test(); if (value) return value; } return null; };
  const touch = (type, ...points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, index) => ({ ...point, id: point.id ?? index })) });
  const tap = async (text, seconds = 40) => {
    const at = await until(() => find(text), seconds);
    if (!at) { check(false, `button "${text}" can be found`, await run('return (game ?? document).body.innerText.slice(0, 160)')); return false; }
    await touch('touchStart', at); await wait(80); await touch('touchEnd'); await wait(700); return true;
  };
  const text = () => run(`return ((game?.body.innerText ?? '') + ' ' + document.body.innerText).replace(/\\s+/g, ' ')`);
  const speed = () => run(`return parseInt(game?.querySelector('.speed')?.innerText ?? '-1', 10)`);
  return { run, find, until, touch, tap, text, speed, errors, close: () => socket.close() };
}
const screen = (app) => app.run('return document.querySelector("main")?.dataset.appPage ?? ""');
const state = (app) => app.run('return JSON.parse(window.WindwayAndroidHost.loadState() ?? "null")');

async function race(app, map, full) {
  if (!await app.tap('start race')) return;
  const skip = await app.until(() => app.find('^skip'), 120);
  check(skip, `${map}: the opening film plays`, skip ? '' : (await app.text()).slice(0, 160));
  if (!skip) return;
  if (full) await shot('film');
  await app.tap('^skip');
  const go = await app.until(() => app.find('^accelerate'), 60);
  if (!check(go, `${map}: the driving controls are shown`)) return;
  await app.touch('touchStart', go);
  const top = await app.until(async () => { const v = await app.speed(); return v > 15 && v; }, 150);
  check(top, `${map}: the car drives while Go is held`, `${top ?? await app.speed()} km/h`);
  await shot(`race-${map}`);
  if (full) {
    // A second finger must work while the first still holds Go.
    const camera = await app.find('camera');
    await app.touch('touchStart', { ...go, id: 0 }, { ...camera, id: 1 }); await wait(150);
    await app.touch('touchMove', { ...go, id: 0 }); await wait(2500);
    // Nobody steers here, so the car may be slow after touching a wall. Only a held Go makes it gain speed again.
    let last = await app.speed();
    const gained = await app.until(async () => { const now = await app.speed(), more = now >= last + 2; last = now; return more && now; }, 60);
    check(gained, 'Go still drives after a second finger presses Camera', `${gained ?? last} km/h`);
  }
  await app.touch('touchEnd');
  sh('input', 'keyevent', 'KEYCODE_BACK');
  check(await app.until(() => app.find('resume'), 30), `${map}: the phone's Back button pauses`);
  if (!full) return;
  await shot('pause');
  await app.tap('resume');
  check(await app.until(() => app.find('^accelerate'), 30), 'Resume returns to the race');
  sh('input', 'keyevent', 'KEYCODE_HOME'); await wait(3000); launch(); await wait(3000);
  check(await app.until(() => app.find('resume'), 30), 'leaving the app pauses the race');
}

// Android's own first-time full-screen message would cover the app, and a phone is busy just after starting.
sh('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
// Without a graphics chip every pixel is drawn by the processor, so the screen is small.
if (process.env.GITHUB_ACTIONS) { sh('wm', 'size', '480x1040'); sh('wm', 'density', '180'); }
await wait(30000);

if (releaseApk && existsSync(releaseApk)) {
  adb('logcat', '-c'); install(releaseApk); launch(); await wait(20000);
  check(pid(), 'the release app opens and stays open'); check(!crashes().length, 'the release app has no crash', crashes()[0] ?? '');
  await shot('release-first-start');
}

adb('logcat', '-c'); install(debugApk); launch();
let app = await connect(), seen = [];
check(await app.until(async () => await screen(app) === 'howto', 60), 'the first start shows How to play', await screen(app));
await shot('how-to-play');
await app.tap('^back');
check(await screen(app) === 'home', 'Back returns home'); await shot('home');
// An emulator draws on the processor, so it plays with Low graphics. This also proves that saves reach the phone.
await app.tap('^settings');
await app.run(`const quality = [...document.querySelectorAll('select')].find((item) => item.closest('label')?.innerText.startsWith('Quality'));
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(quality, 'low'); quality.dispatchEvent(new Event('change', { bubbles: true }));`);
sh('input', 'keyevent', 'KEYCODE_HOME'); await wait(4000);
seen.push(...app.errors); app.close(); sh('am', 'force-stop', APP); await wait(4000); launch(); app = await connect();
check(await app.until(async () => await screen(app) === 'home', 60), 'a later start opens Home');
check((await state(app)).config.quality === 'low', 'settings survive closing the app');
for (const [button, page] of [['^garage', 'garage'], ['^records', 'records'], ['how to play', 'howto'], ['^settings', 'settings'], ['^race', 'setup']]) {
  await app.tap(button); check(await app.until(async () => await screen(app) === page, 60), `${page} opens`); await wait(3000); await shot(page);
  sh('input', 'keyevent', 'KEYCODE_BACK'); 
  check(await app.until(async () => await screen(app) === 'home', 60), `the phone's Back button leaves ${page}`);
}

await app.tap('^race');
const maps = await app.run('return [...document.querySelectorAll(".posters button")].map((b) => b.innerText.trim())');
check(maps.length === 5, 'all five tracks are offered', maps.join(', '));
for (const [index, map] of maps.entries()) for (let attempt = 1; ; attempt++) {
  try {
    if (await screen(app) !== 'setup') await app.tap('^race');
    await app.tap(`^${map}`);
    await race(app, map, index === 0);
    await app.tap('main menu|stop|save');
    check(await app.until(async () => await screen(app) === 'home', 30), `${map}: stopping returns home`);
    break;
  } catch (problem) {
    // An overloaded emulator can drop off adb. A crash of the app itself still fails below.
    if (attempt === 3) throw problem;
    results.push(`NOTE  ${map}: lost the phone (${problem.message}), trying again`); console.log(results.at(-1));
    seen.push(...app.errors); app.close(); await wait(10000);
    try { adb('reconnect', 'offline'); } catch { /* Already back. */ }
    execFileSync('adb', ['wait-for-device'], { timeout: 180000 });
    check(!crashes().length, `${map}: the app did not crash`, crashes()[0] ?? '');
    sh('am', 'force-stop', APP); await wait(4000); launch(); app = await connect();
    await app.until(async () => await screen(app) === 'home', 60);
  }
}
check((await state(app)).savedRun, 'the race is saved'); check(await app.find('^continue'), 'Home offers Continue'); await shot('home-continue');
seen.push(...app.errors);
check(!seen.length, 'no script errors, missing files or outside requests', [...new Set(seen)].slice(0, 5).join(' | '));
check(!crashes().length, 'the app never crashed', crashes()[0] ?? '');
app.close();
finish();
