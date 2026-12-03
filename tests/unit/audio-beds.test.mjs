// Beds for 1.1 (plan A1 "fresh sound every trial"; CONTRACTS-v1.1 §4): kinds mod and rev, tilt, ambience offset,
// level jitter, and report.beds as delivered. Run: node tests/unit/run.mjs audio-beds
import { SR, near, stubAssets, hashBuf } from './audio-helpers.mjs';

const T = (extra) => Object.assign({ clip: 't', at: 0.3, db: 0, role: 'target' }, extra || {});
const spec = (beds, extra) => ({ audio: Object.assign({ spatial: 'mono', parts: [T()], beds }, extra || {}) });
async function snrOf(A, D, s, seed) { // target active level - bed RMS over the target span, from the stems
  const res = await A.render(s, { seed, stems: true }), r = res.report, a = Math.round(r.span[0] * SR), b = Math.round(r.span[1] * SR);
  return { res, snr: D.activeDb(res.stems.target, SR, { tail: D.SOURCE_TAIL }) - D.rmsDb(res.stems.bed, a, b) };
}
// A transient-free ambience (pink noise): the bed crest limiter leaves it alone, so the bed is the clip itself.
function quietAmbience(ES) { const D = ES.audio.dsp; return D.scale(D.pink(4 * SR, D.rng('amb2')), 0.03); }
function frameSdDb(D, x, a, b) { // SD (dB) of 10 ms frame levels: how strongly a bed fluctuates
  const F = 160, v = [];
  for (let i = a; i + F <= b; i += F) v.push(10 * Math.log10(D.meanSquare(x, i, i + F) + 1e-12));
  const m = v.reduce((s, u) => s + u, 0) / v.length;
  return Math.sqrt(v.reduce((s, u) => s + (u - m) ** 2, 0) / v.length);
}
function octaveDb(D, x, f) { const sp = D.psd(x, SR, { n: 1024 }); return 10 * Math.log10(D.bandPower(sp, f / Math.SQRT2, f * Math.SQRT2)); }
// Expected octave-band change of a tilt on a signal with spectrum `x`: the tilt's power gain weighted by x's power.
function octaveRef(D, x, f, s) {
  const sp = D.psd(x, SR, { n: 1024 }); let a = 0, b = 0;
  for (let k = 0; k < sp.f.length; k++) if (sp.f[k] >= f / Math.SQRT2 && sp.f[k] < f * Math.SQRT2) { a += sp.psd[k] * D.slopeGain(sp.f[k], s, SR) ** 2; b += sp.psd[k]; }
  return 10 * Math.log10(a / b);
}

export const tests = [
  { name: 'mod bed: exact level, both envelopes, deeper depth fluctuates more, env drawn when not given', async fn(ES, assert) {
    const { A, D } = stubAssets(ES);
    for (const env of ['random', 'babble']) {
      const sd = [];
      for (const depth of [0, 0.5, 1]) {
        const { res, snr } = await snrOf(A, D, spec([{ kind: 'mod', db: -5, clips: ['b1', 'b2'], env, depth }]), 3);
        near(assert, snr, 5, 0.05, env + ' depth ' + depth + ' SNR');
        const r = res.report, a = Math.round(r.span[0] * SR), b = Math.round(r.span[1] * SR), bed = res.report.beds[0];
        sd.push(frameSdDb(D, res.stems.bed[0], a, b));
        assert.ok(bed.kind === 'mod' && bed.env === env && bed.depth === depth, JSON.stringify(bed));
        near(assert, bed.db, -5, 0.05, 'report db');
      }
      assert.ok(sd[0] < sd[1] && sd[1] < sd[2] && sd[2] - sd[0] > 3, env + ' fluctuation by depth (dB SD): ' + sd.map((v) => v.toFixed(2)).join(' '));
    }
    const seen = new Set();
    for (let s = 0; s < 16; s++) seen.add((await A.render(spec([{ kind: 'mod', db: -5, clips: ['b1', 'b2'] }]), { seed: s })).report.beds[0].env);
    assert.ok(seen.has('random') && seen.has('babble'), 'both envelopes drawn: ' + [...seen]);
    const lone = await A.render(spec([{ kind: 'mod', db: -5 }]), { seed: 1 });
    assert.ok(lone.report.beds[0].env === 'random' && !lone.report.warnings.length, 'no clips: random envelope, no warning');
  } },
  { name: 'rev bed: time-reversed talkers at the exact level; report lists clips and offsets', async fn(ES, assert) {
    const { A, D, clips } = stubAssets(ES);
    const { res, snr } = await snrOf(A, D, spec([{ kind: 'rev', db: -3, clips: ['b1'], fadeMs: 0 }]), 5);
    near(assert, snr, 3, 0.05, 'SNR');
    const bed = res.report.beds[0], y = res.stems.bed[0], off = Math.round(bed.offsets[0] * SR);
    assert.ok(bed.kind === 'rev' && bed.clips[0] === 'b1', JSON.stringify(bed));
    const best = (src) => { let mx = 0; for (let d = -12; d <= 12; d++) { const ref = D.loopTo(src, y.length, off + d, Math.round(0.02 * SR)); let sxy = 0, sxx = 0, syy = 0; for (let i = 2000; i < y.length - 2000; i++) { sxy += y[i] * ref[i]; sxx += ref[i] * ref[i]; syy += y[i] * y[i]; } mx = Math.max(mx, sxy / Math.sqrt(sxx * syy)); } return mx; };
    const rev = best(D.copy(clips.b1).reverse()), fwd = best(clips.b1);
    assert.ok(rev > 0.999 && fwd < 0.5, 'reversed clip: correlation ' + rev.toFixed(4) + ' (forward ' + fwd.toFixed(3) + ')');
    const bab = await A.render(spec([{ kind: 'babble', db: -3, clips: ['b1'] }]), { seed: 5 });
    assert.notEqual(hashBuf(bab.buffer), hashBuf(res.buffer), 'differs from babble');
  } },
  { name: 'tilt: every kind gets the same slope (octaves 250 Hz-2 kHz within 0.3 dB of D.slopeGain on its spectrum), level exact; D.slope = D.slopeGain', async fn(ES, assert) {
    const { A, D } = stubAssets(ES, { amb2: quietAmbience(ES) });
    const N = 8192, imp = new Float32Array(N); imp[50] = 1;
    for (const s of [-6, -2.5, 3, 6]) {
      const h = D.slope([imp], SR, s)[0], re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) re[i] = h[i];
      D.fft(re, im, false);
      for (const f of [100, 250, 1000, 2000, 4000, 7000]) { const k = Math.round(f * N / SR); near(assert, 10 * Math.log10(re[k] ** 2 + im[k] ** 2), 20 * Math.log10(D.slopeGain(k * SR / N, s, SR)), 0.01, 'IIR response at ' + f); }
      near(assert, (20 * Math.log10(D.slopeGain(2000, s, SR)) - 20 * Math.log10(D.slopeGain(250, s, SR))) / 3, s, 0.45, 'slope over 250 Hz-2 kHz');
    }
    const kinds = [{ kind: 'ssn' }, { kind: 'pink' }, { kind: 'babble', clips: ['b1', 'b2', 'b3'] }, { kind: 'ambience', bed: 'amb2' }, { kind: 'mod', clips: ['b1'], env: 'random', depth: 0.5 }, { kind: 'rev', clips: ['b2', 'b3'] }];
    for (const k of kinds) for (const tilt of [-4, 3]) {
      const flat = await A.render(spec([Object.assign({ db: -6 }, k)]), { seed: 8, stems: true });
      const { res, snr } = await snrOf(A, D, spec([Object.assign({ db: -6, tilt }, k)]), 8);
      near(assert, snr, 6, 0.05, k.kind + ' tilt ' + tilt + ' SNR');
      assert.equal(res.report.beds[0].tilt, tilt, 'reported');
      const ref = [250, 500, 1000, 2000].map((f) => octaveRef(D, flat.stems.bed[0], f, tilt));
      const d = [250, 500, 1000, 2000].map((f) => octaveDb(D, res.stems.bed[0], f) - octaveDb(D, flat.stems.bed[0], f));
      const off = d.reduce((a, v, i) => a + v - ref[i], 0) / 4; // the bed is recalibrated, so compare shapes
      d.forEach((v, i) => near(assert, v - off, ref[i], 0.3, k.kind + ' tilt ' + tilt + ' at ' + [250, 500, 1000, 2000][i] + ' Hz'));
    }
    const w = (await A.render(spec([{ kind: 'pink', db: -6, tilt: 9 }]), { seed: 1 })).report;
    assert.ok(w.beds[0].tilt === 6 && w.warnings.some((m) => /tilt/.test(m)), 'out of range: clamped with a warning');
  } },
  { name: 'ambience offset: a number fixes the start (wrapping), "random" or absent draws one; reported', async fn(ES, assert) {
    const { A, D, clips } = stubAssets(ES, { amb2: quietAmbience(ES) }), amb = clips.amb2, xf = Math.round(0.05 * SR);
    for (const [given, want] of [[1.25, 1.25], [5.5, 1.5], [-0.5, 3.5]]) {
      const res = await A.render(spec([{ kind: 'ambience', bed: 'amb2', db: -4, offset: given, fadeMs: 0 }]), { seed: 2, stems: true });
      const bed = res.report.beds[0], y = res.stems.bed[0];
      const corr = (o) => { const r = D.loopTo(amb, y.length, Math.round(o * SR), xf); let a = 0, b = 0, c = 0; for (let i = 0; i < y.length; i++) { a += y[i] * r[i]; b += r[i] * r[i]; c += y[i] * y[i]; } return a / Math.sqrt(b * c); };
      assert.ok(corr(want) > 0.999 && corr(want + 0.05) < 0.5 && bed.offset === want && bed.id === 'amb2', 'offset ' + given + ' -> ' + JSON.stringify(bed) + ' corr ' + corr(want).toFixed(5));
    }
    const r1 = await A.render(spec([{ kind: 'ambience', bed: 'amb', db: -4, offset: 'random' }]), { seed: 9 }), r2 = await A.render(spec([{ kind: 'ambience', bed: 'amb', db: -4 }]), { seed: 9 });
    assert.equal(hashBuf(r1.buffer), hashBuf(r2.buffer), "'random' = absent");
    const offs = new Set(); for (let s = 0; s < 6; s++) offs.add((await A.render(spec([{ kind: 'ambience', bed: 'amb', db: -4 }]), { seed: s })).report.beds[0].offset);
    assert.ok(offs.size >= 5, 'a new offset per trial: ' + [...offs]);
  } },
  { name: 'jitterDb: each trial draws a level within +-jitterDb; the delivered level is measured and reported', async fn(ES, assert) {
    const { A, D } = stubAssets(ES), js = [];
    for (let s = 0; s < 12; s++) {
      const { res, snr } = await snrOf(A, D, spec([{ kind: 'ssn', db: -5, jitterDb: 3 }]), 30 + s), bed = res.report.beds[0];
      assert.ok(Math.abs(bed.jitter) <= 3, 'within range');
      near(assert, snr, 5 - bed.jitter, 0.06, 'delivered SNR'); near(assert, bed.db, -5 + bed.jitter, 0.06, 'reported db');
      js.push(bed.jitter);
    }
    assert.ok(Math.max(...js) - Math.min(...js) > 2, 'spread: ' + js.join(' '));
  } },
  { name: 'report.beds for every kind, in a room too; neutral new fields keep 1.0 renders bit-identical', async fn(ES, assert) {
    const { A, D } = stubAssets(ES);
    const beds = [{ kind: 'ssn', db: -8 }, { kind: 'pink', db: -12 }, { kind: 'babble', clips: ['b1', 'b2'], db: -9 }, { kind: 'ambience', bed: 'amb', db: -14 }, { kind: 'mod', clips: ['b3'], db: -10 }, { kind: 'rev', clips: ['b1'], db: -11 }];
    for (const room of [null, { rt60: 0.9, dist: 4, size: 'large', seed: 2 }]) {
      const s = spec(beds.map((b) => Object.assign({ room: !!room }, b)), room ? { room } : {});
      if (room) s.audio.parts[0].room = true;
      const res = await A.render(s, { seed: 6, stems: 'all' }), rep = res.report, a = Math.round(rep.span[0] * SR), b = Math.round(rep.span[1] * SR);
      const tl = D.activeDb(res.stems.target, SR, { tail: D.SOURCE_TAIL }), st = res.stemList.filter((q) => q.kind === 'bed');
      rep.beds.forEach((bd, i) => {
        assert.equal(bd.kind, beds[i].kind);
        near(assert, bd.db, beds[i].db, 0.06, (room ? 'room ' : '') + bd.kind + ' delivered');
        near(assert, tl - D.rmsDb(st[i].ch, a, b), -beds[i].db, 0.06, (room ? 'room ' : '') + bd.kind + ' measured');
        assert.ok('id' in bd && 'offset' in bd && 'tilt' in bd, 'fields');
      });
      assert.deepEqual(rep.warnings, []);
    }
    const base = spec([{ kind: 'babble', clips: ['b1', 'b2'], db: -4 }, { kind: 'ambience', bed: 'amb', db: -9 }, { kind: 'ssn', db: -12 }]);
    const neutral = JSON.parse(JSON.stringify(base)); neutral.audio.beds.forEach((b) => { b.tilt = 0; b.jitterDb = 0; }); neutral.audio.beds[1].offset = 'random';
    assert.equal(hashBuf((await A.render(neutral, { seed: 3 })).buffer), hashBuf((await A.render(base, { seed: 3 })).buffer), 'neutral fields');
  } }
];
