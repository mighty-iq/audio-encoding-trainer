// Live voices (plan 1.1 D9 and A1's always-on floor; CONTRACTS-v1.1 §4; acceptance numbers from PLAN-v1.1 M2 and
// docs/research/v1.1/R13-changing-voices.md §7.6): pace, swell, floor, word times and offsets, determinism.
// Run: node tests/unit/run.mjs audio-live
import { SR, near, stubAssets, hashBuf, burstClip, detectWords } from './audio-helpers.mjs';

function setup(ES) {
  const D = ES.audio.dsp, extra = {}, meta = {};
  for (const s of [1, 2, 3]) {
    const b = burstClip(D, s); extra['w' + s] = b.x;
    meta['w' + s] = { words: b.words.map((_, k) => 'word' + k), wt: b.words, text: 'burst words ' + s };
  }
  meta.t = { words: ['one', 'two', 'three'], wt: [[0.1, 0.5], [0.6, 0.95], [1.15, 1.6]], text: 'one two three' };
  meta.m1 = { words: ['four', 'five'], wt: [[0.08, 0.7], [0.9, 1.5]], text: 'four five' };
  return stubAssets(ES, extra, meta);
}
const LS = (xs, ys) => { const n = xs.length; let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; } mx /= n; my /= n; let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (xs[i] - mx) * (ys[i] - my); b += (xs[i] - mx) ** 2; } return a / b; };
// Word levels (dB) of the target stem over the reported word spans.
async function wordLevels(A, D, spec, seed) {
  const res = await A.render(spec, { seed, stems: true }), t = res.stems.target, words = res.report.parts[0].words;
  return { res, words, lev: words.map((w) => 10 * Math.log10(D.meanSquare(t, Math.round(w.t0 * SR), Math.round(w.t1 * SR)))) };
}
const one = (clip, live, extra) => ({ audio: { spatial: 'mono', parts: [Object.assign({ clip, at: 0.3, db: 0, role: 'target' }, live ? { live } : {}, extra || {})], beds: [] } });

export const tests = [
  { name: 'pace map: output exactly as long as the input, local duration 0.25-1.75, natural steps (m <= 0.35) never lowered on clips >= 1 s', fn(ES, assert) {
    const D = ES.audio.dsp;
    for (const n of [8000, 16000, 32000, 56000]) for (const m of [0.1, 0.35, 0.5, 0.75]) for (const hz of [0.7, 1, 1.3]) for (let ph = 0; ph < 6.3; ph += 0.7) {
      const pm = D.paceMap(n, SR, { m, hz, phase: ph });
      assert.equal(pm.outLen, n); near(assert, pm.tau[pm.J], n, 1e-6, 'total');
      for (let j = 0; j < pm.J; j++) { const len = Math.min(pm.step, n - j * pm.step), d = (pm.tau[j + 1] - pm.tau[j]) / len; assert.ok(d >= 0.25 - 1e-9 && d <= 1.75 + 1e-9, 'local duration ' + d); }
      const mid = 1000.5 + 16, want = (1 + pm.mEff * Math.sin(2 * Math.PI * hz * (Math.floor(1000.5 / pm.step) * pm.step + pm.step / 2) / SR + ph)) / pm.norm;
      near(assert, pm.dAt(mid), want, 1e-6, 'curve shape');
      if (n >= 16000 && m <= 0.35) assert.equal(pm.mEff, m, 'natural step kept');
      assert.ok(pm.mEff <= m + 1e-12, 'never raised');
      near(assert, pm.inv(pm.fwd(12345 % n)), 12345 % n, 1e-6, 'inverse');
    }
  } },
  { name: 'pace (WSOLA along the map): duration within 3 %, realised speed within 5 % of the curve (0.5 s windows), word times within 15 ms of an independent alignment', async fn(ES, assert) {
    const { D, clips } = setup(ES);
    let worstT = 0, worstS = 0, nWords = 0;
    for (let s = 0; s < 16; s++) {
      const { x, words } = burstClip(D, 10 + s);
      for (const m of [0.2, 0.5, 0.75]) {
        const pm = D.paceMap(x.length, SR, { m, hz: 0.7 + 0.04 * s, phase: 0.9 * s }), r = D.wsolaMap(x, SR, pm);
        assert.ok(Math.abs(r.y.length / x.length - 1) <= 0.03, 'duration ' + r.y.length + ' vs ' + x.length);
        const rm = D.realMap(r.starts, r.hop, x.length, r.y.length), pred = words.map(([a, b]) => [rm.fwd(a * SR) / SR, rm.fwd(b * SR) / SR]);
        detectWords(r.y, pred).forEach((d, k) => { worstT = Math.max(worstT, Math.abs(d[0] - pred[k][0]), Math.abs(d[1] - pred[k][1])); nWords++; });
      }
    }
    for (const id of ['b1', 'b2', 't']) for (let s = 0; s < 8; s++) for (const m of [0.2, 0.35, 0.5, 0.75]) {
      const x = clips[id], pm = D.paceMap(x.length, SR, { m, hz: 0.7 + 0.08 * s, phase: 0.8 * s }), r = D.wsolaMap(x, SR, pm), W = Math.round(0.5 * SR / r.hop);
      for (let k = 0; k + W < r.starts.length; k += W >> 1) {
        const xs = [], ys = [], yn = [];
        for (let j = k; j <= k + W; j++) { xs.push(j * r.hop); ys.push(r.starts[j]); yn.push(pm.inv(j * r.hop)); }
        worstS = Math.max(worstS, Math.abs(LS(xs, ys) / LS(xs, yn) - 1));
      }
    }
    assert.ok(worstT <= 0.015, 'word edges: worst ' + (worstT * 1000).toFixed(1) + ' ms over ' + nWords + ' words');
    assert.ok(worstS <= 0.05, 'local speed: worst ' + (worstS * 100).toFixed(1) + ' %');
  } },
  { name: 'm = 0 and an empty live return the input unchanged; such renders are bit-identical to renders without live', async fn(ES, assert) {
    const { A, D, clips } = setup(ES), P = A.prep, x = clips.t, d = { x, lev: D.activeDb(x, SR, { tail: D.SOURCE_TAIL }) };
    for (const live of [{}, { pace: { m: 0 } }, { swell: { range: 0, shape: 'dip' } }, { floor: { db: 0, m: 0 } }, { pace: { m: 0 }, swell: { range: 0 }, floor: { db: 0, m: 0 } }]) {
      const r = P.live(d, { clip: 't', live }, SR, D.rng(1), () => {}, null);
      assert.ok(r.y === x || r.y.every((v, i) => v === x[i]), 'unchanged for ' + JSON.stringify(live));
      assert.ok(r.words.every((w) => w.offsetDb === 0), 'offsets 0');
      for (const spatial of ['mono', 'ild']) {
        const base = { audio: { spatial, parts: [{ clip: 't', at: 0.3, db: 0, role: 'target' }, { clip: 'm1', at: 0.4, db: -3, role: 'masker', az: 40 }], beds: [{ kind: 'babble', clips: ['b1', 'b2'], db: -4 }] } };
        const withLive = JSON.parse(JSON.stringify(base)); withLive.audio.parts.forEach((p) => { p.live = live; });
        assert.equal(hashBuf((await A.render(withLive, { seed: 4 })).buffer), hashBuf((await A.render(base, { seed: 4 })).buffer), spatial + ' ' + JSON.stringify(live));
      }
    }
  } },
  { name: 'swell: each shape spans its range; the curve changes <= 6 dB in any 150 ms; no sample step; word offsets within 0.5 dB of measured', async fn(ES, assert) {
    const { A, D, clips } = setup(ES), P = A.prep;
    let worstOff = 0, worstSlope = 0, n = 0;
    for (const shape of ['drift', 'trail', 'dip', 'lean']) for (const range of [3, 9, 15]) for (const floor of [null, {}, { m: 0 }]) for (const pace of [null, { m: 0.35 }]) {
      const live = { swell: { range, shape, at: shape === 'dip' || shape === 'lean' ? 1.0 : undefined } };
      if (floor) live.floor = floor; if (pace) live.pace = pace;
      const clip = 'w' + (1 + (n++ % 3)), seed = 7 + n;
      const r = P.live({ x: clips[clip], lev: D.activeDb(clips[clip], SR, { tail: D.SOURCE_TAIL }) }, { clip, live }, SR, D.rng('s' + seed), () => {}, null);
      const sw = r.curve.swell, dt = r.curve.dt, a = Math.floor(r.curve.span[0] / dt), b = Math.ceil(r.curve.span[1] / dt);
      let mn = Infinity, mx = -Infinity; for (let i = a; i <= b && i < sw.length; i++) { mn = Math.min(mn, sw[i]); mx = Math.max(mx, sw[i]); }
      near(assert, mx - mn, range, 0.05, shape + ' ' + range + ' dB peak-to-trough');
      near(assert, r.info.swell.realised, mx - mn, 0.002, 'realised range reported');
      const sl = D.curveSlope150(r.curve.v, dt); worstSlope = Math.max(worstSlope, sl);
      assert.ok(sl <= 6 + 1e-6, shape + ' ' + range + ' slope ' + sl.toFixed(2) + ' dB per 150 ms');
      if (!pace && (!floor || floor.m === 0)) { // no time change: y/x is the gain; no step (< 0.2 % per sample)
        const x = clips[clip]; let worst = 0, last = null;
        for (let i = 0; i < x.length; i++) { if (Math.abs(x[i]) < 1e-3) { last = null; continue; } const g = r.y[i] / x[i]; if (last != null) worst = Math.max(worst, Math.abs(g / last - 1)); last = g; }
        assert.ok(worst < 0.002, 'gain step ' + worst);
      }
      const L = await wordLevels(A, D, one(clip, live), seed), L0 = await wordLevels(A, D, one(clip, null), seed);
      L.words.forEach((w, k) => { const meas = L.lev[k] - L0.lev[k]; worstOff = Math.max(worstOff, Math.abs(meas - w.offsetDb)); });
    }
    assert.ok(worstOff <= 0.5, 'word offsets vs measured: worst ' + worstOff.toFixed(3) + ' dB');
  } },
  { name: 'swell shapes: dip puts the target word lowest, lean highest, trail ends lower than it starts', async fn(ES, assert) {
    const { A } = setup(ES);
    for (const k of [1, 2, 3]) {
      const meta = A.assets.meta('w2'), at = (meta.wt[k][0] + meta.wt[k][1]) / 2;
      const dip = (await A.render(one('w2', { swell: { range: 12, shape: 'dip', at } }), { seed: 3 })).report.parts[0];
      const lean = (await A.render(one('w2', { swell: { range: 12, shape: 'lean', at } }), { seed: 3 })).report.parts[0];
      const od = dip.words.map((w) => w.offsetDb), ol = lean.words.map((w) => w.offsetDb);
      assert.equal(od.indexOf(Math.min(...od)), k, 'dip at word ' + k + ': ' + od.join(' '));
      assert.equal(ol.indexOf(Math.max(...ol)), k, 'lean at word ' + k + ': ' + ol.join(' '));
      assert.ok(Math.max(...od) - od[k] > 6 && ol[k] - Math.min(...ol) > 6, 'the targeted word moves most');
      near(assert, dip.live.swell.at, at, 0.002, 'report gives the dip time in the clip\'s time');
    }
    const tr = (await A.render(one('w1', { swell: { range: 12, shape: 'trail' }, pace: { m: 0.35 } }), { seed: 5 })).report.parts[0].words.map((w) => w.offsetDb);
    assert.ok(tr[0] - tr[tr.length - 1] > 8, 'trail-off: ' + tr.join(' '));
  } },
  { name: 'live parts in a mix: TMR and SNR exact to 0.05 dB, output -20 dB, peaks <= -1 dBFS; report lists the draws', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const live = { swell: { range: 9, shape: 'drift' }, pace: { m: 0.5 }, floor: {} };
    for (const spatial of ['mono', 'ild']) {
      const spec = { audio: { spatial, parts: [{ clip: 't', at: 0.4, db: 0, role: 'target', live }, { clip: 'm1', at: 0.5, db: -3, role: 'masker', az: 50, live },
        { clip: 'w1', at: 0.3, db: -6, role: 'masker', az: -40, live: { floor: {} } }], beds: [{ kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -5 }] } };
      const res = await A.render(spec, { seed: 11, stems: 'all' }), r = res.report, T = { tail: D.SOURCE_TAIL };
      const per = {}; res.stemList.forEach((s) => { if (s.kind === 'bed') return; const k = s.role + ':' + s.clip; per[k] = s.ch; });
      const tl = D.activeDb(per['target:t'], SR, T), a = Math.round(r.span[0] * SR), b = Math.round(r.span[1] * SR);
      near(assert, tl - D.activeDb(per['masker:m1'], SR, T), 3, 0.05, spatial + ' TMR vs m1');
      near(assert, tl - D.activeDb(per['masker:w1'], SR, T), 6, 0.05, spatial + ' TMR vs w1');
      near(assert, tl - D.rmsDb(res.stemList.find((s) => s.kind === 'bed').ch, a, b), 5, 0.05, spatial + ' SNR');
      const mix = [res.buffer.getChannelData(0), res.buffer.getChannelData(1)];
      near(assert, D.activeDb(mix, SR, T), -20, 0.05, 'output'); assert.ok(D.peak(mix) <= D.db2g(-1) + 1e-7, 'peak');
      const p0 = r.parts[0].live;
      assert.ok(p0.pace.m === 0.5 && p0.pace.hz >= 0.7 && p0.pace.hz <= 1.3 && p0.pace.phase >= 0 && p0.pace.from === 'pace', JSON.stringify(p0));
      assert.ok(p0.swell.shape === 'drift' && p0.swell.range === 9 && p0.floor.db === 1.5 && p0.floor.m === 0.1, JSON.stringify(p0));
      assert.ok(r.parts[2].live.pace.from === 'floor' && r.parts[2].live.pace.m === 0.1, 'floor wobble');
      assert.ok(Math.abs(r.parts[0].dur - 1.8) < 0.054 && r.parts[0].words.length === 3, 'part duration within 3 %, words reported');
      assert.deepEqual(r.warnings, []);
    }
  } },
  { name: 'determinism: same seed, same buffer; every part draws its own movement; a "target alone" replay moves the target as in the mix', async fn(ES, assert) {
    const { A } = setup(ES);
    const live = { swell: { range: 6, shape: 'drift' }, pace: { m: 0.2 }, floor: {} };
    const parts = [{ clip: 't', at: 0.3, db: 0, role: 'target', live }, { clip: 't', at: 0.35, db: -2, role: 'masker', live }];
    const spec = { audio: { spatial: 'ild', parts, beds: [{ kind: 'mod', clips: ['b1', 'b2'], db: -6, tilt: 2, jitterDb: 2 }] } };
    const r1 = await A.render(spec, { seed: 21, stems: true }), r2 = await A.render(spec, { seed: 21 }), r3 = await A.render(spec, { seed: 22 });
    assert.equal(hashBuf(r1.buffer), hashBuf(r2.buffer), 'same seed');
    assert.notEqual(hashBuf(r1.buffer), hashBuf(r3.buffer), 'other seed');
    const [a, b] = r1.report.parts.map((p) => p.live.pace);
    assert.ok(a.hz !== b.hz && a.phase !== b.phase, 'two voices, two draws');
    const alone = await A.render({ audio: { spatial: 'ild', parts: [parts[0]], beds: [] } }, { seed: 21, stems: true });
    const x = r1.stems.target[0], y = alone.stems.target[0];
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < Math.min(x.length, y.length); i++) { sxy += x[i] * y[i]; sxx += x[i] * x[i]; syy += y[i] * y[i]; }
    assert.ok(sxy / Math.sqrt(sxx * syy) > 0.9999, 'target alone = target in the mix');
  } },
  { name: 'fx times follow the time map: a masked word stays masked under pace', async fn(ES, assert) {
    const { A, D } = setup(ES), m = A.assets.meta('w1'), k = 2, [t0, t1] = m.wt[k];
    for (const pace of [{ m: 0.5, hz: 1, phase: 0 }, { m: 0.5, hz: 1, phase: 3 }, { m: 0.75, hz: 0.8, phase: 1.5 }]) {
      const spec = one('w1', { pace }, { fx: [{ type: 'mask', t0, t1, fill: 'silence' }] }), res = await A.render(spec, { seed: 2, stems: true });
      const w = res.report.parts[0].words[k], st = res.stems.target, pad = 0.03;
      const inside = D.rmsDb(st, Math.round((w.t0 + pad) * SR), Math.round((w.t1 - pad) * SR)), word = D.rmsDb(st, Math.round(res.report.parts[0].words[k + 1].t0 * SR), Math.round(res.report.parts[0].words[k + 1].t1 * SR));
      assert.ok(inside < word - 40, 'masked span silent: ' + inside.toFixed(1) + ' vs next word ' + word.toFixed(1));
    }
  } },
  { name: 'swell.direct in a room moves the direct sound only; the room sound keeps the voice\'s own level', async fn(ES, assert) {
    const { A, D } = setup(ES), m = A.assets.meta('w3'), k = 2, at = (m.wt[k][0] + m.wt[k][1]) / 2;
    const base = (live) => ({ audio: { spatial: 'mono', room: { rt60: 0.8, dist: 3, size: 'medium', seed: 3 }, parts: [{ clip: 'w3', at: 0.3, db: 0, role: 'target', room: true, live }], beds: [] } });
    const lev = (res, kind, w) => { const s = res.stemList.find((q) => q.kind === kind); return 10 * Math.log10(D.meanSquare(s.ch, Math.round(w.t0 * SR), Math.round(w.t1 * SR))); };
    const mv = await A.render(base({ swell: { range: 12, shape: 'dip', at, direct: true } }), { seed: 6, stems: 'all' }), st = await A.render(base(undefined), { seed: 6, stems: 'all' });
    const w = mv.report.parts[0].words[k], w0 = st.report.parts[0].words[k];
    const dDir = lev(mv, 'dir', w) - lev(st, 'dir', w0), dRev = lev(mv, 'rev', w) - lev(st, 'rev', w0);
    near(assert, dDir, w.offsetDb, 0.5, 'direct sound follows the reported offset');
    assert.ok(w.offsetDb < -6 && Math.abs(dRev) < Math.abs(dDir) / 2, 'room sound moves much less: dir ' + dDir.toFixed(2) + ', room ' + dRev.toFixed(2));
    assert.ok(mv.report.parts[0].live.swell.direct === true, 'reported');
    const both = await A.render(base({ swell: { range: 12, shape: 'dip', at } }), { seed: 6, stems: 'all' });
    assert.ok(lev(both, 'rev', both.report.parts[0].words[k]) - lev(st, 'rev', w0) < dRev - 2, 'without direct the room sound dips too');
  } },
  { name: 'lilt stays behind ES.audio.native.liltOk (false by default): ignored with a warning; applied when switched on', async fn(ES, assert) {
    const { A } = setup(ES), spec = one('t', { lilt: { k: 1.5 } });
    assert.equal(A.native.liltOk, false, 'off by default');
    const off = await A.render(spec, { seed: 1 }), plain = await A.render(one('t', null), { seed: 1 });
    assert.equal(hashBuf(off.buffer), hashBuf(plain.buffer), 'not applied');
    assert.ok(off.report.warnings.some((w) => /liltOk/.test(w)) && off.report.parts[0].live.lilt.applied === false, 'warned and reported');
    A.native.liltOk = true;
    try {
      const on = await A.render(spec, { seed: 1 });
      assert.notEqual(hashBuf(on.buffer), hashBuf(plain.buffer), 'applied');
      assert.ok(!on.report.warnings.length && on.report.parts[0].live.lilt.k === 1.5, JSON.stringify(on.report.warnings));
    } finally { A.native.liltOk = false; }
  } }
];
