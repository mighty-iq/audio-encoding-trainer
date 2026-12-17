/* Earshot sudden events: the event library (plan 1.2 B1; contract docs/dev/CONTRACTS-v1.2.md §2.2; research
   docs/research/v1.2/R18-sudden-events.md §4, §5, §8.2; R19 §6). Every event is made at render time from its seed (no
   recording, no download); the raised voices (shout, callout) and the crowd bursts (cheer, laugh) are built from the
   packs' speech clips. ES.audio.events.source(ev, k, c) returns the dry mono source (its first sample plays at
   ev.at) and, for a passing siren, its azimuth track; render-events.js places, levels and mixes it.
   Kinds: siren (p.type 'wail' | 'yelp' | 'twotone'; passing with Doppler when p.v > 0 or p.tc is given, else switched
   on nearby), horn, alarm, impact (p.type 'dishes' | 'door'), cheer, laugh, shout, callout, jump (the bed rises:
   render-events.js); held out for the Lab: bark, bell, chirp. Never made, by rule (R18 §5.3, §8.2 and its addendum;
   R19 §6): air-raid or civil-defence wails, explosions, gunfire, screams, eating sounds, coughs.
   Parameter ranges are the R18 §8.2 proposals; numbers marked "ours" have no source and live in the tables below so
   that a paper can correct them in one place. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp;
  var EV = A.events = A.events || {};

  EV.KINDS = ['siren', 'horn', 'alarm', 'impact', 'cheer', 'laugh', 'shout', 'callout', 'jump'];
  EV.HELD = ['bark', 'bell', 'chirp']; // Lab only (contract §2.2): the engine never puts these in training

  // ---- parameters (R18 §4 and §8.2 unless marked ours) ----
  EV.SIREN = {
    wail: { period: [2, 6], lo: [500, 800], hi: [1300, 2000], swellDb: [4, 10], dur: [3, 15] }, // 10-30 cycles a minute
    yelp: { period: [0.24, 0.4], lo: [500, 800], hi: [1300, 2000], swellDb: [1, 4], dur: [2, 8] }, // 150-250 a minute
    // two alternating tones 400-1,000 Hz a minor third to a fourth apart, 0.4-0.8 s each (R18 §8.2: our choice; Papers
    // needed 10: no primary source for European two-tone sirens)
    twotone: { lo: [400, 750], ratio: [1.189, 1.335], tone: [0.4, 0.8], hiMax: 1000, dur: [3, 10] },
    v: [8.33, 22.2],     // m/s = 30-80 km/h: a Doppler drop of 0.8-2.3 semitones (R18 §4.1)
    d0: [10, 30],        // m, closest approach of a pass-by (R18 §8.2)
    passDur: [6, 15],    // s
    band: [350, 4500],   // Hz, the loudspeaker horn's band (ours; electronic sirens drive a horn with a square wave)
    fadeIn: 0.01,        // s, a siren switched on nearby (R18 §8.2: <= 10 ms); a pass-by fades in over p.fade or 0.5 s
    fadeOut: 0.25        // s (ours)
  };
  // R18 §4.2 (UN/ECE R28: the 1.8-3.55 kHz band carries the most energy, more than everything above 3.55 kHz) and
  // §8.2 (taps of 0.15-0.6 s, 1-3 taps, or a 1-2 s blast). Fundamentals and the resonance are ours.
  EV.HORN = { f1: [350, 480], ratio: [1.18, 1.27], tap: [0.15, 0.6], gap: [0.08, 0.2], blast: [1, 2], peakHz: [2000, 3000], top: 3550 };
  // R18 §4.2, §8.2: beeps of 0.5-3 kHz, on and off 0.2-1 s; or two tones alternating near 800 and 1,000 Hz, 0.5 s each
  // (signalling-device table, secondary report). Total 1-5 s.
  EV.ALARM = { beep: { f: [500, 3000], on: [0.2, 1], off: [0.2, 1] }, alt: { f1: [760, 840], ratio: [1.2, 1.3], tone: [0.4, 0.6] }, dur: [1, 5] };
  // R18 §4.2, §8.2: dishes = 1-6 transients of 100-300 ms, about 5 a second, peaks about 20 dB over their RMS
  // (Dyballa 2015); a door = one blow with about a 50-ms decay. Mode frequencies and strike bands are ours.
  EV.IMPACT = {
    dishes: { n: [1, 6], meanGap: 0.2, minGap: 0.05, f: [1200, 6500], tau: [0.03, 0.1], modes: [3, 6] },
    door: { thump: [70, 160], tau: [0.04, 0.07], crack: [1000, 4000], rattle: [0.04, 0.09] }
  };
  // R18 §8.2: a cheer or laugh burst built from babble: many voices, a 0.3-1 s rise and a 1-3 s fall (1.5-4 s).
  // Pitch rise, laugh syllables and the applause are ours.
  EV.CROWD = { voices: [6, 12], rise: [0.3, 1], hold: [0, 0.5], fall: [1, 3], st: [1, 3], clapRate: [20, 40], clapDb: -8,
    laugh: { voices: [4, 8], syll: [0.07, 0.11], rate: [4, 6], dur: [0.8, 2], decay: 0.88 } };
  // R18 §4.3 and R13 §1.4 (Graetzer 2017): raised effort F0 +0.8 semitone and +1.75 dB of 1-4 kHz balance; loud
  // +2.1 semitones and +3.3 dB.
  EV.EFFORT = { raised: { st: 0.8, tiltDb: 1.75 }, loud: { st: 2.1, tiltDb: 3.3 } };
  // Lab-only kinds (R18 §8.2 proposal: a dog bark, a bicycle bell, a phone-like chirp); recipes ours. The chirp's
  // notes are drawn per seed, so it copies no real ringtone.
  EV.BARK = { n: [1, 3], len: [0.12, 0.25], gap: [0.25, 0.5], f0: [380, 800], f1: [650, 1100], f2: [1500, 2400] };
  EV.BELL = { f0: [2200, 3400], ratios: [1, 1.51, 2.04, 2.66], tau: [0.25, 0.7], strikes: [2, 4], gap: [0.07, 0.12] };
  EV.CHIRP = { notes: [3, 6], len: [0.05, 0.11], f: [1000, 3000], reps: 2, gap: [0.15, 0.3] };
  /* Crest cap (dB of peak over the loudest 0.4 s) for kinds whose peaks would otherwise hold their level far under the
     asked db: an event's peak may sit at most 15 dB over the mix (contract §2.2), so a shout with 18 dB of crest could
     never pass -3 dB. A look-ahead limiter on the source alone (never on the mix) holds these; shouted speech is
     compressed anyway (ours). Impacts keep their crest: their level is the peak (R18 §8.2: peak +10 to +15 dB). */
  EV.CREST_DB = { horn: 8, shout: 12, callout: 12, cheer: 12, laugh: 12 };
  function crestCap(x, sr, db) {
    for (var pass = 0; pass < 3; pass++) { // cutting peaks lowers the loudest window too: aim under, repeat if needed
      var ld = D.loudest([x], sr, 0.4), top = ld.db + db;
      if (D.peakDb(x) <= top + 0.5) break;
      var lim = D.limiterGain([x], sr, { ceilDb: top - 1, lookMs: 3, relMs: 40 });
      if (!lim.gain) break;
      D.applyGain([x], lim.gain);
    }
    return x;
  }

  function U(r, lo, hi) { return lo + (hi - lo) * r.next(); }
  function I(r, lo, hi) { return lo + Math.floor((hi - lo + 1) * r.next()); }
  function num(v, r, range) { return v != null && isFinite(+v) ? +v : U(r, range[0], range[1]); }
  function rc(u) { return u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u); }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function filt(x, cs) { return cs && cs.length ? D.filterInPlace(x, cs) : x; }
  // Envelope gate: 1 inside [a, b) (s) with raised-cosine ramps of att / rel (s) outside; multiplies x in place.
  function gateIn(x, sr, spans, att, rel) {
    var n = x.length, g = new Float32Array(n), A0 = Math.max(1, att * sr), R0 = Math.max(1, rel * sr), i;
    spans.forEach(function (s) {
      var a = Math.round(s[0] * sr), b = Math.round(s[1] * sr);
      for (i = Math.max(0, a); i < Math.min(n, b + R0); i++) {
        var v = i < a + A0 ? rc((i - a + 0.5) / A0) : 1;
        if (i >= b) v *= 1 - rc((i - b + 0.5) / R0);
        if (v > g[i]) g[i] = v;
      }
    });
    for (i = 0; i < n; i++) x[i] *= g[i];
    return x;
  }
  // Linear-interpolation resampling by ratio (output length n x ratio): cheap pitch change for crowd voices.
  function lerpResample(x, ratio) {
    var m = Math.max(1, Math.round(x.length * ratio)), y = new Float32Array(m), step = x.length / m, n1 = x.length - 1;
    for (var i = 0; i < m; i++) { var p = i * step, k = p | 0, f = p - k; y[i] = k < n1 ? x[k] + f * (x[k + 1] - x[k]) : x[n1]; }
    return y;
  }
  function trimSpeech(x, sr) { var sp = D.speechSpan(x, sr), a = Math.max(0, Math.round((sp[0] - 0.01) * sr)); return a > 0 ? x.subarray(a) : x; }

  // ---- siren ----
  // The siren's own pattern at its own time te (s): sets out[0] = frequency (Hz), out[1] = level offset (dB).
  function sirenPattern(type, o, out) {
    if (type === 'twotone') {
      var T = o.tone, GL = 0.015;
      return function (te) {
        var u = (te + o.phase * 2 * T) / T, k = Math.floor(u), into = (u - k) * T, cur = k & 1 ? o.hi : o.lo, prev = k & 1 ? o.lo : o.hi;
        out[0] = into < GL ? prev + (cur - prev) * rc(into / GL) : cur; out[1] = 0;
      };
    }
    return function (te) { // wail and yelp: a smooth rise over `rise` of the cycle and a fall over the rest
      var u = (te / o.period + o.phase) % 1; if (u < 0) u += 1;
      var y = u < o.rise ? rc(u / o.rise) : 1 - rc((u - o.rise) / (1 - o.rise));
      out[0] = o.lo + (o.hi - o.lo) * y; out[1] = -o.swellDb * (1 - y);
    };
  }
  function siren(ev, r, sr, maxDur) {
    var p = ev.p || {}, type = p.type === 'yelp' || p.type === 'twotone' ? p.type : 'wail', S = EV.SIREN[type], o = { phase: r.next() };
    if (type === 'twotone') {
      o.lo = num(p.lo, r, S.lo); o.hi = Math.min(S.hiMax, o.lo * num(p.ratio, r, S.ratio)); o.tone = num(p.tone, r, S.tone);
    } else {
      o.period = num(p.period, r, S.period); o.lo = num(p.lo, r, S.lo); o.hi = num(p.hi, r, S.hi); o.rise = U(r, 0.5, 0.65);
      o.swellDb = num(p.swellDb, r, S.swellDb);
    }
    var moving = +p.v > 0 || (p.v == null && p.tc != null), v = moving ? num(p.v, r, EV.SIREN.v) : 0;
    var dur = num(p.dur, r, moving ? EV.SIREN.passDur : S.dur), N = Math.max(1, Math.round(dur * sr)), n = Math.min(N, Math.max(1, Math.round(maxDur * sr)));
    // without p.tc the closest approach falls 40-70 % into the part of the pass-by that the trial can play
    var d0 = num(p.d0, r, EV.SIREN.d0), tc = p.tc != null ? +p.tc - (+ev.at || 0) : Math.min(dur, maxDur) * U(r, 0.4, 0.7), dir = p.dir != null ? (p.dir < 0 ? -1 : 1) : (r.next() < 0.5 ? -1 : 1);
    var ST = 32, path = moving ? D.passPath(n, sr, { d0: d0, v: v, tc: tc, az: +ev.az || 0, dir: dir, step: ST }) : null;
    var pv = new Float64Array(2), pat = sirenPattern(type, o, pv), K = Math.ceil(n / ST) + 1, cf = new Float32Array(K), ca = new Float32Array(K), k, i;
    for (k = 0; k < K; k++) { // pattern, Doppler and distance at the control rate (every 2 ms at 16 kHz), interpolated
      var te = path ? path.te[k] : k * ST / sr;
      pat(te);
      cf[k] = pv[0] * (path ? path.rate[k] : 1); ca[k] = D.db2g(pv[1]) * (path ? path.g[k] : 1);
    }
    var freq = new Float32Array(n), amp = new Float32Array(n);
    var fin = Math.max(1, Math.round((p.fade != null ? +p.fade : moving ? 0.5 : EV.SIREN.fadeIn) * sr)), fout = Math.round(EV.SIREN.fadeOut * sr);
    for (k = 0; k * ST < n; k++) {
      var a0 = k * ST, b0 = Math.min(n, a0 + ST), f0 = cf[k], df = (cf[k + 1] - f0) / ST, g0 = ca[k], dg = (ca[k + 1] - g0) / ST;
      for (i = a0; i < b0; i++) { var u = i - a0; freq[i] = f0 + u * df; amp[i] = g0 + u * dg; }
    }
    for (i = 0; i < Math.min(n, fin); i++) amp[i] *= rc((i + 0.5) / fin);
    for (i = Math.max(0, N - fout); i < n; i++) amp[i] *= rc((N - i - 0.5) / fout); // only if the natural end is inside
    var x = D.tone(freq, n, sr, 'odd');
    for (i = 0; i < n; i++) x[i] *= amp[i];
    filt(x, D.bandCoefs(sr, EV.SIREN.band[0], EV.SIREN.band[1], 2));
    air(x, sr, path, moving ? null : d0);
    return { x: x, track: path ? { az: path.az, step: path.step } : null,
      info: { type: type, dur: r3(dur), moving: moving, v: r3(v), d0: r3(d0), tc: moving ? r3(tc + (+ev.at || 0)) : null, dir: moving ? dir : null,
        lo: r3(o.lo), hi: r3(o.hi), period: o.period != null ? r3(o.period) : null, tone: o.tone != null ? r3(o.tone) : null } };
  }
  // Air absorption (dsp/room.js airLossDb: a high shelf at 3 kHz cut by the loss at 6 kHz), per 128-sample block
  // along a path, or fixed at distance d.
  function air(x, sr, path, d) {
    if (!path) { var c0 = D.airCoefs(d || 0, sr); if (c0) D.filterInPlace(x, c0); return x; }
    var z1 = 0, z2 = 0, B = 128, cur = null, curDb = null;
    for (var a = 0; a < x.length; a += B) {
      var rr = D.trackAt(path.r, path.step, a + B / 2), db = rr > 10 ? D.airLossDb(6000, rr) : 0;
      if (curDb === null || Math.abs(db - curDb) > 0.25) { curDb = db; cur = db > 0.05 ? D.biquad('highshelf', 3000, 0.7071, sr, -db) : null; }
      var b = Math.min(x.length, a + B);
      if (!cur) { z1 = 0; z2 = 0; continue; }
      for (var i = a; i < b; i++) { var xi = x[i], yi = cur.b0 * xi + z1; z1 = cur.b1 * xi - cur.a1 * yi + z2; z2 = cur.b2 * xi - cur.a2 * yi; x[i] = yi; }
    }
    return x;
  }

  // ---- horn, alarm ----
  function horn(ev, r, sr) {
    var p = ev.p || {}, H = EV.HORN, pattern = p.pattern === 'blast' || p.pattern === 'tap' ? p.pattern : (r.next() < 0.6 ? 'tap' : 'blast');
    var spans = [], t = 0, k;
    if (pattern === 'blast') { var bl = num(p.len, r, H.blast); spans.push([0, bl]); t = bl; }
    else { var taps = p.taps != null ? Math.max(1, Math.min(3, +p.taps | 0)) : I(r, 1, 3); for (k = 0; k < taps; k++) { var tl = num(p.len, r, H.tap); spans.push([t, t + tl]); t += tl + U(r, H.gap[0], H.gap[1]); } t = spans[spans.length - 1][1]; }
    var n = Math.round((t + 0.06) * sr), f1 = num(p.f1, r, H.f1), dual = p.dual != null ? !!p.dual : r.next() < 0.7, f2 = f1 * num(p.ratio, r, H.ratio);
    var fr1 = new Float32Array(n), fr2 = new Float32Array(n), vib = 2 * Math.PI * U(r, 5, 7) / sr, i;
    for (i = 0; i < n; i++) {
      var ts = i / sr, since = 1e9;
      for (k = 0; k < spans.length; k++) if (ts >= spans[k][0]) since = ts - spans[k][0];
      var w = (1 - 0.03 * Math.exp(-since / 0.02)) * (1 + 0.003 * Math.sin(vib * i)); // onset scoop and a slight wobble (ours)
      fr1[i] = f1 * w; fr2[i] = f2 * w;
    }
    var x = D.tone(fr1, n, sr, 'saw');
    if (dual) D.tone(fr2, n, sr, 'saw', { out: x, gain: 0.8 });
    for (i = 0; i < n; i++) { var v = 1.6 * x[i]; x[i] = v / (1 + Math.abs(v)); } // the diaphragm's buzz (soft clip)
    var pk = num(p.peakHz, r, H.peakHz);
    filt(x, [D.biquad('highpass', 300, 0.7071, sr), D.biquad('peaking', pk, 1.2, sr, 12)].concat(D.butter('lowpass', H.top, 4, sr)));
    gateIn(x, sr, spans, 0.006, 0.025);
    return { x: x, info: { type: pattern, n: spans.length, f1: r3(f1), f2: dual ? r3(f2) : null, peakHz: r3(pk), dur: r3(t) } };
  }
  function alarm(ev, r, sr) {
    var p = ev.p || {}, AL = EV.ALARM, type = p.type === 'alt' || p.type === 'beep' ? p.type : (r.next() < 0.5 ? 'alt' : 'beep');
    var dur = num(p.dur, r, AL.dur), spans = [], freqs = [], t = 0, f1, f2, on, off;
    if (type === 'alt') {
      f1 = num(p.f, r, AL.alt.f1); f2 = f1 * num(p.ratio, r, AL.alt.ratio); on = num(p.on, r, AL.alt.tone);
      for (var k = 0; t < dur - 0.05; k++) { spans.push([t, Math.min(dur, t + on)]); freqs.push(k & 1 ? f2 : f1); t += on; }
    } else {
      f1 = num(p.f, r, AL.beep.f); on = num(p.on, r, AL.beep.on); off = num(p.off, r, AL.beep.off);
      for (; t < dur - 0.05; t += on + off) { spans.push([t, Math.min(dur, t + on)]); freqs.push(f1); }
    }
    var n = Math.round((dur + 0.02) * sr), x = new Float32Array(n);
    spans.forEach(function (s, j) {
      var a = Math.round(s[0] * sr), len = Math.round((s[1] - s[0]) * sr) + Math.round(0.005 * sr);
      var y = D.tone(freqs[j], len, sr, 'odd', { fmax: Math.min(D.synthMax(sr), 3.5 * freqs[j]) }); // a buzzer: fundamental, 3rd
      gateIn(y, sr, [[0, s[1] - s[0]]], 0.003, 0.005);
      D.addInto(x, y, a);
    });
    return { x: x, info: { type: type, f1: r3(f1), f2: f2 ? r3(f2) : null, on: r3(on), off: off != null ? r3(off) : null, dur: r3(dur) } };
  }

  // ---- impacts ----
  function impact(ev, r, sr) {
    var p = ev.p || {}, type = p.type === 'door' ? 'door' : 'dishes', x, info = { type: type };
    if (type === 'dishes') {
      var M = EV.IMPACT.dishes, N = p.n != null ? Math.max(1, Math.min(6, +p.n | 0)) : I(r, M.n[0], M.n[1]), on = [0], k;
      for (k = 1; k < N; k++) on.push(on[k - 1] + Math.max(M.minGap, -M.meanGap * Math.log(1 - r.next() * 0.95)));
      x = new Float32Array(Math.round((on[N - 1] + 0.45) * sr));
      on.forEach(function (t0, j) {
        var at = Math.round(t0 * sr), a = (j === 0 && N >= 4 ? 1 : U(r, 0.4, 1)), nm = I(r, M.modes[0], M.modes[1]), list = [];
        for (var m = 0; m < nm; m++) list.push({ f: U(r, M.f[0], M.f[1]), tau: U(r, M.tau[0], M.tau[1]), a: a * U(r, 0.3, 1) / Math.sqrt(nm), ph: 2 * Math.PI * r.next() });
        D.modes(x, at, list, sr);
        D.noiseBurst(x, at, sr, D.fork(r, 'strike' + j), { tau: U(r, 0.002, 0.005), lo: 1500, hi: 7000, a: 0.8 * a });
        if (j === 0 && N >= 4) D.noiseBurst(x, at, sr, D.fork(r, 'crash'), { tau: 0.03, lo: 400, hi: 6000, a: 0.5 }); // a tray hits the floor
      });
      info.n = N; info.dur = r3(x.length / sr);
    } else {
      var Dr = EV.IMPACT.door, len = U(r, 0.25, 0.5);
      x = new Float32Array(Math.round(len * sr));
      // the frame's thump, the panel's modes (so the slam stays audible on a phone speaker), the slam, the latch
      D.modes(x, 0, [{ f: U(r, Dr.thump[0], Dr.thump[1]), tau: U(r, Dr.tau[0], Dr.tau[1]), a: 0.5 }, { f: U(r, 180, 320), tau: U(r, 0.02, 0.05), a: 0.4, ph: 1 },
        { f: U(r, 400, 700), tau: U(r, 0.02, 0.04), a: 0.35, ph: 2 }, { f: U(r, 800, 1400), tau: U(r, 0.01, 0.03), a: 0.25, ph: 0.5 }], sr);
      D.noiseBurst(x, 0, sr, D.fork(r, 'slam'), { tau: 0.015, lo: 250, hi: 3000, a: 1.2 });
      D.noiseBurst(x, 0, sr, D.fork(r, 'crack'), { tau: 0.004, lo: Dr.crack[0], hi: Dr.crack[1], a: 0.6 });
      var rt = U(r, Dr.rattle[0], Dr.rattle[1]);
      D.noiseBurst(x, Math.round(rt * sr), sr, D.fork(r, 'rattle'), { tau: 0.008, lo: 300, hi: 1500, a: 0.3 });
      info.dur = r3(len);
    }
    return { x: x, info: info };
  }

  // ---- crowd bursts from speech clips ----
  /* Clips for a crowd burst: p.clips, else the trial's babble-like beds' clips. Never the trial's own parts: a masker's
     words are a Crowd trial's foils, and hearing them again in a cheer would add exposures the player can use (R14). */
  EV.crowdClips = function (ev, audio) {
    var p = ev.p || {};
    if (p.clips && p.clips.length) return p.clips.slice();
    var ids = [];
    ((audio && audio.beds) || []).forEach(function (b) { if (b && (b.kind === 'babble' || b.kind === 'rev' || b.kind === 'mod')) ids = ids.concat(b.clips || []); });
    return ids.filter(function (id, i) { return ids.indexOf(id) === i; });
  };
  function clipX(c, id) { var d = c.clipData[id]; return d ? d.x : null; }
  function crowd(ev, r, sr, c, laugh) {
    var p = ev.p || {}, C = EV.CROWD, ids = EV.crowdClips(ev, c.audio).filter(function (id) { return clipX(c, id); }), i, v;
    var rise = num(p.rise, r, laugh ? [0.1, 0.25] : C.rise), hold = num(p.hold, r, C.hold), fall = num(p.fall, r, laugh ? [0.5, 1.2] : C.fall);
    var dur = rise + hold + fall, n = Math.round(dur * sr), x = new Float32Array(n), info = { type: laugh ? 'laugh' : 'cheer', dur: r3(dur), clips: ids.length };
    if (!ids.length) c.warn((laugh ? 'laugh' : 'cheer') + ' event without babble clips (p.clips or a babble bed): synthetic voices used');
    if (!laugh) {
      var nv = p.voices != null ? +p.voices : I(r, C.voices[0], C.voices[1]);
      for (v = 0; v < nv && !ids.length; v++) { // without clips: sustained raised vowels (a buzz through two formants, ours)
        var sv = D.fork(r, 'voice' + v), sl = U(sv, 0.4, Math.max(0.5, dur - 0.2)), sy = synthHa(sr, sl, sv), so = Math.round(U(sv, 0, Math.max(0.01, dur - sl)) * sr);
        D.addInto(x, sy, so, U(sv, 0.5, 1));
      }
      for (v = 0; v < nv && ids.length; v++) {
        var xs = clipX(c, ids[v % ids.length]), st = U(r, C.st[0], C.st[1]), ratio = Math.pow(2, -st / 12);
        var ex = D.loopTo(xs, Math.ceil(n / ratio) + 2, Math.floor(r.next() * xs.length), Math.round(0.02 * sr));
        var y = lerpResample(ex, ratio), g = D.db2g(U(r, -4, 0)) / Math.sqrt(D.meanSquare(xs) || 1e-12), off = Math.round(U(r, 0, 0.25) * sr);
        D.addInto(x, y.subarray(0, Math.max(0, n - off)), off, g);
      }
      if (p.claps !== false) {
        var rate = num(p.clapRate, r, C.clapRate), cl = new Float32Array(n), cr = D.fork(r, 'claps'), t = 0;
        var bands = [[800, 2600], [1000, 3500], [1300, 4400]].map(function (bd) { return D.bandCoefs(sr, bd[0], bd[1], 2); }); // three hand sizes
        while ((t += -Math.log(1 - 0.999 * cr.next()) / rate) < dur) D.noiseBurst(cl, Math.round(t * sr), sr, cr, { tau: U(cr, 0.003, 0.006), cs: bands[Math.floor(cr.next() * 3)], a: U(cr, 0.4, 1) });
        var gc = nv ? D.db2g(C.clapDb) * Math.sqrt(D.meanSquare(x) / (D.meanSquare(cl) || 1e-12)) : 1;
        D.addInto(x, cl, 0, gc);
        info.claps = r3(rate);
      }
      info.voices = nv;
      filt(x, [D.biquad('peaking', 2000, 0.6, sr, EV.EFFORT.loud.tiltDb)]); // raised voices: more 1-4 kHz (R13 §1.4)
    } else {
      var L = C.laugh, nl = p.voices != null ? +p.voices : I(r, L.voices[0], L.voices[1]);
      for (v = 0; v < nl; v++) {
        var lr = D.fork(r, 'laugher' + v), syl = U(lr, L.syll[0], L.syll[1]), per = 1 / U(lr, L.rate[0], L.rate[1]), ld = U(lr, L.dur[0], Math.min(L.dur[1], dur));
        var grain = ids.length ? voicedGrain(clipX(c, ids[v % ids.length]), sr, syl, lr) : synthHa(sr, syl, lr);
        var t0 = U(lr, 0, Math.min(0.4, dur * 0.25)), amp = 1, st0 = U(lr, 1, 3);
        for (var k = 0; t0 + k * per < Math.min(dur, t0 + ld); k++) {
          var gr = lerpResample(grain, Math.pow(2, -(st0 - 0.4 * k) / 12)); // the pitch eases down over a laugh (ours)
          D.addInto(x, gr, Math.round((t0 + k * per) * sr), amp);
          amp *= L.decay;
        }
      }
      info.voices = nl;
    }
    // burst envelope: raised-cosine rise, hold, raised-cosine fall
    var nr = Math.round(rise * sr), nh = Math.round(hold * sr);
    for (i = 0; i < n; i++) x[i] *= i < nr ? rc((i + 0.5) / nr) : i < nr + nh ? 1 : 1 - rc((i - nr - nh + 0.5) / Math.max(1, n - nr - nh));
    return { x: x, info: info };
  }
  // A voiced grain (a "ha") of len s from the loudest 20-ms frame near a random point of a speech clip, Hann-windowed.
  function voicedGrain(xs, sr, len, r) {
    var F = Math.round(0.02 * sr), m = Math.round(len * sr), c0 = Math.floor(r.next() * Math.max(1, xs.length - 8 * F)), best = c0, be = -1;
    for (var f = c0; f + F < Math.min(xs.length, c0 + 25 * F); f += F >> 1) { var e = 0; for (var i = f; i < f + F; i++) e += xs[i] * xs[i]; if (e > be) { be = e; best = f; } }
    var a = Math.max(0, Math.min(xs.length - m, best + (F >> 1) - (m >> 1))), g = new Float32Array(m), s = 1 / Math.sqrt(D.meanSquare(xs) || 1e-12);
    for (i = 0; i < m && a + i < xs.length; i++) g[i] = xs[a + i] * s * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / m));
    return g;
  }
  function synthHa(sr, len, r) { // fallback without clips: a breathy buzz through two vowel formants (ours)
    var m = Math.round(len * sr), g = D.tone(U(r, 180, 320), m, sr, 'saw');
    D.noiseBurst(g, 0, sr, r, { tau: len, dur: len, lo: 500, hi: 4000, a: 0.25 });
    var y = D.filter(g, [D.biquad('bandpass', 750, 3, sr)]), z = D.filter(g, [D.biquad('bandpass', 1250, 4, sr)]);
    for (var i = 0; i < m; i++) y[i] = (y[i] + 0.7 * z[i]) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / m));
    return y;
  }

  // ---- raised voices from clips ----
  /* The clip of a shout or callout: p.clip, else a clip of p.voice (shout) or one whose text holds p.callsign
     (callout) from the manifest, kinds 'shout' / 'callout' first, picked by the event's own stream. */
  EV.voiceClip = function (ev, r) {
    var p = ev.p || {};
    if (p.clip) return p.clip;
    var man = ES.data && ES.data.manifest && ES.data.manifest.clips;
    if (!man) return null;
    var want = ev.kind === 'callout' ? ['callout', 'shout', 'phrase'] : ['shout', 'callout', 'phrase', 'sentence'], cs = String(p.callsign || '').toLowerCase();
    for (var w = 0; w < want.length; w++) {
      var ids = Object.keys(man).filter(function (id) {
        var m = man[id];
        if (!m || m.kind !== want[w] || m.set === 'probe') return false;
        if (p.voice && m.voice !== p.voice) return false;
        return !cs || String(m.call || '').toLowerCase() === cs || String(m.text || '').toLowerCase().indexOf(cs) >= 0;
      }).sort();
      if (ids.length) return ids[Math.floor(r.next() * ids.length)];
    }
    return null;
  };
  function voice(ev, r, sr, c, id) {
    var p = ev.p || {}, d = id && c.clipData[id];
    if (!d) { c.warn(ev.kind + ' event: no clip' + (id ? ' (' + id + ' missing)' : '') + '; skipped'); return null; }
    var meta = A.assets && A.assets.meta ? A.assets.meta(id) || {} : {}, effort = p.effort || (ev.kind === 'shout' ? 'loud' : 'raised');
    var done = p.raised === true || meta.effort === 'raised' || meta.effort === 'loud' || meta.kind === 'shout' || meta.kind === 'callout';
    var x = trimSpeech(d.x, sr), E = EV.EFFORT[effort] || EV.EFFORT.raised;
    if (!done) { // raise the effort in DSP (brief audio12 task 2): F0 up, more 1-4 kHz
      x = D.resample(x, Math.pow(2, -E.st / 12));
      filt(x, [D.biquad('peaking', 2000, 0.6, sr, E.tiltDb)]);
    } else x = D.copy(x);
    return { x: x, info: { type: effort, clip: id, dsp: !done, dur: r3(x.length / sr) } };
  }

  // ---- held out for the Lab ----
  /* The Lab plays these as short interrupters (lab12, requests.md 2026-12-10 23:25; R18 §1.1: 250-ms sounds): ev.dur
     (or p.dur), when given, caps the sound with a HELD_FADE raised-cosine fade at that length; p.n (barks), p.strikes
     (bell) and p.notes / p.reps (chirp) set the counts that are drawn otherwise. */
  EV.HELD_FADE = 0.025;
  function count(v, lo, hi, r, range) { return v != null && isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : I(r, range[0], range[1]); }
  function heldDur(ev) { var p = ev.p || {}, d = ev.dur != null ? +ev.dur : p.dur != null ? +p.dur : 0; return d > 0 ? d : 0; }
  function capAt(res, sr, dur) {
    var x = res.x, n = Math.round(dur * sr);
    if (!(n > 0) || n >= x.length) return res;
    var y = x.slice(0, n), f = Math.min(n, Math.max(1, Math.round(EV.HELD_FADE * sr)));
    for (var i = 0; i < f; i++) y[n - 1 - i] *= rc((i + 0.5) / f);
    res.x = y; res.info.capped = r3(dur);
    return res;
  }
  function bark(ev, r, sr) {
    var B = EV.BARK, nb = count((ev.p || {}).n, 1, 3, r, B.n), t = 0, spans = [];
    for (var k = 0; k < nb; k++) { var l = U(r, B.len[0], B.len[1]); spans.push([t, l]); t += l + U(r, B.gap[0], B.gap[1]); }
    var x = new Float32Array(Math.round((spans[nb - 1][0] + spans[nb - 1][1] + 0.05) * sr)), f0 = U(r, B.f0[0], B.f0[1]);
    var cs1 = [D.biquad('bandpass', U(r, B.f1[0], B.f1[1]), 2.5, sr)], cs2 = [D.biquad('bandpass', U(r, B.f2[0], B.f2[1]), 3, sr)];
    spans.forEach(function (s, j) {
      var m = Math.round(s[1] * sr), fr = new Float32Array(m), i;
      for (i = 0; i < m; i++) { var u = i / m; fr[i] = f0 * (u < 0.15 ? 0.8 + 0.2 * u / 0.15 : 1 - 0.4 * (u - 0.15) / 0.85); }
      var g = D.tone(fr, m, sr, 'saw');
      D.noiseBurst(g, 0, sr, D.fork(r, 'rough' + j), { tau: s[1], dur: s[1], lo: 300, hi: 5000, a: 0.35 });
      var y = D.filter(g, cs1), z = D.filter(g, cs2);
      for (i = 0; i < m; i++) { var e = Math.min(1, i / (0.008 * sr)) * Math.exp(-i / (m / 3)); y[i] = (y[i] + 0.6 * z[i]) * e; }
      D.addInto(x, y, Math.round(s[0] * sr));
    });
    return capAt({ x: x, info: { type: 'bark', n: nb, f0: r3(f0) } }, sr, heldDur(ev));
  }
  function bell(ev, r, sr) {
    var B = EV.BELL, ns = count((ev.p || {}).strikes, 1, 4, r, B.strikes), f0 = U(r, B.f0[0], B.f0[1]), tau = U(r, B.tau[0], B.tau[1]), gap = U(r, B.gap[0], B.gap[1]);
    var x = new Float32Array(Math.round((ns * gap + tau * 4) * sr));
    for (var k = 0; k < ns; k++) {
      var at = Math.round(k * gap * sr), list = B.ratios.map(function (q, j) { return { f: f0 * q, tau: tau / Math.sqrt(q), a: 1 / (1 + j), ph: 2 * Math.PI * r.next() }; });
      D.modes(x, at, list, sr);
      D.noiseBurst(x, at, sr, D.fork(r, 'tick' + k), { tau: 0.002, lo: 2000, hi: 7000, a: 0.3 });
    }
    return capAt({ x: x, info: { type: 'bell', strikes: ns, f0: r3(f0) } }, sr, heldDur(ev));
  }
  function chirp(ev, r, sr) {
    var Ch = EV.CHIRP, p = ev.p || {}, nn = count(p.notes, 1, 8, r, Ch.notes), reps = p.reps != null ? Math.max(1, Math.min(3, Math.round(+p.reps) || 1)) : Ch.reps, notes = [], k;
    for (k = 0; k < nn; k++) notes.push({ f: Ch.f[0] * Math.pow(Ch.f[1] / Ch.f[0], Math.floor(r.next() * 8) / 7), len: U(r, Ch.len[0], Ch.len[1]) });
    var seq = notes.reduce(function (s, q) { return s + q.len + 0.02; }, 0), gap = U(r, Ch.gap[0], Ch.gap[1]);
    var x = new Float32Array(Math.round((reps * (seq + gap)) * sr)), t = 0;
    for (var rep = 0; rep < reps; rep++) {
      notes.forEach(function (q) {
        var m = Math.round(q.len * sr), y = D.tone(q.f, m, sr, 'sine');
        D.tone(3 * q.f, m, sr, 'sine', { out: y, gain: 0.25 });
        gateIn(y, sr, [[0, q.len]], 0.004, 0.004);
        D.addInto(x, y, Math.round(t * sr)); t += q.len + 0.02;
      });
      t += gap;
    }
    return capAt({ x: x, info: { type: 'chirp', notes: nn, reps: reps } }, sr, heldDur(ev));
  }

  // ---- entry points ----
  // Clip ids an event needs (known from the spec alone, for preloading); shout and callout without p.clip are looked
  // up at render time (EV.voiceClip) and loaded then.
  EV.clipsOf = function (ev, audio) {
    var p = (ev && ev.p) || {};
    if (!ev) return [];
    if (ev.kind === 'cheer' || ev.kind === 'laugh') return EV.crowdClips(ev, audio);
    if ((ev.kind === 'shout' || ev.kind === 'callout') && p.clip) return [p.clip];
    return [];
  };
  var cache = [], CACHE = 12;
  /* source(ev, k, c) -> {x (mono, first sample at ev.at; shared with the cache: never write into it), track
     ({az, step} for a moving source, else null), info} or null (kind 'jump', unknown kinds, a voice without a clip).
     c = {sr, rng (the event's own stream), clipData, audio (the trial's audio spec), warn, clip (the voice clip)}. */
  EV.source = function (ev, c) {
    var kind = ev.kind, key = c.key ? c.key + '|' + c.sr + '|' + (c.maxDur > 0 ? Math.round(c.maxDur * 100) : '') : null, res = null, i;
    if (key) for (i = 0; i < cache.length; i++) if (cache[i].key === key) { res = cache.splice(i, 1)[0]; cache.unshift(res); return res.v; }
    var r = c.rng, sr = c.sr, maxDur = c.maxDur > 0 ? c.maxDur : 1e9;
    switch (kind) {
      case 'siren': res = siren(ev, r, sr, maxDur); break;
      case 'horn': res = horn(ev, r, sr); break;
      case 'alarm': res = alarm(ev, r, sr); break;
      case 'impact': res = impact(ev, r, sr); break;
      case 'cheer': res = crowd(ev, r, sr, c, false); break;
      case 'laugh': res = crowd(ev, r, sr, c, true); break;
      case 'shout': case 'callout': res = voice(ev, r, sr, c, c.clip); break;
      case 'bark': res = bark(ev, r, sr); break;
      case 'bell': res = bell(ev, r, sr); break;
      case 'chirp': res = chirp(ev, r, sr); break;
      default: c.warn('unknown event kind ' + kind + ' (ignored)'); return null;
    }
    if (!res) return null;
    // ev.hard (the engine's no-cover placement, M7 fix round): the sound ends at ev.dur, faded over HELD_FADE, so that it
    // never reaches the key word after it
    if (ev.hard && +ev.dur > 0 && kind !== 'jump') capAt(res, sr, +ev.dur);
    var cap = Math.round(maxDur * sr);
    if (res.x.length > cap) res.x = res.x.subarray(0, Math.max(1, cap)); // beyond the trial: never heard (render fades it)
    if (EV.CREST_DB[kind]) { crestCap(res.x, sr, EV.CREST_DB[kind]); res.info.crest = EV.CREST_DB[kind]; }
    res.track = res.track || null;
    res.info.kind = kind;
    if (key) { cache.unshift({ key: key, v: res }); if (cache.length > CACHE) cache.pop(); }
    return res;
  };
  EV.clearCache = function () { cache = []; };
})(typeof window !== 'undefined' ? window : globalThis);
