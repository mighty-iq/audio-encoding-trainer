/* Earshot audio DSP: synthesis and level tools for sudden events (plan 1.2 B1, B2; contract
   docs/dev/CONTRACTS-v1.2.md §2.2; research docs/research/v1.2/R18-sudden-events.md §4, §8.2, §8.3). Pure functions on
   Float32Array at sample rate sr; no allocation per sample in the inner loops. MIT licence.
   - D.tone: a band-limited periodic tone from a frequency track (one wavetable per harmonic count, so no harmonic
     ever reaches D.SYNTH_FMAX and nothing aliases)
   - D.modes: damped sinusoids (two-pole resonators) added into a buffer (struck dishes, bells, door panels)
   - D.noiseBurst: band-limited noise with an attack and an exponential decay, added into a buffer
   - D.loudest: the loudest window (default 0.4 s) of a stem, as mean power over the ears; D.levelTrack: short-term
     level on a grid; D.centroid: spectral centroid (Hz)
   - D.duckGain: a look-ahead gain that keeps every sample at or under a per-sample requirement (the event layer's
     guard: the layer is lowered where the output would pass the ceiling; speech is never touched) */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp = A.dsp || {};

  /* Event energy stays below 8 kHz (R18 §8.3); at the app's 16 kHz this is also the Nyquist limit, so synthesis keeps
     every partial under 7 kHz (and under 0.45 sr at any other rate). */
  D.SYNTH_FMAX = 7000;
  D.synthMax = function (sr) { return Math.min(D.SYNTH_FMAX, 0.45 * sr); };

  // ---- band-limited wavetables ----
  // 'odd': sum over odd h of sin(h p) / h (a square wave, as an electronic siren driver makes; R18 §4.1);
  // 'saw': sum over all h of sin(h p) / h (a buzz rich in every harmonic, as a disc horn).
  var TN = 2048, tables = { odd: [], saw: [] }, HMAX = 63;
  function table(kind, H) {
    var t = tables[kind][H];
    if (t) return t;
    t = new Float32Array(TN + 1);
    var step = kind === 'odd' ? 2 : 1, h0 = 1, below = H - step;
    while (below >= 1 && !tables[kind][below]) below -= step;
    if (below >= 1) { t.set(tables[kind][below]); h0 = below + step; } // build on the largest table made so far
    for (var h = h0; h <= H; h += step) {
      var w = 2 * Math.PI * h / TN, a = 1 / h;
      for (var i = 0; i < TN; i++) t[i] += a * Math.sin(w * i);
    }
    t[TN] = t[0];
    tables[kind][H] = t;
    return t;
  }
  /* tone(freq, n, sr, kind, o) -> Float32Array(n): freq = a number (Hz) or a Float32Array of the instantaneous
     frequency per sample; kind 'odd' | 'saw' | 'sine'; o.phase (cycles, start), o.fmax (Hz). The harmonic count
     follows the frequency, so a sweep stays band-limited. o.out: add into this array (from o.at) instead. */
  D.tone = function (freq, n, sr, kind, o) {
    o = o || {};
    var fmax = o.fmax || D.synthMax(sr), out = o.out || new Float32Array(n), at = o.at | 0, g = o.gain == null ? 1 : +o.gain;
    var ph = o.phase ? o.phase - Math.floor(o.phase) : 0, isArr = typeof freq !== 'number', f = isArr ? 0 : +freq;
    var odd = kind === 'odd', curH = -1, t = null, i;
    if (kind === 'sine') t = table('saw', 1);
    var lim = Math.min(n, out.length - at);
    for (i = 0; i < lim; i++) {
      if (isArr) f = freq[i];
      if (!(f > 0) || f >= fmax) continue;
      if (kind !== 'sine') {
        var H = Math.floor(fmax / f);
        if (odd && !(H & 1)) H--;
        if (H < 1) continue; // the fundamental itself is above the limit: silent
        if (H > HMAX) H = odd ? HMAX : HMAX - 1;
        if (H !== curH) { curH = H; t = table(odd ? 'odd' : 'saw', H); }
      }
      var x = ph * TN, k = x | 0, fr = x - k;
      out[at + i] += g * (t[k] + fr * (t[k + 1] - t[k]));
      ph += f / sr;
      if (ph >= 1) ph -= Math.floor(ph);
    }
    return out;
  };

  /* modes(out, at, list, sr): adds sum of a e^(-t/tau) sin(2 pi f t + ph) from sample `at`, each mode until it has
     decayed by 80 dB or the buffer ends; modes at or above the synthesis limit are skipped. list: [{f, a, tau, ph}]. */
  D.modes = function (out, at, list, sr) {
    var fmax = D.synthMax(sr), n = out.length;
    for (var m = 0; m < list.length; m++) {
      var md = list[m], f = +md.f, tau = +md.tau;
      if (!(f > 0 && f < fmax && tau > 0 && md.a)) continue;
      var w = 2 * Math.PI * f / sr, r = Math.exp(-1 / (tau * sr)), c2 = 2 * r * Math.cos(w), rr = r * r;
      var ph = md.ph || 0, s1 = md.a * Math.sin(ph), s0 = md.a * r * Math.sin(w + ph);
      var len = Math.min(n - at, Math.ceil(tau * sr * 9.21)); // e^-9.21 = -80 dB
      if (len > 0) out[at] += s1;
      for (var i = 1; i < len; i++) { out[at + i] += s0; var s = c2 * s0 - rr * s1; s1 = s0; s0 = s; }
    }
    return out;
  };

  /* noiseBurst(out, at, sr, rng, o): adds o.a x band-limited noise (o.lo-o.hi Hz, Butterworth order 2 each side, or o.cs)
     with a raised-cosine attack o.attack (s) and an exponential decay o.tau (s), o.dur (s) long at most. */
  D.noiseBurst = function (out, at, sr, rng, o) {
    var tau = Math.max(0.0005, +o.tau || 0.01), dur = o.dur || tau * 7, n = Math.max(1, Math.min(out.length - at, Math.round(dur * sr)));
    if (n <= 0 || at >= out.length) return out;
    var x = D.fastUniform(rng)(new Float32Array(n), 1), att = Math.max(1, Math.round((o.attack || 0.0005) * sr)), k = Math.exp(-1 / (tau * sr)), e = 1, i;
    for (i = 0; i < n; i++) { x[i] *= e * (i < att ? 0.5 - 0.5 * Math.cos(Math.PI * (i + 0.5) / att) : 1); e *= k; }
    var cs = o.cs || D.bandCoefs(sr, o.lo || 0, Math.min(o.hi || D.synthMax(sr), D.synthMax(sr)), 2); // o.cs: coefficients made once
    if (sr > 16800) cs = cs.concat(D.butter('lowpass', D.SYNTH_FMAX, 8, sr)); // white noise: a steep edge under 8 kHz
    if (cs.length) D.filterInPlace(x, cs);
    D.addInto(out, x, at, o.a == null ? 1 : +o.a);
    return out;
  };

  // ---- levels of event stems ----
  // Mean power over the ears, per sample (chs: [x] or [L, R]), into a prefix sum (Float64Array n + 1).
  function prefix(chs) {
    chs = D.chans(chs);
    var n = chs[0].length, S = new Float64Array(n + 1), nc = chs.length, i, acc = 0;
    if (nc === 2) { var a = chs[0], b = chs[1]; for (i = 0; i < n; i++) { acc += 0.5 * (a[i] * a[i] + b[i] * b[i]); S[i + 1] = acc; } }
    else { var x = chs[0]; for (i = 0; i < n; i++) { acc += x[i] * x[i]; S[i + 1] = acc; } }
    return S;
  }
  D.powerPrefix = prefix;
  /* Loudest window: {db (10 log10 of the largest mean power over `win` s; a sound shorter than the window counts
     with silence around it), at (first sample of that window), ms (that mean power)}. Contract §2.2: an event's db is
     the level of its loudest 0.4 s. */
  D.loudest = function (chs, sr, win, S) {
    S = S || prefix(chs);
    var n = S.length - 1, W = Math.max(1, Math.round((win || 0.4) * sr)), best = 0, at = 0;
    if (n <= W) return { db: D.p2db(S[n] / W), at: 0, ms: S[n] / W };
    for (var i = 0; i + W <= n; i++) { var e = S[i + W] - S[i]; if (e > best) { best = e; at = i; } }
    return { db: D.p2db(best / W), at: at, ms: best / W };
  };
  /* Short-term level (dB, mean power over the ears) on a grid of `hop` s, each value over a window of `win` s centred
     on its grid point (zero outside the signal). Returns {db: Float32Array, hop (samples)}. */
  D.levelTrack = function (chs, sr, win, hop, S) {
    S = S || prefix(chs);
    var n = S.length - 1, H = Math.max(1, Math.round((hop || 0.01) * sr)), W = Math.max(1, Math.round((win || 0.2) * sr)), half = W >> 1;
    var K = Math.ceil(n / H) + 1, db = new Float32Array(K);
    for (var k = 0; k < K; k++) {
      var c = k * H, a = Math.max(0, c - half), b = Math.min(n, c - half + W);
      db[k] = b > a ? D.p2db((S[b] - S[a]) / W) : D.FLOOR_DB;
    }
    return { db: db, hop: H };
  };
  // Spectral centroid (Hz) of a signal (power-weighted mean frequency of its Welch spectrum).
  D.centroid = function (x, sr) {
    var s = D.psd(x, sr, { n: 1024 }), num = 0, den = 0;
    for (var i = 1; i < s.f.length; i++) { num += s.f[i] * s.psd[i]; den += s.psd[i]; }
    return den > 0 ? num / den : 0;
  };

  // Running minimum over a centred window of half-width W (monotonic deque, O(n)), as in mix.js.
  function runMin(a, W) {
    var n = a.length, out = new Float32Array(n), dq = new Int32Array(n + 2 * W + 1), h = 0, t = 0, j = 0;
    for (var i = 0; i < n; i++) {
      var hi = Math.min(n - 1, i + W);
      for (; j <= hi; j++) { while (t > h && a[dq[t - 1]] >= a[j]) t--; dq[t++] = j; }
      while (dq[h] < i - W) h++;
      out[i] = a[dq[h]];
    }
    return out;
  }
  /* duckGain(req, sr, o) -> {gain (Float32Array or null when nothing is needed), reductionDb (<= 0)}: req[i] = the
     largest gain sample i may take (1 = free). Smoothed like D.limiterGain (look-ahead minimum, centred average, a
     one-pole release of o.relMs), and never above req, so a layer scaled by it keeps the output under the ceiling. */
  D.duckGain = function (req, sr, o) {
    o = o || {};
    var n = req.length, any = false, i;
    for (i = 0; i < n; i++) if (req[i] < 1) { any = true; break; }
    if (!any) return { gain: null, reductionDb: 0 };
    var W = Math.max(1, Math.round((o.lookMs || 5) * sr / 1000)), hold = runMin(req, W), g = new Float32Array(n), half = W >> 1, s = 0, cnt = 0;
    for (i = 0; i < Math.min(n, half); i++) { s += hold[i]; cnt++; }
    for (i = 0; i < n; i++) {
      var add = i + half, rem = i - half - 1;
      if (add < n) { s += hold[add]; cnt++; }
      if (rem >= 0) { s -= hold[rem]; cnt--; }
      g[i] = s / cnt;
    }
    var rel = 1 - Math.exp(-1 / ((o.relMs || 80) * sr / 1000)), cur = 1, minG = 1;
    for (i = 0; i < n; i++) {
      var up = cur + (1 - cur) * rel;
      cur = g[i] < up ? g[i] : up;
      if (cur > req[i]) cur = req[i];
      if (cur < 0) cur = 0;
      g[i] = cur;
      if (cur < minG) minG = cur;
    }
    return { gain: g, reductionDb: D.g2db(minG) };
  };
})(typeof window !== 'undefined' ? window : globalThis);
