// Pitch contour changes (plan 1.1 D9 "lilt", gated by ES.audio.native.liltOk until M6; R13 §7.6-3), on synthetic
// voiced speech with a known F0 contour: tracking, rebuild at ratio 1, contour scale x0.25 / x1.5, spectrum kept.
// The gate's recogniser pass and the owner's listening check run at M6 on real clips. Run: node tests/unit/run.mjs audio-psola
import { SR, near } from './audio-helpers.mjs';

// Two vowel-like voiced stretches (three formants) with F0 = 120 Hz x 2^(st/12), st = sd sqrt2 sin(2 pi 1.3 t) - t,
// and a noise burst between them. Returns {x, voiced (per sample), f0 (Hz per sample)}.
function vowels(D, seed, sd = 2) {
  const n = Math.round(2.0 * SR), r = D.rng('v' + seed), f0 = new Float32Array(n), vm = new Uint8Array(n), src = new Float32Array(n), x = new Float32Array(n);
  const segs = [[0.1, 0.85], [1.0, 1.9]]; let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, sg = segs.find(([a, b]) => t >= a && t < b);
    f0[i] = 120 * Math.pow(2, (sd * Math.SQRT2 * Math.sin(2 * Math.PI * 1.3 * t + seed) - t) / 12);
    ph += 2 * Math.PI * f0[i] / SR;
    if (!sg) continue;
    let v = 0; for (let k = 1; k * f0[i] < 4000; k++) v += Math.sin(k * ph) / k;
    vm[i] = 1; src[i] = v * Math.min(1, (t - sg[0]) / 0.02, (sg[1] - t) / 0.02);
  }
  for (const [f, bw, g] of [[550, 80, 1], [1100, 100, 0.7], [2600, 150, 0.4]]) { // formants away from octave-band edges
    const q = Math.exp(-Math.PI * bw / SR), a1 = -2 * q * Math.cos(2 * Math.PI * f / SR), a2 = q * q; let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const v = (1 - q) * src[i] - a1 * y1 - a2 * y2; y2 = y1; y1 = v; x[i] += g * v; }
  }
  for (let i = Math.round(0.88 * SR); i < Math.round(0.98 * SR); i++) x[i] += 0.05 * (r.next() - 0.5);
  D.scaleInPlace(x, 0.1 / Math.sqrt(D.meanSquare(x)));
  return { x, voiced: vm, f0 };
}
function truthSd(tr, v) { // F0 SD (semitones) of the true contour at the tracker's voiced frames
  const a = []; for (let f = 0; f < tr.f0.length; f++) { const i = tr.start + f * tr.hop; if (i < v.x.length && v.voiced[i]) a.push(v.f0[i]); }
  const med = a.slice().sort((p, q) => p - q)[a.length >> 1], st = a.map((u) => 12 * Math.log2(u / med)), m = st.reduce((s, u) => s + u, 0) / st.length;
  return { med, sd: Math.sqrt(st.reduce((s, u) => s + (u - m) ** 2, 0) / st.length) };
}
const octaves = (D, x) => { const sp = D.psd(x, SR, { n: 1024 }); return [500, 1000, 2000, 4000].map((c) => 10 * Math.log10(D.bandPower(sp, c / Math.SQRT2, c * Math.SQRT2))); };

export const tests = [
  { name: 'pitch track: median F0 within 1 %, within-utterance F0 SD within 10 % of the truth (also a lively +-5 st contour), voicing found', fn(ES, assert) {
    const D = ES.audio.dsp;
    for (const [seed, sd] of [[1, 2], [2, 2], [3, 2], [4, 3.5]]) {
      const v = vowels(D, seed, sd), tr = D.pitchTrack(v.x, SR), t = truthSd(tr, v), vf = tr.voiced.reduce((a, b) => a + b, 0) / tr.voiced.length;
      near(assert, tr.median / t.med, 1, 0.01, 'median');
      near(assert, D.f0SdSt(tr) / t.sd, 1, 0.1, 'F0 SD');
      assert.ok(vf > 0.7 && vf < 0.95, 'voiced share ' + vf);
    }
  } },
  { name: 'psola at ratio 1 rebuilds the input (>= 25 dB on voiced stretches); lilt k = 1 returns a copy', fn(ES, assert) {
    const D = ES.audio.dsp;
    for (const seed of [1, 4]) {
      const v = vowels(D, seed), tr = D.pitchTrack(v.x, SR), y = D.psola(v.x, SR, tr, D.pitchMarks(v.x, SR, tr), () => 1);
      let e = 0, s = 0; for (let i = 0; i < v.x.length; i++) if (v.voiced[i]) { e += (y[i] - v.x[i]) ** 2; s += v.x[i] ** 2; }
      assert.ok(10 * Math.log10(s / (e + 1e-30)) >= 25, 'rebuild SDR ' + (10 * Math.log10(s / (e + 1e-30))).toFixed(1));
      const k1 = D.lilt(v.x, SR, { k: 1 }).y;
      assert.ok(k1 !== v.x && k1.every((u, i) => u === v.x[i]), 'k = 1 copy');
    }
  } },
  { name: 'lilt k = 0.25 and 1.5: F0 SD x0.25 and x1.5 within 15 %, contour as asked frame by frame, duration unchanged, level and octave-band shape within 1 dB', fn(ES, assert) {
    const D = ES.audio.dsp;
    for (const seed of [1, 2, 3, 5, 6]) {
      const v = vowels(D, seed), tr = D.pitchTrack(v.x, SR), sd0 = D.f0SdSt(tr), L0 = octaves(D, v.x);
      for (const k of [0.25, 1.5]) {
        const r = D.lilt(v.x, SR, { k }), tr2 = D.pitchTrack(r.y, SR), err = [];
        assert.equal(r.y.length, v.x.length, 'duration');
        near(assert, D.f0SdSt(tr2) / sd0, k, 0.15 * k, 'seed ' + seed + ' k ' + k + ' F0 SD ratio');
        for (let f = 0; f < tr.f0.length; f++) if (tr.voiced[f] && tr2.voiced[f]) { // asked: F0' = med (F0 / med)^k
          const want = 12 * Math.log2(tr.f0[f]) + Math.max(-5, Math.min(5, (k - 1) * 12 * Math.log2(tr.f0[f] / tr.median)));
          err.push(Math.abs(12 * Math.log2(tr2.f0[f]) - want));
        }
        err.sort((a, b) => a - b);
        assert.ok(err.length > 100 && err[err.length >> 1] <= 0.1 && err[Math.floor(err.length * 0.9)] <= 0.5, 'contour error (st) median ' + err[err.length >> 1].toFixed(2) + ', p90 ' + err[Math.floor(err.length * 0.9)].toFixed(2));
        near(assert, 10 * Math.log10(D.meanSquare(r.y) / D.meanSquare(v.x)), 0, 1, 'level');
        const L1 = octaves(D, r.y), d = L1.map((u, i) => u - L0[i]), m = d.reduce((a, u) => a + u, 0) / d.length;
        d.forEach((u, i) => near(assert, u - m, 0, 1, 'octave ' + [500, 1000, 2000, 4000][i] + ' Hz shape'));
      }
    }
  } }
];
