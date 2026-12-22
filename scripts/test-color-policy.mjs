import assert from 'node:assert/strict';
import { browserTest } from './test-ui.mjs';
await browserTest(async (p) => {
  for (const page of ['home', 'map', 'howto', 'garage', 'settings', 'race', 'results']) {
    const failures = await p.evaluate(async (page) => {
      useGame.setState({
        page,
        status: page === 'race' ? 'running' : 'idle',
        result: { newBest: true, time: 12 },
      });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      function luminance(rgb) {
        const [r, g, b] = rgb
          .match(/\d+/g)
          .map((x) => x / 255)
          .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      const bad = [];
      for (const el of document.querySelectorAll('.ww *')) {
        if (!el.offsetWidth || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        let parent = el;
        while (parent && !getComputedStyle(parent).backgroundColor.startsWith('rgb('))
          parent = parent.parentElement;
        if (!parent) continue;
        const style = getComputedStyle(el);
        const a = luminance(style.color),
          b = luminance(getComputedStyle(parent).backgroundColor);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < (parseFloat(style.fontSize) >= 24 ? 3 : 4.5)) bad.push([el.innerText, ratio]);
      }
      return bad;
    }, page);
    assert.deepEqual(failures, [], page + JSON.stringify(failures));
  }
});
