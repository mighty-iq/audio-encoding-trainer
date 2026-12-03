/* Earshot audio DSP: pitch contour changes with formants kept (plan 1.1 D9 "lilt", a gated bet; research
   docs/research/v1.1/R13-changing-voices.md §5, §7.3, §7.6-3). Ported from the lead's prototype (MIT) and sped up.
   Used only when ES.audio.native.liltOk is true (false until M6's quality gate passes). Pure; MIT licence.
   - D.pitchTrack(x, sr): YIN-style F0 track (cumulative-mean-normalised difference) on an 8 kHz copy, 10 ms hop,
     octave repair against nearby frames, median of 5
   - D.pitchMarks(x, sr, tr): one mark per period on voiced runs (peaks of a copy low-passed near F0)
   - D.psola(x, sr, tr, marks, ratioAt): TD-PSOLA; duration kept; asymmetric Hann grains, so ratio 1 rebuilds x
   - D.lilt(x, sr, {k}): the contour scaled around the clip's median, F0' = med (F0 / med)^k, shifts within +-5 st */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp = A.dsp || {};

  function lp2(x, sr, fc) { return D.filter(x, [D.biquad('lowpass', fc, Math.SQRT1_2, sr), D.biquad('lowpass', fc, Math.SQRT1_2, sr)]); }
  function median(a) { var b = Array.prototype.slice.call(a).sort(function (u, v) { return u - v; }); return b.length ? b[b.length >> 1] : 0; }

  /* Track: frames of 30 ms every 10 ms on a copy at about 8 kHz. Pass 1 takes each frame's first normalised
     difference dip below 0.15 between fmin and fmax (YIN's absolute threshold), else its lowest; frames with energy within 30 dB of the loudest and periodicity > 0.5 are
     voiced (runs shorter than 3 frames dropped). Pass 2 re-picks each voiced frame's lag within 0.75-1.34 x the median
     lag of its neighbours (+-70 ms of the same run: follows intonation of +-5 st, removes octave jumps), with
     parabolic interpolation; then a median of 5.
     Returns {sr, hop, start (sample of frame 0's centre), f0: Float32Array (Hz, 0 = unvoiced), voiced, median}. */
  D.pitchTrack = function (x, sr, o) {
    o = o || {};
    var k = Math.max(1, Math.round(sr / 8000)), fs = sr / k, src = k > 1 ? lp2(x, sr, fs * 0.42) : x;
    var z = new Float32Array(Math.floor(src.length / k)), i, f, tau;
    for (i = 0; i < z.length; i++) z[i] = src[i * k];
    var hop = Math.round(0.01 * fs), W = Math.round(0.03 * fs), tmin = Math.floor(fs / (o.fmax || 450)), tmax = Math.ceil(fs / (o.fmin || 60));
    var nF = Math.max(0, Math.floor((z.length - W - tmax - 2) / hop) + 1), M = tmax + 2;
    var lag = new Float32Array(nF), conf = new Float32Array(nF), en = new Float32Array(nF), CM = new Float32Array(nF * M), emax = 0;
    var cum = new Float64Array(z.length + 1);
    for (i = 0; i < z.length; i++) cum[i + 1] = cum[i] + z[i] * z[i];
    for (f = 0; f < nF; f++) {
      var s0 = f * hop, off = f * M, e0 = cum[s0 + W] - cum[s0], run = 0, best = tmin, bv = 2;
      en[f] = e0; if (e0 > emax) emax = e0;
      CM[off] = 1;
      for (tau = 1; tau < M; tau++) { // d(tau) = e(s0) + e(s0 + tau) - 2 r(tau)
        var r = 0, p = s0 + tau;
        for (i = 0; i < W; i++) r += z[s0 + i] * z[p + i];
        var dv = e0 + (cum[p + W] - cum[p]) - 2 * r;
        if (dv < 0) dv = 0;
        run += dv;
        var c = run > 0 ? dv * tau / run : 1;
        CM[off + tau] = c;
        if (tau >= tmin && tau <= tmax && c < bv) { bv = c; best = tau; }
      }
      // YIN's absolute threshold: the first dip below 0.15 (the shortest plausible period) beats a deeper dip at a
      // multiple of it (octave-down errors on very regular stretches); else the global minimum
      for (tau = tmin; tau <= tmax; tau++) {
        if (CM[off + tau] < 0.15) { while (tau < tmax && CM[off + tau + 1] < CM[off + tau]) tau++; best = tau; bv = CM[off + tau]; break; }
      }
      lag[f] = best; conf[f] = 1 - bv;
    }
    var voiced = new Uint8Array(nF), thr = o.periodicity == null ? 0.5 : o.periodicity, raw = new Float32Array(nF), f0 = new Float32Array(nF), h;
    for (f = 0; f < nF; f++) voiced[f] = conf[f] > thr && en[f] > emax * 0.001 ? 1 : 0;
    f = 0;
    while (f < nF) {
      if (!voiced[f]) { f++; continue; }
      var g = f; while (g < nF && voiced[g]) g++;
      if (g - f < 3) { for (h = f; h < g; h++) voiced[h] = 0; f = g; continue; }
      for (h = f; h < g; h++) {
        var good = [], all = [];
        for (var q0 = Math.max(f, h - 7); q0 < Math.min(g, h + 8); q0++) { all.push(lag[q0]); if (conf[q0] > 0.75) good.push(lag[q0]); }
        var ml = median(good.length >= 3 ? good : all), lo = Math.max(tmin, Math.floor(ml * 0.75)), hi = Math.min(tmax, Math.ceil(ml * 1.34));
        var o2 = h * M, bt = lo, bb = 2;
        for (tau = lo; tau <= hi; tau++) if (CM[o2 + tau] < bb) { bb = CM[o2 + tau]; bt = tau; }
        var pq = bt;
        if (bt > 1 && bt < M - 1) { var a = CM[o2 + bt - 1], b = CM[o2 + bt], cc = CM[o2 + bt + 1], den = a - 2 * b + cc; if (den > 1e-9) pq = bt + 0.5 * (a - cc) / den; }
        raw[h] = fs / pq;
      }
      f = g;
    }
    var win = [];
    for (f = 0; f < nF; f++) {
      if (!voiced[f]) continue;
      win.length = 0;
      for (var q = f - 2; q <= f + 2; q++) if (q >= 0 && q < nF && voiced[q]) win.push(raw[q]);
      f0[f] = median(win);
    }
    var vals = [];
    for (f = 0; f < nF; f++) if (voiced[f]) vals.push(f0[f]);
    return { sr: sr, hop: hop * k, start: Math.round(W / 2) * k, f0: f0, voiced: voiced, median: median(vals) };
  };
  function frameAt(tr, i) { var f = Math.round((i - tr.start) / tr.hop); return f < 0 ? 0 : f >= tr.f0.length ? tr.f0.length - 1 : f; }
  // Within-utterance F0 spread (semitones SD around the median) of a track, without the two frames at each end of a
  // voiced run (pitch at voicing onsets and offsets is unreliable); R13 §7.6-4 reports it per voice.
  D.f0SdSt = function (tr) {
    var v = [], s = 0, s2 = 0, n = tr.f0.length, f = 0;
    while (f < n) {
      if (!tr.voiced[f]) { f++; continue; }
      var g = f; while (g < n && tr.voiced[g]) g++;
      for (var h = f + 2; h < g - 2; h++) if (tr.f0[h] > 0) v.push(12 * Math.log(tr.f0[h] / tr.median) / Math.LN2);
      f = g;
    }
    v.forEach(function (u) { s += u; s2 += u * u; });
    return v.length > 1 ? Math.sqrt(Math.max(0, s2 / v.length - (s / v.length) * (s / v.length))) : 0;
  };

  // Pitch marks: in each voiced run, peaks (of the run's dominant polarity) of a copy low-passed at 1.5 x the voice's
  // median F0 (a near-sinusoid at F0: one peak per period, so marks keep their phase; a 1 kHz low-pass, as in the
  // prototype, leaves the first formant's ringing and lets marks hop between its peaks), one per local period
  // (searched within 0.75-1.25 periods of the last mark).
  D.pitchMarks = function (x, sr, tr) {
    var lp = lp2(x, sr, D.clamp(1.5 * (tr.median || 150), 90, 600)), out = [], nF = tr.f0.length, f = 0, i;
    while (f < nF) {
      if (!tr.voiced[f]) { f++; continue; }
      var g = f; while (g < nF && tr.voiced[g]) g++;
      var sa = Math.max(0, tr.start + f * tr.hop - (tr.hop >> 1)), sb = Math.min(x.length - 1, tr.start + (g - 1) * tr.hop + (tr.hop >> 1));
      var mx = 0, mn = 0;
      for (i = sa; i <= sb; i++) { if (lp[i] > mx) mx = lp[i]; if (lp[i] < mn) mn = lp[i]; }
      var sg = mx >= -mn ? 1 : -1, T = sr / (tr.f0[frameAt(tr, sa)] || 150), cur = -1, bv = -Infinity;
      for (i = sa; i < Math.min(sb, sa + Math.round(T)); i++) if (sg * lp[i] > bv) { bv = sg * lp[i]; cur = i; }
      while (cur >= 0 && cur <= sb) {
        out.push(cur);
        T = sr / (tr.f0[frameAt(tr, cur)] || 150);
        var lo = cur + Math.round(0.75 * T), hi = Math.min(sb, cur + Math.round(1.25 * T)), nb = -1; bv = -Infinity;
        for (i = lo; i <= hi; i++) if (sg * lp[i] > bv) { bv = sg * lp[i]; nb = i; }
        cur = nb > cur ? nb : -1;
      }
      f = g;
    }
    return out;
  };

  /* TD-PSOLA, duration kept: synthesis marks advance by the local period / ratio; each takes the grain of the
     nearest analysis mark (left half over the previous interval, right half over the next, both Hann halves, so
     neighbouring grains sum to one and ratio 1 rebuilds x). Unvoiced stretches get filler marks every 4 ms at
     ratio 1. Where grains overlap more than one, the sum is normalised by the window sum. */
  D.psola = function (x, sr, tr, mk, ratioAt) {
    var n = x.length, U = Math.round(0.004 * sr), maxP = Math.round(sr / 55), vm = mk.slice().sort(function (a, b) { return a - b; });
    var pts = [], vs = [], j, p;
    function fill(a, b) { for (p = a + U; p < b - U / 2; p += U) { pts.push(p); vs.push(0); } }
    pts.push(0); vs.push(0);
    var last = 0;
    for (j = 0; j < vm.length; j++) {
      if (vm[j] <= last) continue;
      if (vm[j] - last > maxP || j === 0) fill(last, vm[j]);
      pts.push(vm[j]); vs.push(1); last = vm[j];
    }
    fill(last, n);
    if (pts[pts.length - 1] < n - 1) { pts.push(n - 1); vs.push(0); }
    var K = pts.length, AP = Int32Array.from(pts), AV = Uint8Array.from(vs), AL = new Int32Array(K), AR = new Int32Array(K);
    for (j = 0; j < K; j++) { AL[j] = j > 0 ? Math.min(AP[j] - AP[j - 1], maxP) : 0; AR[j] = j + 1 < K ? Math.min(AP[j + 1] - AP[j], maxP) : 0; }
    var y = new Float32Array(n), ws = new Float32Array(n), ts = 0, k = 0, i, w, yi, xi;
    while (ts < n) {
      while (k + 1 < K && Math.abs(AP[k + 1] - ts) <= Math.abs(AP[k] - ts)) k++;
      var beta = AV[k] ? D.clamp(ratioAt(ts / sr), 0.5, 2) : 1, L = AL[k], R = AR[k], c = AP[k];
      for (i = -L; i < 0; i++) { yi = ts + i; xi = c + i; if (yi >= 0 && xi >= 0) { w = 0.5 - 0.5 * Math.cos(Math.PI * (i + L) / L); y[yi] += w * x[xi]; ws[yi] += w; } }
      for (i = 0; i < R; i++) { yi = ts + i; xi = c + i; if (yi < n && xi < n) { w = 0.5 + 0.5 * Math.cos(Math.PI * i / R); y[yi] += w * x[xi]; ws[yi] += w; } }
      ts += Math.max(1, Math.round((R || U) / beta));
    }
    for (i = 0; i < n; i++) if (ws[i] > 1) y[i] /= ws[i];
    return y;
  };

  /* Contour scale (R13 §7.3 lilt kinds: lively k = 1.5, flat k = 0.25, natural k = 1): F0' = med (F0 / med)^k,
     shift limited to +-maxSt semitones (default 5). o = {k, maxSt}. Returns {y, k, median, sdIn (st), marks}. */
  D.lilt = function (x, sr, o) {
    o = o || {};
    var k = o.k == null ? 1 : +o.k, maxSt = o.maxSt == null ? 5 : o.maxSt, tr = D.pitchTrack(x, sr), med = tr.median;
    if (!(med > 0) || k === 1) return { y: D.copy(x), k: k, median: med, sdIn: med > 0 ? D.f0SdSt(tr) : 0, marks: 0 };
    var mk = D.pitchMarks(x, sr, tr), lo = Math.pow(2, -maxSt / 12), hi = Math.pow(2, maxSt / 12);
    var y = D.psola(x, sr, tr, mk, function (t) {
      var f0 = tr.f0[frameAt(tr, Math.round(t * sr))];
      return f0 > 0 ? D.clamp(Math.pow(f0 / med, k - 1), lo, hi) : 1;
    });
    return { y: y, k: k, median: med, sdIn: D.f0SdSt(tr), marks: mk.length };
  };
})(typeof window !== 'undefined' ? window : globalThis);
