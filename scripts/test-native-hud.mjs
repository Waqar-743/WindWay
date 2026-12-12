import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';

// CSS layout contract for the Android race cockpit. It resolves the shared HUD rules,
// then the Android overrides, for real phone viewports. Touch testing on hardware stays separate.
const shared = postcss.parse(readFileSync(new URL('../src/game/race-hud.css', import.meta.url), 'utf8'));
const native = postcss.parse(readFileSync(new URL('../src/game/mobile-game.css', import.meta.url), 'utf8'));
let checks = 0;
const check = (name, run) => { run(); checks++; console.log(`PASS ${name}`); };

function mediaMatches(query, { width, height }) {
  return query.split(',').some((branch) => branch.split(/\s+and\s+/).every((condition) => {
    const [, feature, value] = condition.trim().match(/^\(([-\w]+):\s*([-\w.]+)\)$/) ?? [];
    assert(feature, `Unsupported media condition: ${condition}`);
    if (feature === 'pointer') return value === 'coarse';
    if (feature === 'orientation') return value === (width > height ? 'landscape' : 'portrait');
    const limit = Number.parseFloat(value);
    return { 'max-width': width <= limit, 'min-width': width >= limit, 'max-height': height <= limit }[feature]
      ?? assert.fail(`Unsupported media feature: ${feature}`);
  }));
}
function declarations(css, selector, viewport) {
  const result = {};
  css.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) if (parent.type === 'atrule' && parent.name === 'media' && !mediaMatches(parent.params, viewport)) return;
    rule.walkDecls((decl) => { result[decl.prop] = decl.value; });
  });
  return result;
}
const hud = (selector, viewport) => ({ ...declarations(shared, `.wildway .race-ui ${selector}`, viewport), ...declarations(native, `.windway-native .wildway .race-ui ${selector}`, viewport) });
function evaluate(value, viewport, variables) {
  assert(value, 'A required HUD dimension is missing');
  let source = value;
  for (let pass = 0; pass < 12 && source.includes('var('); pass++) source = source.replace(/var\((--[-\w]+)\)/g, (_, key) => { assert(variables[key], `Unresolved ${key}`); return `(${variables[key]})`; });
  source = source.replace(/env\(safe-area-inset-(\w+),\s*0px\)/g, (_, edge) => String(viewport.safe?.[edge] ?? 0))
    .replace(/([\d.]+)(dvh|vw|px)/g, (_, n, unit) => String(Number(n) * (unit === 'dvh' ? viewport.height / 100 : unit === 'vw' ? viewport.width / 100 : 1)))
    .replace(/calc\(/g, '(');
  assert(!source.replace(/\b(?:min|max|clamp)\b/g, '').match(/[^\d\s.,()+*/-]/), `Unsupported dimension: ${source}`);
  return new Function('min', 'max', 'clamp', `return ${source}`)(Math.min, Math.max, (low, value, high) => Math.max(low, Math.min(value, high)));
}
const visible = (style, label) => {
  assert(style.background && !['transparent', 'none'].includes(style.background), `${label} must be a visible button`);
  assert(style.border && !/^(0|none)$/.test(style.border), `${label} needs a visible edge`);
};

const viewports = [
  { width: 568, height: 320 }, { width: 640, height: 360 }, { width: 844, height: 390 },
  { width: 960, height: 432 }, { width: 844, height: 390, safe: { left: 47, right: 47, bottom: 21 } },
];
for (const map of ['alpine', 'jungle', 'snow']) for (const steering of ['arrows', 'wheel']) for (const viewport of viewports) {
  check(`${map} ${steering} ${viewport.width}×${viewport.height}${viewport.safe ? ' with cutout' : ''}: large controls, readable instruments, clear road`, () => {
    const vars = {
      ...declarations(shared, '.wildway .race-ui', viewport), ...declarations(shared, `.wildway.map-${map} .race-ui`, viewport),
      ...declarations(native, '.windway-native .wildway .race-ui', viewport),
      ...(steering === 'wheel' ? declarations(native, '.windway-native[data-steering=wheel] .wildway .race-ui', viewport) : {}),
    };
    const px = (value) => evaluate(value, viewport, vars), mid = viewport.width / 2 - 12;
    const left = px(vars['--hud-left']), right = px(vars['--hud-right']), top = px(vars['--hud-top']), bottom = px(vars['--hud-bottom']);
    const pad = px(vars['--pad']), pedal = px(vars['--pedal']), drift = px(vars['--drift']);
    assert(pad >= 72 && drift >= 40, 'Thumb pads must stay large enough to hit without looking');

    const button = hud('.touch-button', viewport);
    visible(button, 'Touch pad');
    assert.equal(button.transform, 'none', 'Pressed pads must not move under the thumb');
    visible({ ...button, ...hud('.touch-throttle', viewport) }, 'GO');
    const steerWidth = steering === 'wheel' ? pad * 1.45 : pad * 2 + 8;
    const steerHeight = (steering === 'wheel' ? pad * 1.45 : pad) + drift + 8;
    const pedalsWidth = pad + (pad + 14) + 8;
    assert(left + steerWidth <= mid, 'Steering controls cross the middle of the road');
    assert(right + pedalsWidth <= mid, 'Pedals cross the middle of the road');

    const badge = declarations(native, '.mobile-driver-badge > button', viewport), avatar = declarations(native, '.mobile-driver-badge > img', viewport);
    const badgeSize = px(badge.width), gap = px(declarations(native, '.mobile-driver-badge', viewport).gap);
    visible(badge, 'Pause, camera and recover');
    assert(badgeSize >= 48 && px(badge.height) >= 48, 'Top actions must be at least 48px');
    assert(left + badgeSize * 3 + gap * 2 + (avatar.display === 'none' ? 0 : px(avatar.width) + gap) <= mid, 'Top actions cross the middle');

    const dash = hud('.race-dashboard', viewport), speed = hud('.speed-gauge', viewport), mapBox = hud('.race-minimap', viewport);
    assert(viewport.width - right - px(dash.width) >= viewport.width / 2 + 12, 'Timer panel crosses the middle');
    const speedBottom = px(speed.bottom), mapBottom = px(mapBox.bottom), mapTop = viewport.height - mapBottom - px(mapBox.height);
    assert(speedBottom >= bottom + pedal, 'Speed reading covers the pedals');
    assert(top + px(dash['max-height']) + 8 <= viewport.height - speedBottom - px(speed.height), 'Timer panel overlaps the speed reading');
    assert(mapBottom >= bottom + steerHeight, 'Map covers the steering controls');
    assert(mapTop >= top + badgeSize + 8, 'Map collides with the top actions');
    assert(viewport.width - right - px(speed.width) >= viewport.width / 2 + 12, 'Speed reading crosses the middle');

    assert(px(hud('.lap-clock > strong', viewport)['font-size']) >= 20, 'Race time must be readable at a glance');
    assert(px(hud('.speed-gauge > strong', viewport)['font-size']) >= 26, 'Speed must be readable at a glance');
    for (const selector of ['.lap-counter > b', '.speed-gauge > span', '.pace-note small', '.winter-drive-info small']) assert(px(hud(selector, viewport)['font-size']) >= 11, `${selector} is too small to read`);
  });
}
check('Countdown and GO are centred over the road; paused instruments step aside for the pause card', () => {
  const viewport = viewports[2], countdown = declarations(native, '.windway-native .wildway .race-ui :is(.countdown, .go-message)', viewport);
  assert.equal(countdown.position, 'fixed'); assert.equal(countdown['place-content'], 'center'); assert.equal(countdown['pointer-events'], 'none');
  assert(Number.parseFloat(hud('.countdown > strong', viewport)['font-size']) >= 72);
  assert.equal(declarations(native, '.windway-native .wildway .race-ui :is(.race-dashboard, .race-minimap, .speed-gauge)', viewport)['backdrop-filter'], 'none', 'A backdrop filter would trap the centred countdown inside the panel');
  assert.equal(declarations(native, '.windway-native .wildway .race-ui-paused :is(.mobile-driver-badge, .race-dashboard, .race-minimap, .speed-gauge)', viewport).visibility, 'hidden');
  assert.equal(declarations(native, '.windway-native .wildway .race-ui :is(.race-header, .race-tools, .race-reaction, .lap-clock > span, .race-minimap > span)', viewport).display, 'none', 'Website tools must not duplicate the Android action bar');
});
console.log(`\n${checks} Android race cockpit layout checks passed. Physical touch testing remains separate.`);
