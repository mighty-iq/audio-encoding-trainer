// Render-time budget for live voices (CONTRACTS-v1.1 §4: added render time for swell + pace <= 30 ms per 3-s trial
// on a desktop CPU x 4, measured in unit tests and reported; PLAN-v1.1 M2: <= 30 ms per trial on a mid-range phone).
// What live voices add to a render is the live stage of each part (ES.audio.prep.live: pace, curves, level, word
// offsets); everything after it does the same work with or without movement. Each part's stage is timed as the
// fastest of several runs with fresh random streams (no cache hits); whole renders with and without movement are
// timed too and printed (on a busy shared machine their difference is noisy). The scripts load into this realm
// (loadMainRealm), so global lookups cost what they cost in a browser; in a node:vm context they are much slower.
// Times are process CPU time over how much slower than the reference machine this one is (slowness in audio-helpers.mjs).
// Run: node tests/unit/run.mjs audio-budget
import { loadMainRealm, stubAssets, cpuMs, slowness, SR } from './audio-helpers.mjs';

export async function setup(env) { return loadMainRealm(env.ROOT); }
const LIVE = { swell: { range: 9, shape: 'drift' }, pace: { m: 0.35 }, floor: {} };
const TRIALS = {
  'Crowd, 3 voices (1.6-1.8 s)': [['t', 0.4, 0, 'target', 0], ['m1', 0.5, -2, 'masker', 50], ['m2', 0.45, -4, 'masker', -40]],
  'Crowd, 4 voices': [['t', 0.4, 0, 'target', 0], ['m1', 0.5, -2, 'masker', 50], ['m2', 0.45, -4, 'masker', -40], ['t', 0.6, -3, 'masker', 90]],
  'one 2.5-s voice': [['b1', 0.2, 0, 'target', 0]]
};
const spec = (rows, live) => ({ audio: { spatial: 'ild', dur: 3, beds: [{ kind: 'ssn', db: -6 }],
  parts: rows.map(([clip, at, db, role, az]) => Object.assign({ clip, at, db, role, az }, live ? { live } : {})) } });
const fastest = async (fn, n) => { let m = Infinity; for (let i = 0; i < n; i++) { const t0 = cpuMs(); await fn(i); m = Math.min(m, cpuMs() - t0); } return m; };

export const tests = [
  { name: 'added render time for swell + pace (+ floor) on every voice <= 30 ms per 3-s trial at desktop speed x 4', async fn(ES, assert) {
    const { A, D, clips } = stubAssets(ES), P = A.prep, lines = [], bad = [], all = [];
    for (const [name, rows] of Object.entries(TRIALS)) {
      let stage = 0; const slow = slowness();
      for (const [clip] of rows) {
        const d = { x: clips[clip], lev: D.activeDb(clips[clip], SR, { tail: D.SOURCE_TAIL }) };
        for (let i = 0; i < 4; i++) P.live(d, { clip, live: LIVE }, SR, D.rng('warm' + i), () => {}, null);
        stage += await fastest((i) => P.live(d, { clip, live: LIVE }, SR, D.rng(name + clip + i), () => {}, null), 15);
      }
      for (let i = 0; i < 4; i++) { await A.render(spec(rows, null), { seed: 'w' + i }); await A.render(spec(rows, LIVE), { seed: 'w' + i }); }
      stage /= Math.max(slow, slowness()); all.push(slow);
      const plain = await fastest((i) => A.render(spec(rows, null), { seed: 'r' + i }), 12), live = await fastest((i) => A.render(spec(rows, LIVE), { seed: 'r' + i }), 12);
      lines.push(name + ': live stage ' + stage.toFixed(1) + ' ms, x4 = ' + (4 * stage).toFixed(1) + ' ms (whole render ' + plain.toFixed(1) + ' -> ' + live.toFixed(1) + ' ms)');
      if (4 * stage > 30) bad.push(name);
    }
    console.log('    budget (machine ' + all.map((v) => v.toFixed(2)).join(', ') + ' x the reference): ' + lines.join('; '));
    assert.deepEqual(bad, [], lines.join('; '));
  } }
];
