// Talker reaction (plan 1.2 B6; contract docs/dev/CONTRACTS-v1.2.md §2.2): pauses at word boundaries while an event is
// more than pauseAbove dB over the mix, resumes when it falls below (at most maxPause later); below that a raise of
// `raise` dB per dB with the Lombard tilt. report.words / report.events / report.pauses; anchors; jumps.
// Run: node tests/unit/run.mjs audio-react
import { stubAssets, burstClip, near, SR } from './audio-helpers.mjs';

function setup(ES) {
  const D = ES.audio.dsp, t = burstClip(D, 1, 2.4), m = burstClip(D, 2, 2.2);
  return stubAssets(ES, { tw: t.x, mw: m.x }, { tw: { words: t.words.map((_, k) => 'w' + k), wt: t.words }, mw: { words: m.words.map((_, k) => 'm' + k), wt: m.words } });
}
// target words (s, clip time): [0.15,0.365] [0.49,0.811] [0.996,1.267] [1.397,1.775] [1.889,2.072] [2.288,2.529]; the target starts at 0.4 s
const scene = (events, react) => ({ audio: { spatial: 'ild', parts: [{ clip: 'tw', at: 0.4, db: 0, role: 'target' }, { clip: 'mw', at: 0.45, db: -3, role: 'masker', az: 60 }],
  beds: [{ kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -8 }], events, react } });
const alarm = (o) => Object.assign({ kind: 'alarm', az: 120, seed: 1, p: { type: 'alt', dur: 1.2 } }, o);
const T = (D) => ({ tail: D.SOURCE_TAIL });
const words = (r, i) => r.parts[i].words.map((w) => [w.t0, w.t1]);

export const tests = [
  { name: 'B6: a loud event pauses every talker at its next word boundary; later words move by the pause exactly; speech level kept', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const plain = await A.render(scene(), { seed: 5, stems: true });
    const res = await A.render(scene([alarm({ db: 10, anchor: { part: 0, word: 2, rel: 0.05 } })]), { seed: 5, stems: true }), r = res.report;
    const tp = r.pauses.find((p) => p.part === 0), mp = r.pauses.find((p) => p.part === 1), w0 = words(plain.report, 0), w1 = words(r, 0);
    assert.ok(tp && mp, 'target and masker paused: ' + JSON.stringify(r.pauses));
    assert.equal(tp.word, 3, 'the target finishes the word it is in and stops before the next one');
    assert.ok(tp.at >= w0[2][1] - 1e-3 && tp.at <= w0[3][0] + 1e-3, 'cut in the gap after word 2: ' + tp.at);
    for (let k = 0; k < w0.length; k++) {
      const d = k < tp.word ? 0 : tp.dur;
      near(assert, w1[k][0] - w0[k][0], d, 0.0011, 'word ' + k + ' start moved by ' + d); near(assert, w1[k][1] - w0[k][1], d, 0.0011, 'word ' + k + ' end');
    }
    const mw0 = words(plain.report, 1), mw1 = words(r, 1);
    mw1.forEach((w, k) => near(assert, w[0] - mw0[k][0], k < mp.word ? 0 : mp.dur, 0.0011, 'masker word ' + k));
    assert.ok(r.words.length === 6 && r.words.every((w, k) => w.t0 === w1[k][0] && w.part === 0 && w.k === k), 'report.words = the target words, final');
    const e = r.events[0];
    assert.ok(w1[3][0] >= e.end - 0.5 && tp.dur <= 4, 'resumes as the event fades: next word ' + w1[3][0] + ', event end ' + e.end);
    near(assert, D.activeDb(res.stems.target, SR, T(D)), D.activeDb(plain.stems.target, SR, T(D)), 0.5, 'speech active level with and without the event');
    near(assert, r.snrDb, plain.report.snrDb, 0.5, 'SNR kept'); near(assert, r.tmrDb, plain.report.tmrDb, 0.5, 'TMR kept');
  } },
  { name: 'B6: under pauseAbove the target carries on, 0.35 dB louder per dB of event, with more 1-4 kHz (Lombard tilt)', async fn(ES, assert) {
    const { A, D } = setup(ES);
    // (db is re the target voice since the M7 fix round; the reaction follows the event's level over the mix: 3 dB here)
    const pr = await A.render(scene([alarm({ db: 3, at: 1.0, p: { type: 'alt', dur: 1.6 } })], { who: 'target' }), { seed: 5 });
    const db = Math.round((3 - pr.report.layer.voiceDb) * 100) / 100;
    const res = await A.render(scene([alarm({ db, at: 1.0, p: { type: 'alt', dur: 1.6 } })], { who: 'target' }), { seed: 5, stems: true }), r = res.report;
    assert.deepEqual(r.pauses, [], 'no pause at +3 dB over the mix');
    near(assert, r.events[0].dbMix, 3, 0.05, 'event level over the mix'); near(assert, r.events[0].db, db, 0.05, 'over the voice, as asked');
    const a = Math.round(1.4 * SR), b = Math.round(2.4 * SR), t = res.stems.target, d = res.stems.delta;
    const sum = [0, 1].map((c) => Float32Array.from(t[c], (v, i) => v + d[c][i]));
    const rise = D.rmsDb(sum, a, b) - D.rmsDb(t, a, b);
    near(assert, rise, 0.35 * 3, 0.15, 'raise over the steady part');
    const band = (x) => [0, 1].map((c) => D.band(x[c].subarray(a, b), SR, 1000, 4000));
    const bandRise = D.rmsDb(band(sum)) - D.rmsDb(band(t));
    assert.ok(bandRise - rise > 0.05 && bandRise - rise < 0.6, 'tilt: 1-4 kHz rises more (' + bandRise.toFixed(2) + ' vs ' + rise.toFixed(2) + ' dB)');
    const inside = r.words.filter((w) => w.t0 > 1.3 && w.t1 < 2.5);
    assert.ok(inside.length >= 2 && inside.every((w) => Math.abs(w.raise - 1.05) < 0.2), 'words report their raise: ' + JSON.stringify(inside.map((w) => w.raise)));
    assert.ok(r.words[0].raise === 0, 'no raise before the event');
    assert.equal(D.rmsDb(res.stems.masker, a, b), D.rmsDb((await A.render(scene(), { seed: 5, stems: true })).stems.masker, a, b), 'who: target leaves the maskers as they were');
  } },
  { name: 'B6: a pause lasts at most maxPause; a talker in its last word or already done does not pause; react false switches it off', async fn(ES, assert) {
    const { A } = setup(ES);
    const long = await A.render(scene([alarm({ db: 10, at: 1.0, p: { type: 'alt', dur: 6 } })]), { seed: 5 });
    const tp = long.report.pauses.find((p) => p.part === 0);
    assert.ok(tp && Math.abs(tp.dur - 4) < 1e-3, 'capped at 4 s: ' + JSON.stringify(long.report.pauses));
    const short = await A.render(scene([alarm({ db: 10, at: 1.0, p: { type: 'alt', dur: 6 } })], { maxPause: 1.5 }), { seed: 5 });
    assert.ok(Math.abs(short.report.pauses.find((p) => p.part === 0).dur - 1.5) < 1e-3, 'react.maxPause honoured');
    const last = await A.render(scene([alarm({ db: 10, at: 2.75 })]), { seed: 5 }); // inside the target's last word (2.688-2.929)
    assert.ok(!last.report.pauses.some((p) => p.part === 0), 'last word: no target pause: ' + JSON.stringify(last.report.pauses));
    const off = await A.render(scene([alarm({ db: 10, at: 1.0 })], false), { seed: 5 });
    assert.ok(off.report.pauses === undefined || off.report.pauses.length === 0, 'react false: no pause');
    assert.ok(!off.report.react, 'react false: no reaction reported');
    const tgt = await A.render(scene([alarm({ db: 10, at: 1.0 })], { who: 'target' }), { seed: 5 });
    assert.ok(tgt.report.pauses.length >= 1 && tgt.report.pauses.every((p) => p.role === 'target'), 'who target: only the target pauses');
  } },
  { name: 'report.events words: target words that overlap the event or start within 2 s after its end', async fn(ES, assert) {
    const { A } = setup(ES);
    const r = (await A.render(scene([alarm({ db: -3, at: 0.95, p: { type: 'alt', dur: 0.5 } })]), { seed: 2 })).report, e = r.events[0];
    const want = r.words.map((w, i) => ((w.t1 > e.at && w.t0 < e.end) || (w.t0 >= e.end && w.t0 <= e.end + 2)) ? i : -1).filter((i) => i >= 0);
    assert.deepEqual(e.words, want, 'indices');
    assert.ok(e.words[0] === 1 && e.end > 1.4 && e.end < 1.55, 'covers word 1 on: ' + JSON.stringify(e));
  } },
  { name: 'anchors: an event starts at its word as finally said (after an earlier pause) plus rel; at is the fallback', async fn(ES, assert) {
    const { A } = setup(ES);
    const evs = [alarm({ db: 10, anchor: { part: 0, word: 1, rel: 0.05 }, id: 'e0', at: 0.9 }), alarm({ kind: 'horn', db: 0, anchor: { part: 0, word: 4, rel: -0.15 }, id: 'e1', at: 2.0, p: {} })];
    const r = (await A.render(scene(evs), { seed: 3 })).report, w = words(r, 0);
    const e0 = r.events.find((e) => e.id === 'e0'), e1 = r.events.find((e) => e.id === 'e1');
    near(assert, e0.at, 0.89 + 0.05, 0.0011, 'first event at word 1 + 0.05');
    assert.ok(r.pauses.some((p) => p.part === 0), 'the first event paused the target');
    near(assert, e1.at, w[4][0] - 0.15, 0.0011, 'second event at the final start of word 4 - 0.15');
    assert.ok(e0.anchored && e1.anchored, 'anchored flags');
    const lost = (await A.render(scene([alarm({ db: 0, anchor: { part: 0, word: 40 }, at: 1.234 })]), { seed: 3 })).report;
    assert.ok(lost.events[0].at === 1.234 && lost.notes && /anchor not found/.test(lost.notes[0]), 'unknown word: at kept, noted');
  } },
  { name: 'jump: the beds rise by db and stay; talkers get louder (by the beds re the mix) but never pause', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const res = await A.render(scene([{ kind: 'jump', at: 1.0, p: { db: 12 }, id: 'j' }]), { seed: 5, stems: true }), r = res.report;
    assert.deepEqual(r.pauses, [], 'no pause');
    near(assert, r.events[0].rise, 12, 0.2, 'delivered rise');
    const b = res.stems.bed, d = res.stems.delta, a0 = Math.round(1.2 * SR), a1 = res.buffer.length - Math.round(0.2 * SR);
    assert.ok(r.words.filter((w) => w.t0 > 1.4).every((w) => w.raise > 0.3 && w.raise < 1.2), 'talkers raised: ' + JSON.stringify(r.words.map((w) => w.raise)));
    assert.ok(r.events[0].end >= res.buffer.length / SR - 0.01 && D.rmsDb(d, a0, a1) > D.rmsDb(b, a0, a1), 'stays to the end');
  } }
];
