/* Earshot render preparation: fx chains on clips, beds (speech-shaped noise, babble, ambience, pink), room parameters
   and cached room responses. Pure JS on Float32Arrays; used by render.js and live.js. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp;
  var P = A.prep = A.prep || {};

  P.REF = -20; // working level (dB) of every calibrated source before the final normalisation

  /* A clip as the renderers use it: {id, x (channel 0, Float32Array), lev (dB), chs?, i16?, scale?} from
     ES.audio.assets.clip(id) (1.1: long beds come as 16-bit samples, i16 x scale, and x is then built only if some
     code reads it); stand-ins that only offer samples() and level() (unit tests) still work. */
  P.loadClip = function (id) {
    var as = A.assets;
    if (as && typeof as.clip === 'function') return as.clip(id);
    return Promise.all([as.samples(id), as.level(id)]).then(function (r) { return { id: id, x: r[0], lev: r[1] }; });
  };
  function lenOf(d) { return d.i16 ? d.i16.length : d.x.length; }
  // An excerpt of n samples of clip d looped from `off` (crossfades of xf at the wraps), read from its own storage.
  function excerpt(d, n, off, xf) { return d.i16 ? D.loopTo(d.i16, n, off, xf, d.scale) : D.loopTo(d.x, n, off, xf); }
  function meta(id) { try { return A.assets && A.assets.meta ? A.assets.meta(id) : null; } catch (e) { return null; } }

  // Stable labels role:clip#k, so a part's random stream does not depend on its position in the list
  // (a "target alone" replay processes the target exactly as in the mix).
  P.labels = function (items, keyFn) {
    var seen = {};
    return items.map(function (it) { var k = keyFn(it); seen[k] = (seen[k] || 0) + 1; return k + '#' + seen[k]; });
  };

  // ---- fx chains ----
  var fxCache = [], FX_CACHE = 8;
  P.fxTypes = ['wsola', 'resample', 'vocode', 'whisper', 'band', 'tilt', 'gate', 'mask', 'lowpass', 'highpass'];
  P.applyFx = function (x, sr, fx, rng, warn, key) {
    if (!fx || !fx.length) return x;
    if (key) for (var c = 0; c < fxCache.length; c++) if (fxCache[c].key === key) return fxCache[c].y;
    var y = x;
    for (var i = 0; i < fx.length; i++) {
      var f = fx[i] || {}, r = D.fork(rng, 'fx' + i + ':' + f.type);
      switch (f.type) {
        case 'wsola': { // rate = speed factor (CONTRACTS §12 R2): 2 = twice as fast; valid 0.67-3
          var speed = f.rate != null ? +f.rate : f.speed != null ? +f.speed : 1;
          if (!(speed >= 0.67 && speed <= 3)) warn('wsola rate ' + speed + ' outside 0.67-3 (rate = speed factor); clamped');
          y = D.wsola(y, sr, D.clamp(speed || 1, 0.67, 3)); break;
        }
        case 'resample': y = D.resample(y, D.clamp(+f.ratio || 1, 0.5, 2)); break;
        case 'vocode': y = D.vocode(y, sr, f, r); break;
        case 'whisper': y = D.whisper(y, sr, f, r); break;
        case 'band': y = D.band(y, sr, f.lo || 0, f.hi || sr / 2, f.order); break;
        case 'tilt': y = D.tilt(y, sr, f.db != null ? f.db : f.dbPerOct || 0, f.pivot); break;
        case 'gate': y = D.gate(y, sr, f, r); break;
        case 'mask': { // one lost stretch [t0, t1] s: noise at db re the part's active level, or silence; 10 ms ramps
          // 1.2 B-03: with `span` (s) the stretch lasts exactly that long (time inserted or removed: D.spanCut)
          var mt0 = +f.t0 || 0, mt1 = +f.t1 || 0;
          if (f.span != null && isFinite(+f.span)) { var cut = D.spanCut(y, sr, mt0, mt1, +f.span, f.rampMs); y = cut.y; mt1 += cut.shift; }
          y = D.gate(y, sr, { gaps: [[mt0, mt1]], fill: f.fill === 'silence' ? 'silence' : 'noise',
            fillDb: f.db == null ? 0 : +f.db, rampMs: f.rampMs == null ? 10 : f.rampMs }, r);
          break;
        }
        case 'lowpass': y = D.lowpass(y, sr, f.f || f.hz || 4000, f.order); break;
        case 'highpass': y = D.highpass(y, sr, f.f || f.hz || 100, f.order); break;
        default: warn('unknown fx type ' + f.type + ' (ignored)');
      }
    }
    if (key) { fxCache.unshift({ key: key, y: y }); if (fxCache.length > FX_CACHE) fxCache.pop(); }
    return y;
  };

  /* ---- rooms ----
     room: {rt60 (s, mid frequencies), dist (m), size ('small'|'medium'|'large'|'hall' or a length in m; see
     ES.audio.dsp.roomDims), seed,
     levels: 'ear' (default: every db is as received at the ear, the room only shapes DRR and colour) | 'source'
     (part db at 1 m from the talker; the direct sound falls 6 dB per doubling of distance, so distance also costs
     level against beds), ir: clipId | [idL, idR] (a measured response; its direct sound is cut and re-added)} */
  P.roomInfo = function (room) {
    if (!room) return null;
    var rt60 = D.clamp(+room.rt60 || 0.5, 0.1, 12), size = room.size == null ? 'medium' : room.size, seed = room.seed == null ? 1 : room.seed;
    var ir = room.ir ? [].concat(room.ir) : null;
    return {
      rt60: rt60, size: size, seed: seed, dims: D.roomDims(size), dc: D.critDist(rt60, size), ir: ir, rtGiven: room.rt60 != null,
      levels: room.levels === 'source' ? 'source' : 'ear', distGiven: room.dist != null,
      dist: room.dist == null ? 2 : Math.max(0.1, +room.dist), key: ir ? 'ir|' + ir.join(',') : rt60 + '|' + JSON.stringify(size) + '|' + seed + '|'
    };
  };
  /* Room model for the renderer (see dsp/reverb.js), cached by room and rate.
     Measured rooms (room.ir; plan 1.1 D3): the response's direct sound (up to 2.5 ms after its first arrival, as
     D.irMeasures and tools/audio/rooms.py define it) is cut and the renderer adds its own; the rest is the room sound
     at half rate (one response serves both ears; two clips, or one two-channel clip, give L and R). Such a room keeps
     the response's own acoustics: its rt60, and its direct-to-reverberant ratio drr at the distance it was measured
     at (dist), from the clip's manifest entry (rooms.py measured them on the raw response) or else measured here.
     A part at distance r then gets DRR = drr + 20 log10(dist / r) (dc = dist x 10^(drr/20)), so by default (no
     room.dist) it sits where the microphone was and hears the measured DRR. The report gives both (drrDb, ir). */
  var modelCache = [], MODEL_CACHE = 6;
  P.measuredModel = function (chs, sr) {
    var meas = chs.map(function (x) { return D.irMeasures(x, sr, { cut: true }); });
    var ir = chs.map(function (x, c) {
      var k = meas[c] ? meas[c].k : 0, cut = k + Math.floor(0.0025 * sr), fd = Math.max(1, Math.round(0.001 * sr)), i;
      var y = new Float32Array(Math.max(2, x.length - k));
      for (i = cut; i < x.length; i++) y[i - k] = x[i] * (i - cut < fd ? (i - cut + 0.5) / fd : 1);
      return y;
    });
    if (ir.length === 1) ir = [ir[0], ir[0]];
    if (ir[1].length !== ir[0].length) { var L = Math.max(ir[0].length, ir[1].length); ir = ir.map(function (y) { var z = new Float32Array(L); z.set(y); return z; }); }
    var model = { sr: sr, len: ir[0].length, early: [], tail: [D.decimate2(ir[0]), D.decimate2(ir[1])], G: {}, measured: true, meas: meas };
    var comp = D.composeRir(model);
    for (var ch = 0; ch < 2; ch++) D.scaleInPlace(model.tail[ch], 1 / Math.sqrt(D.energy(comp[ch]) || 1));
    return model;
  };
  // The response's own measures (report.ir): manifest values where every clip has them, else measured on the clips.
  function irInfo(ids, model) {
    var ms = ids.map(function (id) { return meta(id) || {}; }), fromMan = ms.every(function (m) { return isFinite(m.drr) && isFinite(m.rt60); });
    var src = fromMan ? ms : model.meas.map(function (m) { return m || {}; });
    function mean(f) { var v = src.map(f).filter(function (x) { return x != null && isFinite(x); }); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null; }
    var r3 = function (x) { return x == null ? null : Math.round(x * 1000) / 1000; }, dists = ms.map(function (m) { return m.room && +m.room.dist; });
    return { ids: ids.slice(), from: fromMan ? 'manifest' : 'response', rt60: r3(mean(function (m) { return m.rt60; })), edt: r3(mean(function (m) { return m.edt; })),
      drr: r3(mean(function (m) { return m.drr; })), c50: r3(mean(function (m) { return m.c50; })),
      dist: dists.every(function (d) { return d > 0; }) ? r3(dists.reduce(function (a, b) { return a + b; }, 0) / dists.length) : null,
      size: (ms[0].room && ms[0].room.size) || null, name: (ms[0].room && ms[0].room.name) || null };
  }
  P.roomModel = function (info, sr, clipData, warn) {
    var key = info.key + '|' + sr, hit = null;
    warn = warn || function () {};
    for (var m = 0; m < modelCache.length; m++) if (modelCache[m].key === key) { hit = modelCache.splice(m, 1)[0]; modelCache.unshift(hit); break; }
    if (!hit) {
      var model = null;
      if (info.ir && clipData) {
        var have = info.ir.filter(function (id) { return clipData[id]; }), chs = [];
        have.forEach(function (id) { var d = clipData[id]; (d.chs && d.chs.length > 1 ? d.chs : [d.x]).forEach(function (x) { chs.push(x); }); });
        if (chs.length) { model = P.measuredModel(chs.slice(0, 2), sr); model.ir = irInfo(have, model); }
      }
      if (!model) {
        if (info.ir) { warn('measured room response unavailable (' + info.ir.join(', ') + '); a synthetic room used'); key += '|synthetic'; }
        model = D.roomModel(sr, { rt60: info.rt60, size: info.size, seed: info.seed });
      }
      hit = { key: key, model: model };
      if (!(info.ir && !model.measured)) { modelCache.unshift(hit); if (modelCache.length > MODEL_CACHE) modelCache.pop(); } // a missing response is not cached
    }
    var ir = hit.model.ir;
    if (ir) {
      if (info.rtGiven && ir.rt60 && Math.abs(info.rt60 / ir.rt60 - 1) > 0.1) warn('room.rt60 ' + info.rt60 + ' s ignored: the measured response has ' + ir.rt60 + ' s');
      if (ir.rt60) info.rt60 = D.clamp(ir.rt60, 0.1, 12);
      var dm = ir.dist != null ? ir.dist : info.dist; // where the response was measured (unknown: where the part is asked to be)
      if (!info.distGiven) info.dist = dm;
      info.distM = dm;
      info.dc = ir.drr != null ? dm * Math.pow(10, ir.drr / 20) : D.critDist(info.rt60, info.size);
      info.measured = ir;
    }
    return hit.model;
  };

  // ---- beds ----
  /* clipData: {id: {x: Float32Array, lev: dB}}; extra: {targetLtas, partsLtas}; model: a room model when the bed is in
     the room. Returns channels ([m] or [L, R]). In a room, stationary noise (ssn, pink) is the same noise coloured
     by the room's long-term spectrum (no convolution needed); babble, ambience, mod and rev are reverberated (mono in).
     Kinds (1.1 A1 adds mod and rev): ssn, pink, babble (bed.clips), ambience (bed.bed), mod (speech-shaped noise
     times a speech-like envelope: of live babble from bed.clips or a random 2-8 Hz modulation; bed.env, bed.depth),
     rev (babble of time-reversed bed.clips). Every kind takes bed.tilt (dB per octave around 1 kHz, +-6, after
     generation) and ambience takes bed.offset (s into the recording; 'random' or absent = drawn). info (optional)
     receives what was delivered: {kind, id, offset, clips, offsets, env, depth, tilt}. */
  P.makeBed = function (bed, n, sr, stereo, rng, clipData, extra, warn, model, info) {
    var kind = bed.kind || 'ssn', ch, tilt = bed.tilt ? D.clamp(+bed.tilt || 0, -6, 6) : 0;
    info = info || {};
    info.kind = kind; info.tilt = tilt;
    if (tilt !== (+bed.tilt || 0)) warn('bed tilt ' + bed.tilt + ' outside +-6 dB per octave; clamped');
    if (kind === 'ssn' || kind === 'pink') {
      var ltas = kind === 'pink' ? D.LTAS_PINK : bedLtas(bed, extra);
      if (model) ltas = D.ltasSum(ltas || D.LTAS_DEFAULT, D.roomColour(model));
      ch = kind === 'pink' && !model ? D.pink(n, rng, tilt ? { stereo: stereo, tilt: tilt, sr: sr } : { stereo: stereo })
        : D.ssn(n, sr, ltas, rng, tilt ? { stereo: stereo, tilt: tilt } : { stereo: stereo });
      if (!stereo) ch = [ch];
    } else if (model) {
      var dry = P.makeBed(bed, n, sr, false, rng, clipData, extra, warn, null, info)[0], w = D.reverb(dry, model);
      ch = stereo ? [w[0].subarray(0, n).slice(), w[1].subarray(0, n).slice()] : [w[0].subarray(0, n).slice()];
    } else if (kind === 'babble' || kind === 'rev') {
      ch = babble(bed, n, sr, stereo, rng, clipData, warn, info, kind === 'rev');
      if (tilt) ch = D.slope(ch, sr, tilt);
    } else if (kind === 'ambience') {
      ch = ambience(bed, n, sr, stereo, rng, clipData, warn, info);
      if (tilt) ch = D.slope(ch, sr, tilt);
    } else if (kind === 'mod') {
      ch = modBed(bed, n, sr, stereo, rng, clipData, extra, warn, info, tilt);
    } else {
      warn('unknown bed kind ' + kind + '; speech-shaped noise used');
      info.kind = 'ssn';
      ch = D.ssn(n, sr, null, rng, { stereo: stereo }); if (!stereo) ch = [ch];
    }
    var fade = Math.round((bed.fadeMs == null ? 50 : bed.fadeMs) * sr / 1000);
    for (var c = 0; c < ch.length; c++) D.fade(ch[c], fade, fade);
    return ch;
  };
  function bedLtas(bed, extra) {
    return bed.ltas || (bed.from === 'target' && extra.targetLtas) || (bed.from === 'parts' && extra.partsLtas) || (ES.data && ES.data.ltas) || null;
  }
  P.bedClips = function (bed) {
    if (bed.kind === 'babble' || bed.kind === 'rev' || bed.kind === 'mod') return (bed.clips || []).slice();
    if (bed.kind === 'ambience') return [bed.bed || (bed.clips && bed.clips[0])].filter(Boolean);
    return [];
  };
  /* Babble: N talkers, each at equal active level, looped from a random offset to the bed's length (20 ms crossfades).
     Stereo: each talker gets an azimuth spread around the listener (seeded), as an integer-sample ITD and a broadband
     ILD up to 4 dB, which makes a diffuse crowd at almost no cost. reversed: each clip played backwards (kind rev). */
  function babble(bed, n, sr, stereo, rng, clipData, warn, info, reversed) {
    var ids = P.bedClips(bed).filter(function (id) { if (clipData[id]) return true; warn('babble clip missing: ' + id); return false; });
    var L = new Float32Array(n), R = stereo ? new Float32Array(n) : null, N = ids.length;
    if (!N) { warn('babble bed without clips; speech-shaped noise used'); info.kind = 'ssn'; var s = D.ssn(n, sr, null, rng, { stereo: stereo }); return stereo ? s : [s]; }
    var azs = [];
    for (var k = 0; k < N; k++) azs.push(-180 + 360 * (k + 0.5) / N + (rng.next() - 0.5) * 20);
    rng.shuffle ? rng.shuffle(azs) : null;
    info.clips = ids; info.offsets = [];
    for (k = 0; k < N; k++) {
      var d = clipData[ids[k]], g = D.db2g(-d.lev), off = Math.floor(rng.next() * d.x.length);
      info.offsets.push(Math.round(off / sr * 1000) / 1000);
      var y = D.loopTo(reversed ? D.copy(d.x).reverse() : d.x, n, off, Math.round(0.02 * sr));
      if (!stereo) { D.addInto(L, y, 0, g); continue; }
      var az = azs[k], itd = Math.round(D.itd(az) * sr), ild = D.db2g(4 * Math.sin(az * Math.PI / 180));
      D.addInto(R, y, Math.max(0, -itd), g * ild);
      D.addInto(L, y, Math.max(0, itd), g / ild);
    }
    return stereo ? [L, R] : [L];
  }
  // Ambience: a named bed clip looped from an offset (random unless bed.offset is a number of seconds; 50 ms
  // crossfades); stereo uses a second offset half a clip away for the right ear (decorrelated).
  function ambience(bed, n, sr, stereo, rng, clipData, warn, info) {
    var id = P.bedClips(bed)[0], d = id && clipData[id];
    if (!d) { warn('ambience clip missing: ' + id + '; pink noise used'); info.kind = 'pink'; var s = D.pink(n, rng, { stereo: stereo }); return stereo ? s : [s]; }
    var m = lenOf(d), off = Math.floor(rng.next() * m), xf = Math.round(0.05 * sr);
    if (typeof bed.offset === 'number' && isFinite(bed.offset)) off = ((Math.round(bed.offset * sr) % m) + m) % m;
    info.id = id; info.offset = Math.round(off / sr * 1000) / 1000;
    var L = excerpt(d, n, off, xf);
    if (!stereo) return [L];
    return [L, excerpt(d, n, (off + (m >> 1)) % m, xf)];
  }
  /* Modulated noise (plan 1.1 A1): speech-shaped noise (as ssn: bed.ltas, bed.from, the build's LTAS) times
     g(t) = 1 - depth + depth e(t), e with unit RMS. e = the envelope of live babble from bed.clips (rectified, two
     one-pole smoothers of 16 ms, about 10 Hz) or exp(0.9 s(t)) with s a sum of five sinusoids at 2-8 Hz (unit SD)
     ('random'). bed.env picks one; without it, babble half of the time when clips exist. Both ears share e. */
  function modBed(bed, n, sr, stereo, rng, clipData, extra, warn, info, tilt) {
    var er = D.fork(rng, 'env'), ids = P.bedClips(bed).filter(function (id) { return clipData[id]; });
    var pickB = er.next() < 0.5, env = bed.env === 'babble' || bed.env === 'random' ? bed.env : ids.length && pickB ? 'babble' : 'random';
    if (env === 'babble' && !ids.length) { warn('mod bed without babble clips; random modulation used'); env = 'random'; }
    var depth = bed.depth == null ? 1 : D.clamp(+bed.depth || 0, 0, 1), e = new Float32Array(n), i;
    if (env === 'babble') {
      var bab = babble({ kind: 'babble', clips: ids }, n, sr, false, D.fork(rng, 'talkers'), clipData, warn, info, false)[0];
      var a = Math.exp(-1 / (0.016 * sr)), q = 0, p = 0;
      for (i = 0; i < n; i++) { var v = bab[i] < 0 ? -bab[i] : bab[i]; q = a * q + (1 - a) * v; p = a * p + (1 - a) * q; e[i] = p; }
    } else {
      var F = [], PH = [], K = 5, step = Math.max(1, Math.round(0.001 * sr)), sdv = Math.sqrt(K / 2);
      for (var k = 0; k < K; k++) { F.push(2 * Math.PI * (2 + 6 * er.next()) / sr); PH.push(2 * Math.PI * er.next()); }
      var prev = 0;
      for (i = 0; i <= n; i += step) { // control rate 1 ms, linear in between
        var s = 0; for (k = 0; k < K; k++) s += Math.sin(F[k] * i + PH[k]);
        var cur = Math.exp(0.9 * s / sdv);
        if (i === 0) prev = cur;
        for (var j = Math.max(0, i - step); j < Math.min(n, i); j++) e[j] = prev + (cur - prev) * (j - (i - step)) / step;
        prev = cur;
      }
      for (j = Math.max(0, i - step); j < n; j++) e[j] = prev;
    }
    var g = 1 / Math.sqrt(D.meanSquare(e) || 1);
    var ch = D.ssn(n, sr, bedLtas(bed, extra), D.fork(rng, 'noise'), tilt ? { stereo: stereo, tilt: tilt } : { stereo: stereo });
    if (!stereo) ch = [ch];
    for (var c = 0; c < ch.length; c++) { var x = ch[c]; for (i = 0; i < n; i++) x[i] *= 1 - depth + depth * g * e[i]; }
    info.env = env; info.depth = depth;
    return ch;
  }

  // Mono version of a channel list (mean).
  P.mono = function (ch) {
    if (ch.length === 1) return ch[0];
    var n = ch[0].length, y = new Float32Array(n);
    for (var c = 0; c < ch.length; c++) for (var i = 0; i < n; i++) y[i] += ch[c][i] / ch.length;
    return y;
  };
})(typeof window !== 'undefined' ? window : globalThis);
