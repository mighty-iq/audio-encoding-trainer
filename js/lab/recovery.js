/* ES.lab.recovery — F2, the recovery meter from training trials (PLAN-v1.2 F2; CONTRACTS-v1.2 §2.5; R18 §6.3, R19 §5.3,
   §5.4, §7; R20 §6.2). Pure helpers over the `trials` rows (ROW_V3 arrays, or objects {t, ex, planned, prop, ev, ch,
   tags}); the estimates are the engine's (ES.engine.recovery.estimate: the cost of a surprise on the words after it,
   in dB through each exercise's slope, the player's general distance from the plan taken out, shrunk toward a prior).
   - meter(rows, opts) → {source, words, events, now: {costDb, lo, hi, n, show}, firstEvent, curve, first, latest,
     change: {d, lo, hi, se, verdict, claim}}. `show`: the interval clears zero, so a number may be said (R19 §5.3);
     otherwise the screens say how many words after surprises are in so far. The change compares the first PERIOD days
     from the first event trial with the latest PERIOD days (non-overlapping, each with MIN_WORDS words after events);
     positive = the cost shrank; shown with its 90 % interval; claimed only when the careful-side bound (one-sided 98 %)
     clears zero now and a week earlier (R19 §5.3: no claim from noise; the R16 rule of the level).
   - pool(list) → the community's mean change from per-player changes [{d, se}] (DerSimonian–Laird random effects),
     with a 90 % interval and a verdict on the careful side: small group effects that no single player can see
     (R19 §5.4.6).
   - fromPooled(obj) → training rows from a pooled export (trainingCols, trainingTrials), for meter() and pool().
   - audit(rows, held) → held-out items found in training rows (event kinds, recordings, rooms): none is expected
     (D3: training never draws them; the Lab's checks rely on it).
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var DAY = 864e5;
  // PERIOD: days compared at the start and now; MIN_WORDS: words after events a period needs before its change is judged
  // (R19 §5.3: 120 words at 4 keywords detect a 25 → 5 point drop; ours, checked in tests/unit/lab-v12-sim.test.mjs);
  // MIN_SHOW: words before any number is said; Z: the 90 % interval
  // CLAIM_Z: a change is claimed only when its careful-side bound (one-sided 98 %, the rule the game's level uses: R16)
  // clears zero now and a week earlier (two looks on different days), so weekly looks do not add up to false claims;
  // SLOTS: scored slots per trial when an exercise's dial table is not loaded (the base's information)
  var P = { PERIOD: 14, MIN_WORDS: 150, MIN_SHOW: 60, Z: 1.645, CLAIM_Z: 2.054, LOOK_BACK: 7, SLOTS: 2 };
  var X = L.recovery = { P: P };

  function num(x) { return typeof x === 'number' && isFinite(x); }
  function r2(x) { return num(x) ? Math.round(x * 100) / 100 : null; }
  function Eng() { return ES.engine || {}; }
  /** A row's column by name (ROW_V3 arrays through the engine's names; objects by field). */
  function col(row, name) {
    if (Array.isArray(row)) {
      var F = Eng().features, names = F && F.ROW_V3;
      var i = names ? names.indexOf(name) : -1;
      return i >= 0 && i < row.length ? row[i] : null;
    }
    return row ? row[name] : null;
  }
  X.col = col;
  /** Event kinds in an `ev` column ("r3f c0.11 horn@1.23+4 callout!@2.1+3"). */
  X.kindsOf = function (ev) {
    return String(ev || '').split(' ').filter(function (t) { return t.indexOf('@') > 0; }).map(function (t) { return t.split('@')[0].replace('!', ''); });
  };
  function estimate(rows, source) {
    var R = Eng().recovery;
    if (!R || typeof R.estimate !== 'function') return null;
    try { return R.estimate(rows, { source: source, z: P.Z }); } catch (e) { return null; }
  }
  function isMine(r, source) { var ev = col(r, 'ev'), ch = col(r, 'ch'); return source === 'changes' ? !ev && !!ch : !!ev; }
  function seOf(e) { return e && num(e.lo) && num(e.hi) ? (e.hi - e.lo) / (2 * P.Z) : null; }
  /* What the data alone say. The engine shrinks each exercise's cost toward a prior from the literature (4.5 dB against
     talkers, 2 dB in noise, SD 3 dB: js/engine/recovery.js P), which is right for planning but would let the prior
     alone "clear zero" for a player with no data. So a number is shown, and a change claimed, only when the likelihood
     part clears zero: per exercise, the prior is taken back out of the Gaussian posterior (precision minus the prior's
     precision), then the exercises are pooled by precision. firstEvent (pooled only) uses the n-weighted prior. */
  function priorOf(ex) { var RP = (Eng().recovery || {}).P || {}; return { m: (RP.PRIOR_DB && RP.PRIOR_DB[ex]) || 2, s: RP.PRIOR_SD_DB || 3 }; }
  function unshrink(m, se, pr) {
    var pd = 1 / (se * se) - 1 / (pr.s * pr.s);
    if (!(pd > 1e-6)) return null;   // the data add (almost) nothing
    return { m: (m / (se * se) - pr.m / (pr.s * pr.s)) / pd, prec: pd };
  }
  /* The engine takes the player's general distance from the plan (the base, from trials without events or changes)
     out as if it were known; its own uncertainty is added here (≈ 1 / Σ slots·p(1 − p) over those trials, in dB through
     the exercise's slope), so the interval is not too narrow (a simulation showed z-scores with SD 1.2 without it). */
  function baseVar(rows, ex, slope) {
    var Eng0 = Eng(), meta = (Eng0.dialMeta || {})[ex], slots = meta && meta.slots ? meta.slots : P.SLOTS, info = 0;
    (rows || []).forEach(function (r) {
      if (col(r, 'ex') !== ex || col(r, 'ev') || col(r, 'ch') || col(r, 'catch') === 1 || col(r, 'aside') === 1) return;
      var pl = col(r, 'planned');
      if (num(pl) && num(col(r, 'prop'))) info += slots * pl * (1 - pl);
    });
    return info > 0 && slope > 0 ? 1 / info / (slope * slope) : 0;
  }
  X.dataOnly = function (e, rows) {
    if (!e) return null;
    var nm = 0, den = 0, n = 0, wp = 0, wn = 0;
    Object.keys(e.byEx || {}).forEach(function (ex) {
      var b = e.byEx[ex], se = seOf(b), pr = priorOf(ex);
      if (!b || !b.n || !se) return;
      wp += pr.m * b.n; wn += b.n;
      var u = unshrink(b.costDb, se, pr);
      if (!u) return;
      var v = 1 / u.prec + (rows ? baseVar(rows, ex, b.slope) : 0);
      nm += u.m / v; den += 1 / v; n += b.n;
    });
    if (!(den > 0)) return null;
    var m = nm / den, s = 1 / Math.sqrt(den);
    return { costDb: r2(m), se: r2(s), lo: r2(m - P.Z * s), hi: r2(m + P.Z * s), n: n, prior: wn ? wp / wn : 2 };
  };
  function slim(e, d, rows) {
    if (!e) return null;
    var dOnly = d === undefined ? X.dataOnly(e, rows) : d;
    return { costDb: e.costDb, lo: e.lo, hi: e.hi, n: e.n, data: dOnly,
      show: !!dOnly && e.n >= P.MIN_SHOW && (dOnly.lo > 0 || dOnly.hi < 0) };
  }
  function firstOnly(e, all, rows) {
    var f = e && e.firstEvent, se = seOf(f), d0 = X.dataOnly(all, rows);
    if (!f || !se) return null;
    var u = unshrink(f.costDb, se, { m: d0 ? d0.prior : 3, s: priorOf('crowd').s });
    var d = u ? { costDb: r2(u.m), se: r2(1 / Math.sqrt(u.prec)), lo: r2(u.m - P.Z / Math.sqrt(u.prec)), hi: r2(u.m + P.Z / Math.sqrt(u.prec)), n: f.n } : null;
    return slim(f, d);
  }

  /** The change between the first and the latest period of rows `list` (all rows, ms times) at time tEnd. */
  function change(list, source, period, t0, tEnd) {
    var out = { d: null, lo: null, hi: null, se: null, verdict: 'early', claim: false, first: null, latest: null };
    if (tEnd - period < t0 + period) { out.why = 'The first and the latest ' + Math.round(period / DAY) + ' days still overlap.'; return out; }
    var a = list.filter(function (r) { var t = col(r, 't'); return t >= t0 && t < t0 + period; });
    var b = list.filter(function (r) { var t = col(r, 't'); return t > tEnd - period && t <= tEnd; });
    var ea = estimate(a, source), eb = estimate(b, source);
    out.first = slim(ea, undefined, a); out.latest = slim(eb, undefined, b);
    if (!ea || !eb || ea.n < P.MIN_WORDS || eb.n < P.MIN_WORDS) { out.why = 'Each period needs about ' + P.MIN_WORDS + ' words after surprises.'; return out; }
    // the claim rests on the data alone (each period's prior taken out); the shrunk difference is kept beside it
    var da = out.first.data, dbb = out.latest.data;
    if (!da || !dbb) { out.why = 'Not enough words after surprises in one of the periods.'; return out; }
    var d = da.costDb - dbb.costDb, se = Math.sqrt(da.se * da.se + dbb.se * dbb.se);
    Object.assign(out, { d: r2(d), lo: r2(d - P.Z * se), hi: r2(d + P.Z * se), se: r2(se), shrunk: r2(ea.costDb - eb.costDb), n1: ea.n, n2: eb.n,
      verdict: 'unclear', careful: d - P.CLAIM_Z * se > 0 ? 'smaller' : d + P.CLAIM_Z * se < 0 ? 'larger' : null });
    return out;
  }
  /** The meter over a player's rows (opts: {source 'events' | 'changes', now (ms), period (days)}). */
  X.meter = function (rows, opts) {
    opts = opts || {};
    var source = opts.source === 'changes' ? 'changes' : 'events', period = (opts.period || P.PERIOD) * DAY;
    var list = (rows || []).filter(function (r) { return r && num(col(r, 't')); });
    var mine = list.filter(function (r) { return isMine(r, source); });
    var out = { source: source, events: mine.length, words: 0, now: null, firstEvent: null, curve: [], first: null, latest: null,
      change: { d: null, lo: null, hi: null, se: null, verdict: 'early', claim: false } };
    if (!mine.length) return out;
    var all = estimate(list, source);
    if (!all) { out.engine = false; return out; }
    out.words = all.n; out.now = slim(all, undefined, list); out.curve = all.curve || [];
    out.firstEvent = all.firstEvent ? firstOnly(all, all, list) : null;
    var t0 = Math.min.apply(null, mine.map(function (r) { return col(r, 't'); }));
    var tEnd = num(opts.now) ? opts.now : Math.max.apply(null, list.map(function (r) { return col(r, 't'); }));
    var c = change(list, source, period, t0, tEnd);
    out.first = c.first; out.latest = c.latest;
    delete c.first; delete c.latest;
    out.change = c;
    if (c.d === null) return out;
    // a claim: the careful-side bound clears zero now and at the look a week earlier (two looks on different days)
    var back = c.careful ? change(list.filter(function (r) { return col(r, 't') <= tEnd - P.LOOK_BACK * DAY; }), source, period, t0, tEnd - P.LOOK_BACK * DAY) : null;
    c.verdict = c.careful && back && back.careful === c.careful ? c.careful : 'unclear';
    c.claim = c.verdict === 'smaller' || c.verdict === 'larger';
    return out;
  };

  /** Community pooling: per-player changes [{d, se}] → {d, se, lo, hi, tau, k, verdict}. */
  X.pool = function (list) {
    var xs = (list || []).filter(function (x) { return x && num(x.d) && num(x.se) && x.se > 0; });
    if (!xs.length) return { k: 0, d: null, se: null, lo: null, hi: null, tau: null, verdict: 'early' };
    var w = xs.map(function (x) { return 1 / (x.se * x.se); }), sw = 0, sw2 = 0, sd = 0;
    xs.forEach(function (x, i) { sw += w[i]; sw2 += w[i] * w[i]; sd += w[i] * x.d; });
    var dbar = sd / sw, Q = 0;
    xs.forEach(function (x, i) { Q += w[i] * (x.d - dbar) * (x.d - dbar); });
    var tau2 = xs.length > 1 ? Math.max(0, (Q - (xs.length - 1)) / (sw - sw2 / sw)) : 0, ws = 0, wd = 0;
    xs.forEach(function (x) { var v = 1 / (x.se * x.se + tau2); ws += v; wd += v * x.d; });
    var m = wd / ws, se = 1 / Math.sqrt(ws), lo = m - P.Z * se, hi = m + P.Z * se;
    // the verdict on the careful side (one-sided 98 %), as for one player; the 90 % interval is reported
    return { k: xs.length, d: r2(m), se: r2(se), lo: r2(lo), hi: r2(hi), tau: r2(Math.sqrt(tau2)),
      verdict: m - P.CLAIM_Z * se > 0 ? 'smaller' : m + P.CLAIM_Z * se < 0 ? 'larger' : 'unclear' };
  };

  /** Training rows of a pooled export as objects (days → ms from the player's start). */
  X.fromPooled = function (obj) {
    var cols = obj && obj.trainingCols, rows = obj && obj.trainingTrials;
    if (!Array.isArray(cols) || !Array.isArray(rows)) return [];
    return rows.map(function (r) {
      var o = {};
      cols.forEach(function (c, i) { o[c === 'day' ? 't' : c] = c === 'day' ? (num(r[i]) ? r[i] * DAY : null) : r[i]; });
      return o;
    });
  };

  /** Held-out items in training rows: {kinds: {kind: n}, clips: {id: n}, n}. held = ES.engine.heldout.forSeed(seed). */
  X.audit = function (rows, held) {
    var out = { kinds: {}, clips: {}, n: 0 }, kinds = (held && held.eventKinds) || [], set = (held && held.set) || {};
    (rows || []).forEach(function (r) {
      X.kindsOf(col(r, 'ev')).forEach(function (k) { if (kinds.indexOf(k) >= 0) { out.kinds[k] = (out.kinds[k] || 0) + 1; out.n++; } });
      ['bed', 'clip'].forEach(function (c) { var v = col(r, c); if (typeof v === 'string' && set[v]) { out.clips[v] = (out.clips[v] || 0) + 1; out.n++; } });
      var mk = col(r, 'maskers');
      if (typeof mk === 'string') mk.split(' ').forEach(function (id) { if (set[id]) { out.clips[id] = (out.clips[id] || 0) + 1; out.n++; } });
    });
    return out;
  };

  /** Store-backed: the player's training rows and the meter now. */
  X.rows = function () {
    try { var t = ES.core.store.peek('trials'); return (t && Array.isArray(t.rows)) ? t.rows : []; } catch (e) { return []; }
  };
  X.now = function (opts) { return X.meter(X.rows(), opts); };
})(typeof window !== 'undefined' ? window : globalThis);
