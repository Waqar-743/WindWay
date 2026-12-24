import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const game = join(root, 'android/app/src/main/assets/game');
const manifest = JSON.parse(await readFile(join(game, 'asset-manifest.json'), 'utf8'));
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks += 1; };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const html = await readFile(join(game, 'index.html'), 'utf8');

check(manifest.base === './', 'Android bundle has a relative base');
check(!html.includes('src="/WindWay/') && !html.includes('href="/WindWay/'), 'Android entry has no GitHub Pages base');
check(!html.includes('/src/main.tsx'), 'Android entry references compiled game assets');
const resourceLinks = [...html.matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)=["']([^"']+)["']/g)]
  .map(match => match[1]).filter(path => !/^(?:https?:|data:|#)/.test(path));
check(resourceLinks.some(path => /^\.\/assets\/.*\.js$/.test(path)), 'Compiled relative JavaScript entry exists');

for (const prefix of ['/assets/game/', '/a/very/different-local-token/game/']) {
  const base = new URL(`${prefix}index.html`, 'https://appassets.androidplatform.net');
  for (const path of [...resourceLinks, ...manifest.models, 'cartoon-pack/formula-racer.svg', 'fonts/outfit-500.ttf', ...['alpine', 'jungle', 'snow', 'town', 'circuit'].map(map => `world/${map}/sky.avif`)]) {
    const resolved = new URL(path, base);
    check(resolved.origin === base.origin && resolved.pathname.startsWith(prefix), `Relative asset stays under offline origin prefix: ${path}`);
    const decoded = decodeURIComponent(resolved.pathname.slice(prefix.length));
    check(!decoded.includes('..') && (await stat(join(game, decoded))).isFile(), `Bundled relative asset exists: ${decoded}`);
  }
}

const js = [];
for (const item of manifest.files) {
  check(!item.path.startsWith('/') && !item.path.split('/').includes('..'), `Safe bundled path: ${item.path}`);
  const bytes = await readFile(join(game, item.path));
  check(bytes.length === item.bytes && hash(bytes) === item.sha256, `Bundle inventory hash: ${item.path}`);
  if (item.path.endsWith('.js')) js.push(bytes.toString('utf8'));
  if (item.path.endsWith('.css')) {
    const css = bytes.toString('utf8');
    check(!/@import\s+(?:url\(\s*)?['"]?(?:https?:)?\/\//i.test(css), 'Offline styles never import remote fonts');
    check(!/url\(\s*['"]?\/fonts\//i.test(css), 'Offline font URLs are rewritten to relative paths');
  }
}

const code = js.join('\n');
check(code.includes('WindwayMobile'), 'Native game bridge is included in the real game bundle');
check(code.includes('WindwayAndroidHost'), 'Native Kotlin Android host interface is included in the bundle');
for (const method of ['configure', 'start', 'command', 'steer']) {
  check(new RegExp(`\\b${method}\\b`).test(code), `Native bridge method ${method} is bundled`);
}

for (const pack of ['cartoon-pack', 'jungle-pack', 'snow-pack', 'branding']) {
  const source = (await readdir(join(root, 'public', pack))).filter(path => path.endsWith('.svg')).sort();
  const bundled = (await readdir(join(game, pack))).filter(path => path.endsWith('.svg')).sort();
  assert.deepEqual(bundled, source, `All ${pack} SVGs are available offline`);
  checks += 1;
  for (const file of source) {
    check(hash(await readFile(join(game, pack, file))) === hash(await readFile(join(root, 'public', pack, file))), `Offline SVG matches source: ${pack}/${file}`);
  }
}

// Every photograph and light file the website uses must be in the app too, byte for byte.
const pictures = (await readdir(join(root, 'public/world'), { recursive: true, withFileTypes: true })).filter(item => item.isFile());
check(pictures.length >= 30, 'The website has its photographed world');
for (const item of pictures) {
  const source = join(item.parentPath ?? item.path, item.name), path = source.slice(join(root, 'public').length + 1);
  check(hash(await readFile(source)) === hash(await readFile(join(game, path)).catch(() => Buffer.alloc(0))), `Offline picture matches the website: ${path}`);
}

const modelFiles = manifest.files.filter(item => item.path.endsWith('.glb'));
check(modelFiles.length === 4 && manifest.models.length === 4, 'Both cars are bundled, each with its lighter rival version');
check(modelFiles.every(item => manifest.models.includes(item.path) && item.bytes < 600 * 1024), 'Car models are the optimized delivery variants');
check(!manifest.files.some(item => /(?:^|\/)(?:img|3d-Model|mclaren-mcl36)(?:\/|$)|\.gltf$|\.map$/.test(item.path)), 'No legacy authoring models or source maps enter APK assets');
check((await readFile(join(game, 'MODEL_CREDITS.md'), 'utf8')) === (await readFile(join(root, 'public/MODEL_CREDITS.md'), 'utf8')), 'Offline model attribution and noncommercial license preserved');
check(manifest.totalBytes === manifest.files.reduce((sum, item) => sum + item.bytes, 0), 'Offline bundle size inventory matches files');
console.log(`${checks} offline Android web bundle checks passed.`);
