// Saves the finished scenery of every map for the light bake: node tools/bake/export.mjs <out folder> [map ...]
// Needs the development server (npm run dev).
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const [out, ...only] = process.argv.slice(2), maps = only.length ? only : ['alpine', 'town', 'jungle', 'snow', 'circuit'];
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--mute-audio'], defaultViewport: { width: 320, height: 180 } });
for (const map of maps) {
  const page = await browser.newPage();
  page.on('pageerror', error => console.log(map, 'PAGE ERROR', error.message));
  await page.goto(`http://127.0.0.1:4175/WindWay/?go&skipIntro&three&map=${map}`, { timeout: 180000 });
  await page.waitForFunction(() => window.useGame?.getState().ready && window.roots, { timeout: 300000 });
  const scene = await page.evaluate(async () => {
    const { TRACK_POINTS } = await import('/WindWay/src/game/track.ts');
    const pack = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
    const result = { track: TRACK_POINTS.map(p => p.point.toArray()), items: [], meshes: [] };
    [...window.roots.values()][0].store.getState().scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.updateWorldMatrix(true, false);
      if (mesh.userData.shape) result.items.push({ shape: mesh.userData.shape, matrix: pack(new Float32Array(mesh.instanceMatrix.array)), tile: pack(Float32Array.from({ length: mesh.count }, (_, i) => mesh.geometry.attributes.tiled.getX(i))) });
      else if (mesh.userData.ground) {
        const g = mesh.geometry, p = g.attributes.position, points = new Float32Array(p.count * 3), v = mesh.position.clone();
        for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3);
        result.meshes.push({ points: pack(points), index: pack(g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i)) });
      }
    });
    return result;
  });
  writeFileSync(`${out}/${map}.json`, JSON.stringify(scene));
  console.log(map, scene.items.length, 'groups', scene.meshes.length, 'ground meshes');
  await page.close();
}
await browser.close();
