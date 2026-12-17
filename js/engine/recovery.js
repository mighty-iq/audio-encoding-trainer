/* Earshot engine — estimators for the Lab and the game (1.2; PLAN-v1.2 F2, F3; CONTRACTS-v1.2 §2.5; R18 §6, R19 §5.3,
   §7, R20 §6). Pure functions on trial rows (the `trials` record's arrays, ROW_V3: migrate.js) or plain objects
   {ex, planned, ev, ch, tags, prop}.
   - recovery.estimate(records, opts) → {costDb, lo, hi, n, logit, base, curve: [{bin, lag, n, acc, exp, shrunk}],
     firstEvent: {costDb, lo, hi, n}, byEx: {ex: {costDb, lo, hi, n, seFit, seBase, priorDb, priorSd, first?, …}},
     after: {n, k, exp}, source}: the cost of an event (or, with opts.source 'changes', of
     a scene change) on the words that start after it ("after" tags), in dB through each exercise's psychometric slope
     on its level dial, with an interval (opts.z, default 1.645: 90 %). Each word is expected to be right with the
     trial's planned accuracy without the event (planned + the event's planned cost, from the row's `ev`); the
     player's general distance from the plan (their trials without events) is taken out first, so "events cost more"
     is never "this player is below the plan everywhere"; the shift is shrunk toward a prior (R18 §6.3: 15–20 points on
     the next word at a 75–85 % baseline, about 4–5 dB against talkers and 1.5–2.5 dB in noise). The first event of each
     sitting ("r3f" in `ev`) is reported apart (R19 §8.2). curve: accuracy by time since the event's end (0–0.5, 0.5–1,
     1–2, ≥ 2 s) beside its expectation, plus the words during events and the clear ones; shrunk = each bin pulled
     toward its expectation by 10 words (per-player shrinkage, F2).
   - adapt.rate(records, condition, opts) → {slope, se, lo, hi, a, first, last, n, gain}: learning speed in a condition
     never heard (F3; Kattner 2017): a logistic in trial index over the first 16 trials of the condition (records in
     time order; condition: a function(row) → bool, or a string that the row's `cond`, `bed` or `clip` column holds),
     each trial's own planned accuracy as the offset when known, each trial weighted by its scored words (row.w) with a
     quasi-binomial dispersion (phi ≥ 1) when words are pooled per trial, weak priors on the intercept and the slope. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var P = {
    // Prior cost in dB on each exercise's level dial: about 4–5 dB against talkers, 1.5–2.5 dB in noise (R18 §6.3, our
    // arithmetic). PAPER: Liang, Brown, Noyce & Shinn-Cunningham 2025, JASA 158(5):4048–4058, supplementary material —
    // correct PRIOR_DB and PRIOR_SD from its absolute accuracies with and without events.
    PRIOR_DB: { crowd: 4.5, conversation: 4.5, far: 2, repair: 2, echo: 2, strange: 2 }, PRIOR_SD_DB: 3, FLAT_SD_DB: 40,
    BINS: [[0, 0.5], [0.5, 1], [1, 2], [2, Infinity]], SHRINK: 10, Z: 1.645,
    RATE: { n: 16, aSd: 2, bSd: 0.5 }
  };
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function L(z) { return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)); }
  function logit(p) { p = Math.min(1 - 1e-6, Math.max(1e-6, p)); return Math.log(p / (1 - p)); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  // a row's columns by name (arrays: migrate.js ROW_V3; objects: their own fields)
  function col(row, name) {
    if (Array.isArray(row)) return E.features && E.features.col ? E.features.col(row, name) : null;
    return row ? row[name] : null;
  }
  function slopeOf(ex) {
    var m = (E.dialMeta || {})[ex] || {}, d = m.primary && E.dialDef ? E.dialDef(ex, m.primary) : null;
    return d ? d.slope : 0.25;
  }
  // "r3f c0.11 horn@1.23+4" → {rung, first, cost}
  function parseEv(s) {
    if (typeof s !== 'string' || !s) return null;
    var m = /^r(\d)(f?) c([0-9.]+)/.exec(s);
    return m ? { rung: +m[1], first: m[2] === 'f', cost: +m[3] } : { rung: null, first: false, cost: 0 };
  }
  // "c1 a0@0.42 d1@0.1" → [{tag, ok, lag}]
  function parseTags(s) {
    var M = { d: 'during', a: 'after', c: 'clear' };
    return String(s || '').split(' ').filter(Boolean).map(function (x) {
      var at = x.indexOf('@');
      return { tag: M[x.charAt(0)] || null, ok: x.charAt(1) === '1', lag: at > 0 ? +x.slice(at + 1) : null };
    }).filter(function (w) { return w.tag; });
  }
  /* MAP of one logit shift δ for outcomes y with predictors η (P(y) = L(η − δ)), prior N(m0, s0²); weights w. Returns
     {d, se}. Newton's method from m0. */
  function shift(obs, m0, s0) {
    var d = m0, prec0 = 1 / (s0 * s0), info = prec0;
    for (var it = 0; it < 30; it++) {
      var g = (m0 - d) * prec0, h = prec0;
      obs.forEach(function (o) { var p = L(o.eta - d), w = o.w || 1; g += w * (p - o.y); h += w * p * (1 - p); });
      var step = g / h;                                   // the log posterior's slope over its curvature (a maximum)
      d += step; info = h;
      if (Math.abs(step) < 1e-7) break;
    }
    return { d: d, se: 1 / Math.sqrt(info) };
  }
  function estimate(records, opts) {
    opts = opts || {};
    var src = opts.source === 'changes' ? 'changes' : 'events', z = num(opts.z) ? opts.z : P.Z, only = opts.ex || null;
    var rows = (records || []).filter(function (r) { return r && (!only || col(r, 'ex') === only); });
    var by = {}, out = { source: src, n: 0, costDb: null, lo: null, hi: null, curve: [], firstEvent: null, byEx: {} };
    // per exercise: the baseline (rows without events or changes) and the words after them
    rows.forEach(function (r) {
      var ex = col(r, 'ex'), pl = col(r, 'planned'), b = by[ex] = by[ex] || { base: [], after: [], first: [], during: [], clear: [] };
      if (!num(pl) || col(r, 'catch') === 1 || col(r, 'aside') === 1) return;
      var ev = parseEv(col(r, 'ev')), ch = col(r, 'ch'), tg = col(r, 'tags');
      var mine = src === 'events' ? !!ev : !ev && !!ch;
      if (!ev && !ch) { var prop = col(r, 'prop'); if (num(prop)) b.base.push({ eta: logit(pl), y: prop, w: 1 }); return; }
      if (!mine || !tg) return;
      var p0 = Math.min(0.99, pl + (ev ? ev.cost || 0 : 0));
      parseTags(tg).forEach(function (w) {
        var o = { eta: logit(p0), y: w.ok ? 1 : 0, lag: w.lag, p0: p0 };
        if (w.tag === 'after') { b.after.push(o); if (ev && ev.first) b.first.push(o); }
        else if (w.tag === 'during') b.during.push(o);
        else b.clear.push(o);
      });
    });
    var tot = { n: 0, k: 0, e: 0 }, pooled = { num: 0, den: 0, n: 0 }, pooledF = { num: 0, den: 0, n: 0 }, curve = P.BINS.map(function (bn) { return { bin: bn[0] + '–' + (bn[1] === Infinity ? '' : bn[1]) + ' s', lag: bn, n: 0, k: 0, e: 0 }; });
    var extra = { during: { n: 0, k: 0, e: 0 }, clear: { n: 0, k: 0, e: 0 } };
    Object.keys(by).forEach(function (ex) {
      var b = by[ex];
      if (!b.after.length && !b.during.length) return;
      // the player's distance from the plan (base) is itself estimated: its variance joins the interval (lab12, requests
      // 2026-12-11 00:01 UTC: with ~700 base trials it is a fifth of the after-words'); opts.prior === false fits the
      // words alone (a flat prior), so a claim can rest on the data and not on the research prior
      var beta = slopeOf(ex), bf = b.base.length ? shift(b.base, 0, 1) : { d: 0, se: 0 }, base = bf.d;
      var flat = opts.prior === false, pr = flat ? 0 : (P.PRIOR_DB[ex] || 2) * beta, ps = (flat ? P.FLAT_SD_DB : P.PRIOR_SD_DB) * beta;
      var adj = function (os) { return os.map(function (o) { return { eta: o.eta - base, y: o.y }; }); };
      // seFit: the fit's own posterior SD (the base taken as known); seBase: the base's SD in dB. lo/hi count both once;
      // a reader that takes the prior back out (js/lab/recovery.js) works from seFit and adds seBase itself (RV12-science M2)
      var fit = shift(adj(b.after), pr, ps), dB = fit.d / beta, seF = fit.se / beta, seB = bf.se / beta, se = Math.sqrt(seF * seF + seB * seB);
      out.byEx[ex] = { costDb: r2(dB), lo: r2(dB - z * se), hi: r2(dB + z * se), n: b.after.length, logit: r3(fit.d), base: r3(base), baseSe: r3(bf.se), slope: beta,
        seFit: r3(seF), seBase: r3(seB), priorDb: r2(pr / beta), priorSd: r2(ps / beta) };
      if (b.after.length) { pooled.num += dB / (se * se); pooled.den += 1 / (se * se); pooled.n += b.after.length; }
      if (b.first.length) {
        var ff = shift(adj(b.first), pr, ps), fdB = ff.d / beta, fseF = ff.se / beta, fse = Math.sqrt(fseF * fseF + seB * seB);
        out.byEx[ex].first = { costDb: r2(fdB), seFit: r3(fseF), n: b.first.length };
        pooledF.num += fdB / (fse * fse); pooledF.den += 1 / (fse * fse); pooledF.n += b.first.length;
      }
      b.after.forEach(function (o) {
        var c = curve.filter(function (x) { return num(o.lag) && o.lag >= x.lag[0] && o.lag < x.lag[1]; })[0], ex0 = L(o.eta - base);
        tot.n++; tot.k += o.y; tot.e += ex0;
        if (c) { c.n++; c.k += o.y; c.e += ex0; }
      });
      ['during', 'clear'].forEach(function (k) { b[k].forEach(function (o) { extra[k].n++; extra[k].k += o.y; extra[k].e += L(o.eta - base); }); });
    });
    if (pooled.den > 0) {
      var m = pooled.num / pooled.den, s = 1 / Math.sqrt(pooled.den);
      out.costDb = r2(m); out.lo = r2(m - z * s); out.hi = r2(m + z * s); out.n = pooled.n;
    }
    if (pooledF.den > 0) { var mf = pooledF.num / pooledF.den, sf = 1 / Math.sqrt(pooledF.den); out.firstEvent = { costDb: r2(mf), lo: r2(mf - z * sf), hi: r2(mf + z * sf), n: pooledF.n }; }
    // the words after events in plain counts: right, and right as the plan expects without the event (the player's
    // general distance from it taken out): what a screen can say of one player when no change can be read yet
    out.after = { n: tot.n, k: tot.k, exp: r2(tot.e) };
    var row = function (name, c) { return { bin: name, n: c.n, acc: c.n ? r3(c.k / c.n) : null, exp: c.n ? r3(c.e / c.n) : null, shrunk: c.n ? r3((c.k + P.SHRINK * c.e / c.n) / (c.n + P.SHRINK)) : null }; };
    out.curve = [row('during', extra.during)].concat(curve.map(function (c) { return Object.assign(row(c.bin, c), { lag: [c.lag[0], c.lag[1] === Infinity ? null : c.lag[1]] }); }), [row('clear', extra.clear)]);
    return out;
  }

  // ---- F3 learning speed
  function rate(records, condition, opts) {
    opts = opts || {};
    var n = opts.n || P.RATE.n, match = typeof condition === 'function' ? condition : function (r) {
      return ['cond', 'bed', 'clip'].some(function (k) { var v = col(r, k); return typeof v === 'string' && v.indexOf(String(condition)) >= 0; });
    };
    // each trial's weight: its scored words (row.w or the `words` column), so a sentence of five words is not one coin
    // flip (RV12-science M5: the fit's gain SD was about twice the real spread); 1 when unknown
    var ts = [];
    (records || []).forEach(function (r) {
      if (ts.length >= n || !r || col(r, 'catch') === 1 || col(r, 'aside') === 1 || !match(r)) return;
      var y = col(r, 'prop'), pl = col(r, 'planned'), w = col(r, 'w');
      if (num(y)) ts.push({ y: y, off: num(pl) ? logit(pl) : 0, w: num(w) && w > 0 ? w : 1 });
    });
    if (ts.length < 4) return { slope: null, se: null, n: ts.length };
    // MAP of (a, b) in logit p_i = off_i + a + b·(i − mid), priors N(0, aSd²), N(0, bSd²); Newton with the 2×2 Hessian
    var mid = (ts.length - 1) / 2, a = 0, b = 0, pa = 1 / (P.RATE.aSd * P.RATE.aSd), pb = 1 / (P.RATE.bSd * P.RATE.bSd), Haa, Hbb, Hab;
    for (var it = 0; it < 40; it++) {
      var ga = -a * pa, gb = -b * pb; Haa = pa; Hbb = pb; Hab = 0;
      ts.forEach(function (t, i) { var x = i - mid, p = L(t.off + a + b * x), w = t.w * p * (1 - p); ga += t.w * (t.y - p); gb += t.w * (t.y - p) * x; Haa += w; Hbb += w * x * x; Hab += w * x; });
      var det = Haa * Hbb - Hab * Hab, da = (Hbb * ga - Hab * gb) / det, db = (Haa * gb - Hab * ga) / det;
      a += da; b += db;
      if (Math.abs(da) + Math.abs(db) < 1e-8) break;
    }
    // words of one sentence share its difficulty: with weights above 1, the Pearson dispersion (never below 1) widens
    // the SD as a quasi-binomial fit does
    var phi = 1;
    if (ts.some(function (t) { return t.w > 1; }) && ts.length > 2) {
      var X2 = 0;
      ts.forEach(function (t, i) { var p = L(t.off + a + b * (i - mid)); X2 += t.w * (t.y - p) * (t.y - p) / Math.max(1e-6, p * (1 - p)); });
      phi = Math.max(1, X2 / (ts.length - 2));
    }
    var seB = Math.sqrt(phi * Haa / (Haa * Hbb - Hab * Hab)), z = num(opts.z) ? opts.z : P.Z, off0 = ts[0].off, offN = ts[ts.length - 1].off;
    var first = L(off0 + a - b * mid), last = L(offN + a + b * mid);
    return { slope: r3(b), se: r3(seB), lo: r3(b - z * seB), hi: r3(b + z * seB), a: r3(a), first: r3(first), last: r3(last), gain: r3(last - first), n: ts.length, phi: r3(phi) };
  }

  E.recovery = { P: P, estimate: estimate, parseEv: parseEv, parseTags: parseTags, shift: shift };
  E.adapt = { rate: rate, P: P.RATE };
})(typeof window !== 'undefined' ? window : globalThis);
