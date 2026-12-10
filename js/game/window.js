/* ES.game.window — each dial's careful value from a fixed-size recent window of the exercise's scored trials (ruling R16,
   second amendment, CONTRACTS-v1.1 §7). Pure; loads in Node with the engine.
   - The learner's posterior tightens as trials pile up, so a rung read from it arrives with time played. The Earshot
     level reads rungs from a window instead: the last P.n scored trials of the exercise, kept in compact form (the
     delivered setting, the engine's trial features, the guessing floor of the slots, the proportion right and the number
     of slots). Trials whose answer memory could give (R14 c), "not there" trials, set-aside answers, listen-only items,
     warm-ups and fixed sets (learn:false) are left out, and in 1.2 event, Storm and Wild Night trials (ES.engine.evidence).
   - Per dial and context with at least P.minFocus window trials as the focus: the threshold that best explains the
     window under the engine's own psychometric (learner.predict on a learner copy with no spread or drift: guessing
     floor, lapse, item and format offsets; every other dial at the learner's estimate), each trial weighted k^0.7 for
     its k correlated slots as the learner does, combined with the dial's prior (the engine's population prior, SD
     widened by P.priorK) so that a window of all-right or all-wrong answers still has a finite careful side: the mode
     of the window's posterior by Newton's method from the learner's estimate, its SD = 1/√(Fisher information + prior
     precision). Its precision depends on the window's size, never on how much the player has played in all.
   - record.js stores the estimates (west) after each learning set and reads rungs, venue masteries and the Progress
     meters through them (core.useWindow), so the level describes what the player handles now.
   Record (game v5): gbuf[ex] = [[t, ck, dials, focus, live, feat, g, y, k]] (the last P.keep); west[ex] = {at, d:{'ck.dial':
   {m, s, n}}}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  // Parameters (calibration: tests/unit/game-simlib.mjs --r16; docs/dev/progress/game.md)
  var P = { n: 150, keep: 150, minFocus: 15, minNuis: 5, joint: 1, h: 0.02, iters: 8, span: 12, priorK: 1 };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function L() { return K().learner(); }

  // ---- the buffer
  /** A scored trial in compact form, or null when it does not count. */
  function compact(trial, result, at) {
    var lr = L(), s = trial && trial.setting, m = (trial && trial.meta) || {};
    if (!lr || !s || !s.dials || !result || typeof result.prop !== 'number') return null;
    if (s.learn === false || m.learn === false || s.noUpdate || s.warmup || s.tutorial || m.demo || m.catch || m.memoryPossible === true) return null;
    if (result.aside || result.isCatch || result.listen || m.listen) return null;
    if (m.daily || m.weekly || m.yardstick || s.yardstick) return null;
    // 1.2 (B10, E1, E2): event trials, Storm and Wild Night trials are no evidence for a level (ES.engine.evidence), so a
    // surprise set never moves the Earshot level
    if (m.wild || m.storm || (m.ev && Array.isArray(m.ev.list) && m.ev.list.length)) return null;
    if (typeof E().evidence === 'function' && !E().evidence(trial)) return null;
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
  /** Add compact rows of one exercise (inside a store update), keeping the last P.keep. */
  function add(r, ex, rows, p) {
    p = p || P;
    if (!rows || !rows.length) return;
    r.gbuf = r.gbuf || {};
    var b = (r.gbuf[ex] || []).concat(rows);
    if (b.length > p.keep) b = b.slice(b.length - p.keep);
    r.gbuf[ex] = b;
  }

  // ---- the window's estimate of each dial
  var copy = null;
  /** A learner copy (no spread, no drift) with every dial of ex at the learner's estimate, dial `key` at m. */
  function model(ex, key, m) {
    var lr = L();
    if (!lr || typeof lr.create !== 'function') return null;
    if (!copy) copy = lr.create(null, function () { return 0; });
    var dials = copy.state.dials = {};
    ES.game.marks.contexts(ex).forEach(function (ck) {
      ((E().dials && E().dials[ex]) || []).forEach(function (d) {
        var k = ck + '.' + d.id, e = k === key ? null : K().est(ex, d, ck, true);
        dials[k] = { m: k === key ? m : e ? e.m : d.prior.m, s: 1e-4, n: 1, at: 0 };
      });
    });
    return copy;
  }
  /** A learner copy with the dials `defs` of context ck at values th (every other dial at the learner's estimate). */
  function modelAt(ex, ck, defs, th) {
    var lr = L();
    if (!lr || typeof lr.create !== 'function') return null;
    if (!copy) copy = lr.create(null, function () { return 0; });
    var dials = copy.state.dials = {}, at = {};
    defs.forEach(function (d, i) { at[d.id] = th[i]; });
    ES.game.marks.contexts(ex).forEach(function (c) {
      ((E().dials && E().dials[ex]) || []).forEach(function (d) {
        var k = c + '.' + d.id, mine = c === ck && at[d.id] !== undefined, e = mine ? null : K().est(ex, d, c, true);
        dials[k] = { m: mine ? at[d.id] : e ? e.m : d.prior.m, s: 1e-4, n: 1, at: 0 };
      });
    });
    return copy;
  }
  function solve(A, b) {                                   // Gauss-Jordan with partial pivoting; null when singular
    var n = b.length, M = A.map(function (row, i) { return row.slice().concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c;
      for (var r0 = c + 1; r0 < n; r0++) if (Math.abs(M[r0][c]) > Math.abs(M[piv][c])) piv = r0;
      if (!(Math.abs(M[piv][c]) > 1e-12)) return null;
      var tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      for (var r1 = 0; r1 < n; r1++) {
        if (r1 === c) continue;
        var f = M[r1][c] / M[c][c];
        for (var k = c; k <= n; k++) M[r1][k] -= f * M[c][k];
      }
    }
    return M.map(function (row, i) { return row[n] / row[i]; });
  }
  /** Joint estimate of the dials of one context (each with its prior): every dial with P.minNuis focus trials is free,
      so a dial that trades off against another in the window (Far's distance against its echo) carries that
      uncertainty in its SD (the diagonal of the inverse information) instead of leaning on the learner's estimate of
      the other. Reported: dials with P.minFocus focus trials. */
  function jointCk(ex, ck, rows, foc, p, out) {
    var defs = ((E().dials && E().dials[ex]) || []).filter(function (d) { return !d.live && (foc[d.id] || 0) >= p.minNuis; });
    if (!defs.some(function (d) { return foc[d.id] >= p.minFocus; })) return;
    var k = defs.length, th = defs.map(function (d) { var e = K().est(ex, d, ck, true); return e && !e.prior ? e.m : d.prior.m; });
    var mu = defs.map(function (d) { return d.prior.m; }), tau = defs.map(function (d) { return 1 / Math.pow(d.prior.s * (p.priorK || 1), 2); });
    var idx = defs.map(function (d) { var a = []; rows.forEach(function (row, j) { if (num(row[2][d.id])) a.push(j); }); return a; });
    var H = null, ok = false;
    for (var it = 0; it < p.iters; it++) {
      var F0 = modelAt(ex, ck, defs, th), p0 = rows.map(function (row) { return pOf(F0, ex, row); });
      var G = defs.map(function (d, i) {
        var t2 = th.slice(); t2[i] += p.h;
        var Fi = modelAt(ex, ck, defs, t2), g = {};
        idx[i].forEach(function (j) { g[j] = (pOf(Fi, ex, rows[j]) - p0[j]) / p.h; });
        return g;
      });
      var sc = defs.map(function (d, i) { return (mu[i] - th[i]) * tau[i]; });
      H = defs.map(function (d, i) { return defs.map(function (d2, l) { return i === l ? tau[i] : 0; }); });
      rows.forEach(function (row, j) {
        var w = Math.pow(row[8], 0.7), pp = p0[j], v = pp * (1 - pp), res = row[7] - pp, gs = [];
        for (var i = 0; i < k; i++) gs.push(G[i][j] || 0);
        for (var i2 = 0; i2 < k; i2++) {
          if (!gs[i2]) continue;
          sc[i2] += w * res * gs[i2] / v;
          for (var l = 0; l < k; l++) if (gs[l]) H[i2][l] += w * gs[i2] * gs[l] / v;
        }
      });
      var st = solve(H, sc);
      if (!st) { ok = false; break; }
      ok = true;
      var big = 0;
      defs.forEach(function (d, i) { var x = Math.max(-2, Math.min(2, st[i])); big = Math.max(big, Math.abs(x)); th[i] = Math.max(d.min - p.span, Math.min(d.max + p.span, th[i] + x)); });
      if (big < 1e-3) break;
    }
    if (!ok || !H) return;
    defs.forEach(function (d, i) {
      if (foc[d.id] < p.minFocus) return;
      var e = []; for (var l = 0; l < k; l++) e.push(l === i ? 1 : 0);
      var col = solve(H, e);                               // the i-th column of the inverse: its diagonal is the variance
      if (col && col[i] > 0) out[ck + '.' + d.id] = { m: r3(th[i]), s: r3(Math.sqrt(col[i])), n: foc[d.id] };
    });
  }
  function pOf(F, ex, row) {
    var p = F.predict(ex, row[2], row[5], { ctxKey: row[1], live: row[4], focus: row[3] || undefined, gamma: row[6], fmtZ: row[5].fmtZ || 0 });
    return Math.max(1e-4, Math.min(1 - 1e-4, p));
  }
  /** The window's estimate of every dial with enough focus trials: {'ck.dial': {m, s, n}} (n: the dial's focus trials). */
  function estimates(r, ex, p) {
    p = p || P;
    var rows = (obj(r.gbuf)[ex] || []).slice(-p.n), out = {}, focus = {};
    rows.forEach(function (row) { if (row[3]) { var k = row[1] + '.' + row[3]; focus[k] = (focus[k] || 0) + 1; } });
    if (p.joint) {
      var byCk = {};
      Object.keys(focus).forEach(function (key) { var i = key.lastIndexOf('.'), ck = key.slice(0, i); (byCk[ck] = byCk[ck] || {})[key.slice(i + 1)] = focus[key]; });
      Object.keys(byCk).forEach(function (ck) { jointCk(ex, ck, rows.filter(function (row) { return row[1] === ck; }), byCk[ck], p, out); });
      return out;
    }
    Object.keys(focus).forEach(function (key) {
      if (focus[key] < p.minFocus) return;
      var i = key.lastIndexOf('.'), ck = key.slice(0, i), d = K().dialDef(ex, key.slice(i + 1));
      if (!d) return;
      var mine = rows.filter(function (row) { return row[1] === ck && num(row[2][d.id]); });
      var e0 = K().est(ex, d, ck, true), m = e0 ? e0.m : d.prior.m, info = 0, ok = true;
      var mu0 = d.prior.m, tau = 1 / Math.pow(d.prior.s * (p.priorK || 1), 2);
      for (var it = 0; it < p.iters && ok; it++) {
        var F0 = model(ex, key, m), p0 = mine.map(function (row) { return pOf(F0, ex, row); });
        var F1 = model(ex, key, m + p.h), p1 = mine.map(function (row) { return pOf(F1, ex, row); });
        var score = (mu0 - m) * tau; info = tau;
        mine.forEach(function (row, j) {
          var w = Math.pow(row[8], 0.7), pp = p0[j], dp = (p1[j] - pp) / p.h, v = pp * (1 - pp);
          score += w * (row[7] - pp) * dp / v;
          info += w * dp * dp / v;
        });
        if (!(info > 1e-9)) { ok = false; break; }
        var st = Math.max(-2, Math.min(2, score / info));
        m = Math.max(d.min - p.span, Math.min(d.max + p.span, m + st));
        if (Math.abs(st) < 1e-3) break;
      }
      if (ok && info > 1e-9) out[key] = { m: r3(m), s: r3(1 / Math.sqrt(info)), n: focus[key] };
    });
    return out;
  }
  /** After a learning set (inside a store update): add its rows and store the window's estimates of ex. */
  function onSet(r, ex, rows, now, p) {
    p = p || P;
    add(r, ex, rows, p);
    r.west = r.west || {};
    r.west[ex] = { at: now, d: estimates(r, ex, p) };
    return r.west[ex];
  }

  ES.game.window = { P: P, compact: compact, add: add, estimates: estimates, onSet: onSet, _model: model, _solve: solve };
})(typeof window !== 'undefined' ? window : globalThis);
