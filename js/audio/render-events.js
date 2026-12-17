/* Earshot render: the 1.2 dynamic scene (contract docs/dev/CONTRACTS-v1.2.md §2.1-§2.2; plan docs/dev/PLAN-v1.2.md
   A1, A2, B1-B3, B6; research docs/research/v1.2/R18-sudden-events.md §4.3, §5.1, §8.3-§8.6 and R20-variation.md
   V1-V4). render.js calls these only when a spec sets events, changes, lead or lean, so a 1.1 spec renders as before.
   - A1 lead: the engine places the parts (requests.md, engine12 2026-12-10 22:14); the report says what was delivered.
   - A2 changes: join (a masker part starts at `at`), walk (a part's azimuth moves, headphones only), swell (the masker
     bus rises), jump (the beds rise and stay).
   - B1/B2 events: each event is its own stem, levelled after the mix is normalised (db = its loudest 0.4 s re the
     target voice's active level as delivered: R18 §5.1, DECISIONS 2026-12-17 17:37 UTC; until 1.2's fix round it was re
     the mix), peaks at most P.EVENT.peakDbfs and P.EVENT.overMix over the mix (ceilings). Events, the talkers' raise and
     the swell/jump rises form one layer added after the mix's normalisation and limiter; where the sum would pass
     the ceiling, only the layer is lowered (D.duckGain), so the speech is never pushed down by an event and the
     limiter never acts because of one.
   - B6 talker reaction: while the events are more than react.pauseAbove dB over the mix, every talker pauses at its
     next word boundary and resumes when they fall below (at most react.maxPause s); below that the talkers rise by
     react.raise dB per dB with the Lombard tilt. A jump makes talkers louder but never pauses them (the noise stays).
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp, P = A.prep = A.prep || {};

  // B2 (contract §2.2; R18 §5.1, §8.3): peak cap, db range, the loudest window; `endDb`: an event has ended once its
  // short-term level stays more than 20 dB under the mix (ours); `after`: words up to 2 s after the end (contract).
  P.EVENT = { peakDbfs: -5, overMix: 15, dbMin: -10, dbMax: 15, win: 0.4, endDb: -20, cutFade: 0.1, ceilDb: -1, after: 2 };
  // B6 (contract §2.2 defaults; R18 §4.3, §8.6). resumeLag, hyst, quiet, win and smooth are ours. tiltPerDb from R13
  // §1.4 (Graetzer 2017: +1.75 dB of 1-4 kHz balance with about 9 dB more level). who: 'all' pauses and raises every
  // talker (maskers too, so the scene after a pause is the scene before it); 'target' only the target and cues.
  P.REACT = { raise: 0.35, pauseAbove: 6, maxPause: 4, who: 'all', resumeLag: 0.25, hyst: 2, quiet: 0.3, win: 0.2, hop: 0.01,
    smooth: 0.15, tiltPerDb: 0.19, maxRaiseDb: 16 };
  // A2 (contract §2.1; R20 V2-V4). Ramps: sudden swells <= 50 ms, raised-cosine otherwise (V2: 50-300 ms); the jump's
  // ramp and fall are ours.
  P.CHANGE = { swellRamp: 0.2, suddenRamp: 0.05, jumpRamp: 0.03, jumpFall: 0.3, walkMaxDegS: 30 };

  function r3(x) { return x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000; }
  function r2(x) { return x == null || !isFinite(x) ? null : Math.round(x * 100) / 100; }
  function rc(u) { return u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u); }
  function field(a, spec, k) { return a && a[k] != null ? a[k] : spec && spec !== a && spec[k] != null ? spec[k] : null; }
  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }
  /* Scratch buffers for the layer's working arrays: they live only inside one synchronous call (render.js finish), so
     each render reuses them instead of allocating ten arrays of the trial's length (which, with large typed arrays,
     costs garbage collection: plan 1.2 task 7, render budget). Returned to the caller only when it asked for stems. */
  var pool = {};
  function scratch(name, n, fill) {
    var a = pool[name];
    if (!a || a.length < n) a = pool[name] = new Float32Array(Math.ceil(n * 1.25));
    var v = a.subarray(0, n);
    v.fill(fill || 0);
    return v;
  }

  /* What a spec asks of the dynamic scene, or null (1.1 spec). Fields are read from spec.audio first, then spec. */
  P.dynOf = function (a, spec) {
    var ev = field(a, spec, 'events'), ch = field(a, spec, 'changes'), lead = field(a, spec, 'lead'), react = field(a, spec, 'react'), lean = field(a, spec, 'lean');
    ev = Array.isArray(ev) ? ev.filter(function (e) { return e && e.kind; }) : [];
    ch = Array.isArray(ch) ? ch.filter(function (e) { return e && e.kind; }) : [];
    lead = lead != null && isFinite(+lead) ? Math.max(0, +lead) : null;
    if (!lean) lean = ((a && a.parts) || []).some(function (p) { return p && p.lean; }); // C1 "Lean in" (part.lean)
    if (!ev.length && !ch.length && lead == null && !lean) return null;
    var R = null, k;
    if (react !== false && ev.length) {
      R = copy(P.REACT);
      if (react && typeof react === 'object') for (k in react) if (react[k] != null) R[k] = react[k];
    }
    // copies: the render notes things on them, and the caller's spec must stay as it was
    return { events: ev.map(copy), changes: ch.map(copy), lead: lead, react: R, lean: lean, shift: 0, notes: [], pauses: [] };
  };
  // The event's own random stream: from its seed when the engine gave one (the same event in every trial that names
  // it), else from the trial's seed.
  P.eventRng = function (ev, k, trialRng) {
    return ev.seed != null ? D.rng('event|' + ev.kind + '|' + ev.seed) : D.fork(trialRng, 'event:' + ev.kind + '#' + k);
  };
  // Parts that a spec's joins add (objects in changes[].part): copies starting at the join's time.
  P.joinParts = function (X) {
    var out = [];
    X.changes.forEach(function (ch) { if (ch.kind === 'join' && ch.part && typeof ch.part === 'object' && ch.part.clip) { var p = copy(ch.part); p.at = +ch.at || 0; p.role = p.role || 'masker'; ch._p = p; out.push(p); } });
    return out;
  };
  // Clips only a render can name (a shout or callout without p.clip is looked up from its seed).
  P.dynClips = function (a, X, seed) {
    if (!X) return [];
    var ids = [], rng = D.rng(seed);
    X.events.forEach(function (ev, k) {
      ids = ids.concat(A.events.clipsOf(ev, a));
      if ((ev.kind === 'shout' || ev.kind === 'callout') && !(ev.p && ev.p.clip)) {
        var id = A.events.voiceClip(ev, D.fork(P.eventRng(ev, k, rng), 'clip'));
        if (id) { ids.push(id); ev._clip = id; }
      }
    });
    return ids;
  };

  // ---- words of a part in its own samples (relative to its first sample) ----
  function wordsIn(s, sr) {
    return P.partWords(s.p, s.x0, sr, s.lv, s.at / sr).map(function (w) { return { w: w.w, a: Math.round((w.t0 - s.at / sr) * sr), b: Math.round((w.t1 - s.at / sr) * sr), offsetDb: w.offsetDb }; });
  }

  /* ---- A1 lead (reported), A2 join and walk, B1 event stems, B6 pauses: before the stems are built ----
     srcs: render.js's sources ({p, role, u (at the working level), at (samples)}); a: the audio spec. Events are placed
     in time order, each after the pauses that the ones before it caused (an `anchor` then finds its word where the
     talker says it), and the talkers' raise is computed once all are in. */
  P.dynPrep = function (srcs, a, clipData, c, model) {
    var X = c.dyn, sr = c.sr;
    srcs.forEach(function (s, i) { s.wd = wordsIn(s, sr); s.ins = []; s.label = s.label || (s.role + '#' + i); });
    X.changes.forEach(function (ch) { // the part a join or walk names (index into the spec's parts, or a joined copy)
      if (ch.kind !== 'join' && ch.kind !== 'walk') return;
      ch._s = srcSpecPart(srcs, a, ch._p || ch.part);
      if (ch._s && ch.kind === 'join') ch._s.joined = true;
    });
    changes(srcs, a, X, c);
    if (X.lead != null) X.leadRep = leadReport(srcs, X, a, sr);
    X.ev = []; X.jumps = []; X.spansDone = {};
    X.vRel = voiceRel(srcs, a, c);   // the target's level re the mix, estimated: the pauses are decided with it (B6)
    // turn-taking (M7, found with RV12-code L6): the parts of the voices to follow (a conversation's turns, a cue then its
    // sentence) in order, each with its gap (or overlap) to the one before, so a pause never makes two turns overlap
    X.seq = srcs.filter(function (s) { return (s.role === 'target' || s.role === 'cue') && s.wd.length; })
      .sort(function (x, y) { return (x.at + x.wd[0].a) - (y.at + y.wd[0].a) || x.i - y.i; });
    X.seq.forEach(function (s, j) { var q = X.seq[j - 1]; s.gap0 = q ? (s.at + s.wd[0].a) - (q.at + q.wd[q.wd.length - 1].b) : null; });
    X.srcs = srcs; X.a = a;           // (dynLayer sets the talkers' raise again from the levels as delivered)
    var order = X.events.map(function (ev, k) { return k; }).sort(function (i, j) { return (+X.events[i].at || 0) - (+X.events[j].at || 0) || i - j; });
    order.forEach(function (k) {
      var ev = X.events[k];
      ev.at = +ev.at || 0;
      if (ev.anchor) anchorAt(ev, srcs, a, X, sr);
      if (ev.kind === 'jump') { var jp = ev.p || {}; X.jumps.push({ at: ev.at, db: jp.db != null ? +jp.db : +ev.db || 0, dur: jp.dur != null ? jp.dur : null, k: k, event: true, id: ev.id }); return; }
      var end = 0; // events are made only as far as the trial can reach: its end without more pauses (e1), and for an
      // event loud enough to pause the talkers, a pause and half a second more
      srcs.forEach(function (s) { end = Math.max(end, s.at + s.u.length); });
      X.e1 = Math.max(end + Math.round(((c.room ? Math.min(1, 0.5 * c.room.rt60) : 0) + 0.15) * sr), a.dur ? Math.round(a.dur * sr) : 0);
      var canPause = X.react && (+ev.db || 0) + X.vRel > X.react.pauseAbove - 1;
      X.bound = X.e1 + Math.round((canPause ? X.react.maxPause + 0.5 : 0.25) * sr);
      var e = eventStem(ev, k, a, clipData, c, model);
      if (e) { X.ev.push(e); if (X.react) { pauses(srcs, a, X, c); follow(X, c); } }
    });
    X.changes.forEach(function (ch, k) { if (ch.kind === 'jump') X.jumps.push({ at: ch.at, db: +ch.db || 0, dur: ch.dur, k: k, event: false }); });
    if (X.react) raise(srcs, a, X, c);
    srcs.forEach(function (s) { s.wordsFinal = finalWords(s, sr); });
    if (X.lean) leanPlan(srcs, X, sr);
  };
  /* C1 "Lean in" (contract §2.4; the engine's coping.lean spec, js/engine/events.js): part.lean = {from (word index),
     db} raises that part by db from the start of word `from` as finally said (after pauses) to its end, a
     raised-cosine ramp of COPING.leanRamp s ending at the word's start; in the layer, outside the normalisation. */
  P.COPING = { leanRamp: 0.05 };
  function leanPlan(srcs, X, sr) {
    X.leanRep = [];
    srcs.forEach(function (s, i) {
      var L = s.p.lean;
      if (!L || !(+L.db)) return;
      var k = Math.max(0, Math.min(s.wd.length - 1, L.from | 0)), w = s.wd[k], t = w ? s.at + w.a : s.at;
      s.lean = { at: Math.max(0, t - Math.round(P.COPING.leanRamp * sr)), n: Math.max(1, Math.round(P.COPING.leanRamp * sr)), g: D.db2g(+L.db) };
      X.leanRep.push({ part: i, from: k, at: r3(t / sr), db: +L.db });
    });
  }
  // The source of a spec part named by index into audio.parts (or the part object itself).
  function srcSpecPart(srcs, a, part) {
    var p = part && typeof part === 'object' ? part : typeof part === 'number' ? (a.parts || [])[part] : null;
    return p ? srcs.filter(function (q) { return q.p === p; })[0] || null : null;
  }
  /* A1 (R20 V1): the engine places the parts so the others were already talking (requests.md, engine12 2026-12-10
     22:14); the renderer moves nothing and reports what it delivered. report.lead (s, read by the engine) = the first
     foreground word (any part but the maskers) after the scene's start: the trial start when there is a bed (beds
     cover the whole trial), else the first masker word; report.leadInfo = {asked, first (s), maskers: [s each
     masker's first word comes before the first foreground word; negative = after it]}. */
  function leadReport(srcs, X, a, sr) {
    var W = Infinity, M = Infinity, beds = (a.beds || []).some(Boolean);
    srcs.forEach(function (s) {
      if (!s.wd.length) return;
      var t = (s.at + s.wd[0].a) / sr;
      if (s.role === 'masker') { if (!s.joined) M = Math.min(M, t); } else W = Math.min(W, t);
    });
    var start = beds ? 0 : M, info = { asked: X.lead, first: isFinite(W) ? r3(W) : null,
      maskers: srcs.filter(function (s) { return s.role === 'masker'; }).map(function (s) { return isFinite(W) && s.wd.length ? r3(W - (s.at + s.wd[0].a) / sr) : null; }) };
    return { lead: isFinite(W) && isFinite(start) ? r3(Math.max(0, W - start)) : null, info: info };
  }
  // anchor {part, word, rel}: the onset at that word's start as the talker now says it, plus rel s (engine12 22:14).
  function anchorAt(ev, srcs, a, X, sr) {
    var an = ev.anchor, s = srcSpecPart(srcs, a, an.part), w = s && s.wd[an.word | 0];
    if (!w) { X.notes.push('event ' + (ev.id || ev.kind) + ': anchor not found, at kept'); return; }
    ev.at = Math.max(0, (s.at + w.a) / sr + (+an.rel || 0));
    ev.anchored = true;
  }

  // A2: join (start time), walk (azimuth path on headphones); swell and jump act in the layer.
  function changes(srcs, a, X, c) {
    var sr = c.sr;
    X.changeRep = X.changes.map(function (ch) {
      var rep = { kind: ch.kind, at: r3(ch.at) }, s = ch._s || null;
      if (ch.kind === 'join' || ch.kind === 'walk') {
        if (!s) { rep.ignored = 'no such part'; return rep; }
        rep.part = srcs.indexOf(s);
      }
      if (ch.kind === 'join') { // at = the joining talker's first word: a part of the spec stays where the engine put
        // it; a part given whole in the change (changes[].part = {clip, ...}) is placed so its first word starts at `at`
        if (ch._p) s.at = Math.max(0, Math.round(ch.at * sr) - (s.wd.length ? s.wd[0].a : 0));
        s.joined = true;
        rep.speech = s.wd.length ? r3((s.at + s.wd[0].a) / sr) : null; rep.end = r3((s.at + s.u.length) / sr);
      } else if (ch.kind === 'walk') {
        var from = +ch.from || 0, to = +ch.to || 0, span = Math.abs(D.wrapAz(to - from)), dur = Math.max(0.05, +ch.dur || 0);
        if (span / dur > P.CHANGE.walkMaxDegS) { dur = span / P.CHANGE.walkMaxDegS; rep.slowed = true; } // contract: <= 30 deg/s
        rep.from = from; rep.to = to; rep.end = r3(ch.at + dur); rep.degS = r2(span / dur);
        if (c.spatial === 'mono') rep.ignored = 'speakers'; // contract §2.1: headphones only, else ignored and logged
        else s.walk = { at: ch.at, dur: dur, from: from, to: to };
      } else if (ch.kind === 'swell') {
        var ramp = ch.ramp != null ? Math.max(0.005, +ch.ramp) : ch.sudden ? P.CHANGE.suddenRamp : P.CHANGE.swellRamp;
        rep.db = +ch.db || 0; rep.dur = r3(+ch.dur || 0); rep.ramp = r3(ramp); rep.end = r3(ch.at + (+ch.dur || 0));
        ch._ramp = ramp;
      } else if (ch.kind === 'jump') {
        rep.db = +ch.db || 0; rep.end = ch.dur ? r3(ch.at + +ch.dur) : null;
      } else rep.ignored = 'unknown kind';
      return rep;
    });
  }
  // Stem of a walking part's direct sound (render.js calls it in place of the static placement).
  P.walkStem = function (s, dir, len, c) {
    var mode = c.spatial === 'hrtf' ? 'hrtf' : 'ild', tr = D.walkTrack(dir.length, c.sr, s.at / c.sr, s.walk, 64);
    var lr = D.spatialTrack(dir, c.sr, tr, mode, c.hrir), at0 = s.at - (mode === 'hrtf' ? c.hrir.pre : 0);
    return [D.place(len, lr[0], at0), D.place(len, lr[1], at0)];
  };

  /* B2 (DECISIONS 2026-12-17 17:37 UTC: events re the target voice): the target's active level re the mix's, estimated
     from the planned levels before the beds and the mix exist (sources sit at REF + db; a room's distance and its
     reverberant energy where levels are 'source'; beds at the target's db + their own; the target's parts take turns,
     so they count once). Only the talkers' reaction uses it; dynLayer levels each event on the measured voice. */
  function voiceRel(srcs, a, c) {
    var room = c.room, pt = 0, nt = 0, all = 0, tDb = null;
    srcs.forEach(function (s) {
      var lv = s.db || 0;
      if (s.inRoom && room && room.levels === 'source') { var d = Math.max(0.1, s.dist || 1); lv += 20 * Math.log10(1 / d) + 10 * Math.log10(1 + Math.pow(d / (room.dc || 1), 2)); }
      var p = Math.pow(10, lv / 10);
      if (s.role === 'target') { pt += p; nt++; if (tDb === null) tDb = s.db || 0; } else all += p;
    });
    if (!nt) return 0;
    (a.beds || []).forEach(function (b) { if (b) all += Math.pow(10, ((tDb || 0) + (+b.db || 0)) / 10); });
    var t = pt / nt;
    return 10 * Math.log10(t) - 10 * Math.log10(t + all);
  }
  /* The target's active level in the final mix (dBFS), without the layer: its stems at their final gains (calibration,
     output gain, the mix limiter), as the report measures targetDb; null without a target. */
  function targetLevel(stems, n, sr, G, lim) {
    var tg = stems.filter(function (st) { return st.g && st.ch && st.src && st.src.role === 'target'; });
    if (!tg.length) return null;
    var L = scratch('tgL', n), R = scratch('tgR', n);
    tg.forEach(function (st) { D.addInto(L, st.ch[0], 0, st.g * G); D.addInto(R, st.ch[1], 0, st.g * G); });
    if (lim && lim.gain) D.applyGain([L, R], lim.gain);
    var lv = D.activeDb([L, R], sr, { tail: D.SOURCE_TAIL });
    return lv > D.FLOOR_DB + 1 ? lv : null;
  }

  // ---- B1/B2: one event's stem (stereo at the ears, unscaled) and its gain ----
  function panGains(az) { var th = (D.PAN_WIDTH * Math.sin(az * Math.PI / 180) + 1) * Math.PI / 4; return [Math.cos(th), Math.sin(th)]; }
  function eventStem(ev, k, a, clipData, c, model) {
    var sr = c.sr, E = P.EVENT, rng = P.eventRng(ev, k, c.rng), p = ev.p || {}, az = +ev.az || 0;
    var clip = ev.kind === 'shout' || ev.kind === 'callout' ? (p.clip || ev._clip || null) : null;
    var key = (ev.seed != null ? 'seed:' + ev.seed : 'trial:' + c.seed + '#' + k) + '|' + ev.kind + '|' + JSON.stringify(p) + '|' + az + '|' + r3(ev.at) + '|' + clip + '|' + (ev.dur != null ? ev.dur : '');
    var maxDur = Math.max(0.05, (c.dyn.bound - ev.at * sr) / sr);
    var src = A.events.source(ev, { sr: sr, rng: rng, clipData: clipData, audio: a, warn: c.warn, clip: clip, key: key, maxDur: maxDur });
    if (!src) return null;
    var x = src.x, mode = c.spatial === 'hrtf' ? 'hrtf' : c.spatial === 'ild' ? 'ild' : 'pan', ch, pre = mode === 'hrtf' ? c.hrir.pre : 0;
    if (src.track) ch = D.spatialTrack(x, sr, src.track, mode, c.hrir);
    else if (mode === 'hrtf') ch = D.convStereo(x, c.hrir.get(az));
    else if (mode === 'ild') ch = D.hrtfLite(x, sr, az);
    else { var pg = panGains(az); ch = [D.scale(x, pg[0]), D.scale(x, pg[1])]; }
    if (p.room && model) { // the event in the trial's room: its room sound at the DRR of its distance (as a part's)
      var dist = Math.max(0.1, +p.dist || (c.room && c.room.dist) || 2), w = D.reverb(x, model);
      var eDir = D.energy(ch), eRev = D.energy([w[0], w[1]]), gr = eRev > 0 ? Math.sqrt(eDir * Math.pow(dist / c.room.dc, 2) / eRev) : 0, m = Math.max(ch[0].length, w[0].length - pre);
      var L = new Float32Array(m), R = new Float32Array(m);
      D.addInto(L, ch[0], 0); D.addInto(R, ch[1], 0); D.addInto(L, w[0], pre, gr); D.addInto(R, w[1], pre, gr);
      ch = [L, R];
    }
    // level: the loudest 0.4 s of what the trial plays (up to its end as it would be without a pause; dynLayer lowers an
    // event whose pause let a louder part in, so it is never delivered above what was asked)
    var S = D.powerPrefix(ch), hear = Math.max(Math.round(E.win * sr), Math.min(ch[0].length, c.dyn.e1 - (Math.round(ev.at * sr) - pre)));
    var loud = D.loudest(ch, sr, E.win, S.subarray(0, hear + 1)), peak = Math.max(D.peak(ch[0].subarray(0, hear)), D.peak(ch[1].subarray(0, hear)));
    var asked = +ev.db || 0, db = Math.max(E.dbMin, Math.min(E.dbMax, asked));
    if (db !== asked) c.warn('event db ' + asked + ' outside ' + E.dbMin + '..' + E.dbMax + '; clamped');
    if (!(loud.ms > 0)) { c.warn(ev.kind + ' event is silent; skipped'); return null; }
    // re the voice (its estimated level here; dynLayer corrects to the delivered one), the mix's caps as ceilings
    var g = D.db2g(c.outDb + c.dyn.vRel + db) / Math.sqrt(loud.ms), gU = g, cap = Math.min(E.peakDbfs, c.outDb + E.overMix), capDb = 0;
    if (peak * g > D.db2g(cap)) { var g2 = D.db2g(cap) / peak; capDb = 20 * Math.log10(g2 / g); g = g2; }
    var lt = D.levelTrack(ch, sr, P.REACT.win, P.REACT.hop, S), ltf = D.levelTrack(ch, sr, 0.02, 0.005, S); // ltf: the end, to 10 ms
    // g (capped) sets the talkers' reaction; gU (uncapped) is what dynLayer corrects to the delivered voice, then caps
    return { ev: ev, k: k, ch: ch, off: Math.round(ev.at * sr) - pre, g: g, gU: gU, ms: loud.ms, asked: asked, capDb: capDb, lt: lt, ltf: ltf, ltOff: 20 * Math.log10(g) - c.outDb,
      info: src.info, cap: D.db2g(cap), db0: 10 * Math.log10(loud.ms * g * g) - c.outDb };
  }

  // ---- B6: the talkers' reaction ----
  function gridOf(X, c, srcs) {
    var sr = c.sr, H = Math.max(1, Math.round(P.REACT.hop * sr)), end = 0;
    srcs.forEach(function (s) { end = Math.max(end, s.at + s.u.length); });
    X.ev.forEach(function (e) { end = Math.max(end, e.off + e.ch[0].length); });
    return { H: H, K: Math.ceil(end / H) + Math.ceil(P.REACT.maxPause * sr / H) + 2 };
  }
  // Each event's level re the mix (dB) on the trial grid; jumps from the planned bed levels.
  function levelsOn(grid, X, a, c, pausing) {
    var K = grid.K, H = grid.H, sum = new Float64Array(K), j;
    X.ev.forEach(function (e) {
      var lt = e.lt.db, h = e.lt.hop;
      for (j = 0; j < K; j++) {
        var pos = (j * H - e.off) / h, i0 = Math.floor(pos);
        if (i0 < 0 || i0 >= lt.length) continue;
        var v = i0 + 1 < lt.length ? lt[i0] + (pos - i0) * (lt[i0 + 1] - lt[i0]) : lt[i0];
        if (v > -150) sum[j] += Math.pow(10, (v + e.ltOff) / 10);
      }
    });
    if (!pausing && X.jumps.length) { // a jump: the beds' planned level (re the target) + the rise, re a rough mix level
      var bedP = 0, mixP = 1;
      (a.beds || []).forEach(function (b) { if (b) { var q = Math.pow(10, (+b.db || 0) / 10); bedP += q; mixP += q; } });
      (a.parts || []).forEach(function (q) { if (q && q.role === 'masker') mixP += Math.pow(10, (+q.db || 0) / 10); });
      X.jumps.forEach(function (jp) {
        if (!jp.event || !(bedP > 0)) return;
        var lv = Math.pow(10, (10 * Math.log10(bedP / mixP) + (+jp.db || 0)) / 10), a0 = Math.round(jp.at * c.sr / H), b0 = jp.dur ? Math.round((jp.at + +jp.dur) * c.sr / H) : K;
        for (j = Math.max(0, a0); j < Math.min(K, b0); j++) sum[j] += lv;
      });
    }
    var out = new Float32Array(K);
    for (j = 0; j < K; j++) out[j] = sum[j] > 0 ? 10 * Math.log10(sum[j]) : -200;
    return out;
  }
  // Spans (grid indices) where the level passes pauseAbove, until it stays hyst dB under it for `quiet` s.
  function loudSpans(Lp, R, H, sr) {
    var spans = [], on = -1, q = 0, need = Math.max(1, Math.round(R.quiet * sr / H));
    for (var j = 0; j < Lp.length; j++) {
      if (on < 0) { if (Lp[j] > R.pauseAbove) { on = j; q = 0; } continue; }
      q = Lp[j] < R.pauseAbove - R.hyst ? q + 1 : 0;
      if (q >= need) { spans.push([on, j - q + 1]); on = -1; }
    }
    if (on >= 0) spans.push([on, Lp.length]);
    return spans;
  }
  function whoOf(R) { return R.who === 'target' ? { target: 1, cue: 1 } : { target: 1, cue: 1, masker: 1 }; }
  /* Pauses for the loud spans that the events placed so far make and that no earlier event already paused for: each
     talker stops at its next word boundary after the span starts and says its next word once the span has ended (plus
     resumeLag), at most maxPause later. A talker that has not started yet waits; one that has finished, or is in its
     last word, does not pause. */
  function pauses(srcs, a, X, c) {
    var R = X.react, sr = c.sr, grid = gridOf(X, c, srcs), H = grid.H, who = whoOf(R);
    loudSpans(levelsOn(grid, X, a, c, true), R, H, sr).forEach(function (sp) {
      if (X.spansDone[sp[0]]) return;
      X.spansDone[sp[0]] = 1;
      var tOn = sp[0] * H, tOff = sp[1] * H; // trial samples
      srcs.forEach(function (s, idx) {
        if (!who[s.role] || !s.wd.length) return;
        var on = tOn - s.at, wd = s.wd, k = -1, i;
        for (i = 0; i < wd.length; i++) if (wd[i].a <= on) k = i;
        if (k === wd.length - 1 && on >= wd[k].b) return; // finished before the event
        var next = k + 1, cut;
        if (next >= wd.length) return; // the event starts during the last word: it finishes and nothing is left
        if (k < 0) cut = Math.max(0, wd[0].a - Math.round(0.02 * sr)); // has not started yet: waits
        else {
          var gapEnd = wd[next].a - Math.round(0.01 * sr), after = wd[k].b + Math.min(Math.round(0.03 * sr), (wd[next].a - wd[k].b) >> 1);
          cut = Math.min(gapEnd, Math.max(on, after));
          if (cut < wd[k].b) cut = wd[k].b;
        }
        var P0 = Math.round(Math.min(R.maxPause * sr, Math.max(0, tOff + R.resumeLag * sr - (s.at + wd[next].a))));
        if (P0 < 0.05 * sr) return;
        insert(s, cut, P0, sr);
        X.pauses.push({ part: idx, role: s.role, at: r3((s.at + cut) / sr), dur: r3(P0 / sr), word: next });
      });
    });
  }
  /* After a pause, each later part of the voices to follow keeps its gap (or overlap) to the part before it: a turn that
     starts after one that paused moves by as much as that one's end moved (before, a later turn kept its time and two
     talkers of a conversation could speak at once). Logged in report.pauses with follow: true. */
  function follow(X, c) {
    var sr = c.sr, seq = X.seq || [];
    for (var j = 1; j < seq.length; j++) {
      var q = seq[j - 1], s = seq[j];
      if (s.gap0 === null || !s.wd.length || !q.wd.length) continue;
      var need = (q.at + q.wd[q.wd.length - 1].b) + s.gap0 - (s.at + s.wd[0].a);
      if (need < Math.round(0.005 * sr)) continue;
      var cut = Math.max(0, s.wd[0].a - Math.round(0.02 * sr));
      insert(s, cut, need, sr);
      X.pauses.push({ part: s.i, role: s.role, at: r3((s.at + cut) / sr), dur: r3(need / sr), word: 0, follow: true });
    }
  }
  // The raise: react.raise dB per dB of the events' level over the mix, from 0 to pauseAbove, smoothed (one pole of
  // `smooth` s); jumps count here (a louder room makes talkers louder) though they never pause anyone.
  function raise(srcs, a, X, c) {
    var R = X.react, grid = gridOf(X, c, srcs), H = grid.H, L = levelsOn(grid, X, a, c, false);
    var K = L.length, rs = new Float32Array(K), y = 0, al = Math.exp(-P.REACT.hop / Math.max(0.01, R.smooth)), mx = 0, top = Math.min(R.maxRaiseDb, R.raise * R.pauseAbove);
    for (var j = 0; j < K; j++) {
      var x = L[j] > 0 ? Math.min(top, R.raise * Math.min(L[j], R.pauseAbove)) : 0;
      y = al * y + (1 - al) * x; rs[j] = y; if (y > mx) mx = y;
    }
    X.raise = { db: rs, H: H, max: mx, who: whoOf(R), tiltPerDb: +R.tiltPerDb || 0 };
  }
  // Insert n samples of silence into a source at `cut` (samples into it), with 5-ms fades either side.
  function insert(s, cut, n, sr) {
    var F = Math.round(0.005 * sr);
    function ins(u) {
      var v = new Float32Array(u.length + n), i;
      v.set(u.subarray(0, cut)); v.set(u.subarray(cut), cut + n);
      for (i = 0; i < F && cut - 1 - i >= 0; i++) v[cut - 1 - i] *= rc((i + 0.5) / F);
      for (i = 0; i < F && cut + n + i < v.length; i++) v[cut + n + i] *= rc((i + 0.5) / F);
      return v;
    }
    s.u = ins(s.u);
    if (s.uRoom) s.uRoom = ins(s.uRoom);
    s.wd.forEach(function (w) { if (w.a >= cut) { w.a += n; w.b += n; } });
    s.ins.push({ at: cut, n: n });
  }
  function finalWords(s, sr) { return s.wd.map(function (w) { return { w: w.w, t0: r3((s.at + w.a) / sr), t1: r3((s.at + w.b) / sr), offsetDb: w.offsetDb }; }); }

  /* B6, RV12-code L6: the output gain of a trial whose talkers paused is the one it would have without the pauses. The
     mix's active level is measured on the stems rebuilt without them: each talker's own inserted silences taken out (at
     their final places: a later pause shifts the earlier ones after it), the beds and the whole cut to the length the
     trial has without the pauses (as render.js sets it). Before this, cutting the union of the pause stretches from the
     mix left the speech 0.1–0.4 dB low (the talkers pause at different word boundaries, and the trial's end moves). */
  function insertedAt(s) {
    var segs = [];
    (s.ins || []).forEach(function (q) { segs.forEach(function (g) { if (g[0] >= q.at) g[0] += q.n; }); segs.push([q.at, q.n]); });
    return segs.sort(function (a, b) { return a[0] - b[0]; });
  }
  function withoutSegs(x, segs, off, n0) {
    var y = new Float32Array(n0), j = 0, i = 0, k = 0;
    while (i < x.length && j < n0) {
      if (k < segs.length && i === off + segs[k][0]) { i += segs[k][1]; k++; continue; }
      var stop = k < segs.length ? Math.min(x.length, off + segs[k][0]) : x.length;
      if (stop <= i) { k++; continue; }
      var m = Math.min(stop - i, n0 - j);
      y.set(x.subarray(i, i + m), j); i += m; j += m;
    }
    return y;
  }
  /** A stem's channels without its talker's inserted pauses (for levels measured as the trial would have them). */
  P.depause = function (chs, s) {
    if (!s || !s.ins || !s.ins.length) return chs;
    var segs = insertedAt(s), t = 0;
    segs.forEach(function (g) { t += g[1]; });
    var n0 = Math.max(1, chs[0].length - t), l = withoutSegs(chs[0], segs, s.at, n0);
    return [l, chs[1] === chs[0] ? l : withoutSegs(chs[1], segs, s.at, n0)];
  };
  P.dynMixLevel = function (chs, c, stems, srcs, room, a) {
    var X = c.dyn, sr = c.sr, n = chs[0].length;
    var inRoom = !!room && (srcs.some(function (s) { return s.inRoom; }) || stems.some(function (st) { return st.kind === 'bed' && st.bed && st.bed.room; }));
    var tail = inRoom ? Math.round(Math.min(1.0, 0.5 * room.rt60) * sr) : 0, end0 = 0;
    srcs.forEach(function (s) { var t = 0; (s.ins || []).forEach(function (q) { t += q.n; }); end0 = Math.max(end0, s.at + s.u.length - t); });
    var free = end0 + tail + Math.round(0.15 * sr), n0 = a && a.dur ? Math.max(1, Math.round(a.dur * sr)) : Math.max(Math.round(0.5 * sr), free);
    if (X.changes.length || X.lead != null || X.lean) n0 = Math.max(n0, free);     // the trial without its events keeps its dynamic scene
    n0 = Math.min(n0, n);
    X.n0 = n0;
    var L = new Float32Array(n0), R = new Float32Array(n0), segOf = {};
    stems.forEach(function (st) {
      if (!st.g || !st.ch) return;
      var s = st.src, segs = s && s.ins && s.ins.length ? (segOf[s.i] = segOf[s.i] || insertedAt(s)) : null;
      var l = segs ? withoutSegs(st.ch[0], segs, s.at, n0) : st.ch[0].subarray(0, n0), r = st.ch[1] === st.ch[0] ? l : segs ? withoutSegs(st.ch[1], segs, s.at, n0) : st.ch[1].subarray(0, n0);
      D.addInto(L, l, 0, st.g); D.addInto(R, r, 0, st.g);
    });
    return D.activeDb([L, R], sr, { tail: D.SOURCE_TAIL });
  };

  /* ---- the layer: after the mix is normalised and limited (render.js finish) ----
     base [L, R] is the final mix of the stems; stems carry their calibrated gains; G and lim.gain as render.js. */
  P.dynLayer = function (base, stems, len, c, G, lim) {
    var X = c.dyn, sr = c.sr, n = len, E = P.EVENT, i, j, lo = n, hi = 0;
    function span(a, b) { a = Math.max(0, a); b = Math.min(n, b); if (b > a) { if (a < lo) lo = a; if (b > hi) hi = b; } }
    var keep = !!c.opts.stems, buf = function (name, m, fill) { return keep ? (fill ? new Float32Array(m).fill(fill) : new Float32Array(m)) : scratch(name, m, fill); };
    var evL = buf('evL', n), evR = buf('evR', n), cutN = Math.round(E.cutFade * sr);
    // B2: each event's level re the target voice as delivered (its active level in the final mix, without the layer)
    var tOut = X.ev.length ? targetLevel(stems, n, sr, G, lim) : null;
    X.tRel = tOut === null ? X.vRel : tOut - c.outDb;
    X.ev.forEach(function (e) {
      e.g = e.gU * D.db2g(X.tRel - X.vRel); e.db0 = 10 * Math.log10(e.ms * e.g * e.g) - c.outDb;
      var m = e.ch[0].length, a0 = e.off, i0 = Math.max(0, -a0), i1 = Math.max(i0, Math.min(m, n - a0)), over = a0 + m > n;
      // never above what was asked over the voice: a pause may let a louder part of a long event into the trial (M7),
      // so its level is the loudest 0.4 s of the part the final trial plays
      if (i1 - i0 > Math.round(E.win * sr)) {
        var lz = D.loudest([e.ch[0].subarray(i0, i1), e.ch[1].subarray(i0, i1)], sr, E.win), want = Math.max(E.dbMin, Math.min(E.dbMax, e.asked));
        if (lz.ms > 0) {
          var dl = 10 * Math.log10(lz.ms * e.g * e.g) - c.outDb - X.tRel;
          if (dl > want + 0.01) e.g *= D.db2g(want - dl);
          e.db0 = 10 * Math.log10(lz.ms * e.g * e.g) - c.outDb;
        }
      }
      // the peak cap holds over everything the final trial plays (a pause may have let more of the event in)
      var pk = Math.max(D.peak(e.ch[0].subarray(i0, i1)), D.peak(e.ch[1].subarray(i0, i1)));
      if (pk * e.g > e.cap) { e.dbFix = 20 * Math.log10(e.cap / pk / e.g); e.g = e.cap / pk; }
      e.pk = pk;
      var g = e.g, cl = e.ch[0], cr = e.ch[1];
      for (i = i0; i < i1; i++) {
        var w = over && a0 + i >= n - cutN ? g * rc((n - (a0 + i) - 0.5) / cutN) : g;
        evL[a0 + i] += w * cl[i]; evR[a0 + i] += w * cr[i];
      }
      e.cut = over;
      span(a0 + i0, a0 + i1);
    });
    // B6: the raise follows each event's level over the mix as delivered (its gain is final now)
    if (X.react && X.ev.length) { X.ev.forEach(function (e) { e.ltOff = 20 * Math.log10(e.g) - c.outDb; }); raise(X.srcs, X.a, X, c); }
    var groups = groupGains(X, n, sr, buf), dL = null, dR = null;
    ['T', 'M', 'B'].forEach(function (k) { if (groups[k]) span(groups[k].a, groups[k].b); });
    stems.forEach(function (st) { if (st.src && st.src.lean && st.g) span(st.src.lean.at, n); });
    if (hi <= lo) return null;
    if (groups.need) {
      var sums = groupSums(stems, n, G, lim, groups, buf);
      dL = buf('dL', n); dR = buf('dR', n);
      ['T', 'M', 'B'].forEach(function (k) {
        var g = groups[k], s = sums[k];
        if (!g || !s) return;
        var v = g.v, s0 = s[0], s1 = s[1];
        for (i = g.a; i < g.b; i++) { var f = v[i] - 1; if (f) { dL[i] += s0[i] * f; dR[i] += s1[i] * f; } }
      });
      if (groups.tilt && sums.T) tiltDelta(dL, dR, sums.T, groups.tilt, sums.M && groups.tiltM ? sums.M : null, sr);
      X.sums = sums; X.groups = groups;
    }
    stems.forEach(function (st) { // C1: a leaning part's direct and room sound, times the raise it already has
      var s = st.src, ln = s && s.lean;
      if (!ln || !st.g || !st.ch) return;
      if (!dL) { dL = buf('dL', n); dR = buf('dR', n); }
      var k = st.g * G, gl = lim && lim.gain, gr = groups.T && (st.role === 'target' || st.role === 'cue') ? groups.T.v : groups.M && st.role === 'masker' ? groups.M.v : null;
      for (i = ln.at; i < n; i++) {
        var u = i - ln.at, f = (u < ln.n ? 1 + (ln.g - 1) * rc((u + 0.5) / ln.n) : ln.g) - 1, m = k * f * (gl ? gl[i] : 1) * (gr ? gr[i] : 1);
        dL[i] += st.ch[0][i] * m; dR[i] += st.ch[1][i] * m;
      }
    });
    // guard: the layer is lowered where base + layer would pass the ceiling (only over the layer's span)
    var ceil = D.db2g(E.ceilDb), req = scratch('req', hi - lo), bl = base[0], br = base[1];
    for (i = lo; i < hi; i++) {
      var yl = evL[i] + (dL ? dL[i] : 0), yr = evR[i] + (dR ? dR[i] : 0), q = 1, v;
      if (yl > 0) { v = (ceil - bl[i]) / yl; if (v < q) q = v; } else if (yl < 0) { v = (ceil + bl[i]) / -yl; if (v < q) q = v; }
      if (yr > 0) { v = (ceil - br[i]) / yr; if (v < q) q = v; } else if (yr < 0) { v = (ceil + br[i]) / -yr; if (v < q) q = v; }
      req[i - lo] = q < 0 ? 0 : q;
    }
    // report.outDb: the level the mix (without the layer) was set to; measured again only when the mix limiter moved it
    c.baseOutDb = lim && lim.reductionDb < -0.3 ? D.activeDb(base, sr, { tail: D.SOURCE_TAIL }) : c.outDb;
    var duck = D.duckGain(req, sr, { lookMs: 5, relMs: 80 }), dgs = duck.gain, dg = null;
    if (dgs) { dg = scratch('dg', n, 1); dg.set(dgs, lo); }
    for (i = lo; i < hi; i++) {
      var gg = dg ? dg[i] : 1;
      if (dg) { evL[i] *= gg; evR[i] *= gg; if (dL) { dL[i] *= gg; dR[i] *= gg; } }
      bl[i] += evL[i] + (dL ? dL[i] : 0); br[i] += evR[i] + (dR ? dR[i] : 0);
    }
    X.duck = { gain: dg, reductionDb: duck.reductionDb }; X.layerOut = { event: [evL, evR], delta: dL ? [dL, dR] : null };
    // delivered level, peak and end of each event: from its calibration unless the guard or the trial's end touched it
    X.ev.forEach(function (e) {
      var m = e.ch[0].length, a0 = Math.max(0, e.off), b0 = Math.min(n, e.off + m), touched = e.cut, k;
      if (dg && !touched) for (j = a0; j < b0; j++) if (dg[j] < 1) { touched = true; break; }
      e.span = [a0, b0];
      if (!touched) { e.db = e.db0 + (e.dbFix || 0); e.peakDb = D.g2db(e.pk * e.g); }
      else {
        var y = [new Float32Array(Math.max(1, b0 - a0)), new Float32Array(Math.max(1, b0 - a0))];
        for (j = a0; j < b0; j++) { var f = e.g * (dg ? dg[j] : 1) * (e.cut && j >= n - cutN ? rc((n - j - 0.5) / cutN) : 1); y[0][j - a0] = e.ch[0][j - e.off] * f; y[1][j - a0] = e.ch[1][j - e.off] * f; }
        e.db = D.loudest(y, sr, E.win).db - c.outDb; e.peakDb = D.peakDb(y);
      }
      // its end: the last 20-ms window whose level is within E.endDb of the mix (the delivered end, to about 10 ms)
      var lt = e.ltf.db, off = 20 * Math.log10(e.g) - c.outDb, last = -1;
      for (k = 0; k < lt.length; k++) if (lt[k] + off > E.endDb) last = k;
      e.end = Math.min(n / sr, Math.max(e.ev.at + 0.02, (e.off + Math.max(0, last) * e.ltf.hop) / sr));
    });
    return X.duck;
  };
  // Per-sample gain curves of the three groups: T (target and cues: the raise), M (maskers: the raise when react.who
  // is 'all', times the swells), B (beds: swells times jumps). Each {v: Float32Array, a, b (range where it is not 1)}.
  // dB curves are evaluated on a 2-ms grid and their linear gains interpolated per sample (no pow per sample).
  var GS_SEC = 0.002;
  function fillDb(v, a, b, gs, dbAt) { // v[i] *= gain(i) over [a, b)
    a = Math.max(0, a); b = Math.min(v.length, b);
    if (b <= a) return;
    var k = Math.floor(a / gs), g0 = D.db2g(dbAt(k * gs));
    for (; k * gs < b; k++) {
      var s0 = k * gs, s1 = Math.min(b, s0 + gs), g1 = D.db2g(dbAt(s0 + gs)), dg = (g1 - g0) / gs;
      for (var i = Math.max(a, s0); i < s1; i++) v[i] *= g0 + (i - s0) * dg;
      g0 = g1;
    }
  }
  function raiseDbAt(R) { var H = R.H, K = R.db.length; return function (i) { var p = i / H, k = Math.floor(p); if (k >= K - 1) return 0; if (k < 0) return R.db[0]; return R.db[k] + (p - k) * (R.db[k + 1] - R.db[k]); }; }
  function groupGains(X, n, sr, buf) {
    var out = { need: false }, R = X.raise, gsN = Math.max(1, Math.round(GS_SEC * sr)), i, nc = 0;
    var swells = X.changes.filter(function (ch) { return ch.kind === 'swell' && +ch.db; }), jumps = X.jumps.filter(function (jp) { return +jp.db; });
    function curve() { return { v: buf('curve' + (nc++), n, 1), a: n, b: 0 }; }
    function mark(g, a, b) { g.a = Math.min(g.a, Math.max(0, a)); g.b = Math.max(g.b, Math.min(n, b)); }
    var gr = null;
    if (R && R.max > 0.01) {
      var H = R.H, K = R.db.length, ra = -1, rb = -1;
      for (var k = 0; k < K; k++) if (R.db[k] > 0.005) { if (ra < 0) ra = k; rb = k; }
      if (ra >= 0) {
        gr = curve();
        fillDb(gr.v, (ra - 1) * H, (rb + 2) * H, gsN, raiseDbAt(R));
        mark(gr, (ra - 1) * H, (rb + 2) * H);
        out.T = gr; out.tilt = R; out.tiltM = !!R.who.masker;
      }
    }
    var gs = null;
    swells.forEach(function (ch) {
      gs = gs || curve();
      var a = Math.round(ch.at * sr), T = Math.round((+ch.dur || 0) * sr), rp = Math.max(1, Math.min(Math.round(ch._ramp * sr), T >> 1)), db = +ch.db;
      fillDb(gs.v, a, a + T, Math.max(1, Math.min(gsN, rp >> 2)), function (i) { var u = i - a; return db * (u < 0 || u > T ? 0 : u < rp ? rc(u / rp) : u >= T - rp ? rc((T - u) / rp) : 1); });
      mark(gs, a, a + T);
    });
    var gj = null;
    jumps.forEach(function (jp) {
      gj = gj || curve();
      var a = Math.round(jp.at * sr), rp = Math.max(1, Math.round(P.CHANGE.jumpRamp * sr)), e = jp.dur ? a + Math.round(+jp.dur * sr) : Infinity, fl = Math.round(P.CHANGE.jumpFall * sr), db = +jp.db;
      var end = isFinite(e) ? Math.min(n, e + fl) : n;
      fillDb(gj.v, a, end, Math.max(1, Math.min(gsN, rp >> 2)), function (i) { var w = i < a ? 0 : i - a < rp ? rc((i - a) / rp) : 1; if (i >= e) w *= 1 - rc((i - e) / fl); return db * w; });
      mark(gj, a, end);
    });
    if (gr && R.who.masker || gs) {
      var gm = curve();
      if (gr && R.who.masker) { for (i = gr.a; i < gr.b; i++) gm.v[i] = gr.v[i]; mark(gm, gr.a, gr.b); }
      if (gs) { for (i = gs.a; i < gs.b; i++) gm.v[i] *= gs.v[i]; mark(gm, gs.a, gs.b); }
      out.M = gm;
    }
    if (gs || gj) {
      var gb = curve();
      if (gs) { for (i = gs.a; i < gs.b; i++) gb.v[i] = gs.v[i]; mark(gb, gs.a, gs.b); }
      if (gj) { for (i = gj.a; i < gj.b; i++) gb.v[i] *= gj.v[i]; mark(gb, gj.a, gj.b); }
      out.B = gb;
    }
    out.need = !!(out.T || out.M || out.B);
    return out;
  }
  // The groups' sums at the final scale (calibrated gain x output gain x the mix limiter's gain), only where needed.
  function groupSums(stems, n, G, lim, groups, buf) {
    var out = {}, map = { target: 'T', cue: 'T', masker: 'M', bed: 'B' }, wide = { T: groups.T, M: groups.M || (groups.tiltM ? groups.T : null), B: groups.B };
    stems.forEach(function (st) {
      var k = map[st.role] || (st.role !== 'masker' && st.role !== 'bed' ? 'T' : null), w = k && wide[k];
      if (!w || !st.g) return;
      var o = out[k] || (out[k] = [buf('sum' + k + '0', n), buf('sum' + k + '1', n)]), a = w.a, b = Math.max(a, w.b);
      D.addInto(o[0], st.ch[0].subarray(a, b), a, st.g * G); D.addInto(o[1], st.ch[1].subarray(a, b), a, st.g * G);
    });
    if (lim && lim.gain) Object.keys(out).forEach(function (k) {
      var w = wide[k], g = lim.gain;
      for (var c = 0; c < 2; c++) { var x = out[k][c]; for (var i = w.a; i < w.b; i++) x[i] *= g[i]; }
    });
    return out;
  }
  // The Lombard tilt during the raise (R13 §1.4): more 1-4 kHz, tiltPerDb dB per dB of raise, on the raised talkers:
  // delta += band(x) x g(raise) x (g(tiltPerDb x raise) - 1), the factor on the 2-ms grid.
  function tiltDelta(dL, dR, T, R, M, sr) {
    var H = R.H, K = R.db.length, a = -1, b = -1, k, i;
    for (k = 0; k < K; k++) if (R.db[k] > 0.01) { if (a < 0) a = k; b = k; }
    if (a < 0) return;
    var i0 = Math.max(0, a * H - Math.round(0.02 * sr)), i1 = Math.min(dL.length, (b + 1) * H + Math.round(0.02 * sr)), cs = D.bandCoefs(sr, 1000, 4000, 2);
    if (i1 <= i0 || !R.tiltPerDb) return;
    var at = raiseDbAt(R), B = Math.max(1, Math.round(4 * GS_SEC * sr)), x = scratch('tilt', i1 - i0); // the factor per 8-ms block
    for (var c = 0; c < 2; c++) {
      var d = c ? dR : dL, t = T[c], m = M ? M[c] : null;
      if (m) for (i = i0; i < i1; i++) x[i - i0] = t[i] + m[i]; else for (i = i0; i < i1; i++) x[i - i0] = t[i];
      D.filterInPlace(x, cs);
      for (var s0 = i0; s0 < i1; s0 += B) {
        var db = at(s0 + (B >> 1)), f = D.db2g(db) * (D.db2g(R.tiltPerDb * db) - 1), s1 = Math.min(i1, s0 + B);
        if (db > 0.005) for (i = s0; i < s1; i++) d[i] += x[i - i0] * f;
      }
    }
  }

  // ---- report fields (contract §2.1-§2.2) ----
  P.dynReport = function (rep, srcs, len, c) {
    var X = c.dyn, sr = c.sr, R = X.raise, E = P.EVENT;
    function raiseOver(t0, t1) {
      if (!R) return 0;
      var a = Math.max(0, Math.floor(t0 * sr / R.H)), b = Math.min(R.db.length, Math.ceil(t1 * sr / R.H)), s = 0, m = 0;
      for (var j = a; j < b; j++) { s += R.db[j]; m++; }
      return m ? r2(s / m) : 0;
    }
    var words = [];
    srcs.forEach(function (s, pi) {
      if (s.role !== 'target') return;
      (s.wordsFinal || []).forEach(function (w, k) { words.push({ w: w.w, t0: w.t0, t1: w.t1, part: pi, k: k, raise: raiseOver(w.t0, w.t1) }); });
    });
    words.sort(function (x, y) { return x.t0 - y.t0 || x.part - y.part || x.k - y.k; });
    rep.words = words;
    function hit(at, end) {
      var out = [];
      words.forEach(function (w, i) { if ((w.t1 > at && w.t0 < end) || (w.t0 >= end && w.t0 <= end + E.after)) out.push(i); });
      return out;
    }
    // db: the loudest 0.4 s re the target voice as delivered (what the engine asked for, unless a ceiling lowered it);
    // dbMix: the same re the mix's active level
    var tr = X.tRel != null ? X.tRel : 0;
    var evs = X.ev.map(function (e) {
      var o = { id: e.ev.id != null ? e.ev.id : null, kind: e.ev.kind, type: e.info.type || null, at: r3(e.ev.at), end: r3(Math.min(e.end, len / sr)), db: r2(e.db - tr), dbMix: r2(e.db), asked: e.asked,
        peakDb: r2(e.peakDb), capDb: r2(Math.min(0, e.db - tr - e.asked)), az: e.ev.az != null ? +e.ev.az : null, words: hit(e.ev.at, e.end), k: e.k };
      if (e.cut) o.cut = true;
      if (e.ev.anchored) o.anchored = true;
      if (e.info) o.info = e.info;
      return o;
    });
    X.jumps.forEach(function (jp) {
      if (!jp.event) return;
      var end = jp.dur ? jp.at + +jp.dur : len / sr;
      evs.push({ id: jp.id != null ? jp.id : null, kind: 'jump', type: null, at: r3(jp.at), end: r3(end), db: r2(+jp.db || 0), asked: +jp.db || 0, rise: riseOf(X, 'B', jp.at + 0.1, end, sr), words: hit(jp.at, end), k: jp.k });
    });
    evs.sort(function (x, y) { return x.k - y.k; });
    evs.forEach(function (o) { delete o.k; });
    if (X.events.length) rep.events = evs;
    if (X.changes.length) rep.changes = X.changeRep.map(function (o, k) {
      var ch = X.changes[k];
      if (ch.kind === 'swell' && !o.ignored) o.rise = riseOf(X, 'MB', ch.at + o.ramp, ch.at + (+ch.dur || 0) - o.ramp, sr);
      if (ch.kind === 'jump') o.rise = riseOf(X, 'B', ch.at + 0.1, ch.dur ? ch.at + +ch.dur : len / sr, sr);
      return o;
    });
    if (X.lead != null) { rep.lead = X.leadRep.lead; rep.leadInfo = X.leadRep.info; }
    if (X.react) rep.react = { raise: X.react.raise, pauseAbove: X.react.pauseAbove, maxPause: X.react.maxPause, who: X.react.who, maxRaiseDb: R ? r2(R.max) : 0 };
    if (X.pauses.length || X.react) rep.pauses = X.pauses;
    rep.layer = { duckDb: X.duck ? r2(X.duck.reductionDb) : 0 };
    if (X.ev.length) { rep.layer.voiceDb = r2(tr); rep.layer.voiceEstDb = r2(X.vRel); }   // the voice re the mix: delivered, estimated
    if (X.leanRep) rep.lean = X.leanRep;
    if (X.notes.length) rep.notes = X.notes;
  };
  // Delivered rise (dB) of a group over [t0, t1] s: (group + its delta) against the group alone. 'MB' = maskers + beds.
  // The group is delivered as S + S (g - 1) x the guard's gain.
  function riseOf(X, which, t0, t1, sr) {
    var S = X.sums, Gs = X.groups, dg = X.duck && X.duck.gain;
    if (!S || !Gs || !(t1 > t0)) return null;
    var a = Math.max(0, Math.round(t0 * sr)), b = Math.round(t1 * sr), keys = which === 'MB' ? ['M', 'B'] : [which], e0 = 0, e1 = 0;
    keys.forEach(function (k) {
      if (!S[k]) return;
      var gv = Gs[k] ? Gs[k].v : null;
      for (var c = 0; c < 2; c++) {
        var x = S[k][c];
        for (var i = a; i < Math.min(b, x.length); i++) { var f = gv ? 1 + (gv[i] - 1) * (dg ? dg[i] : 1) : 1, v = x[i] * f; e0 += x[i] * x[i]; e1 += v * v; }
      }
    });
    return e0 > 0 ? r2(10 * Math.log10(e1 / e0)) : null;
  }
})(typeof window !== 'undefined' ? window : globalThis);
