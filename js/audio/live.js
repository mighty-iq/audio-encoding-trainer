/* Earshot live scene (Seek): a looping bed, a looping target voice and decoys in real time; the listener moves and
   turns, and gains and directions follow smoothly (setTargetAtTime). Accepts the engine's TrialSpec `audio.live`:
   {bed:{kind, db, bed?, clips?}, target:{clip, x, y, db, gapMs}, decoys:[{clip, x, y, db, gapMs}], radius,
   headTurn, spatial?, refDist?, minDist?}. Positions are field units (-1..1; +x right, +y ahead/up), `radius` is the
   metres per field unit (default 10). A source's db holds at refDist (1 m) and falls 6 dB per doubling of distance;
   the bed's db is its RMS re a source at refDist with db 0; that reference plays at ES.audio.ctx.outDb (-20 dBFS).
   Heading: degrees clockwise from +y (0 = facing up/ahead, 90 = facing +x).
   1.1 (plan D8, Seek's Trace board; m6-seek). Everything below is additive: a 1.0 scene builds the same samples.
   - target.clips: a playlist of clips by the voice, each at the same active level, joined by gaps (gapMs: a number
     or a [min, max] range drawn per gap from the scene's seed); it loops as one buffer.
   - bed kind 'seats': a crowd of N talkers, each reading its own list of clips one after another (bed.seats =
     [[ids], …]; each clip at the same active level; a random lead-in, so the talkers start mid-sentence), spread
     round the listener like 'babble'. A babble bed loops one clip per talker, which recurs every few seconds in a
     long scene (a noise repeated within a trial is learned fastest: Agus 2010).
   - bed.loopSec: the bed's loop length (default 2^17 samples, 8.2 s at 16 kHz, as in 1.0).
   - bed kind 'seats' with bed.each (Seek's search crowd; fix-2 task 4): every talker reads its own list on its own
     loop, lists of different lengths, so the crowd as a whole never repeats within a scene (the 8.2-s mix of one
     clip per talker repeated many times in one search; Agus 2010). bed.style 'babble' | 'rev' (each clip backwards) |
     'mod' (speech-shaped noise under the talker's own envelope). Mono loops, placed with the babble's ITD and ILD by
     a delay and a gain per ear; the crowd's power (mean over the ears) is the bed's level, as for the other kinds.
   - cfg.mix = {snrDb, lp}: the balanced mix. The target plays centred (no panner) and shares a constant total power
     with the bed, so the overall level stays put and only the balance tells the player anything: target gain
     sqrt(s/(1+s)), bed sqrt(1/(1+s)), s = 10^(snrDb/10), with the target's active level and the bed's RMS both at
     the reference (bed.db is ignored). lp: a low-pass on the target, set by mix().
   - prepare() loads the clips and builds the samples (start() reuses them; call it early so a start is quick);
     mix(snrDb, lpHz); mute(on) fades the scene out or back in without stopping it; start() after stop() builds new
     nodes from the same samples. A.live.mixGains(snrDb) and A.live.build (seats, playlist) are pure, for tests.
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp, P = A.prep, N = A.native;
  A.live = A.live || {};

  function setPos(p, x, y, z, t, tau) {
    if (p.positionX && p.positionX.setTargetAtTime) {
      p.positionX.setTargetAtTime(x, t, tau); p.positionY.setTargetAtTime(y, t, tau); p.positionZ.setTargetAtTime(z, t, tau);
    } else p.setPosition(x, y, z);
  }
  /** The balanced mix's two gains for a target-to-bed ratio (dB): t² + b² = 1, 20·log10(t/b) = snrDb. */
  A.live.mixGains = function (snrDb) {
    var s = Math.pow(10, (+snrDb || 0) / 10);
    return { t: Math.sqrt(s / (1 + s)), b: Math.sqrt(1 / (1 + s)) };
  };
  function gapOf(g, rng) {
    if (Array.isArray(g)) { var a = +g[0] || 0, b = g.length > 1 ? +g[1] || a : a; return a + (b - a) * rng.next(); }
    return g == null ? 600 : +g || 0;
  }
  /** A playlist: the clips one after another at the same active level (ref dB), each followed by a gap. */
  function playlist(ids, gapMs, sr, rng, clipData, ref) {
    var list = ids.filter(function (id) { return clipData[id]; }), gaps = [], n = 0;
    list.forEach(function () { var g = Math.round(gapOf(gapMs, rng) / 1000 * sr); gaps.push(g); });
    list.forEach(function (id, i) { n += clipData[id].x.length + gaps[i]; });
    var y = new Float32Array(Math.max(1, n)), pos = 0;
    list.forEach(function (id, i) {
      var d = clipData[id];
      D.addInto(y, d.x, pos, D.db2g(ref - d.lev));
      pos += d.x.length + gaps[i];
    });
    return y;
  }
  /** Bed kind 'seats': each talker reads its own clip list (looping it if it runs short), every clip at the same
      active level; talkers spread round the listener as an integer-sample ITD and a broadband ILD (as 'babble'). */
  function seats(bed, n, sr, stereo, rng, clipData) {
    var list = (bed.seats || []).map(function (s) { return (s || []).filter(function (id) { return clipData[id]; }); }).filter(function (s) { return s.length; });
    var L = new Float32Array(n), R = stereo ? new Float32Array(n) : null, K = list.length;
    for (var k = 0; k < K; k++) {
      var r = D.fork(rng, 'seat' + k), ids = list[k], y = new Float32Array(n), j = 0, first = clipData[ids[0]].x.length;
      var pos = -Math.floor(r.next() * 0.8 * first);                  // a random lead-in: the talker is mid-sentence
      while (pos < n && j < 4000) {
        var d = clipData[ids[j % ids.length]];
        D.addInto(y, d.x, pos, D.db2g(-d.lev));
        pos += d.x.length + Math.round((0.15 + 0.35 * r.next()) * sr);
        j++;
      }
      if (!stereo) { D.addInto(L, y, 0, 1); continue; }
      var az = -180 + 360 * (k + 0.5) / K + (r.next() - 0.5) * 20, itd = Math.round(D.itd(az) * sr), ild = D.db2g(4 * Math.sin(az * Math.PI / 180));
      D.addInto(R, y, Math.max(0, -itd), ild);
      D.addInto(L, y, Math.max(0, itd), 1 / ild);
    }
    return stereo ? [L, R] : [L];
  }
  /** Bed kind 'seats' with each: the talkers' own loops: [{y (mono), az, off (s, where it starts), ms}]. Each list's
      clips at the same active level with 0.15–0.5-s gaps and one after the last clip, so the loop's seam is a pause. */
  function seatLoops(bed, sr, rng, clipData, ltas) {
    var list = (bed.seats || []).map(function (s) { return (s || []).filter(function (id) { return clipData[id]; }); }).filter(function (s) { return s.length; });
    var K = list.length, style = bed.style === 'rev' || bed.style === 'mod' ? bed.style : 'babble', out = [];
    for (var k = 0; k < K; k++) {
      var r = D.fork(rng, 'seat' + k), ids = list[k], gaps = ids.map(function () { return Math.round((0.15 + 0.35 * r.next()) * sr); });
      var n = ids.reduce(function (a, id, i) { return a + clipData[id].x.length + gaps[i]; }, 0), y = new Float32Array(Math.max(1, n)), pos = 0;
      ids.forEach(function (id, i) { var d = clipData[id]; D.addInto(y, style === 'rev' ? D.copy(d.x).reverse() : d.x, pos, D.db2g(-d.lev)); pos += d.x.length + gaps[i]; });
      out.push({ y: y, az: -180 + 360 * (k + 0.5) / K + (r.next() - 0.5) * 20, off: r.next() * y.length / sr });
    }
    if (style === 'mod' && out.length) {
      // as the 'mod' bed (render-prep.js): the envelope rectified and smoothed twice at 16 ms, at unit RMS; one noise
      // for the crowd, each talker reading it from its own place
      var L = out.reduce(function (a, x) { return Math.max(a, x.y.length); }, 1), noise = D.ssn(L, sr, ltas, D.fork(rng, 'noise'), { stereo: false }), a = Math.exp(-1 / (0.016 * sr));
      out.forEach(function (x, k) {
        var y = x.y, e = new Float32Array(y.length), q = 0, pp = 0, i;
        for (i = 0; i < y.length; i++) { var v = y[i] < 0 ? -y[i] : y[i]; q = a * q + (1 - a) * v; pp = a * pp + (1 - a) * q; e[i] = pp; }
        var g = 1 / Math.sqrt(D.meanSquare(e) || 1), sh = Math.floor(k * L / out.length);
        for (i = 0; i < y.length; i++) y[i] = noise[(i + sh) % L] * g * e[i];
      });
    }
    out.forEach(function (x) { x.ms = D.meanSquare(x.y); });
    return out;
  }
  /** The loops' ear gains and delays (the babble's ITD and ILD) and one gain that puts the crowd's power, the mean over
      the ears of the loops' summed powers, at `db` re the reference: the loops gain {itd (samples), ild, g}. */
  function placeSeats(sl, sr, stereo, gainDb) {
    var tot = 0;
    sl.forEach(function (x) {
      x.itd = stereo ? Math.round(D.itd(x.az) * sr) : 0; x.ild = stereo ? D.db2g(4 * Math.sin(x.az * Math.PI / 180)) : 1;
      tot += x.ms * (x.ild * x.ild + 1 / (x.ild * x.ild)) / 2;
    });
    var g = tot > 0 ? D.db2g(gainDb) / Math.sqrt(tot) : 0;
    sl.forEach(function (x) { x.g = g; });
    return sl;
  }
  A.live.build = { playlist: playlist, seats: seats, seatLoops: seatLoops, placeSeats: placeSeats };

  A.live.scene = function (cfg) {
    cfg = (cfg && cfg.audio && cfg.audio.live) || (cfg && cfg.live) || cfg || {};
    var radius = +cfg.radius > 0 ? +cfg.radius : 10, refDist = cfg.refDist || 1, minDist = cfg.minDist || 0.5;
    var spatial = cfg.spatial === 'hrtf' || cfg.spatial === 'ild' ? cfg.spatial : 'mono', tau = (cfg.smoothMs || 60) / 1000;
    var rng = D.rng(cfg.seed == null ? 'live' : cfg.seed), voices = [];
    var balanced = !!(cfg.mix && typeof cfg.mix === 'object');
    var mixNow = balanced ? { snrDb: +cfg.mix.snrDb || 0, lpHz: cfg.mix.lp ? (+cfg.mix.lpHz || 8000) : null } : null;
    if (cfg.target) voices.push({ spec: cfg.target, role: 'target' });
    (cfg.decoys || []).forEach(function (d) { if (d) voices.push({ spec: d, role: 'decoy' }); });
    var c = null, out = null, nodes = [], bedNode = null, bedGain = null, started = false, stopped = false, muted = false;
    var pos = { x: 0, y: 0, h: 0 }, data = null, prep = null, gen = 0, seatNodes = [];
    if (spatial === 'hrtf' && N.hrtfOk == null && N.supported()) { try { N.hrtfLatency(A.assets.sampleRate()); } catch (e) { /* probe later */ } }

    function clipsOf(v) { return v.spec.clips && v.spec.clips.length ? v.spec.clips : [v.spec.clip]; }
    function load() {
      var ids = [];
      voices.forEach(function (v) { ids = ids.concat(clipsOf(v)); });
      if (cfg.bed) ids = ids.concat(cfg.bed.kind === 'seats' ? [].concat.apply([], cfg.bed.seats || []) : P.bedClips(cfg.bed));
      ids = ids.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      return Promise.all(ids.map(function (id) { return P.loadClip(id); }))
        .then(function (list) { var m = {}; list.forEach(function (d) { m[d.id] = d; }); return m; });
    }
    /** The scene's samples (no audio nodes): the bed's channels and each voice's looping buffer. */
    function samples(clipData) {
      var sr = A.assets.sampleRate(), REF = A.ctx.outDb, o = { sr: sr, bed: null, seats: null, voices: [] };
      if (cfg.bed && cfg.bed.kind === 'seats' && cfg.bed.each) {   // the talkers' own loops (Seek's search crowd)
        var sb = cfg.bed, lt = sb.ltas || (ES.data && ES.data.ltas) || null;
        o.seats = placeSeats(seatLoops(sb, sr, D.fork(rng, 'bed'), clipData, lt), sr, spatial !== 'mono', REF + (balanced ? 0 : +sb.db || 0));
      } else if (cfg.bed) { // bed: seamless loop (ssn and pink are periodic by construction; others are crossfaded)
        var b = cfg.bed, kind = b.kind || 'ssn', stereo = spatial !== 'mono', ch, n = +b.loopSec > 0 ? Math.round(+b.loopSec * sr) : 1 << 17;
        if (kind === 'ssn' || kind === 'pink') {
          ch = kind === 'ssn' ? D.ssn(n, sr, b.ltas || (ES.data && ES.data.ltas) || null, D.fork(rng, 'bed'), { stereo: stereo, loop: true })
            : D.pink(n, D.fork(rng, 'bed'), { stereo: stereo, loop: true });
          if (!stereo) ch = [ch];
        } else {
          var xf = Math.round(0.25 * sr);
          ch = kind === 'seats' ? seats(b, n + xf, sr, stereo, D.fork(rng, 'bed'), clipData)
            : P.makeBed(Object.assign({}, b, { fadeMs: 0 }), n + xf, sr, stereo, D.fork(rng, 'bed'), clipData, {}, function () {});
          ch = ch.map(function (x) { return D.makeLoop(x, xf); });
        }
        var ms = D.meanSquare(ch), k = ms > 0 ? D.db2g(REF + (balanced ? 0 : +b.db || 0)) / Math.sqrt(ms) : 0;
        o.bed = ch.map(function (x) { return D.scale(x, k); });
        o.bedOff = D.fork(rng, 'bedoff').next();
      }
      voices.forEach(function (v, i) {
        var y, db = balanced ? 0 : +v.spec.db || 0;
        if (v.spec.clips && v.spec.clips.length) y = playlist(v.spec.clips, v.spec.gapMs, sr, D.fork(rng, 'list' + i), clipData, REF + db);
        else {
          var d = clipData[v.spec.clip], gap = Math.round(((v.spec.gapMs == null ? 600 : +v.spec.gapMs) / 1000) * sr);
          y = new Float32Array(d.x.length + Math.max(0, gap));
          y.set(D.scale(d.x, D.db2g(REF + db - d.lev)));
        }
        o.voices.push({ y: y, offset: D.fork(rng, 'v' + i).next() * y.length / sr });
      });
      return o;
    }
    function prepare() {
      if (!prep) prep = load().then(function (clipData) { data = samples(clipData); return h; }, function (e) { prep = null; throw e; });
      return prep;
    }
    function build() {
      var sr = data.sr;
      nodes = []; bedNode = null; bedGain = null; seatNodes = [];
      out = c.createGain(); out.gain.value = 0; out.connect(A.ctx.master());
      if (data.seats && data.seats.length) {
        var dest = out, stereo = spatial !== 'mono';
        if (balanced) { bedGain = c.createGain(); bedGain.gain.value = 0; bedGain.connect(out); dest = bedGain; }
        data.seats.forEach(function (x) {
          if (!x.buf) { x.buf = N.makeBuffer([x.y], sr); x.len = x.y.length; x.y = null; }   // kept for a later start; the samples go
          var bs = c.createBufferSource(); bs.buffer = x.buf; bs.loop = true;
          if (stereo) {
            var mer = c.createChannelMerger(2), gl = c.createGain(), gr = c.createGain(), dl = c.createDelay(0.05), dr = c.createDelay(0.05);
            gl.gain.value = x.g / x.ild; gr.gain.value = x.g * x.ild; dl.delayTime.value = Math.max(0, x.itd) / sr; dr.delayTime.value = Math.max(0, -x.itd) / sr;
            bs.connect(gl); gl.connect(dl); dl.connect(mer, 0, 0); bs.connect(gr); gr.connect(dr); dr.connect(mer, 0, 1); mer.connect(dest);
          } else { var g1 = c.createGain(); g1.gain.value = x.g; bs.connect(g1); g1.connect(dest); }
          seatNodes.push({ src: bs, off: x.off });
        });
      }
      if (data.bed) {
        var bs = c.createBufferSource(); bs.buffer = N.makeBuffer(data.bed.length === 1 ? [data.bed[0], data.bed[0]] : data.bed, sr); bs.loop = true;
        if (balanced) { bedGain = c.createGain(); bedGain.gain.value = 0; bs.connect(bedGain); bedGain.connect(out); } else bs.connect(out);
        bedNode = bs;
      }
      voices.forEach(function (v, i) {
        var vd = data.voices[i], src = c.createBufferSource(); src.buffer = N.makeBuffer([vd.y], sr); src.loop = true;
        var g = c.createGain(); g.gain.value = 0;
        var pan = null, lp = null, head = src;
        if (balanced && v.role === 'target' && mixNow && mixNow.lpHz) {
          lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.707; lp.frequency.value = mixNow.lpHz;
          src.connect(lp); head = lp;
        }
        head.connect(g);
        if (spatial !== 'mono' && !(balanced && v.role === 'target')) {
          // HRTF only once the probe has shown the panner works (a stuck HRTF panner would be silent here)
          pan = c.createPanner(); pan.panningModel = spatial === 'hrtf' && N.hrtfOk === true ? 'HRTF' : 'equalpower';
          pan.distanceModel = 'inverse'; pan.refDistance = 1; pan.rolloffFactor = 0;
          g.connect(pan); pan.connect(out);
        } else g.connect(out);
        nodes.push({ v: v, src: src, g: g, pan: pan, lp: lp, offset: vd.offset, gain: 0, az: 0, dist: 0 });
      });
    }
    function update(t, immediate) {
      if (balanced) { applyMix(t, immediate); return; }
      nodes.forEach(function (nd) {
        var dx = ((+nd.v.spec.x || 0) - pos.x) * radius, dy = ((+nd.v.spec.y || 0) - pos.y) * radius;
        var dist = Math.max(minDist, Math.sqrt(dx * dx + dy * dy)), g = Math.min(refDist / minDist, refDist / dist);
        var az = Math.atan2(dx, dy) * 180 / Math.PI - pos.h, r = az * Math.PI / 180;
        nd.gain = g; nd.az = ((az % 360) + 540) % 360 - 180; nd.dist = dist;
        if (immediate) nd.g.gain.setValueAtTime(g, t); else nd.g.gain.setTargetAtTime(g, t, tau);
        if (nd.pan) setPos(nd.pan, Math.sin(r), 0, -Math.cos(r), t, immediate ? 0.001 : tau);
      });
    }
    // The balanced mix: the target (and any decoy, at the target's gain) against the bed at a constant total power.
    function applyMix(t, immediate) {
      var gg = A.live.mixGains(mixNow.snrDb);
      nodes.forEach(function (nd) {
        nd.gain = gg.t; nd.az = 0; nd.dist = 0;
        if (immediate) nd.g.gain.setValueAtTime(gg.t, t); else nd.g.gain.setTargetAtTime(gg.t, t, tau);
        if (nd.lp && mixNow.lpHz) { if (immediate) nd.lp.frequency.setValueAtTime(mixNow.lpHz, t); else nd.lp.frequency.setTargetAtTime(mixNow.lpHz, t, tau); }
      });
      if (bedGain) { if (immediate) bedGain.gain.setValueAtTime(gg.b, t); else bedGain.gain.setTargetAtTime(gg.b, t, tau); }
    }
    function fadeTo(v, sec) {
      if (!c || !out) return;
      var t = c.currentTime;
      try { out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(v, t + sec); } catch (e) { /* ignore */ }
    }

    var h = {
      // Start (call from a user gesture or after ES.audio.ctx.unlock()). Resolves when sound is scheduled. After
      // stop(), start() builds new nodes from the same samples.
      start: function () {
        if (started && !stopped) return h.ready;
        started = true; stopped = false; muted = false;
        var my = ++gen;
        c = A.ctx.ensure();
        if (!c) { h.ready = Promise.reject(new Error('Web Audio is not available')); return h.ready; }
        h.ready = prepare().then(function () {
          if (stopped || my !== gen) return h;
          build();
          var t = c.currentTime + 0.05;
          update(t, true);
          if (bedNode) bedNode.start(t, data.bedOff * bedNode.buffer.duration);
          seatNodes.forEach(function (sn) { sn.src.start(t, sn.off); });
          nodes.forEach(function (nd) { nd.src.start(t, nd.offset); });
          out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 0.3);
          return h;
        });
        return h.ready;
      },
      stop: function () {
        if (stopped) return;
        stopped = true;
        if (!c || !out) return;
        var t = c.currentTime, o = out;
        try { o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + 0.25); } catch (e) { /* ignore */ }
        var all = nodes.map(function (n) { return n.src; }).concat(bedNode ? [bedNode] : [], seatNodes.map(function (sn) { return sn.src; }));
        all.forEach(function (s) { try { s.stop(t + 0.3); } catch (e) { /* not started */ } });
        setTimeout(function () { try { o.disconnect(); } catch (e) { /* ignore */ } }, 400);
        out = null; nodes = []; bedNode = null; bedGain = null; seatNodes = [];
      },
      prepare: prepare,
      // Move the listener (field units) and turn the head (degrees clockwise from +y).
      listener: function (x, y, headingDeg) {
        pos.x = +x || 0; pos.y = +y || 0; pos.h = +headingDeg || 0;
        if (c && nodes.length && !balanced) update(c.currentTime, false);
      },
      // The balanced mix (cfg.mix): the target's level over the bed (dB) and, with cfg.mix.lp, the low-pass (Hz).
      mix: function (snrDb, lpHz) {
        if (!balanced) return false;
        mixNow.snrDb = +snrDb || 0;
        if (lpHz != null && +lpHz > 0) mixNow.lpHz = +lpHz;
        if (c && nodes.length && !stopped) applyMix(c.currentTime, false);
        return true;
      },
      // Fade the whole scene out (true) or back in (false) without stopping it.
      mute: function (on) {
        muted = !!on;
        if (started && !stopped && out) fadeTo(muted ? 0 : 1, muted ? 0.12 : 0.2);
      },
      // Target level re the bed (dB) at a field position: db + 20 log10(refDist / dist) - bed db.
      snrAt: function (x, y) {
        if (!cfg.target) return null;
        if (balanced) return mixNow.snrDb;
        var dx = ((+cfg.target.x || 0) - x) * radius, dy = ((+cfg.target.y || 0) - y) * radius;
        var dist = Math.max(minDist, Math.sqrt(dx * dx + dy * dy));
        return (+cfg.target.db || 0) + 20 * Math.log10(refDist / dist) - (cfg.bed ? +cfg.bed.db || 0 : -Infinity);
      },
      state: function () {
        var s = { started: started, stopped: stopped, listener: { x: pos.x, y: pos.y, h: pos.h }, spatial: spatial, prepared: !!data, muted: muted,
          voices: nodes.map(function (n) { return { role: n.v.role, clip: n.v.spec.clip || (n.v.spec.clips || [])[0], gainDb: 20 * Math.log10(n.gain || 1e-9), az: n.az, dist: n.dist }; }) };
        if (balanced) s.mix = { snrDb: mixNow.snrDb, lpHz: mixNow.lpHz, bedDb: bedGain ? 20 * Math.log10(A.live.mixGains(mixNow.snrDb).b) : null };
        if (data) s.sec = { bed: data.bed ? data.bed[0].length / data.sr : 0, target: data.voices[0] ? data.voices[0].y.length / data.sr : 0 };
        // the crowd's own loops (seconds each; together they never line up again within a scene)
        if (data && data.seats) { s.sec.seats = data.seats.map(function (x) { return Math.round((x.y ? x.y.length : x.len) / data.sr * 1000) / 1000; });
          s.seatLen = data.seats.map(function (x) { return x.y ? x.y.length : x.len; }); s.sr = data.sr; }
        return s;
      },
      ready: null
    };
    return h;
  };
})(typeof window !== 'undefined' ? window : globalThis);
