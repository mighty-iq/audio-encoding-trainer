/* Earshot trial renderer: ES.audio.render(spec, {seed}) -> Promise<{buffer, report}> (CONTRACTS §4/§5) and
   ES.audio.play(buffer) -> {stop, ended}. Every part's direct sound, its room sound and every bed become separate
   stereo stems; each stem is calibrated by measurement, so the levels asked for are the levels delivered.
   Levels (dB, active speech level for parts, RMS over the target's span for beds) are re the reference, where the
   target is 0, measured at the ears (mean of both ears' power). In a room (levels 'ear', the default) each part's
   direct + room sound arrives at its db and the room only sets DRR = 20 log10(dc / dist) (6 dB less per doubling)
   and the colour; with levels 'source' a part's db holds at 1 m and its direct sound falls 6 dB per doubling while
   the room sound stays constant. The mix is set to out.db (active level) and limited to peaks <= -1 dBFS.
   1.2 (CONTRACTS-v1.2 §2.1-§2.2; render-events.js): spec.audio.events, changes, lead, react and part.lean take the
   dynamic path: sudden events as their own stem, the talkers' pauses and raise, swells, joins, walks and jumps, added
   as one layer after the normalisation and the limiter; without those fields nothing changes (1.1 bit for bit).
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp, P = A.prep, N = A.native;
  // Every active level is measured as if followed by silence (as the listener hears it once playback ends), so a
  // clip's level alone, inside a stem and inside the mix agree however close it ends to the end of the trial.
  var TAIL = { tail: D.SOURCE_TAIL };

  function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  function r2(x) { return x == null || !isFinite(x) ? null : Math.round(x * 100) / 100; }
  function mark(c, k) { var t = now(); c.tm[k] = Math.round((t - c.tl) * 10) / 10; c.tl = t; }
  function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }

  A.render = function (spec, opts) {
    var t0 = now();
    return Promise.resolve().then(function () { return run(spec || {}, opts || {}, t0); });
  };
  A.render.hrirWaitMs = 1500; // longest a trial waits for the HRIR table before using the head model instead
  // Clip ids a spec needs (for ES.audio.assets.preload ahead of the trial).
  A.render.clips = function (spec) {
    var a = (spec && spec.audio) || spec || {}, ids = [];
    (a.parts || []).forEach(function (p) { if (p && p.clip) ids.push(p.clip); });
    (a.beds || []).forEach(function (b) { if (b) ids = ids.concat(P.bedClips(b)); });
    if (a.room && a.room.ir) ids = ids.concat(a.room.ir);
    // 1.2 (A2, B1): joining parts, the events' clips
    var ch = a.changes || (spec && spec.changes), ev = a.events || (spec && spec.events);
    (Array.isArray(ch) ? ch : []).forEach(function (c) { if (c && c.kind === 'join' && c.part && c.part.clip) ids.push(c.part.clip); });
    (Array.isArray(ev) ? ev : []).forEach(function (e) { if (e && A.events) ids = ids.concat(A.events.clipsOf(e, a)); });
    return uniq(ids);
  };

  function run(spec, opts, t0) {
    var a = spec.audio || spec, warnings = [], warn = function (m) { if (warnings.indexOf(m) < 0) warnings.push(m); };
    var seed = opts.seed != null ? opts.seed : spec.seed != null ? spec.seed : 1, rng = D.rng(seed);
    var sr = A.assets.sampleRate(), spatial = a.spatial === 'hrtf' || a.spatial === 'ild' ? a.spatial : 'mono';
    if (spatial === 'hrtf' && !N.supported()) { spatial = 'ild'; warn('no OfflineAudioContext: ild used'); }
    var outDb = a.out && a.out.db != null ? +a.out.db : A.ctx.outDb, room = P.roomInfo(a.room);
    var parts = (a.parts || []).filter(function (p) { return p && p.clip; }), beds = (a.beds || []).filter(Boolean);
    // 1.2: events, changes, lead (render-events.js); null for a 1.1 spec, which then takes none of the new paths
    var dyn = P.dynOf ? P.dynOf(a, spec) : null, more = [];
    if (dyn) { parts = parts.concat(P.joinParts(dyn)); more = P.dynClips(a, dyn, seed); }
    var partIds = parts.map(function (p) { return p.clip; });
    // HRTF: the browser's panner captured once as an HRIR table (render-native.js); without it, the ILD head model
    var hrir = spatial === 'hrtf' ? Promise.race([
      N.hrirTable(sr).then(null, function (e) { warn('HRTF unavailable (' + (e && e.message || e) + '); ITD/ILD head model used'); return null; }),
      new Promise(function (r) { setTimeout(function () { r('late'); }, A.render.hrirWaitMs); })
    ]).then(function (t) { if (t === 'late') { warn('HRTF not ready yet (call ES.audio.warm() at start-up); ITD/ILD head model used'); return null; } return t; }) : null;
    var ids = A.render.clips(dyn ? spec : a);
    if (dyn) ids = uniq(ids.concat(partIds, more));
    return Promise.all(ids.map(function (id) {
      return P.loadClip(id).then(null, function (e) { if (partIds.indexOf(id) >= 0) throw e; warn(String(e && e.message || e)); return null; });
    }).concat(hrir ? [hrir] : [])).then(function (list) {
      var clipData = {}, table = hrir ? list.pop() : null;
      list.forEach(function (d) { if (d) clipData[d.id] = d; });
      if (spatial === 'hrtf' && !table) spatial = 'ild';
      var c = { seed: seed, rng: rng, sr: sr, spatial: spatial, outDb: outDb, room: room, warn: warn, opts: opts, tm: {}, tl: t0, hrir: table, dyn: dyn, spec: spec };
      mark(c, 'load');
      return mixdown(a, parts, beds, clipData, c);
    }).then(function (res) {
      res.report.ms = Math.round(now() - t0);
      res.report.warnings = warnings;
      return res;
    });
  }

  function mixdown(a, parts, beds, clipData, c) {
    var sr = c.sr, room = c.room, REF = P.REF, warn = c.warn;
    var labels = P.labels(parts, function (p) { return (p.role || 'target') + ':' + p.clip; });
    // 0. the room model first: a measured room (room.ir) sets the default distance and the critical distance
    var useRoom = !!room && (parts.some(function (p) { return p.room; }) || beds.some(function (b) { return b.room; }));
    var model = useRoom ? P.roomModel(room, sr, clipData, warn) : null;
    // 1. sources: live movement (D9, render-live.js), fx, then scaled to the working level REF (active level)
    var srcs = parts.map(function (p, i) {
      var d = clipData[p.clip], rng = D.fork(c.rng, 'part:' + labels[i]), lv = null, x = d.x, fx = p.fx, lj = p.live ? JSON.stringify(p.live) : '';
      if (p.live) { lv = P.live(d, p, sr, D.fork(rng, 'live'), warn, c.seed + '|' + labels[i] + '|' + lj); x = lv.y; fx = P.remapFx(p.fx, lv.map, sr); }
      var key = fx && fx.length ? c.seed + '|' + labels[i] + '|' + JSON.stringify(fx) + (lv ? '|' + lj : '') : null;
      var y = P.applyFx(x, sr, fx, rng, warn, key), lev = key ? D.activeDb(y, sr, TAIL) : lv ? lv.lev : d.lev;
      if (!(lev > D.FLOOR_DB + 1)) { warn('silent part ' + p.clip); lev = REF; }
      var inRoom = !!(room && p.room), dist = inRoom ? (p.dist != null ? Math.max(0.1, +p.dist) : room.dist) : null;
      var s = { p: p, i: i, role: p.role || 'target', u: D.scale(y, D.db2g(REF - lev)), at: Math.max(0, Math.round((+p.at || 0) * sr)),
        inRoom: inRoom, dist: dist, db: +p.db || 0, lv: lv, x0: d.x };
      if (lv && lv.yRoom && inRoom) { // swell.direct: the room sound takes the voice without the swell
        var yr = P.applyFx(lv.yRoom, sr, fx, rng, warn, key && key + '|room');
        s.uRoom = D.scale(yr, D.db2g(REF - D.activeDb(yr, sr, TAIL)));
      }
      return s;
    });
    // 1.2: joins and walks, event stems and the talkers' pauses (render-events.js) change the sources' times
    if (c.dyn) { P.dynPrep(srcs, a, clipData, c, model); mark(c, 'events'); }
    var contentEnd = 0;
    srcs.forEach(function (s) { contentEnd = Math.max(contentEnd, s.at + s.u.length); });
    var tail = useRoom ? Math.round(Math.min(1.0, 0.5 * room.rt60) * sr) : 0;
    var len = a.dur ? Math.max(1, Math.round(a.dur * sr)) : Math.max(Math.round(0.5 * sr), contentEnd + tail + Math.round(0.15 * sr));
    if (c.dyn) len = Math.max(len, contentEnd + tail + Math.round(0.15 * sr)); // a pause never cuts the speech
    // target span (for bed levels and the report)
    var tA = Infinity, tB = 0, targetDb = 0, haveTarget = false;
    // (1.2 M7, RV12-code L6: a talker's pauses do not widen the span the beds are calibrated over: their level re the
    // target is the one the trial has without the pauses, even where a bed ends with the trial's own length)
    var insOf = function (s) { var t = 0; (s.ins || []).forEach(function (q) { t += q.n; }); return t; };
    srcs.forEach(function (s) { if (s.role === 'target') { if (!haveTarget) targetDb = s.db; haveTarget = true; tA = Math.min(tA, s.at); tB = Math.max(tB, s.at + s.u.length - insOf(s)); } });
    if (!haveTarget) { tA = 0; tB = len; } else tB = Math.min(tB, len);
    mark(c, 'fx');
    // 2. stems
    var stems = [], jobs = [], roomIn = [], stereo = c.spatial !== 'mono';
    srcs.forEach(function (s) {
      var dir = s.u, airLoss = 0, distDb = 0;
      if (s.inRoom) {
        distDb = 20 * Math.log10(1 / s.dist);
        // air absorption of the direct path; a measured response already holds its own path up to distM (D3)
        var ac = D.airCoefs(room.distM != null ? Math.max(0, s.dist - room.distM) : s.dist, sr);
        if (ac) { dir = D.filter(s.u, ac); airLoss = D.p2db(D.energy(s.u)) - D.p2db(D.energy(dir)); }
      }
      var st = { kind: 'dir', src: s, role: s.role, eIn: D.energy(dir), airLoss: airLoss,
        want: s.db + (room && room.levels === 'source' ? distDb : 0) };
      st.dirIn = dir;
      stems.push(st); s.dirStem = st;
      if (s.inRoom) { // room sound of this part: reverberated below with every other room source in one batch
        var rv = { kind: 'rev', src: s, role: s.role, dir: st, ch: null };
        roomIn.push({ x: s.uRoom || s.u, max: len - s.at, done: function (w) { var rL = D.place(len, w[0], s.at); rv.ch = [rL, c.spatial === 'mono' ? rL : D.place(len, w[1], s.at)]; } });
        stems.push(rv); s.revStem = rv;
      }
    });
    // 3. native pass (HRTF) starts first, so the audio thread renders while the JS work below runs
    var nat = jobs.length ? N.run(jobs, len, sr).catch(function (e) { // an engine that refuses HRTF must not lose the trial
      warn('HRTF pass failed (' + (e && e.message || e) + '); ITD/ILD head model used');
      return jobs.map(function () { return null; });
    }) : Promise.resolve([]);
    stems.forEach(function (st) {
      if (!st.dirIn) return;
      var s = st.src, dir = st.dirIn;
      if (s.walk) st.ch = P.walkStem(s, dir, len, c); // 1.2 A2: someone walks past (headphones)
      else if (c.spatial === 'hrtf') { // kernels start HRIR_PRE samples before the arrival
        var hk = D.convStereo(dir, c.hrir.get(+s.p.az || 0)), at0 = s.at - c.hrir.pre;
        st.ch = [D.place(len, hk[0], at0), D.place(len, hk[1], at0)];
      } else if (c.spatial === 'ild') { var lr = D.hrtfLite(dir, sr, +s.p.az || 0); st.ch = [D.place(len, lr[0], s.at), D.place(len, lr[1], s.at)]; }
      else { var m = D.place(len, dir, s.at); st.ch = [m, m]; }
      st.dirIn = null;
    });
    var extra = {};
    if (beds.some(function (b) { return (b.kind || 'ssn') === 'ssn' && (b.from === 'target' || b.from === 'parts'); })) {
      var tl = [], pl = [];
      srcs.forEach(function (s) { var l = D.ltasOf(s.u, sr); pl.push(l); if (s.role === 'target') tl.push(l); });
      extra.targetLtas = D.ltasMean(tl.length ? tl : pl); extra.partsLtas = D.ltasMean(pl);
    }
    var bedLabels = P.labels(beds, function (b) { return 'bed:' + (b.kind || 'ssn'); });
    beds.forEach(function (b, j) {
      var inRoom = !!(room && b.room), kind = b.kind || 'ssn', br = D.fork(c.rng, bedLabels[j]);
      var jit = b.jitterDb ? (2 * D.fork(br, 'jitter').next() - 1) * Math.abs(+b.jitterDb || 0) : 0; // A1: level jitter
      var st = { kind: 'bed', role: 'bed', bed: b, want: targetDb + (+b.db || 0) + jit, info: { jitter: Math.round(jit * 100) / 100 } };
      if (inRoom && kind !== 'ssn' && kind !== 'pink') { // babble, ambience, mod, rev: reverberate the dry (mono) bed
        var dry = P.makeBed(b, len, sr, false, br, clipData, extra, warn, null, st.info)[0];
        roomIn.push({ x: dry, max: len, done: function (w) {
          var fd = Math.round(0.05 * sr), l = D.fade(w[0].slice(0, len), 0, fd), r = c.spatial === 'mono' ? l : D.fade(w[1].slice(0, len), 0, fd);
          st.ch = [l, r];
        } });
      } else { // ssn and pink in a room are coloured by the room's spectrum inside makeBed
        var ch = P.makeBed(b, len, sr, stereo, br, clipData, extra, warn, inRoom ? model : null, st.info);
        st.ch = ch.length === 1 ? [ch[0], ch[0]] : ch;
      }
      stems.push(st);
    });
    if (roomIn.length) {
      var wet = D.reverbMany(roomIn.map(function (r) { return r.x; }), model, roomIn.map(function (r) { return r.max; }));
      roomIn.forEach(function (r, k) { r.done(wet[k]); });
    }
    mark(c, 'stems');
    return nat.then(function (out) {
      mark(c, 'native');
      stems.forEach(function (st) {
        if (st.job == null) return;
        st.ch = out[st.job];
        if (st.eIn > 0 && !(st.ch && D.energy(st.ch) > 0)) { // HRTF gave silence or failed: light head model
          var j = jobs[st.job], lr = D.hrtfLite(j.input, sr, j.az);
          st.ch = [D.place(len, lr[0], j.at), D.place(len, lr[1], j.at)];
          warn('HRTF panner produced no output; ITD/ILD head model used');
        }
      });
      return finish(stems, srcs, len, tA, tB, c, room);
    });
  }

  function finish(stems, srcs, len, tA, tB, c, room) {
    var sr = c.sr, REF = P.REF, i;
    // 4. calibration by measurement. Direct sound in mono: the source sits at REF - airLoss, so the gain is the
    // wanted level. Spatialised (ild, hrtf): the active level of the stereo stem is measured.
    stems.forEach(function (st) {
      if (st.kind !== 'dir') return;
      if (c.spatial === 'mono') { st.g = st.eIn > 0 ? D.db2g(st.want) : 0; return; }
      if (st.src.inRoom && room.levels === 'ear') { // only a first guess: direct + room sound are measured below
        var eo = D.energy(st.ch); st.g = eo > 0 && st.eIn > 0 ? D.db2g(st.want - 10 * Math.log10(eo / st.eIn)) : 0; return;
      }
      // (1.2 M7, RV12-code L6: measured without the talker's pauses, whose silences and their hangover would read low)
      var lv = D.activeDb(c.dyn && P.depause ? P.depause(st.ch, st.src) : st.ch, sr, TAIL);
      st.g = lv > D.FLOOR_DB + 1 ? D.db2g(REF + st.want - st.airLoss - lv) : 0;
    });
    // Room sound: energy re the direct sound without air absorption = (dist / dc)^2, i.e. DRR = 20 log10(dc / dist).
    stems.forEach(function (st) {
      if (st.kind === 'rev') {
        var s = st.src, eDir = D.energy(st.dir.ch) * st.dir.g * st.dir.g * Math.pow(10, st.dir.airLoss / 10);
        var eRev = D.energy(st.ch);
        st.g = eRev > 0 ? Math.sqrt(eDir * Math.pow(s.dist / room.dc, 2) / eRev) : 0;
        st.drrDb = 20 * Math.log10(room.dc / s.dist);
      } else if (st.kind === 'bed') {
        crest(st, sr);
        var ms = D.meanSquare(st.ch, tA, tB);
        st.g = ms > 0 ? D.db2g(REF + st.want) / Math.sqrt(ms) : 0;
      }
    });
    // Parts in the room: measure direct + room sound together; with levels 'ear' scale both to the part's db.
    srcs.forEach(function (s) {
      var d = s.dirStem, r = s.revStem;
      if (!r) { s.rxRel = d.g ? d.want - d.airLoss : D.FLOOR_DB; return; }
      var SL = new Float32Array(len), SR = new Float32Array(len);
      D.addInto(SL, d.ch[0], 0, d.g); D.addInto(SR, d.ch[1], 0, d.g); D.addInto(SL, r.ch[0], 0, r.g); D.addInto(SR, r.ch[1], 0, r.g);
      var lv = D.activeDb(c.dyn && P.depause ? P.depause([SL, SR], s) : [SL, SR], sr, TAIL);
      if (room.levels === 'ear' && lv > D.FLOOR_DB + 1) { var k = D.db2g(REF + s.db - lv); d.g *= k; r.g *= k; s.rxRel = s.db; }
      else s.rxRel = lv - REF;
    });
    mark(c, 'calib');
    // 5. mix
    var L = new Float32Array(len), R = new Float32Array(len);
    stems.forEach(function (st) { if (st.g) { D.addInto(L, st.ch[0], 0, st.g); D.addInto(R, st.ch[1], 0, st.g); } });
    // 6. output level, limiter, hard ceiling (a numerical guard only)
    var lev = c.dyn && c.dyn.pauses.length ? P.dynMixLevel([L, R], c, stems, srcs, room, c.spec && c.spec.audio ? c.spec.audio : c.spec) : D.activeDb([L, R], sr, TAIL), G = lev > D.FLOOR_DB + 1 ? D.db2g(c.outDb - lev) : 1;
    D.scaleInPlace(L, G); D.scaleInPlace(R, G);
    c.mixLev = lev;
    var lim = D.limiterGain([L, R], sr, { ceilDb: -1, lookMs: 5, relMs: 80 });
    if (lim.gain && lim.reductionDb < -0.3) { // limiting moved levels: restore each stem's level relative to the target
      var ch0 = rebalance(stems, lim.gain, tA, tB);
      if (ch0) {
        c.rebalanced = true;
        L.fill(0); R.fill(0);
        stems.forEach(function (st) { if (st.g) { D.addInto(L, st.ch[0], 0, st.g * G); D.addInto(R, st.ch[1], 0, st.g * G); } });
        lim = D.limiterGain([L, R], sr, { ceilDb: -1, lookMs: 5, relMs: 80 });
      }
    }
    D.applyGain([L, R], lim.gain);
    // 1.2 B2: events, the talkers' raise and swells/jumps as one layer on the finished mix, lowered where needed
    if (c.dyn) { P.dynLayer([L, R], stems, len, c, G, lim); mark(c, 'layer'); }
    var ceil = D.db2g(-1);
    for (i = 0; i < len; i++) {
      if (L[i] > ceil) L[i] = ceil; else if (L[i] < -ceil) L[i] = -ceil;
      if (R[i] > ceil) R[i] = ceil; else if (R[i] < -ceil) R[i] = -ceil;
    }
    mark(c, 'mix');
    var res = { buffer: N.makeBuffer([L, R], sr), report: makeReport(stems, srcs, len, tA, tB, c, room, G, lim, [L, R]) };
    mark(c, 'report');
    res.report.tm = c.tm;
    if (c.opts.stems) res.stems = roleStems(stems, len, G, lim.gain);
    if (c.opts.stems === 'all') res.stemList = stems.filter(function (st) { return st.g; }).map(function (st) {
      var ch = [D.scale(st.ch[0], st.g * G), D.scale(st.ch[1], st.g * G)];
      D.applyGain(ch, lim.gain);
      return { kind: st.kind, role: st.role, clip: st.src ? st.src.p.clip : st.bed.kind, ch: ch };
    });
    var lo = c.dyn && c.dyn.layerOut; // 1.2: the layer's two parts, so that every stem list still sums to the mix
    if (lo && c.opts.stems) {
      res.stems.event = lo.event; if (lo.delta) res.stems.delta = lo.delta;
      if (res.stemList) { res.stemList.push({ kind: 'event', role: 'event', clip: 'events', ch: lo.event }); if (lo.delta) res.stemList.push({ kind: 'delta', role: 'delta', clip: 'changes', ch: lo.delta }); }
    }
    if (c.dyn && A.coping && A.coping.keep) A.coping.keep(c, [L, R], stems, len, G, lim, res.report);
    return res;
  }

  /* Beds may carry transients (dishes, doors) far above their RMS; at a fixed output level those would drive the
     output limiter and shift the SNR. So each bed's peaks are held at most CREST_DB above its own RMS first (linked
     look-ahead limiter), and the bed is calibrated after that. Gaussian beds (ssn, pink, babble) are rarely touched. */
  var CREST_DB = 15;
  function crest(st, sr) {
    var same = st.ch[0] === st.ch[1], ch = same ? [st.ch[0]] : st.ch, copied = false, total = 0;
    for (var pass = 0; pass < 4; pass++) { // cutting transients lowers the RMS, so repeat until the ceiling holds
      var rms = D.rmsDb(ch);
      if (D.peakDb(ch) <= rms + CREST_DB + 0.3) break;
      var lim = D.limiterGain(ch, sr, { ceilDb: rms + CREST_DB, lookMs: 3, relMs: 40 });
      if (!lim.gain) break;
      if (!copied) { ch = ch.map(function (x) { return new Float32Array(x); }); copied = true; } // may be shared (mono)
      D.applyGain(ch, lim.gain);
      total = Math.min(total, lim.reductionDb);
    }
    if (copied) st.ch = same ? [ch[0], ch[0]] : ch;
    st.crestDb = total;
  }

  // Level change the limiter causes on each stem (energy over its window); scale stems so the changes match the
  // target's. Returns true when anything was adjusted.
  function rebalance(stems, gain, tA, tB) {
    var ref = null, e0 = 0, e1 = 0, ch = false;
    stems.forEach(function (st) {
      if (!st.g) return;
      var a = st.kind === 'bed' ? tA : 0, b = st.kind === 'bed' ? tB : null;
      var pre = D.meanSquare(st.ch, a, b), post = D.meanSquareGained(st.ch, gain, a, b);
      st.limDb = pre > 0 && post > 0 ? 10 * Math.log10(post / pre) : 0;
      if (st.role === 'target') { e0 += pre * st.g * st.g; e1 += post * st.g * st.g; }
    });
    ref = e0 > 0 ? 10 * Math.log10(e1 / e0) : 0;
    stems.forEach(function (st) { st.g0 = st.g; if (st.g && Math.abs(st.limDb - ref) > 0.02) { st.g *= D.db2g(ref - st.limDb); ch = true; } });
    return ch;
  }

  function makeReport(stems, srcs, len, tA, tB, c, room, G, lim, mix) {
    var sr = c.sr, REF = P.REF, gdb = 20 * Math.log10(G);
    function limDbOf(list) { // level change from rebalancing and the limiter on a group of stems (energy ratio)
      var e0 = 0, e1 = 0;
      list.forEach(function (st) {
        if (!st || !st.g) return;
        var g0 = st.g0 == null ? st.g : st.g0, ms = D.meanSquare(st.ch);
        e0 += ms * g0 * g0; e1 += (lim.gain ? D.meanSquareGained(st.ch, lim.gain) : ms) * st.g * st.g;
      });
      return e0 > 0 && (lim.gain || c.rebalanced) ? 10 * Math.log10(e1 / e0) : 0;
    }
    var parts = srcs.map(function (s) {
      var rel = s.rxRel + limDbOf([s.dirStem, s.revStem]);
      return { role: s.role, clip: s.p.clip, db: r2(rel), abs: REF + gdb + rel, dist: s.dist,
        drrDb: s.revStem ? r2(s.revStem.drrDb) : null, airDb: s.dirStem.airLoss ? r2(-s.dirStem.airLoss) : 0 };
    });
    var crestDb = 0;
    stems.forEach(function (st) { if (st.kind === 'bed' && st.crestDb < crestDb) crestDb = st.crestDb; });
    // the target: measured directly on its summed stems (the most important number)
    var tLev = null, tg = srcs.filter(function (s) { return s.role === 'target'; });
    if (tg.length === 1 && !lim.gain && !c.rebalanced) tLev = REF + gdb + tg[0].rxRel; // set by measurement at calibration
    else if (tg.length) {
      var TL = new Float32Array(len), TR = new Float32Array(len);
      stems.forEach(function (st) { if (st.src && st.src.role === 'target' && st.g) { D.addInto(TL, st.ch[0], 0, st.g * G); D.addInto(TR, st.ch[1], 0, st.g * G); } });
      D.applyGain([TL, TR], lim.gain);
      // (1.2 M7, RV12-code L6: where a talker paused, each target part is measured without its pauses, so the level is
      // the speech's and not its silences' and their hangover's)
      if (c.dyn && P.depause && tg.some(function (s) { return s.ins && s.ins.length; })) {
        var parts = [], tl = 0;
        stems.forEach(function (st) {
          if (!(st.src && st.src.role === 'target' && st.g)) return;
          var ch = [D.scale(st.ch[0], st.g * G), D.scale(st.ch[1], st.g * G)];
          if (lim.gain) D.applyGain(ch, lim.gain);
          ch = P.depause(ch, st.src); tl = Math.max(tl, ch[0].length); parts.push(ch);
        });
        TL = new Float32Array(tl); TR = new Float32Array(tl);
        parts.forEach(function (ch) { D.addInto(TL, ch[0], 0, 1); D.addInto(TR, ch[1], 0, 1); });
      }
      tLev = D.activeDb([TL, TR], sr, TAIL);
    }
    var mk = parts.filter(function (p) { return p.role === 'masker'; }), mMax = null, mSum = 0;
    mk.forEach(function (p) { mMax = mMax == null ? p.abs : Math.max(mMax, p.abs); mSum += Math.pow(10, p.abs / 10); });
    var bedMs = 0, nb = 0;
    stems.forEach(function (st) { if (st.kind === 'bed' && st.g) { bedMs += D.meanSquareGained(st.ch, lim.gain, tA, tB) * st.g * st.g * G * G; nb++; } });
    var bedDb = nb ? D.p2db(bedMs) : null, t0 = srcs.filter(function (s) { return s.role === 'target' && s.inRoom; })[0];
    var rep = {
      snrDb: tLev != null && bedDb != null ? r2(tLev - bedDb) : null,       // target active level vs beds' RMS
      tmrDb: tLev != null && mMax != null ? r2(tLev - mMax) : null,        // vs the loudest masker
      tmrAllDb: tLev != null && mk.length ? r2(tLev - D.p2db(mSum)) : null, // vs all maskers together
      outDb: r2(c.baseOutDb != null ? c.baseOutDb : D.activeDb(mix, sr, TAIL)), peakDb: r2(D.peakDb(mix)), limitDb: r2(lim.reductionDb), bedCrestDb: r2(crestDb),
      targetDb: r2(tLev), bedDb: r2(bedDb), // dBFS at the output
      mixDb: r2(c.mixLev),                  // the mix's active level before the output gain (1.2 M7: with pauses, rebuilt without them)
      drrDb: t0 ? r2(20 * Math.log10(room.dc / t0.dist)) : null, dc: room ? r2(room.dc) : null,
      rt60: room ? r2(room.rt60) : null, levels: room ? room.levels : null,
      dur: r2(len / sr), span: [tA / sr, tB / sr], sr: sr, spatial: c.spatial, seed: c.seed,
      // 1.1 (CONTRACTS-v1.1 §4): each part's start and length (s), its words (trial time, level offset from live
      // movement) and what its live movement drew; each bed as delivered (db re the target, measured)
      parts: parts.map(function (p, k) {
        var s = srcs[k];
        return { role: p.role, clip: p.clip, db: p.db, dist: p.dist, drrDb: p.drrDb, airDb: p.airDb, at: r2(s.at / sr), dur: r2(s.u.length / sr),
          words: s.wordsFinal || P.partWords(s.p, s.x0, sr, s.lv, s.at / sr), live: s.lv ? s.lv.info : undefined };
      }),
      beds: stems.filter(function (st) { return st.kind === 'bed'; }).map(function (st) {
        var ms = st.g ? D.meanSquareGained(st.ch, lim.gain, tA, tB) * st.g * st.g * G * G : 0, o = { kind: st.bed.kind || 'ssn', id: null, offset: null, tilt: 0 };
        for (var key in st.info) o[key] = st.info[key];
        o.db = tLev != null && ms > 0 ? r2(D.p2db(ms) - tLev) : null;
        return o;
      })
    };
    // 1.1 D3: a measured room's own measures (render-prep.js roomModel): {ids, from: 'manifest'|'response', rt60, edt,
    // drr (dB at dist, the distance it was measured at, m; null if unknown), c50, size, name}; drrDb above is the
    // delivered DRR of the target at its distance
    if (room && room.measured) rep.ir = JSON.parse(JSON.stringify(room.measured));
    if (c.dyn) P.dynReport(rep, srcs, len, c); // 1.2 (contract §2.1-§2.2): words, events, changes, lead, pauses, layer
    return rep;
  }

  // Stems summed by role at the final scale, limiter included: {target:[L,R], masker:[L,R], bed:[L,R], ...}.
  function roleStems(stems, len, G, gain) {
    var out = {};
    stems.forEach(function (st) {
      if (!st.g) return;
      var o = out[st.role] || (out[st.role] = [new Float32Array(len), new Float32Array(len)]);
      D.addInto(o[0], st.ch[0], 0, st.g * G); D.addInto(o[1], st.ch[1], 0, st.g * G);
    });
    Object.keys(out).forEach(function (k) { D.applyGain(out[k], gain); });
    return out;
  }

  // Build caches ahead of the first trial (no gesture needed): the HRIR table for 'hrtf' and the FFT tables.
  // Resolves {hrtf: true|false}; call once after start-up (e.g. after ES.audio.ctx.unlock()).
  A.warm = function () {
    var sr;
    try { sr = A.assets.sampleRate(); } catch (e) { return Promise.resolve({ hrtf: false, error: String(e && e.message || e) }); }
    D.reverb(new Float32Array(sr), D.roomModel(sr, { rt60: 0.5, size: 'small', seed: 'warm' })); // JIT and FFT tables
    if (!N.supported()) return Promise.resolve({ hrtf: false });
    return N.hrirTable(sr).then(function () { return { hrtf: true }; }, function (e) { return { hrtf: false, error: String(e && e.message || e) }; });
  };

  // ---- playback (one trial buffer at a time) ----
  /* A 16 kHz buffer on a 48 kHz device: browsers resample buffers on the fly (Chrome by linear interpolation, which
     leaves faint images above 8 kHz), so when the device rate is an integer multiple the buffer is upsampled once
     here (windowed sinc) and cached per buffer. opts.hq === false skips this. */
  var hqCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function forDevice(buffer, c, opts) {
    var k = c.sampleRate / buffer.sampleRate;
    if (opts.hq === false || !(k > 1.5) || Math.abs(k - Math.round(k)) > 1e-9 || k > 6) return buffer;
    var hit = hqCache && hqCache.get(buffer);
    if (hit) return hit;
    var chs = [];
    for (var i = 0; i < buffer.numberOfChannels; i++) chs.push(D.upsampleInt(buffer.getChannelData(i), Math.round(k)));
    var up = c.createBuffer(chs.length, chs[0].length, c.sampleRate);
    for (i = 0; i < chs.length; i++) { if (up.copyToChannel) up.copyToChannel(chs[i], i); else up.getChannelData(i).set(chs[i]); }
    if (hqCache) hqCache.set(buffer, up);
    return up;
  }
  var current = null;
  A.play = function (buffer, opts) {
    opts = opts || {};
    var c = A.ctx.ensure(), settle, ended = new Promise(function (res) { settle = res; });
    if (!c || !buffer) { settle({ ok: false, reason: c ? 'no-buffer' : 'no-audio' }); return { stop: function () {}, ended: ended, duration: 0 }; }
    if (current && opts.exclusive !== false) current.stop();
    var src = c.createBufferSource(), done = false, wd = null, h;
    try { buffer = forDevice(buffer, c, opts); } catch (e) { /* keep the original buffer */ }
    src.buffer = buffer;
    src.connect(A.ctx.master());
    function fin(r) { if (done) return; done = true; if (wd) clearTimeout(wd); if (current === h) current = null; settle(r); }
    src.onended = function () { fin({ ok: true }); };
    var when = c.currentTime + (opts.delay == null ? 0.04 : Math.max(0, opts.delay));
    src.start(when);
    // a suspended context never fires onended: resolve anyway shortly after the expected end
    wd = setTimeout(function () { fin({ ok: false, reason: 'timeout', state: c.state }); }, (buffer.duration + 2.5) * 1000);
    h = { stop: function () { try { src.stop(); } catch (e) { /* already stopped */ } fin({ ok: true, stopped: true }); },
      ended: ended, startTime: when, duration: buffer.duration };
    current = h;
    return h;
  };
  A.stop = function () { if (current) current.stop(); };
})(typeof window !== 'undefined' ? window : globalThis);
