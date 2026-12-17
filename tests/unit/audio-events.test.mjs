// Sudden events (plan 1.2 B1, B2; contract docs/dev/CONTRACTS-v1.2.md §2.2): the event stem outside the mix's
// normalisation, levels and peaks, the guard that lowers only the layer, determinism, the library's kinds (level, peak,
// spectral centroid, energy under 8 kHz, siren parameters and the Doppler shift of a pass-by).
// Run: node tests/unit/run.mjs audio-events
import { stubAssets, burstClip, near, SR } from './audio-helpers.mjs';

const BAB = { kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -6 };
function setup(ES) {
  const D = ES.audio.dsp, bc = burstClip(D, 1, 2.4);
  return stubAssets(ES, { tw: bc.x }, { tw: { words: bc.words.map((_, k) => 'w' + k), wt: bc.words } });
}
const scene = (extra, audio) => Object.assign({ audio: Object.assign({ spatial: 'ild', parts: [{ clip: 'tw', at: 0.4, db: 0, role: 'target' },
  { clip: 'm1', at: 0.5, db: -3, role: 'masker', az: 60 }], beds: [Object.assign({}, BAB)] }, audio || {}) }, extra || {});
const T = (D) => ({ tail: D.SOURCE_TAIL });
const ch2 = (buf) => [buf.getChannelData(0), buf.getChannelData(1)];
function maxDiff(a, b) { let m = 0; for (let c = 0; c < 2; c++) for (let i = 0; i < a[c].length; i++) m = Math.max(m, Math.abs(a[c][i] - b[c][i])); return m; }
// Frequency (Hz) of the strongest spectral peak of x[a, b) (Hann window, parabolic interpolation).
function peakHz(D, x, a, b) {
  const s = D.psd(x.subarray(a, b), SR, { n: 4096, hop: 1024 }); let k = 1;
  for (let i = 2; i < s.psd.length - 1; i++) if (s.psd[i] > s.psd[k]) k = i;
  const l = Math.log(s.psd[k - 1] + 1e-30), c = Math.log(s.psd[k] + 1e-30), r = Math.log(s.psd[k + 1] + 1e-30), d = 0.5 * (l - r) / (l - 2 * c + r);
  return s.f[k] + d * (s.f[1] - s.f[0]);
}
// Kinds with parameters that keep them inside a 5-s trial; `cent` = the spectral centroid range (Hz) every seed must fall in.
const KINDS = [
  { ev: { kind: 'siren', p: { type: 'wail', dur: 3 } }, cent: [1100, 1800] }, { ev: { kind: 'siren', p: { type: 'yelp', dur: 2.5 } }, cent: [1100, 1800] },
  { ev: { kind: 'siren', p: { type: 'twotone', dur: 3 } }, cent: [600, 1300] }, { ev: { kind: 'siren', p: { type: 'wail', v: 15, d0: 12, tc: 2.4, dur: 3 } }, cent: [1000, 1900] },
  { ev: { kind: 'horn' }, cent: [1000, 1800] }, { ev: { kind: 'alarm', p: { type: 'alt', dur: 2.5 } }, cent: [900, 1300] },
  { ev: { kind: 'alarm', p: { type: 'beep', dur: 2.5 } }, cent: [500, 3200] }, { ev: { kind: 'impact', p: { type: 'dishes' } }, cent: [2000, 5500] },
  { ev: { kind: 'impact', p: { type: 'door' } }, cent: [180, 900] }, { ev: { kind: 'cheer', p: { clips: ['b1', 'b2', 'b3'], fall: 1.5 } }, cent: [500, 1200] },
  { ev: { kind: 'laugh', p: { clips: ['b1', 'b2'] } }, cent: [250, 700] }, { ev: { kind: 'shout', p: { clip: 'm2' } }, cent: [250, 900] },
  { ev: { kind: 'callout', p: { clip: 'm2' } }, cent: [250, 900] }, { ev: { kind: 'bark' }, cent: [600, 1400] },
  { ev: { kind: 'bell' }, cent: [2200, 5000] }, { ev: { kind: 'chirp' }, cent: [1200, 2800] }
];

export const tests = [
  { name: 'B2: the event is its own stem after the normalisation: speech, maskers and beds are the no-event mix, bit for bit', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const ev = { kind: 'alarm', at: 1.1, db: 3, az: 120, seed: 4, p: { type: 'alt', dur: 1.5 } };
    const plain = await A.render(scene(), { seed: 5, stems: true });
    const withEv = await A.render(scene({ events: [ev], react: false }), { seed: 5, stems: true });
    for (const k of ['target', 'masker', 'bed']) assert.equal(maxDiff(plain.stems[k], withEv.stems[k]), 0, k + ' stem unchanged');
    const mix = ch2(withEv.buffer), sum = [0, 1].map((c) => Float32Array.from(mix[c], (_, i) => withEv.stems.target[c][i] + withEv.stems.masker[c][i] + withEv.stems.bed[c][i] + withEv.stems.event[c][i]));
    assert.ok(maxDiff(mix, sum) < 2e-6, 'mix = base + event: ' + maxDiff(mix, sum));
    const r = withEv.report, e = r.events[0];
    near(assert, r.outDb, -20, 0.05, 'base mix at the output level');
    near(assert, D.activeDb([0, 1].map((c) => Float32Array.from(mix[c], (v, i) => v - withEv.stems.event[c][i])), SR, T(D)), -20, 0.05, 'base measured');
    // M7 fix round (C12-02): db is re the target voice's active level as delivered; dbMix re the mix's
    const vDb = D.activeDb(withEv.stems.target, SR, T(D)), lz = D.loudest(withEv.stems.event, SR, 0.4).db;
    near(assert, lz - vDb, 3, 0.1, 'loudest 0.4 s re the voice active level');
    near(assert, e.db, 3, 0.1, 'reported db (re the voice)'); near(assert, e.dbMix, lz - r.outDb, 0.02, 'reported dbMix (re the mix)');
    near(assert, r.layer.voiceDb, vDb - r.outDb, 0.02, 'the voice re the mix, as delivered'); assert.ok(e.peakDb <= -5 + 1e-6 && D.peakDb(withEv.stems.event) <= -5 + 1e-6, 'event peak <= -5 dBFS: ' + e.peakDb);
    assert.ok(r.limitDb === 0 && r.layer.duckDb === 0 && r.peakDb <= -1, 'limiter and guard idle: ' + JSON.stringify([r.limitDb, r.layer, r.peakDb]));
    assert.ok(e.at === 1.1 && e.end > 2.5 && e.end < 2.8 && e.kind === 'alarm' && e.type === 'alt', 'span ' + JSON.stringify(e));
    assert.deepEqual(r.warnings, [], 'no warnings');
  } },
  { name: 'B2: the peak cap (-5 dBFS, +15 dB over the mix) lowers a loud event and says so; db outside -10..+15 is clamped', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const r1 = await A.render(scene({ events: [{ kind: 'impact', at: 1, db: 12, az: -90, seed: 2, p: { type: 'dishes' } }], react: false }), { seed: 1, stems: true });
    const e = r1.report.events[0];
    near(assert, e.peakDb, -5, 0.01, 'capped at -5 dBFS'); assert.ok(e.capDb < -5 && Math.abs(e.db - (e.asked + e.capDb)) < 0.02, 'lowered and reported: ' + JSON.stringify(e));
    const r2 = await A.render(scene({ events: [{ kind: 'siren', at: 1, db: 22, az: 90, seed: 3, p: { type: 'wail', dur: 2 } }], react: false }), { seed: 1 });
    assert.ok(r2.report.warnings.some((w) => /outside -10\.\.15/.test(w)) && r2.report.events[0].asked === 22 && r2.report.events[0].peakDb <= -5 + 1e-6, 'clamped: ' + JSON.stringify(r2.report.events[0]));
    const r3 = await A.render(scene({ events: [{ kind: 'siren', at: 1, db: 15, az: 90, seed: 3, p: { type: 'wail', dur: 2 } }], react: false }, { out: { db: -26 } }), { seed: 1, stems: true });
    assert.ok(D.peakDb(r3.stems.event) <= -26 + 15 + 1e-6, 'the cap follows a lower output level (+15 dB over the mix): ' + D.peakDb(r3.stems.event));
  } },
  { name: 'B2: where mix + event would pass -1 dBFS only the layer is lowered; the speech keeps its level; no limiter', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const loud = { out: { db: -9 } }, ev = { kind: 'alarm', at: 0.9, db: 4, az: 0, seed: 9, p: { type: 'alt', dur: 2 } };
    const plain = await A.render(scene({}, loud), { seed: 2, stems: true }), res = await A.render(scene({ events: [ev], react: false }, loud), { seed: 2, stems: true });
    const r = res.report;
    assert.ok(r.layer.duckDb < -0.5, 'guard acted: ' + r.layer.duckDb);
    assert.ok(D.peakDb(ch2(res.buffer)) <= -1 + 1e-4, 'output under -1 dBFS: ' + D.peakDb(ch2(res.buffer)));
    for (const k of ['target', 'masker', 'bed']) assert.equal(maxDiff(plain.stems[k], res.stems[k]), 0, k + ' untouched by the guard');
    assert.equal(r.limitDb, plain.report.limitDb, 'the mix limiter does what it did without the event');
    assert.ok(r.events[0].db < 4 && r.events[0].capDb < 0, 'delivered level reported: ' + JSON.stringify(r.events[0]));
  } },
  { name: 'B2: deterministic: same seeds same sound; the event seed alone fixes the event; another event seed, another event', async fn(ES, assert) {
    const { A } = setup(ES);
    const ev = (seed) => ({ kind: 'impact', at: 1.2, db: -2, az: 150, seed, p: { type: 'dishes' } });
    const a = await A.render(scene({ events: [ev(5)] }), { seed: 8, stems: true }), b = await A.render(scene({ events: [ev(5)] }), { seed: 8, stems: true });
    const c = await A.render(scene({ events: [ev(5)] }), { seed: 9, stems: true }), d = await A.render(scene({ events: [ev(6)] }), { seed: 8, stems: true });
    assert.equal(maxDiff(ch2(a.buffer), ch2(b.buffer)), 0, 'same seeds, same output');
    assert.equal(maxDiff(a.stems.event, c.stems.event), 0, 'another trial seed, the same event');
    assert.ok(maxDiff(a.stems.event, d.stems.event) > 1e-3, 'another event seed, another event');
    // the layer's working arrays are reused between renders when no stems are asked for: the same sound either way
    const busy = scene({ events: [ev(5), { kind: 'siren', at: 1.4, db: 9, az: -90, seed: 2, p: { type: 'wail', dur: 2 } }], changes: [{ kind: 'swell', at: 1, dur: 1, db: 6 }] });
    const s1 = await A.render(busy, { seed: 8, stems: true }), s2 = await A.render(busy, { seed: 8 }), s3 = await A.render(busy, { seed: 8 });
    assert.ok(maxDiff(ch2(s1.buffer), ch2(s2.buffer)) === 0 && maxDiff(ch2(s2.buffer), ch2(s3.buffer)) === 0, 'reused buffers: same sound');
    const noSeed = (s) => A.render(scene({ events: [{ kind: 'horn', at: 1, db: 0, az: 90 }] }), { seed: s, stems: true });
    const e1 = await noSeed(3), e2 = await noSeed(3), e3 = await noSeed(4);
    assert.ok(maxDiff(e1.stems.event, e2.stems.event) === 0 && maxDiff(e1.stems.event, e3.stems.event) > 1e-3, 'without an event seed: from the trial seed');
  } },
  { name: 'B1: every kind: level within 0.3 dB of the asked db over the voice, peak <= -5 dBFS, spectral centroid in range, 4 seeds', async fn(ES, assert) {
    const { A, D } = setup(ES), bad = [], DB = -10; // the lowest db: no kind's crest reaches the peak cap there
    for (const { ev, cent } of KINDS) for (let s = 0; s < 4; s++) {
      const res = await A.render(scene({ events: [Object.assign({ at: 1, db: DB, az: 100, seed: 10 + s }, ev)], react: false }, { spatial: 'mono' }), { seed: 4, stems: true });
      const e = res.report.events[0], m = D.loudest(res.stems.event, SR, 0.4).db - D.activeDb(res.stems.target, SR, T(D)), c = D.centroid(res.stems.event[0], SR);
      const id = ev.kind + ':' + JSON.stringify(ev.p || {}) + ' seed ' + (10 + s);
      if (Math.abs(m - DB) > 0.3 || Math.abs(e.db - m) > 0.02) bad.push(id + ' level ' + m.toFixed(2) + ' report ' + e.db);
      if (D.peakDb(res.stems.event) > -5 + 1e-6) bad.push(id + ' peak ' + D.peakDb(res.stems.event));
      if (!(c >= cent[0] && c <= cent[1])) bad.push(id + ' centroid ' + c.toFixed(0));
      if (res.report.warnings.length) bad.push(id + ' warnings ' + res.report.warnings.join('; '));
    }
    assert.deepEqual(bad, [], bad.join('\n'));
  } },
  { name: 'B1: energy under 8 kHz at a 32-kHz rate (>= 35 dB down above 8 kHz), every kind', async fn(ES, assert) {
    const { A, D, clips } = setup(ES), sr = 32000, cd = {}, bad = [];
    for (const id of ['b1', 'b2', 'm1', 'm2']) cd[id] = { id, x: D.resample(clips[id], 2) };
    for (const { ev } of KINDS) {
      const res = A.events.source(Object.assign({ az: 0, at: 0 }, ev), { sr, rng: D.rng('hf'), clipData: cd, audio: {}, warn: (m) => bad.push(m), clip: ev.p && ev.p.clip, maxDur: 5 });
      const ps = D.psd(res.x, sr, { n: 2048 }), db = 10 * Math.log10(D.bandPower(ps, 8000, 16001) / D.bandPower(ps, 0, 16001));
      if (!(db < -35)) bad.push(ev.kind + ' ' + JSON.stringify(ev.p || {}) + ': ' + db.toFixed(1) + ' dB above 8 kHz');
    }
    assert.deepEqual(bad, [], bad.join('\n'));
  } },
  { name: 'B1: siren parameters within R18 §4.1 (wail 10-30 a minute, yelp 150-250, sweep 500-2,000 Hz, two-tone a third to a fourth)', async fn(ES, assert) {
    const { A, D } = setup(ES), EV = A.events;
    for (let s = 0; s < 30; s++) {
      const mk = (type) => EV.source({ kind: 'siren', p: { type }, at: 0, az: 0 }, { sr: SR, rng: D.rng('sp' + s + type), clipData: {}, audio: {}, warn: () => {}, maxDur: 2 }).info;
      const w = mk('wail'), y = mk('yelp'), t = mk('twotone');
      assert.ok(w.period >= 2 && w.period <= 6 && w.lo >= 500 && w.lo <= 800 && w.hi >= 1300 && w.hi <= 2000, 'wail ' + JSON.stringify(w));
      assert.ok(y.period >= 0.24 && y.period <= 0.4 && y.lo >= 500 && y.hi <= 2000, 'yelp ' + JSON.stringify(y));
      const iv = t.hi / t.lo;
      assert.ok(t.lo >= 400 && t.hi <= 1000 && iv >= 1.18 && iv <= 1.336 && t.tone >= 0.4 && t.tone <= 0.8, 'two-tone ' + JSON.stringify(t));
    }
  } },
  { name: 'B1: a passing siren is higher while it approaches and lower after; the shift matches the Doppler formula; it moves', async fn(ES, assert) {
    const { A, D } = setup(ES), EV = A.events, C = D.SOUND_SPEED;
    for (const v of [8.33, 22.2]) { // 30 and 80 km/h
      const ev = { kind: 'siren', at: 0, az: 0, p: { type: 'twotone', lo: 600, ratio: 1, v, d0: 10, tc: 3, dur: 6, dir: 1 } };
      const src = EV.source(ev, { sr: SR, rng: D.rng('dop'), clipData: {}, audio: {}, warn: () => {}, maxDur: 6 });
      const f1 = peakHz(D, src.x, Math.round(0.3 * SR), Math.round(0.8 * SR)), f2 = peakHz(D, src.x, Math.round(5.2 * SR), Math.round(5.7 * SR));
      const path = D.passPath(6 * SR, SR, { d0: 10, v, tc: 3, step: 32 }), rate = (t) => D.trackAt(path.rate, 32, t * SR);
      const want = 12 * Math.log2(((rate(0.3) + rate(0.8)) / 2) / ((rate(5.2) + rate(5.7)) / 2)), got = 12 * Math.log2(f1 / f2);
      assert.ok(f1 > 600 && f2 < 600, 'higher before, lower after: ' + f1.toFixed(1) + ' / ' + f2.toFixed(1) + ' Hz at ' + v + ' m/s');
      near(assert, got, want, 0.08, 'semitones of the drop at ' + v + ' m/s');
      const full = 12 * Math.log2((C + v) / (C - v));
      assert.ok(got < full && got > 0.6 * full, 'part of the full drop ' + full.toFixed(2) + ' st over 5 s: ' + got.toFixed(2));
      assert.ok(src.track && src.track.az[0] < -60 && src.track.az[src.track.az.length - 1] > 60, 'it passes from one side to the other');
    }
    const still = EV.source({ kind: 'siren', at: 0, az: 40, p: { type: 'twotone', lo: 600, ratio: 1, dur: 2 } }, { sr: SR, rng: D.rng('st'), clipData: {}, audio: {}, warn: () => {}, maxDur: 2 });
    near(assert, peakHz(D, still.x, 1000, 9000), 600, 0.5, 'switched on nearby: no shift');
    assert.ok(!still.track, 'switched on nearby: no track');
  } },
  { name: 'B1: held-out kinds honour ev.dur (capped with a 25-ms fade) and p.n, p.strikes, p.notes, p.reps; report.end is the delivered end', async fn(ES, assert) {
    const { A, D } = setup(ES), EV = A.events;
    for (const kind of ['bark', 'bell', 'chirp']) for (const seed of [1, 2, 3]) {
      const at = 1.2, res = await A.render(scene({ events: [{ kind, at, db: 4, az: 90, seed, dur: 0.3 }], react: false }, { spatial: 'mono' }), { seed: 6, stems: true });
      const e = res.report.events[0], x = res.stems.event, cap = Math.round((at + 0.3) * SR);
      let after = 0; for (let c = 0; c < 2; c++) for (let i = cap; i < x[c].length; i++) after = Math.max(after, Math.abs(x[c][i]));
      assert.equal(after, 0, kind + ' seed ' + seed + ': nothing after the cap');
      assert.ok(e.end <= at + 0.3 + 0.012 && e.end > at, kind + ' seed ' + seed + ': delivered end ' + e.end);
      const tail = D.peak([x[0].subarray(cap - 8, cap), x[1].subarray(cap - 8, cap)]), body = D.peak(x);
      assert.ok(tail < 0.1 * body, kind + ' seed ' + seed + ': faded at the cap (' + (tail / body).toFixed(3) + ')');
    }
    const src = (kind, p, dur) => EV.source({ kind, at: 0, az: 0, p, dur }, { sr: SR, rng: D.rng('held' + kind), clipData: {}, audio: {}, warn: () => {}, maxDur: 5 });
    assert.equal(src('bark', { n: 2 }).info.n, 2, 'bark p.n'); assert.equal(src('bark', { n: 9 }).info.n, 3, 'bark p.n clamped to 3');
    assert.equal(src('bell', { strikes: 1 }).info.strikes, 1, 'bell p.strikes');
    const ch = src('chirp', { notes: 3, reps: 1 }).info; assert.ok(ch.notes === 3 && ch.reps === 1, 'chirp p.notes and p.reps: ' + JSON.stringify(ch));
    assert.ok(src('bell', {}).x.length > 0.5 * SR && !src('bell', {}).info.capped, 'without dur: the natural ring');
    near(assert, src('chirp', {}, 0.25).x.length / SR, 0.25, 1 / SR, 'p.dur or ev.dur sets the length');
    near(assert, src('bell', { dur: 0.3 }).x.length / SR, 0.3, 1 / SR, 'p.dur also caps');
  } },
  { name: 'B1: held-out kinds render; unknown kinds (scream, gunfire, explosion, air-raid) are refused with a warning', async fn(ES, assert) {
    const { A } = setup(ES);
    const r = await A.render(scene({ events: [{ kind: 'bark', at: 1, db: -3, az: 90, seed: 1 }, { kind: 'bell', at: 1.6, db: -3, az: -90, seed: 2 }, { kind: 'chirp', at: 2.2, db: -3, az: 180, seed: 3 }] }), { seed: 1 });
    assert.deepEqual(r.report.events.map((e) => e.kind), ['bark', 'bell', 'chirp'], 'held-out kinds');
    for (const kind of ['scream', 'gunfire', 'explosion', 'airraid']) {
      const x = await A.render(scene({ events: [{ kind, at: 1, db: 0, az: 90 }] }), { seed: 1 });
      assert.ok(x.report.warnings.some((w) => w.indexOf('unknown event kind ' + kind) === 0) && x.report.events.length === 0, kind + ' refused');
    }
    assert.deepEqual(A.events.KINDS.concat(A.events.HELD).filter((k) => /scream|gun|explo|raid|cough|eat/.test(k)), [], 'none in the lists');
  } }
];
