import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { build } from 'esbuild';

// The announcer's cue sheet must match the recording, and every line the game asks for must exist.
const lines = JSON.parse(readFileSync('src/audio/lines.json', 'utf8'));
const takes = Object.values(lines).flat().sort((a, b) => a[1] - b[1]);
let end = 0;
for (const [text, start, length] of takes) {
  assert(text.trim() && length > 0.15 && length < 5, `Odd clip: ${text}`);
  assert(start >= end - 0.001, `"${text}" overlaps the line before it`);
  end = start + length;
}
const bytes = readFileSync('src/audio/voice.mp3');
assert(statSync('src/audio/voice.mp3').size < 600 * 1024, 'The voice file must stay small');
assert(bytes.subarray(0, 3).toString() === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0), 'voice.mp3 is not an MP3');
console.log(`PASS ${takes.length} announcer lines are in order and never overlap`);

const source = ['index', 'effects'].map(name => readFileSync(`src/audio/${name}.ts`, 'utf8')).join('\n');
for (const [, name] of source.matchAll(/\.say\('(\w+)'/g)) assert(lines[name], `The announcer has no line for ${name}`);
for (const map of ['alpine', 'jungle', 'snow', 'town']) assert(lines[map], `No welcome for ${map}`);

const bundle = await build({ entryPoints: ['src/audio/index.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral', mainFields: ['module', 'main'], conditions: ['import'], loader: { '.mp3': 'empty' }, define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false' } });
const { finishCall, gameAudio } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const table = (...times) => times.map(([name, time]) => ({ name, time }));
assert.equal(finishCall(table(['Waqar', 80], ['Ahmed', 82])), 'win');
assert.equal(finishCall(table(['Waqar', 80], ['Ahmed', 80.2])), 'close');
assert.equal(finishCall(table(['Ahmed', 80], ['Waqar', 80.1])), 'close');
assert.equal(finishCall(table(['Ahmed', 80], ['Ali', 81], ['Waqar', 81.1])), 'podium');
assert.equal(finishCall(table(['A', 1], ['B', 2], ['C', 3], ['Waqar', 4], ['D', 5])), 'finish');
assert.equal(finishCall(table(['A', 1], ['B', 2], ['C', 3], ['D', 4], ['Waqar', 5])), 'last');
for (const call of ['win', 'close', 'podium', 'finish', 'last']) assert(lines[call]);
console.log('PASS the finish call matches the final table');
globalThis.window = globalThis;
gameAudio.chime('crash'); gameAudio.update(20, true, false, true); gameAudio.stop(); gameAudio.close();
console.log('PASS the race runs silently when sound has not been allowed');
