/* Earshot audio DSP: sources that move (plan 1.2 B1, passing sirens; A2, someone walks past: research
   docs/research/v1.2/R18-sudden-events.md §4.1, R20-variation.md V4). Pure functions; MIT licence.
   - D.passPath: a source on a straight road at a control rate: emission time (the Doppler shift comes from the
     travel delay), distance, azimuth, distance gain and the Doppler rate
   - D.spatialTrack: a mono signal placed along an azimuth track (HRIR kernels or the head model per segment of
     constant azimuth with crossfades, or constant-power panning on speakers) */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp = A.dsp || {};

  D.SOUND_SPEED = 343; // m/s, as in R18 §4.1's Doppler arithmetic
  /* Distance law along a street (our choice from R18 §4.1): free field (-6 dB per doubling) plus a floor
     STREET_FLOOR_DB under the level at the closest approach, because street reflections kept a measured siren louder
     along a street than free field predicts (12 dB less from 1.5 to 20 m, not 22). */
  D.STREET_FLOOR_DB = -20;
  function wrap(a) { return ((a % 360) + 540) % 360 - 180; }
  D.wrapAz = wrap;
  function adiff(a, b) { return wrap(a - b); }

  /* passPath(n, sr, o) -> {step, K, te (s, emission time on the source's own clock), r (m), az (deg), g (distance
     gain, 1 at the closest approach), rate (dte/dt: the Doppler factor on frequency)}, one value per control point
     every `step` samples (K points, past the end). o = {d0 (m, closest distance), v (m/s; 0 = standing still), tc (s
     from the source's start: time of the closest approach as heard), az (deg at the closest approach), dir (+1:
     the azimuth grows as it passes; -1: falls)}. te solves t = te + (r(te) - d0) / c, so the sound heard at t left
     the source where it was at te: approaching, dte/dt = 1 / (1 + v x / (r c)) > 1 (higher pitch), receding < 1. */
  D.passPath = function (n, sr, o) {
    o = o || {};
    var step = o.step || 32, K = Math.ceil(n / step) + 2, d0 = Math.max(1, +o.d0 || 15), v = Math.max(0, +o.v || 0), C = D.SOUND_SPEED;
    var tc = +o.tc || 0, az0 = +o.az || 0, dir = o.dir < 0 ? -1 : 1, fl = D.db2g(D.STREET_FLOOR_DB), norm = Math.sqrt(1 + fl * fl);
    var te = new Float64Array(K), r = new Float32Array(K), az = new Float32Array(K), g = new Float32Array(K), rate = new Float32Array(K);
    for (var k = 0; k < K; k++) {
      var t = k * step / sr, e = t, x, it;
      for (it = 0; it < 4; it++) { x = v * (e - tc); e = t - (Math.sqrt(x * x + d0 * d0) - d0) / C; }
      x = v * (e - tc);
      var re = Math.sqrt(x * x + d0 * d0);
      te[k] = e; r[k] = re;
      az[k] = wrap(az0 + dir * Math.atan2(x, d0) * 180 / Math.PI);
      g[k] = Math.sqrt((d0 / re) * (d0 / re) + fl * fl) / norm;
      rate[k] = 1 / (1 + v * x / (re * C));
    }
    return { step: step, K: K, te: te, r: r, az: az, g: g, rate: rate };
  };
  // Linear interpolation of a control-rate track at sample i.
  D.trackAt = function (arr, step, i) {
    var k = i / step, k0 = Math.floor(k), K = arr.length;
    if (k0 >= K - 1) return arr[K - 1];
    if (k0 < 0) return arr[0];
    return arr[k0] + (k - k0) * (arr[k0 + 1] - arr[k0]);
  };

  /* Speakers (plan 1.2 B1: panning on speakers): constant-power panning by PAN_WIDTH x the sine of the azimuth, so a
     sound at the side leans to one speaker without leaving the other (laptop speakers sit close; ours). */
  D.PAN_WIDTH = 0.7;
  function panGains(az) { var th = (D.PAN_WIDTH * Math.sin(az * Math.PI / 180) + 1) * Math.PI / 4; return [Math.cos(th), Math.sin(th)]; }
  /* spatialTrack(x, sr, track, mode, hrir) -> [L, R]: track = {az: Float32Array (deg per control point), step}.
     mode 'pan' (speakers): constant-power panning by the sine of the azimuth, interpolated per sample; 'ild': the
     ITD/ILD head model (D.hrtfLite) per segment of constant azimuth on a TRACK_STEP_DEG grid; 'hrtf': the HRIR
     table's kernel (hrir.get(az)) per segment, output x.length + kernel length - 1 long and starting hrir.pre samples
     early, as render.js's static path. Segments meet in complementary raised-cosine crossfades (XF_MS, shorter when
     a segment is shorter), applied to the input, so the filters change smoothly. One segment = the static result. */
  D.TRACK_STEP_DEG = 5;
  var XF_MS = 12;
  D.spatialTrack = function (x, sr, track, mode, hrir) {
    var n = x.length, step = track.step, azs = track.az, K = azs.length, i, k;
    if (mode === 'pan') {
      var PL = new Float32Array(n), PR = new Float32Array(n);
      for (k = 0; k * step < n; k++) {
        var a = k * step, b = Math.min(n, a + step), p0 = panGains(azs[Math.min(K - 1, k)]), p1 = panGains(azs[Math.min(K - 1, k + 1)]);
        for (i = a; i < b; i++) { var u = (i - a) / step; PL[i] = x[i] * (p0[0] + u * (p1[0] - p0[0])); PR[i] = x[i] * (p0[1] + u * (p1[1] - p0[1])); }
      }
      return [PL, PR];
    }
    // segments of constant quantised azimuth: [start sample, quantised az]
    var Q = D.TRACK_STEP_DEG, segs = [], last = null;
    for (k = 0; k < K && (k === 0 || (k - 0.5) * step < n); k++) {
      var q = wrap(Math.round(azs[k] / Q) * Q);
      if (q === 180) q = -180;
      if (q !== last) { segs.push({ s: k === 0 ? 0 : Math.min(n, Math.round((k - 0.5) * step)), q: q }); last = q; }
    }
    segs.forEach(function (sg, j) { sg.e = j + 1 < segs.length ? segs[j + 1].s : n; });
    segs = segs.filter(function (sg) { return sg.e > sg.s; });
    var XF = Math.max(2, Math.round(XF_MS * sr / 1000)), outLen = n + (mode === 'hrtf' ? hrir.get(0).L.length - 1 : 0);
    var L = new Float32Array(outLen), R = new Float32Array(outLen);
    // crossfade length at each boundary j (between segs[j-1] and segs[j])
    var xf = segs.map(function (sg, j) { return j === 0 ? 0 : 2 * Math.max(1, Math.floor(Math.min(XF, sg.e - sg.s, segs[j - 1].e - segs[j - 1].s) / 2)); });
    for (var j = 0; j < segs.length; j++) {
      var sg = segs[j], hl = xf[j] >> 1, hr = j + 1 < segs.length ? xf[j + 1] >> 1 : 0;
      var ca = Math.max(0, sg.s - hl), cb = Math.min(n, sg.e + hr), chunk = new Float32Array(cb - ca);
      for (i = ca; i < cb; i++) {
        var w = 1;
        if (j > 0 && i < sg.s + (xf[j] - hl)) w = 0.5 - 0.5 * Math.cos(Math.PI * (i - (sg.s - hl) + 0.5) / xf[j]);
        if (j + 1 < segs.length && i >= sg.e - hr) w *= 0.5 + 0.5 * Math.cos(Math.PI * (i - (sg.e - hr) + 0.5) / xf[j + 1]);
        chunk[i - ca] = x[i] * w;
      }
      var lr = mode === 'hrtf' ? D.convStereo(chunk, hrir.get(sg.q)) : D.hrtfLite(chunk, sr, sg.q);
      D.addInto(L, lr[0], ca); D.addInto(R, lr[1], ca);
    }
    return [L, R];
  };
  // The azimuth track of a walk (contract §2.1: {from, to} deg over [at, at + dur] s, held before and after), on the
  // control grid of a part whose first sample plays at trial time t0 (s).
  D.walkTrack = function (n, sr, t0, w, step) {
    step = step || 64;
    var K = Math.ceil(n / step) + 2, az = new Float32Array(K), span = adiff(+w.to || 0, +w.from || 0), dur = Math.max(1e-3, +w.dur || 0);
    for (var k = 0; k < K; k++) {
      var t = t0 + k * step / sr, u = (t - w.at) / dur;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      az[k] = wrap((+w.from || 0) + span * u);
    }
    return { az: az, step: step };
  };
})(typeof window !== 'undefined' ? window : globalThis);
