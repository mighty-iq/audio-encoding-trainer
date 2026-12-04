/* ES.game.growth — the Earshot level counts growth per exercise, from pooled evidence (ruling R16 amended,
   CONTRACTS-v1.1 §7). Pure; loads in Node with the engine.
   - A dial's estimate cannot see a one-step gain (its SD is 2–3 steps), so the evidence of an exercise is pooled: every
     scored trial of a training set is kept in a short buffer per exercise (the last P.keep): its delivered setting,
     the engine's trial features, the guessing floor of its slots, the proportion right and the number of slots.
     Trials whose answer memory could give (R14 c), "not there" trials, set-aside answers, listen-only items, warm-ups
     and fixed sets (learn:false) are left out.
   - At the end of the exercise's measuring week its start model is frozen: the learner's posterior means for every
     dial and context that has its own start (marks.js base, ≥ 50 updates; a dial measured later joins when its start
     is taken), plus one calibration offset c0, the ability shift in steps that makes the frozen model's mean predicted
     accuracy over the buffered trials of that week equal the accuracy observed. Dials without a start sit at today's
     estimate, unshifted; a trial measures growth when its focus dial's start was frozen before it.
   - Growth δ over the last P.n scored trials: the single ability shift in steps (each dial of the exercise moves
     dir·δ·step toward harder: 1.5 dB on a dB dial, half a level on an ordinal one) that best explains the window under
     the frozen model, by maximum likelihood with the engine's own psychometric (learner.predict on a frozen copy:
     guessing floor, lapse, item and format offsets), each trial weighted k^0.7 for its k correlated slots as the
     learner does; SE = 1/√(Fisher information).
   - The exercise has grown k half-steps when δ − 1.28·SE ≥ k/2 on two training days (marks 'g:<ex>#<k>', confirmed
     like every mark: two different days, new trials between); the level counts the highest k of each exercise and
     never takes one away (marks.js level).
   Record (game v4): gbuf[ex] = [[t, ck, dials, focus, live, feat, g, y, k]]; gstart[ex] = {at, m:{'ck.dial': m}, c0, n}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  // Parameters (calibration: tests/unit/game-simlib.mjs --r16; docs/dev/progress/game.md)
  var P = { n: 120, keep: 150, minN: 40, z: 1.28, maxK: 20, h: 0.05, iters: 8, cap: 12, perFocus: 0 };
  var FIXED = { weekly: 1, daily: 1, yardstick: 1 };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function MK() { return ES.game.marks; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function L() { return K().learner(); }

  // ---- the buffer
  /** A scored trial in compact form, or null when it does not count as evidence of growth. */
  function compact(trial, result, at) {
    var lr = L(), s = trial && trial.setting, m = (trial && trial.meta) || {};
    if (!lr || !s || !s.dials || !result || typeof result.prop !== 'number') return null;
    if (s.learn === false || m.learn === false || s.noUpdate || s.warmup || s.tutorial || m.demo || m.catch || m.memoryPossible === true) return null;
    if (result.aside || result.isCatch || result.listen || m.listen) return null;
    if (m.daily || m.weekly || m.yardstick || s.yardstick) return null;
    var ex = trial.ex, defs = (E().dials && E().dials[ex]) || [], dials = {}, live = [];
    defs.forEach(function (d) {
      var x = s.dials[d.id];
      if (!num(x)) return;
      dials[d.id] = x;
      if (d.live) live.push(typeof d.live === 'string' ? d.live : d.id);
    });
    if (!Object.keys(dials).length) return null;
    var f = typeof lr.featuresOf === 'function' ? lr.featuresOf(trial) : { offsetDb: m.offsetDb || 0 }, feat = {};
    ['offsetDb', 'levelRank', 'tmrDb', 'sw', 'fmtZ'].forEach(function (k) { if (num(f[k]) && f[k] !== 0) feat[k] = r3(f[k]); });
    if (Array.isArray(f.offsets) && f.offsets.length) feat.offsets = [r3(f.offsets.reduce(function (a, x) { return a + x; }, 0) / f.offsets.length)];
    if (f.fmt) feat.fmt = f.fmt;
    var slots = (trial.question && trial.question.slots) || [], g = 0;
    slots.forEach(function (sl) { g += f.fmt === 'type' && typeof lr.typedFloor === 'function' ? lr.typedFloor(ex, sl) : typeof lr.slotFloor === 'function' ? lr.slotFloor(sl) : 0.25; });
    g = slots.length ? g / slots.length : (typeof lr.gammaOf === 'function' ? lr.gammaOf(ex, dials) : 0.25);
    var ck = m.ctxKey || (typeof lr.ctxKey === 'function' ? lr.ctxKey(ex, false) : ex);
    return { ex: ex, row: [at || K().now(), ck, dials, s.focus || null, live, feat, r3(g), r3(Math.max(0, Math.min(1, result.prop))), Math.max(1, slots.length)] };
  }
  /** Add compact rows of one exercise to the record (inside a store update), keeping the last P.keep; counts them (the
      second day of a mark needs new trials of the exercise). */
  function add(r, ex, rows, p) {
    p = p || P;
    if (!rows || !rows.length) return;
    r.gbuf = r.gbuf || {}; r.gseen = r.gseen || {};
    var b = (r.gbuf[ex] || []).concat(rows);
    if (b.length > p.keep) b = b.slice(b.length - p.keep);
    r.gbuf[ex] = b;
    r.gseen[ex] = (r.gseen[ex] || 0) + rows.length;
  }

  // ---- the frozen model
  var frozen = null;
  /** A learner copy (no spread, no drift) holding the start's means, each shifted dir·a·step, for the dials with a
      start; dials without one (not measured yet) sit at the learner's estimate today, unshifted, so a dial that entered
      later cannot pass for growth. */
  function model(ex, st, a) {
    var lr = L();
    if (!lr || typeof lr.create !== 'function') return null;
    if (!frozen) frozen = lr.create(null, function () { return 0; });
    var defs = (E().dials && E().dials[ex]) || [], dials = frozen.state.dials = {};
    MK().contexts(ex).forEach(function (ck) {
      defs.forEach(function (d) {
        var key = ck + '.' + d.id, m0 = st.m[key];
        if (num(m0)) { dials[key] = { m: m0 + d.dir * a * MK().step(d), s: 1e-4, n: 1, at: 0 }; return; }
        var e = K().est(ex, d, ck);
        if (e) dials[key] = { m: e.m, s: 1e-4, n: 1, at: 0 };
      });
    });
    return frozen;
  }
  /** Dials whose start is frozen: those with a dial start (marks.js base: ≥ P.startN updates) when the exercise's start
      is frozen, and later ones from the moment their own start is taken (st.mt). */
  function lateStarts(r, ex, st) {
    var base = obj(r.base);
    MK().contexts(ex).forEach(function (ck) {
      ((E().dials && E().dials[ex]) || []).forEach(function (d) {
        var key = ck + '.' + d.id, b = base[key];
        if (num(st.m[key]) || !b || !num(b.m)) return;
        st.m[key] = r3(b.m); st.mt = st.mt || {}; st.mt[key] = b.at || 0;
      });
    });
  }
  /** Rows that measure growth: after the freeze, with a focus dial whose start was frozen before the row. */
  function windowRows(r, ex, st, p) {
    var rows = obj(r.gbuf)[ex] || [];
    return rows.filter(function (row) {
      if (!(row[0] > st.at) || !row[3]) return false;
      var key = row[1] + '.' + row[3];
      return num(st.m[key]) && !(st.mt && st.mt[key] && row[0] <= st.mt[key]);
    }).slice(-p.n);
  }
  function pOf(F, ex, row) {
    var p = F.predict(ex, row[2], row[5], { ctxKey: row[1], live: row[4], focus: row[3] || undefined, gamma: row[6], fmtZ: row[5].fmtZ || 0 });
    return Math.max(1e-4, Math.min(1 - 1e-4, p));
  }
  /** Predictions at shift a (on top of each row's calibration: c0, or the row's focus dial's own when P.perFocus). */
  function preds(ex, st, a, rows, raw) {
    var out = new Array(rows.length), groups = {};
    rows.forEach(function (row, i) {
      var c = raw ? 0 : (st.cf && num(st.cf[row[1] + '.' + row[3]]) ? st.cf[row[1] + '.' + row[3]] : st.c0);
      (groups[c] = groups[c] || []).push(i);
    });
    var ok = true;
    Object.keys(groups).forEach(function (c) {
      var F = model(ex, st, a + (+c));
      if (!F) { ok = false; return; }
      groups[c].forEach(function (i) { out[i] = pOf(F, ex, rows[i]); });
    });
    return ok ? out : null;
  }
  function wOf(row) { return Math.pow(row[8], 0.7); }
  /** Freeze an exercise's start model (inside a store update), once its measuring week is over: the learner's means for
      every dial and context, and the calibration c0 over the buffered trials. Returns the start or null. */
  function freeze(r, ex, now, p) {
    p = p || P;
    r.gstart = r.gstart || {};
    if (r.gstart[ex]) return r.gstart[ex];
    var rows = obj(r.gbuf)[ex] || [];
    if (rows.length < p.minN) return null;
    // the start: each dial's own start (marks.js base) where it has one, else its estimate when it has P.startN updates
    var defs = (E().dials && E().dials[ex]) || [], m = {}, base = obj(r.base);
    MK().contexts(ex).forEach(function (ck) {
      defs.forEach(function (d) {
        var key = ck + '.' + d.id, b = base[key], e = K().est(ex, d, ck);
        if (b && num(b.m)) m[key] = r3(b.m);
        else if (e && !e.prior && e.n >= MK().P.startN) m[key] = r3(e.m);
      });
    });
    if (!Object.keys(m).length) return null;
    var st = { at: now, m: m, c0: 0, n: rows.length };
    st.c0 = r3(calibrate(ex, st, rows, p));
    if (p.perFocus) {
      // one calibration per focus dial with enough trials in the week (the model fits some dials better than others)
      var by = {};
      rows.forEach(function (row) { if (row[3]) (by[row[1] + '.' + row[3]] = by[row[1] + '.' + row[3]] || []).push(row); });
      st.cf = {};
      Object.keys(by).forEach(function (key) { if (by[key].length >= p.perFocus) st.cf[key] = r3(calibrate(ex, st, by[key], p)); });
    }
    r.gstart[ex] = st;
    return st;
  }
  /** c: mean predicted accuracy at shift c equals the accuracy observed (bisection; monotone in c). */
  function calibrate(ex, st, rows, p) {
    var obs = 0, W = 0;
    rows.forEach(function (row) { var w = wOf(row); obs += w * row[7]; W += w; });
    obs /= W;
    var lo = -p.cap, hi = p.cap;
    for (var it = 0; it < 40; it++) {
      var mid = (lo + hi) / 2, ps = preds(ex, st, mid, rows, true), mean = 0;
      if (!ps) return 0;
      ps.forEach(function (x, i) { mean += wOf(rows[i]) * x; });
      mean /= W;
      if (mean < obs) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  /** Growth of an exercise over its frozen start: {delta, se, careful, n} in steps, or null. */
  function estimate(r, ex, p) {
    p = p || P;
    var st = obj(r.gstart)[ex];
    if (!st || !st.m) return null;
    var rows = windowRows(r, ex, st, p);
    if (rows.length < p.minN) return null;
    var a = 0, info = 0;
    for (var it = 0; it < p.iters; it++) {
      var p0 = preds(ex, st, a, rows), p1 = preds(ex, st, a + p.h, rows);
      if (!p0 || !p1) return null;
      var score = 0; info = 0;
      rows.forEach(function (row, i) {
        var w = wOf(row), pp = p0[i], dp = (p1[i] - pp) / p.h, v = pp * (1 - pp);
        score += w * (row[7] - pp) * dp / v;
        info += w * dp * dp / v;
      });
      if (!(info > 1e-9)) return null;
      var stp = Math.max(-2, Math.min(2, score / info));
      a = Math.max(-p.cap, Math.min(p.cap, a + stp));
      if (Math.abs(stp) < 1e-3) break;
    }
    var se = 1 / Math.sqrt(info);
    return { delta: r3(a), se: r3(se), careful: r3(a - p.z * se), n: rows.length };
  }
  /** After a learning set of ex (inside a store update), once its start is frozen: pass the half-steps the careful
      growth reaches; returns the newly confirmed ones (marks.describe). */
  function check(r, ex, now, p) {
    p = p || P;
    var G = ES.game.growth.estimate(r, ex, p), out = [];        // late-bound: the meters read the same estimate
    if (!G) return out;
    r.marks = r.marks || {};
    var today = MK().dayKey(now), kmax = Math.min(p.maxK, Math.floor(2 * G.careful + 1e-9)), seen = obj(r.gseen)[ex] || 0;
    for (var k = 1; k <= kmax; k++) {
      var id = 'g:' + ex + '#' + k, m = r.marks[id];
      if (m && m.c) continue;
      if (!m) m = r.marks[id] = { kind: 'grow', ex: ex, k: k, p: [], n: 0, at: now };
      if (MK().pass(m, seen, today, MK().P)) { m.c = now; out.push(MK().describe(id, m)); }
    }
    return out;
  }
  /** After a learning set (inside a store update): add its rows, freeze the start once the measuring week is over, and
      check growth. Returns the newly confirmed half-steps. */
  function onSet(r, ex, rows, now, measuring, p) {
    p = p || P;
    add(r, ex, rows, p);
    if (measuring) return [];
    if (!obj(r.gstart)[ex] && !freeze(r, ex, now, p)) return [];
    lateStarts(r, ex, r.gstart[ex]);
    return check(r, ex, now, p);
  }
  /** Half-steps confirmed per exercise: {ex: k}. */
  function confirmedK(r) {
    var ms = obj(obj(r).marks), out = {};
    Object.keys(ms).forEach(function (id) { var m = ms[id]; if (m && m.kind === 'grow' && num(m.c) && (!out[m.ex] || m.k > out[m.ex])) out[m.ex] = m.k; });
    return out;
  }
  var HALF = ['no', 'half a step', 'one step', '1.5 steps', 'two steps', '2.5 steps', 'three steps'];
  /** k half-steps in words: "half a step", "one step", "1.5 steps", … */
  function halfWords(k) { return HALF[k] || (k % 2 ? K().num(k / 2, 1) : String(k / 2)) + ' steps'; }

  ES.game.growth = { P: P, compact: compact, add: add, freeze: freeze, calibrate: calibrate, estimate: estimate, check: check, onSet: onSet, windowRows: windowRows,
    confirmedK: confirmedK, halfWords: halfWords, _model: model, FIXED: FIXED };
})(typeof window !== 'undefined' ? window : globalThis);
