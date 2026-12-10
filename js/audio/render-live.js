/* Earshot render: live voices on parts (plan 1.1 D9 and A1's always-on floor; CONTRACTS-v1.1 §4; research
   docs/research/v1.1/R13-changing-voices.md §5, §7). For one part, in this order: lilt (only while
   ES.audio.native.liltOk is true) -> pace (WSOLA along a time map, total duration kept) -> swell + floor loudness
   curve; then render.js runs the part's fx and calibrates it to part.db as for any part, so the part's active level
   stays the planned level. Word times from the manifest (`wt`) go through the realised time map; each word's level
   offset is the change the movement causes on that word, re the same word in the unmoved clip at the same planned
   level (measured on the moved clip before fx; in a room it describes the direct sound). Every draw comes from the
   part's own random stream (forks 'pace', 'swell', 'floor'). MIT licence.
   part.live = { swell?: {range (dB peak-to-trough), shape: 'drift'|'trail'|'dip'|'lean', at? (s, clip time of the
                 word a dip or lean targets), direct? (in a room: move the direct sound only, the room sound stays)},
                 pace?: {m (0-0.75), hz (0.7-1.3, drawn when absent), phase (rad, drawn when absent)},
                 floor?: {db (drift within +-db, default 1.5), m (pace wobble, default 0.1)},
                 lilt?: {k (contour scale: 1.5 lively, 0.25 flat), maxSt (default 5)} } */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp, P = A.prep = A.prep || {};
  var TAIL = { tail: D.SOURCE_TAIL }, TAU = 2 * Math.PI;

  function r3(x) { return x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000; }
  function meta(id) { try { return A.assets && A.assets.meta ? A.assets.meta(id) : null; } catch (e) { return null; } }

  // Words of a clip: [{w, a, b}] in samples of the clip. From the manifest's words + wt; without word times, one
  // entry (the clip's text) over its speech span.
  P.wordsOf = function (id, x, sr) {
    var m = meta(id) || {}, ws = m.words || [], wt = m.wt, n = x.length, out = [];
    if (wt && wt.length && wt.length === ws.length) {
      for (var i = 0; i < wt.length; i++) {
        var a = Math.max(0, Math.min(n, Math.round(+wt[i][0] * sr))), b = Math.max(a, Math.min(n, Math.round(+wt[i][1] * sr)));
        out.push({ w: ws[i], a: a, b: b });
      }
      return out;
    }
    var sp = D.speechSpan(x, sr);
    return [{ w: m.text || ws.join(' ') || String(id), a: Math.round(sp[0] * sr), b: Math.round(sp[1] * sr) }];
  };

  var cache = [], CACHE = 8;
  /* d = {x, lev} (the decoded clip and its active level), p = the part, rng = the part's live stream.
     Returns {y, yRoom (only for swell.direct), lev (active level of y), map (input -> output samples), words:
     [{w, t0, t1 (s, part time), offsetDb}], dur (s), info (what was drawn, for the report and the export),
     curve ({v: total dB curve, dt, swell: the swell's own curve, span: speech span in s}, or null)}. */
  P.live = function (d, p, sr, rng, warn, key) {
    if (key && p.live && p.live.lilt) key += '|liltOk:' + !!(A.native && A.native.liltOk);
    if (key) for (var c = 0; c < cache.length; c++) if (cache[c].key === key) { cache[c].hit.forEach(warn); return cache[c].res; }
    var lv = p.live || {}, x = d.x, y = x, n = x.length, info = {}, notes = [], note = function (m) { notes.push(m); warn(m); };
    // 1. lilt (gated bet, R13 §7.6-3)
    var lt = lv.lilt;
    if (lt && lt.k != null && +lt.k !== 1) {
      if (A.native && A.native.liltOk === true && D.lilt) { y = D.lilt(x, sr, { k: +lt.k, maxSt: lt.maxSt }).y; info.lilt = { k: +lt.k }; }
      else { note('live lilt is behind its quality gate (ES.audio.native.liltOk is false): not applied'); info.lilt = { k: +lt.k, applied: false }; }
    }
    // 2. pace; the floor's wobble when it is larger than the asked pace (one curve per voice, never two)
    var pr = D.fork(rng, 'pace'), hz = 0.7 + 0.6 * pr.next(), ph = TAU * pr.next();
    var pc = lv.pace || null, fl = lv.floor || null;
    var mP = pc ? Math.max(0, +pc.m || 0) : 0, mF = fl ? Math.max(0, fl.m == null ? 0.1 : +fl.m || 0) : 0, m = Math.max(mP, mF);
    if (pc && mP >= mF) { if (pc.hz != null) hz = +pc.hz; if (pc.phase != null) ph = +pc.phase; }
    var map = null;
    if (m > 0) {
      var pm = D.paceMap(y.length, sr, { m: m, hz: hz, phase: ph }), wr = D.wsolaMap(y, sr, pm);
      map = D.realMap(wr.starts, wr.hop, y.length, wr.y.length);
      y = wr.y;
      info.pace = { m: r3(m), mEff: r3(pm.mEff), hz: r3(hz), phase: r3(ph), from: mP >= mF ? 'pace' : 'floor' };
      if (pm.mEff < m - 1e-9) note('live pace m ' + m + ' lowered to ' + r3(pm.mEff) + ' to keep the local speed within 0.57-4');
    }
    if (!map) map = D.identityMap(n);
    // 3. words through the map; the speech span
    var wIn = P.wordsOf(p.clip, x, sr), wOut = wIn.map(function (w) { return [map.fwd(w.a), map.fwd(w.b)]; });
    var dur = y.length / sr, span = [wOut[0][0] / sr, wOut[wOut.length - 1][1] / sr];
    if (!(span[1] > span[0])) span = D.speechSpan(y, sr);
    // 4. loudness: swell + floor drift (dB curve), slope-limited, applied as a gain
    var fdb = fl ? Math.max(0, fl.db == null ? 1.5 : +fl.db || 0) : 0, sw = lv.swell || null, R = sw ? Math.max(0, +sw.range || 0) : 0;
    var yG = y, yRoom = null, curve = null;
    if (R > 0 || fdb > 0) {
      var fc = D.floorCurve(dur, fdb, D.fork(rng, 'floor')), v = fc.v, dt = fc.dt, swi = null, vRoom = null;
      if (R > 0) {
        if (sw.direct) vRoom = new Float32Array(v); // the room sound keeps the voice's own drift only (R13 §7.3: Far)
        swi = D.swellCurve({ range: R, shape: sw.shape, at: sw.at != null ? map.fwd(+sw.at * sr) / sr : null, span: span, dur: dur,
          words: wOut.map(function (o) { return [o[0] / sr, o[1] / sr]; }), budget: Math.max(1, D.SLOPE_DB_150 - D.floorShare(fdb) - 0.05) }, D.fork(rng, 'swell'));
        for (var i = 0; i < v.length; i++) v[i] += swi.v[i];
        info.swell = { range: R, realised: r3(swi.realised), shape: swi.shape, at: swi.at != null ? r3(map.inv(swi.at * sr) / sr) : null, direct: !!sw.direct };
      }
      var lim = D.limitCurve(v, dt, D.SLOPE_DB_150 - 0.01);
      if (lim < 1) { note('live loudness curve scaled by ' + r3(lim) + ' to keep 6 dB per 150 ms'); if (info.swell) info.swell.scaled = r3(lim); }
      if (vRoom) yRoom = fdb > 0 ? D.applyDbCurve(y, sr, vRoom, dt) : y;
      curve = { v: v, dt: dt, swell: swi ? swi.v : null, span: span };
      yG = D.applyDbCurve(y, sr, v, dt);
    }
    if (fl) info.floor = { db: fdb, m: mF };
    // 5. level and word offsets (re the unmoved clip at the same planned level)
    var lev = yG === x ? d.lev : D.activeDb(yG, sr, TAIL);
    var offs = yG === x ? wIn.map(function () { return 0; }) : D.wordOffsets(x, d.lev, yG, lev,
      wIn.map(function (w) { return [w.a, w.b]; }), wOut.map(function (o) { return [Math.round(o[0]), Math.round(o[1])]; }));
    var res = { y: yG, yRoom: yRoom, lev: lev, map: map, dur: dur, info: info, curve: curve,
      words: wIn.map(function (w, k) { return { w: w.w, t0: wOut[k][0] / sr, t1: wOut[k][1] / sr, offsetDb: offs[k] == null ? null : Math.round(offs[k] * 100) / 100 }; }) };
    if (key) { cache.unshift({ key: key, res: res, hit: notes }); if (cache.length > CACHE) cache.pop(); }
    return res;
  };

  // fx times given in the clip's own time (mask t0/t1, e.g. Repair's lost word) follow the time map.
  P.remapFx = function (fx, map, sr) {
    if (!fx || !fx.length || !map || map.inP.length === 2 && map.outP[1] === map.inP[1]) return fx;
    return fx.map(function (f) {
      if (!f || f.type !== 'mask') return f;
      var g = {}; for (var k in f) g[k] = f[k];
      g.t0 = map.fwd((+f.t0 || 0) * sr) / sr; g.t1 = map.fwd((+f.t1 || 0) * sr) / sr;
      return g;
    });
  };
  // Duration factor of an fx chain (wsola speed, resample ratio): word times scale with it.
  P.fxTimeScale = function (fx) {
    var k = 1;
    (fx || []).forEach(function (f) {
      if (!f) return;
      if (f.type === 'wsola') { var s = f.rate != null ? +f.rate : f.speed != null ? +f.speed : 1; k /= D.clamp(s || 1, 0.67, 3); }
      else if (f.type === 'resample') k *= D.clamp(+f.ratio || 1, 0.5, 2);
    });
    return k;
  };
  /* Time map of an fx chain when it holds a span mask (1.2 B-03), stage by stage: wsola and resample scale the time;
     a mask with `span` moves what follows its stretch by span - (t1 - t0) and maps the stretch onto [t0, t0 + span]. */
  P.fxTimeMap = function (fx, live) {
    var st = [];
    (fx || []).forEach(function (f) {
      if (!f) return;
      if (f.type === 'wsola' || f.type === 'resample') st.push({ k: P.fxTimeScale([f]) });
      else if (f.type === 'mask' && f.span != null && isFinite(+f.span)) {
        var m = live && live.map ? P.remapFx([f], live.map, live.sr)[0] : f, a = +m.t0 || 0, b = Math.max(a, +m.t1 || 0);
        st.push({ a: a, b: b, s: Math.max(0, +f.span) });
      }
    });
    if (!st.some(function (q) { return q.s != null; })) return null;
    return function (t) {
      st.forEach(function (q) {
        if (q.k != null) t *= q.k;
        else if (t >= q.b) t += q.s - (q.b - q.a);
        else if (t > q.a) t = q.a + (t - q.a) * (q.b > q.a ? q.s / (q.b - q.a) : 0);
      });
      return t;
    };
  };
  /* Words of a part for the report: [{w, t0, t1 (s, trial time), offsetDb}]. lv = P.live's result or null (then the
     manifest's words, unmoved: offsets 0). */
  P.partWords = function (p, x, sr, lv, at) {
    var k = P.fxTimeScale(p.fx), base = (+at || 0), map = P.fxTimeMap(p.fx, lv ? { map: lv.map, sr: sr } : null);
    var ws = lv ? lv.words : P.wordsOf(p.clip, x, sr).map(function (w) { return { w: w.w, t0: w.a / sr, t1: w.b / sr, offsetDb: 0 }; });
    if (map) return ws.map(function (w) { return { w: w.w, t0: r3(base + map(w.t0)), t1: r3(base + map(w.t1)), offsetDb: w.offsetDb }; });
    return ws.map(function (w) { return { w: w.w, t0: r3(base + k * w.t0), t1: r3(base + k * w.t1), offsetDb: w.offsetDb }; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
