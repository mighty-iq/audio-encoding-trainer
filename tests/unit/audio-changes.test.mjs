// Scene changes (plan 1.2 A1, A2; contract docs/dev/CONTRACTS-v1.2.md §2.1): the reported lead, swell (the masker bus
// rises), join (a talker starts mid-trial), walk (a talker's azimuth moves, headphones only), jump (the beds rise and
// stay); report.changes as rendered. Run: node tests/unit/run.mjs audio-changes
import { stubAssets, burstClip, near, SR, hashBuf } from './audio-helpers.mjs';

function setup(ES) {
  const D = ES.audio.dsp, t = burstClip(D, 1, 2.4), m = burstClip(D, 2, 2.2), j = burstClip(D, 3, 1.4);
  return stubAssets(ES, { tw: t.x, mw: m.x, jw: j.x }, { tw: { words: t.words.map((_, k) => 'w' + k), wt: t.words },
    mw: { words: m.words.map((_, k) => 'm' + k), wt: m.words }, jw: { words: j.words.map((_, k) => 'j' + k), wt: j.words } });
}
const base = (o) => Object.assign({ spatial: 'ild', parts: [{ clip: 'tw', at: 0.6, db: 0, role: 'target', az: 0 }, { clip: 'mw', at: 0.65, db: -3, role: 'masker', az: 60 }],
  beds: [{ kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -8 }] }, o || {});
const maxDiff = (a, b) => { let m = 0; for (let c = 0; c < 2; c++) for (let i = 0; i < a[c].length; i++) m = Math.max(m, Math.abs(a[c][i] - b[c][i])); return m; };
const add = (x, y) => [0, 1].map((c) => Float32Array.from(x[c], (v, i) => v + y[c][i]));

export const tests = [
  { name: 'A1: the lead is the engine\'s (nothing moves); report.lead = first foreground word after the scene starts; a lead-only spec sounds the same', async fn(ES, assert) {
    const { A } = setup(ES);
    const plain = await A.render({ audio: base() }, { seed: 4 }), led = await A.render({ audio: base({ lead: 0.7 }) }, { seed: 4 });
    assert.equal(hashBuf(led.buffer), hashBuf(plain.buffer), 'same sound');
    near(assert, led.report.lead, 0.6 + 0.15, 0.0011, 'delivered lead (the beds start at 0)');
    assert.ok(led.report.leadInfo.asked === 0.7 && Math.abs(led.report.leadInfo.maskers[0] - (0.75 - 0.80)) < 0.002, 'the masker starts 0.05 s after: ' + JSON.stringify(led.report.leadInfo));
    const noBed = await A.render({ audio: base({ lead: 1, beds: [], parts: [{ clip: 'tw', at: 0.6, db: 0, role: 'target' }, { clip: 'mw', at: 0.3, db: -3, role: 'masker', az: 60 }] }) }, { seed: 4 });
    near(assert, noBed.report.lead, 0.75 - 0.45, 0.0011, 'without beds: from the first masker word');
  } },
  { name: 'A2 swell: the maskers and beds rise by db for dur (sudden ramps <= 50 ms); the target and the stems stay; reported', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const plain = await A.render({ audio: base() }, { seed: 6, stems: true });
    const quiet = await A.render({ audio: base({ out: { db: -27 } }) }, { seed: 6, stems: true }); // headroom: the guard stays idle
    for (const ramp of [0.03, 0.25]) {
      const res = await A.render({ audio: base({ out: { db: -27 }, changes: [{ kind: 'swell', at: 1.2, dur: 1.2, db: 8, ramp }] }) }, { seed: 6, stems: true }), r = res.report;
      assert.equal(r.layer.duckDb, 0, 'guard idle');
      for (const k of ['target', 'masker', 'bed']) assert.equal(maxDiff(quiet.stems[k], res.stems[k]), 0, k + ' stem as without the swell');
      const bus = add(res.stems.masker, res.stems.bed), a = Math.round((1.2 + ramp + 0.02) * SR), b = Math.round((2.4 - ramp - 0.02) * SR);
      near(assert, D.rmsDb(add(bus, res.stems.delta), a, b) - D.rmsDb(bus, a, b), 8, 0.2, 'rise over the hold (ramp ' + ramp + ')');
      near(assert, D.rmsDb(res.stems.delta, 0, Math.round(1.19 * SR)), D.FLOOR_DB, 1, 'nothing before');
      const c = r.changes[0];
      assert.ok(c.kind === 'swell' && c.at === 1.2 && Math.abs(c.end - 2.4) < 1e-9 && c.db === 8 && c.ramp === ramp && Math.abs(c.rise - 8) < 0.2, JSON.stringify(c));
      near(assert, r.snrDb, quiet.report.snrDb, 0.01, 'reported SNR is the scene\'s (the swell is a change)');
    }
    // at the usual level the guard may lower the swell where the output would pass -1 dBFS: the report says by how much
    const loud = await A.render({ audio: base({ changes: [{ kind: 'swell', at: 1.2, dur: 1.2, db: 8, ramp: 0.25 }] }) }, { seed: 6, stems: true });
    const lb = add(loud.stems.masker, loud.stems.bed), la = Math.round(1.47 * SR), lz = Math.round(2.13 * SR);
    near(assert, loud.report.changes[0].rise, D.rmsDb(add(lb, loud.stems.delta), la, lz) - D.rmsDb(lb, la, lz), 0.3, 'delivered rise reported');
    assert.ok(D.peakDb([loud.buffer.getChannelData(0), loud.buffer.getChannelData(1)]) <= -1 + 1e-4 && maxDiff(plain.stems.target, loud.stems.target) === 0, 'guard: output under -1 dBFS, target untouched');
    // the sudden ramp: from 10 % to 90 % of the rise (in dB) within 50 ms
    const res = await A.render({ audio: base({ out: { db: -27 }, changes: [{ kind: 'swell', at: 1.2, dur: 1, db: 10, ramp: 0.03 }] }) }, { seed: 6, stems: true });
    const tot = add(add(res.stems.masker, res.stems.bed), res.stems.delta), bus = add(res.stems.masker, res.stems.bed), lv = (x, t) => D.rmsDb(x, Math.round(t * SR), Math.round((t + 0.005) * SR));
    let t10 = null, t90 = null;
    for (let t = 1.15; t < 1.3; t += 0.0025) { const g = lv(tot, t) - lv(bus, t); if (t10 === null && g > 1) t10 = t; if (t90 === null && g > 9) t90 = t; }
    assert.ok(t10 !== null && t90 !== null && t90 - t10 <= 0.05, 'sudden: 10-90 % in ' + (t90 - t10) * 1000 + ' ms');
  } },
  { name: 'A2 join: a part of the spec stays where the engine placed it; a part given whole starts its first word at `at`', async fn(ES, assert) {
    const { A } = setup(ES);
    const spec = base({ parts: base().parts.concat([{ clip: 'jw', at: 1.35, db: -3, role: 'masker', az: -50, joined: true }]), changes: [{ kind: 'join', at: 1.5, part: 2 }] });
    const r = (await A.render({ audio: spec }, { seed: 2 })).report;
    assert.ok(r.parts[2].at === 1.35 && r.changes[0].part === 2 && r.changes[0].speech === r.parts[2].words[0].t0, 'placed by the engine: ' + JSON.stringify(r.changes[0]));
    const whole = (await A.render({ audio: base({ changes: [{ kind: 'join', at: 1.5, part: { clip: 'jw', db: -3, az: -50 } }] }) }, { seed: 2 })).report;
    assert.ok(whole.parts.length === 3 && whole.parts[2].role === 'masker' && Math.abs(whole.parts[2].words[0].t0 - 1.5) < 0.0011 && whole.changes[0].speech === whole.parts[2].words[0].t0,
      'given whole: first word at 1.5: ' + JSON.stringify(whole.changes[0]));
  } },
  { name: 'A2 walk: on headphones the talker moves from one side to the other (<= 30 deg/s); on speakers ignored and logged', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const walk = { kind: 'walk', part: 1, at: 0.6, dur: 3, from: -60, to: 30 };
    const spec = (sp, w) => ({ audio: base({ spatial: sp, parts: [{ clip: 'tw', at: 0.6, db: 0, role: 'target', az: 0 }, { clip: 'mw', at: 0.6, db: -3, role: 'masker', az: -60 },
      { clip: 'mw', at: 2.6, db: -3, role: 'masker', az: -60 }], changes: [Object.assign({}, walk, w || {})] }) });
    const res = await A.render(spec('ild'), { seed: 3, stems: 'all' }), r = res.report;
    const mk = res.stemList.filter((s) => s.role === 'masker' && s.kind === 'dir'); // the walking part is parts[1]
    const hi = (x) => D.band(x, SR, 1500, 4000); // the head's shadow shows above 1.5 kHz
    const ild = (s, t0, t1) => D.rmsDb(hi(s.ch[1]), Math.round(t0 * SR), Math.round(t1 * SR)) - D.rmsDb(hi(s.ch[0]), Math.round(t0 * SR), Math.round(t1 * SR));
    const early = ild(mk[0], 0.7, 1.1), late = ild(mk[0], 2.5, 2.9);
    assert.ok(early < -3 && late > early + 4, 'moves left to right: ILD ' + early.toFixed(1) + ' -> ' + late.toFixed(1) + ' dB');
    const c = r.changes[0];
    assert.ok(c.kind === 'walk' && c.part === 1 && c.from === -60 && c.to === 30 && c.degS === 30 && !c.slowed && !c.ignored, JSON.stringify(c));
    const fast = (await A.render(spec('ild', { dur: 1 }), { seed: 3 })).report.changes[0];
    assert.ok(fast.slowed && fast.degS === 30 && Math.abs(fast.end - (0.6 + 3)) < 1e-9, 'too fast: slowed to 30 deg/s: ' + JSON.stringify(fast));
    const mono = await A.render(spec('mono'), { seed: 3 }), still = await A.render({ audio: Object.assign(spec('mono').audio, { changes: [] }) }, { seed: 3 });
    assert.equal(mono.report.changes[0].ignored, 'speakers', 'speakers: ignored and logged');
    assert.equal(hashBuf(mono.buffer), hashBuf(still.buffer), 'speakers: the sound of no walk');
  } },
  { name: 'A2 jump as a change: the beds rise by db and stay to the end; no talker reaction without events', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const res = await A.render({ audio: base({ changes: [{ kind: 'jump', at: 1.4, db: 9 }] }) }, { seed: 7, stems: true }), r = res.report;
    const a = Math.round(1.5 * SR), b = res.buffer.length - Math.round(0.1 * SR);
    near(assert, D.rmsDb(add(res.stems.bed, res.stems.delta), a, b) - D.rmsDb(res.stems.bed, a, b), 9, 0.2, 'rise');
    assert.ok(r.changes[0].kind === 'jump' && Math.abs(r.changes[0].rise - 9) < 0.2 && r.changes[0].end === null, JSON.stringify(r.changes[0]));
    assert.ok(!r.react && !r.events, 'no events, no reaction');
    assert.ok(D.peakDb([res.buffer.getChannelData(0), res.buffer.getChannelData(1)]) <= -1 + 1e-4, 'output under -1 dBFS');
  } }
];
