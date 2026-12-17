// Coping renders (plan 1.2 C1; contract docs/dev/CONTRACTS-v1.2.md §2.4; the engine's coping specs in
// js/engine/events.js): "Lean in" = the same trial with part.lean = {from, db} (+db on that part from word `from` as
// finally said, after pauses); "Say that again" = a plain spec (no events, everything but the target 3 dB down).
// Run: node tests/unit/run.mjs audio-coping
import { stubAssets, burstClip, near, SR } from './audio-helpers.mjs';

function setup(ES) {
  const D = ES.audio.dsp, t = burstClip(D, 1, 2.4), m = burstClip(D, 2, 2.2);
  return stubAssets(ES, { tw: t.x, mw: m.x }, { tw: { words: t.words.map((_, k) => 'w' + k), wt: t.words }, mw: { words: m.words.map((_, k) => 'm' + k), wt: m.words } });
}
// (db: re the target voice since the M7 fix round; the talkers' reaction follows the event's level over the mix)
const trial = (lean, react, db) => ({ audio: { spatial: 'ild', parts: [Object.assign({ clip: 'tw', at: 0.4, db: 0, role: 'target' }, lean ? { lean } : {}), { clip: 'mw', at: 0.45, db: -3, role: 'masker', az: 60 }],
  beds: [{ kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -8 }], events: [{ kind: 'alarm', at: 1.0, db: db === undefined ? 8 : db, az: 120, seed: 1, p: { type: 'alt', dur: 1 } }], react: react || { who: 'target' } } });
const add = (x, y) => [0, 1].map((c) => Float32Array.from(x[c], (v, i) => v + (y ? y[c][i] : 0)));

export const tests = [
  { name: 'C1 lean: +3 dB on the target from word k as finally said (after the pause) to its end; nothing else changes', async fn(ES, assert) {
    const { A, D } = setup(ES);
    // an alarm 8 dB over the mix, which pauses the target (pauseAbove 6)
    const pr = await A.render(trial(), { seed: 9 }), db = Math.round((8 - pr.report.layer.voiceDb) * 100) / 100;
    const r0 = await A.render(trial(null, null, db), { seed: 9, stems: true }), r1 = await A.render(trial({ from: 3, db: 3 }, null, db), { seed: 9, stems: true });
    assert.ok(r0.report.pauses.length === 1 && r1.report.pauses.length === 1, 'the event pauses the target in both: ' + JSON.stringify(r1.report.pauses));
    const w3 = r1.report.parts[0].words[3], ln = r1.report.lean[0];
    assert.ok(ln.part === 0 && ln.from === 3 && ln.at === w3.t0 && ln.db === 3, 'lean reported at the final word time: ' + JSON.stringify(ln) + ' vs ' + w3.t0);
    assert.ok(w3.t0 > 2.5, 'word 3 comes after the pause: ' + w3.t0);
    for (const k of ['target', 'masker', 'bed', 'event']) assert.equal(D.rmsDb(r0.stems[k]), D.rmsDb(r1.stems[k]), k + ' as in the trial');
    const heard0 = add(r0.stems.target, r0.stems.delta), heard1 = add(r1.stems.target, r1.stems.delta), a = Math.round(w3.t0 * SR), b = Math.round(r1.report.parts[0].words[5].t1 * SR);
    near(assert, D.rmsDb(heard1, a, b) - D.rmsDb(heard0, a, b), 3, 0.05, 'the target from word 3 on');
    const before = Math.round((w3.t0 - 0.06) * SR);
    near(assert, D.rmsDb(heard1, 0, before) - D.rmsDb(heard0, 0, before), 0, 0.001, 'before the ramp: unchanged');
    assert.ok(r1.report.layer.duckDb > -0.5, 'guard (nearly) idle: ' + r1.report.layer.duckDb);
  } },
  { name: 'C1 lean without events and on a later target part from word 0; again renders as a plain spec', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const plain = { audio: { spatial: 'mono', parts: [{ clip: 'tw', at: 0.4, db: 0, role: 'target' }, { clip: 'mw', at: 3.2, db: 0, role: 'target', lean: { from: 0, db: 3 } }], beds: [{ kind: 'ssn', db: -6 }] } };
    const res = await A.render(plain, { seed: 2, stems: true }), w = res.report.parts[1].words[0];
    assert.ok(res.report.lean[0].part === 1 && res.report.lean[0].at === w.t0, 'second part from its first word');
    const heard = add(res.stems.target, res.stems.delta), a = Math.round(w.t0 * SR);
    near(assert, D.rmsDb(heard, a) - D.rmsDb(res.stems.target, a), 3, 0.05, '+3 dB on the second part');
    near(assert, D.rmsDb(heard, 0, Math.round(3.0 * SR)), D.rmsDb(res.stems.target, 0, Math.round(3.0 * SR)), 0.001, 'first part untouched');
    const again = await A.render({ audio: { spatial: 'ild', parts: [{ clip: 'tw', at: 0.4, db: 0, role: 'target' }, { clip: 'mw', at: 0.45, db: -6, role: 'masker', az: 60 }], beds: [{ kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -11 }] } }, { seed: 9 });
    const tr = await A.render(trial(), { seed: 9 });
    near(assert, again.report.snrDb - tr.report.snrDb, 3, 0.1, 'again: 3 dB lighter bed'); near(assert, again.report.tmrDb - tr.report.tmrDb, 3, 0.1, 'again: 3 dB quieter masker');
    assert.ok(!again.report.events && !again.report.pauses, 'again: no event, no pause');
  } }
];
