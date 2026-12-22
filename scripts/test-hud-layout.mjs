import assert from 'node:assert/strict';
import { browserTest } from './test-ui.mjs';
import { mkdirSync } from 'node:fs';
const failures = [];
await browserTest(async (p) => {
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [800, 450],
    [390, 844],
    [844, 390],
  ]) {
    await p.setViewport({ width, height });
    for (const state of [
      'home',
      'map',
      'garage',
      'settings',
      'howto',
      'loading',
      'intro',
      'countdown',
      'running',
      'grid',
      'launch',
      'wrong',
      'hit',
      'miss',
      'recovering',
      'paused',
      'results',
      'error',
    ]) {
      const issue = await p.evaluate(async (state) => {
        const page = ['home', 'map', 'garage', 'settings', 'howto', 'results'].includes(state) ? state : 'race';
        const status =
          page === 'results'
            ? 'finished'
            : page !== 'race'
              ? 'idle'
              : ['hit', 'miss', 'error', 'grid', 'launch', 'wrong'].includes(state)
                ? 'running'
                : state;
        const standings = ['Ahmed', 'Waqar', 'Ali', 'Akram', 'Tahir'].map((name, i) => ({
          name,
          model: 'Mountain arrow',
          color: 'red',
          time: 80 + i,
          splits: [40, 40 + i],
        }));
        useGame.setState({
          page,
          status,
          countdown: 3,
          error: state === 'error' ? 'Test failure' : null,
          recovery: state === 'recovering' ? { checkpoint: 1, remaining: 1 } : null,
          result: { standings, newBest: true, level: 0 },
          telemetry: {
            ...useGame.getState().telemetry,
            position: 5,
            field: { rivals: [{ lap: 1, progress: 0.002 }] },
            launch: state === 'launch' ? 'perfect' : '',
            yaw: state === 'wrong' ? -Math.PI / 2 : Math.PI / 2,
            speed: 145,
            charge: 0.81,
            energy: 0.9,
            held: 'Spikes',
            reward: state === 'running' ? '+100 · Shield' : '',
            effect: state === 'hit' ? 'Contact!' : '',
            progress: state === 'miss' ? 0.5 : state === 'grid' ? 0.996 : 0,
          },
        });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const q = (s) => document.querySelector(s);
        const errors = [];
        if (state === 'intro' && q('.hud')) errors.push('intro HUD');
        if (state === 'countdown' && q('.lights')?.children.length !== 3) errors.push('lights');
        if (state === 'hit' && q('output')?.textContent !== 'Contact!') errors.push('hit');
        if (state === 'grid' && (q('output') || q('.rank').innerText.includes('-'))) errors.push('grid gap');
        if (state === 'launch' && q('output')?.textContent !== 'Perfect boost') errors.push('launch');
        if (state === 'wrong' && q('output')?.textContent !== 'Wrong way') errors.push('direction');
        if (state === 'miss' && !q('output')?.textContent.includes('Missed')) errors.push('gate');
        if (q('.results')) {
          const box = q('.results').getBoundingClientRect();
          if (innerWidth > innerHeight ? box.right > innerWidth * 0.58 : box.height > innerHeight * 0.6)
            errors.push('podium covered');
        }
        for (const e of document.querySelectorAll(
          '.hud button,.hud .mini,.hud .score,.hud .dash,.titleScreen button,.paper',
        )) {
          const r = e.getBoundingClientRect();
          if (!r.width) continue;
          if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1)
            errors.push(e.className + ' clipped');
          if (e.tagName === 'BUTTON' && (r.width < 44 || r.height < 44)) errors.push('small target');
          if (
            e.closest('.hud') &&
            r.left < innerWidth * 0.64 &&
            r.right > innerWidth * 0.36 &&
            r.bottom > innerHeight * 0.36 &&
            r.top < innerHeight * 0.78
          )
            errors.push(e.className + ' covers road');
        }
        return errors;
      }, state);
      if (issue.length) failures.push({ width, state, issue });
      if (process.env.UI_SHOTS) {
        mkdirSync('.shots/ui', { recursive: true });
        await p.screenshot({ path: '.shots/ui/' + width + '-' + state + '.png' });
      }
    }
  }
});
assert.deepEqual(failures, []);
