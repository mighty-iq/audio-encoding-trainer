/* Earshot audio DSP: voices that move while they talk (plan 1.1 D9 "live voices", A1's always-on floor; research
   docs/research/v1.1/R13-changing-voices.md §5, §7). Pure functions on Float32Array at sample rate sr; MIT licence.
   - D.paceMap: the nominal time map of an uneven pace (local duration 1 + m sin(2 pi hz t + phase), total kept)
   - D.realMap / D.identityMap: realised time maps (input -> output samples) for word times
   - D.swellCurve / D.floorCurve: slow loudness curves in dB on a 2 ms grid; D.curveSlope150 and the guard D.limitCurve
   - D.applyDbCurve: the curve as a gain (linear interpolation of the linear gain between grid points)
   - D.wordOffsets: each word's level change re the same word in the unmoved clip, both at the same active level */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp = A.dsp || {};

  D.CURVE_DT = 0.002;       // s between grid points of a loudness curve
  D.SLOPE_DB_150 = 6;       // contract: a loudness curve changes by at most 6 dB in any 150 ms
  var SWELL_BUDGET = 5.2;   // dB per 150 ms for the swell shape; the floor's drift uses <= 0.8 dB of the 6
  var D_MIN = 0.25, D_MAX = 1.75; // local duration factor limits = local speed 0.57-4 (R13 §5)

  function rc(u) { return u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u); }
  // Shortest raised-cosine ramp (s) for a change of h dB that changes by at most SWELL_BUDGET dB in any 150 ms
  // (a raised cosine over T changes by h sin(pi w / 2T) at most in a window w).
  D.rampFor = function (h, budget) {
    h = Math.abs(h); budget = budget || SWELL_BUDGET;
    return h <= budget ? 0.15 : 0.15 * (Math.PI / 2) / Math.asin(budget / h);
  };

  /* ---- pace: nominal time map ----
     o = {m, hz, phase (rad)}. Local duration factor over the clip's own time t (s):
     d(t) = (1 + m sin(2 pi hz t + phase)) / norm, norm = the mean of the numerator over the clip, so the output is as
     long as the input (to the sample). m is lowered when needed to keep d within 0.25-1.75 (mEff). Grid of `step`
     samples: tau[j] = output position (samples, float) of the input position j * step. */
  D.paceMap = function (n, sr, o) {
    o = o || {};
    var m = Math.max(0, +o.m || 0), hz = +o.hz || 1, ph = +o.phase || 0, step = o.step || 32;
    var J = Math.ceil(n / step), w = 2 * Math.PI * hz / sr, sb = 0, j, len, mid;
    for (j = 0; j < J; j++) { len = Math.min(step, n - j * step); mid = j * step + len / 2; sb += len * Math.sin(w * mid + ph); }
    sb /= Math.max(1, n); // mean of sin over the clip
    var mEff = Math.min(m, (1 - D_MIN) / (1 + D_MIN * sb));
    if (1 - D_MAX * sb > 0) mEff = Math.min(mEff, (D_MAX - 1) / (1 - D_MAX * sb));
    mEff = Math.max(0, mEff);
    var norm = 1 + mEff * sb, tau = new Float64Array(J + 1);
    for (j = 0; j < J; j++) { len = Math.min(step, n - j * step); mid = j * step + len / 2; tau[j + 1] = tau[j] + len * (1 + mEff * Math.sin(w * mid + ph)) / norm; }
    var sc = n / (tau[J] || 1);
    for (j = 1; j <= J; j++) tau[j] *= sc; // exact total (removes rounding drift)
    var map = { n: n, outLen: n, m: m, mEff: mEff, hz: hz, phase: ph, norm: norm, step: step, tau: tau, J: J, ptr: 0 };
    map.dAt = function (i) { var u = Math.min(J - 1, Math.max(0, Math.floor(i / step))); return (tau[u + 1] - tau[u]) / Math.min(step, n - u * step); };
    map.fwd = function (i) { // input sample -> output position
      if (i <= 0) return 0; if (i >= n) return tau[J] + (i - n);
      var u = Math.floor(i / step), f = (i - u * step) / Math.min(step, n - u * step);
      return tau[u] + f * (tau[u + 1] - tau[u]);
    };
    map.inv = function (q) { // output position -> input position (walks forward for increasing q)
      if (q <= 0) return q; if (q >= tau[J]) return n + (q - tau[J]);
      var u = map.ptr;
      if (tau[u] > q) u = 0;
      while (u < J - 1 && tau[u + 1] <= q) u++;
      map.ptr = u;
      var seg = tau[u + 1] - tau[u];
      return u * step + (seg > 0 ? (q - tau[u]) / seg : 0) * Math.min(step, n - u * step);
    };
    return map;
  };

  /* ---- realised time maps (input sample -> output sample) ----
     From WSOLA's frame starts: output frame k (start k hop) takes input from starts[k]; at the frame centre only that
     frame sounds, so (starts[k] + hop, k hop + hop) is an exact correspondence. Pairs are made non-decreasing and
     framed by (0, 0) and (n, outLen); between pairs the map is linear. */
  function pairMap(inP, outP, n, outLen) {
    var K = inP.length, ptr = 0;
    function look(a, b, v) { // piecewise-linear lookup of v on the a axis
      if (v <= a[0]) return b[0] + (v - a[0]);
      if (v >= a[K - 1]) return b[K - 1] + (v - a[K - 1]);
      var u = ptr < K - 1 && a[ptr] <= v ? ptr : 0;
      while (u < K - 2 && a[u + 1] <= v) u++;
      ptr = u;
      var s = a[u + 1] - a[u];
      return s > 0 ? b[u] + (v - a[u]) * (b[u + 1] - b[u]) / s : b[u + 1];
    }
    return { n: n, outLen: outLen, inP: inP, outP: outP,
      fwd: function (i) { return look(inP, outP, i); }, inv: function (q) { return look(outP, inP, q); } };
  }
  D.realMap = function (starts, hop, n, outLen) {
    var inP = [0], outP = [0], hi = 0;
    for (var k = 0; k < starts.length; k++) {
      var a = starts[k] + hop, b = k * hop + hop;
      if (b >= outLen || a >= n) break;
      if (a < hi) a = hi; // keep the map monotonic (a frame may start a little before the last one when slowed)
      inP.push(a); outP.push(b); hi = a;
    }
    inP.push(Math.max(n, hi)); outP.push(outLen);
    return pairMap(Float64Array.from(inP), Float64Array.from(outP), n, outLen);
  };
  D.identityMap = function (n) { return pairMap(Float64Array.from([0, n]), Float64Array.from([0, n]), n, n); };

  /* ---- loudness curves (dB on a grid of D.CURVE_DT s) ----
     knotCurve: knots every `spacing` s from a random phase, values uniform in [lo, hi], joined by raised cosines. */
  function knotCurve(K, dt, spacing, rng, lo, hi) {
    var v = new Float32Array(K), t0 = -rng.next() * spacing, nk = Math.ceil((K * dt - t0) / spacing) + 2, kv = [], i;
    for (i = 0; i < nk; i++) kv.push(lo + (hi - lo) * rng.next());
    for (i = 0; i < K; i++) {
      var u = (i * dt - t0) / spacing, k = Math.floor(u), f = rc(u - k);
      v[i] = kv[k] + f * (kv[k + 1] - kv[k]);
    }
    return v;
  }
  /* Swell (plan D9 "Loudness moves"; R13 §7.3): o = {range (dB peak-to-trough over the speech span), shape:
     'drift' | 'trail' (falls over the last third) | 'dip' (the word at `at` sits in the trough) | 'lean' (rises on the
     word at `at`), at (s, output time), span [s0, s1] (s), words [[t0, t1] ...] (s), dur (s), budget (dB per 150 ms,
     default 5.2)}, rng. Ramps are raised cosines within the budget, so on a short phrase a deep dip or a long trail
     may not reach the whole range inside the span: `realised` is the curve's peak-to-trough there.
     Returns {v, dt, shape, range (asked), realised, at, word}. */
  D.swellCurve = function (o, rng) {
    var dt = D.CURVE_DT, K = Math.ceil(o.dur / dt) + 2, v = new Float32Array(K), R = Math.max(0, +o.range || 0);
    var shape = o.shape || 'drift', s0 = o.span[0], s1 = o.span[1], bu = o.budget || SWELL_BUDGET, i, t, info = { v: v, dt: dt, shape: shape, range: R, realised: 0, at: null, word: null };
    if (!(R > 0)) return info;
    if (shape === 'trail') {
      var Tf = Math.max(D.rampFor(R, bu), (s1 - s0) / 3), tA = s1 - Tf;
      for (i = 0; i < K; i++) v[i] = -R * rc((i * dt - tA) / Tf);
    } else if (shape === 'dip' || shape === 'lean') {
      var ws = o.words || [], at = o.at, w = null;
      if (at == null && ws.length) { w = ws[Math.floor(rng.next() * ws.length)]; at = (w[0] + w[1]) / 2; }
      if (at == null) at = (s0 + s1) / 2;
      for (i = 0; i < ws.length && !w; i++) if (at >= ws[i][0] - 1e-6 && at <= ws[i][1] + 1e-6) w = ws[i];
      if (!w) w = [at - 0.15, at + 0.15];
      var h0 = w[0] - 0.02, h1 = w[1] + 0.02, Tr = D.rampFor(R, bu), sg = shape === 'dip' ? -R : R;
      for (i = 0; i < K; i++) { t = i * dt; v[i] = sg * (t < h0 ? rc((t - (h0 - Tr)) / Tr) : t > h1 ? 1 - rc((t - h1) / Tr) : 1); }
      info.at = at; info.word = [w[0], w[1]];
    } else { // drift: random knots spread over the speech span in equal segments no shorter than the ramp, so the
      // extremes sit on knots: the peak-to-trough over the span is exactly the range (lower only when the span is
      // too short to reach it within the slope budget), centred on 0 dB, held flat outside the span
      var sp = Math.max(dt, s1 - s0), ns = Math.max(1, Math.floor(sp / Math.max(0.45, D.rampFor(R, bu)))), seg = sp / ns, kv = [], mn = Infinity, mx = -Infinity, k;
      for (k = 0; k <= ns; k++) { var u = rng.next(); kv.push(u); if (u < mn) mn = u; if (u > mx) mx = u; }
      var Rr = Math.min(R, seg > 0.15 ? bu / Math.sin(Math.PI * 0.15 / (2 * seg)) : bu);
      if (mx - mn > 1e-9) for (i = 0; i < K; i++) {
        var q = D.clamp((i * dt - s0) / seg, 0, ns), kk = Math.min(ns - 1, Math.floor(q)), c = kv[kk] + rc(q - kk) * (kv[kk + 1] - kv[kk]);
        v[i] = Rr * (c - mn) / (mx - mn) - Rr / 2;
      }
      info.shape = 'drift';
    }
    var lo = Infinity, hi = -Infinity;
    for (i = Math.max(0, Math.floor(s0 / dt)); i <= Math.min(K - 1, Math.ceil(s1 / dt)); i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
    info.realised = hi > lo ? hi - lo : 0;
    return info;
  };
  // Always-on floor drift (A1, R13 §7.2): knots every 0.9 s, uniform within +-db, so it changes by at most
  // D.floorShare(db) = 2 db sin(pi 0.15 / 1.8) = 0.52 db per 150 ms (0.78 dB at 1.5 dB).
  D.floorShare = function (db) { return db > 0 ? 2 * db * Math.sin(Math.PI * 0.15 / 1.8) : 0; };
  D.floorCurve = function (dur, db, rng) {
    var dt = D.CURVE_DT, K = Math.ceil(dur / dt) + 2;
    return { v: db > 0 ? knotCurve(K, dt, 0.9, rng, -db, db) : new Float32Array(K), dt: dt };
  };
  // Largest change (dB) of a curve within any 150 ms window (sliding minimum and maximum, O(n)).
  D.curveSlope150 = function (v, dt) {
    var w = Math.max(1, Math.round(0.15 / dt)), n = v.length, qa = new Int32Array(n), qb = new Int32Array(n);
    var ha = 0, ta = 0, hb = 0, tb = 0, mx = 0;
    for (var i = 0; i < n; i++) {
      while (ta > ha && v[qa[ta - 1]] >= v[i]) ta--; qa[ta++] = i; // window minimum
      while (tb > hb && v[qb[tb - 1]] <= v[i]) tb--; qb[tb++] = i; // window maximum
      if (qa[ha] < i - w) ha++;
      if (qb[hb] < i - w) hb++;
      var d = v[qb[hb]] - v[qa[ha]];
      if (d > mx) mx = d;
    }
    return mx;
  };
  // Guard: when a curve changes by more than maxDb in some 150 ms (the shapes are designed not to), scale it down
  // around its mean until it holds. Returns the factor used (1 = untouched).
  D.limitCurve = function (v, dt, maxDb) {
    var sl = D.curveSlope150(v, dt);
    if (!(sl > maxDb)) return 1;
    var f = maxDb / sl, m = 0, i;
    for (i = 0; i < v.length; i++) m += v[i];
    m /= v.length || 1;
    for (i = 0; i < v.length; i++) v[i] = m + (v[i] - m) * f;
    return f;
  };
  // Apply a dB curve as a gain: linear gain at the grid points, interpolated per sample. Returns a new array.
  D.applyDbCurve = function (x, sr, v, dt) {
    var n = x.length, y = new Float32Array(n), step = dt * sr, K = v.length, g0 = D.db2g(v[0]), k = 0;
    for (k = 0; k < K - 1; k++) {
      var a = Math.round(k * step), b = Math.min(n, Math.round((k + 1) * step));
      if (a >= n) break;
      var g1 = D.db2g(v[k + 1]), dg = (g1 - g0) / Math.max(1, b - a), g = g0;
      for (var i = a; i < b; i++) { y[i] = x[i] * g; g += dg; }
      g0 = g1;
    }
    for (var r = Math.round(k * step); r < n; r++) y[r] = x[r] * g0;
    return y;
  };

  /* ---- words ----
     Speech span from an envelope when no word times are known: first and last 10 ms frame within 35 dB of the
     loudest frame. Returns [t0, t1] in s. */
  D.speechSpan = function (x, sr) {
    var F = Math.max(1, Math.round(0.01 * sr)), nf = Math.floor(x.length / F), e = new Float64Array(nf), mx = 0, f, i;
    for (f = 0; f < nf; f++) { var s = 0; for (i = f * F; i < (f + 1) * F; i++) s += x[i] * x[i]; e[f] = s; if (s > mx) mx = s; }
    if (!(mx > 0)) return [0, x.length / sr];
    var th = mx * Math.pow(10, -3.5), a = 0, b = nf - 1;
    while (a < nf && e[a] < th) a++;
    while (b > a && e[b] < th) b--;
    return [a * F / sr, (b + 1) * F / sr];
  };
  /* Level change of each word caused by the movement: x = the unmoved clip with active level lev0 (dB), y = the moved
     clip with active level levY; spans in samples ([a, b) in x, [a2, b2) in y). Both clips are calibrated to the same
     planned level downstream, so offset = (word level in y - levY) - (word level in x - lev0). */
  D.wordOffsets = function (x, lev0, y, levY, spansIn, spansOut) {
    return spansIn.map(function (s, k) {
      var o = spansOut[k], e0 = D.meanSquare(x, s[0], s[1]), e1 = D.meanSquare(y, o[0], o[1]);
      return e0 > 0 && e1 > 0 ? (10 * Math.log10(e1) - levY) - (10 * Math.log10(e0) - lev0) : null;
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
