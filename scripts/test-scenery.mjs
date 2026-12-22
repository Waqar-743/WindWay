// Builds every map in Chrome and checks that nothing solid-looking stands on the driving line. Needs a real or software GPU.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 4197, strictPort: true, host: '127.0.0.1', hmr: false, open: false }, logLevel: 'error' });
await server.listen();
const executablePath = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(path => existsSync(path));
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 300000, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--mute-audio'] });
try {
  const page = await browser.newPage();
  for (const map of ['alpine', 'town', 'jungle', 'snow', 'circuit']) {
    await page.goto(`http://127.0.0.1:4197/WindWay/?go&skipIntro&three&map=${map}`, { timeout: 120000 });
    await page.waitForFunction(() => window.useGame?.getState().status === 'running' && window.roots, { timeout: 120000 });
    const blocked = await page.evaluate(async () => {
      const track = { ...(await import('/WindWay/src/game/track.ts')), ...(await import('/WindWay/src/game/trackFeatures.ts')) }, { SNOW_HURDLES } = await import('/WindWay/src/game/snowCourse.ts');
      const { selectedMap } = window.useGame.getState(), found = {};
      const allowed = (progress, point) => selectedMap === 'snow'
        ? SNOW_HURDLES.some(({ position }) => Math.hypot(position[0] - point.x, position[2] - point.z) < 5)
        : track.HAS_JUMP && track.jumpDistance(progress) >= -1 && track.jumpDistance(progress) <= track.BOOST_JUMP.length + 1;
      [...window.roots.values()][0].store.getState().scene.traverse(mesh => {
        if (!mesh.isInstancedMesh || !mesh.userData.cell) return; // Only the world kit's own scenery.
        mesh.geometry.computeBoundingBox();
        const { min, max } = mesh.geometry.boundingBox, matrix = mesh.matrix.clone(), point = min.clone();
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          for (const x of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const y of [0.02, 0.3, 0.6, 0.98]) for (const z of min.z === max.z ? [0.5] : [0.1, 0.3, 0.5, 0.7, 0.9]) {
            point.set(min.x + (max.x - min.x) * x, min.y + (max.y - min.y) * y, min.z + (max.z - min.z) * z).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
            const near = track.nearestTrackPoint(point.x, point.z), height = point.y - near.point.y;
            if (near.distance < track.roadHalfWidthAt(near.progress) - 0.35 && height > 0.25 && height < 2.2 && !allowed(near.progress, point)) found[near.progress.toFixed(2)] = mesh.geometry.type;
          }
        }
      });
      return found;
    });
    assert.deepEqual(blocked, {}, `${map}: scenery stands on the road`);
    console.log(`PASS ${map}: the driving line is clear`);
  }
} finally { await browser.close(); await server.close(); }
process.exit(0);
