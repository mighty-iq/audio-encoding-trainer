/* ES.lab.recovery — F2, the recovery meter from training trials (PLAN-v1.2 F2; CONTRACTS-v1.2 §2.5; R18 §6.3, R19 §5.3,
   §5.4, §7; R20 §6.2). Pure helpers over the `trials` rows (ROW_V3 arrays, or objects {t, ex, planned, prop, ev, ch,
   tags}); the estimates are the engine's (ES.engine.recovery.estimate: the cost of a surprise on the words after it,
   in dB through each exercise's slope, the player's general distance from the plan taken out, shrunk toward a prior).
   - meter(rows, opts) → {source, words, events, now: {costDb, lo, hi, n, show}, firstEvent, curve, first, latest,
     change: {d, lo, hi, se, verdict, claim}}. `show`: the interval clears zero, so a number may be said (R19 §5.3);
     otherwise the screens say how many words after surprises are in so far, how many were right and how many the plan
     expected (`counts`). The change compares the first PERIOD days from the first event trial with the latest PERIOD
     days (non-overlapping); positive = the cost shrank. With MIN_POOL words in each period it is formed (d, se) for
     pooled files ('pooled'); with MIN_WORDS in each it is a player's own reading, shown with its 90 % interval and
     claimed only when the careful-side bound (one-sided 98 %) clears zero now and a week earlier (R19 §5.3: no claim
     from noise; the R16 rule of the level). RV12-science H1: training gives one player too few such words for that
     within weeks, so the change is a pooled measure first (tests/sim/recovery.mjs; DECISIONS 2026-12-17).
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
  // clears zero now and a week earlier (two looks on different days), so weekly looks do not add up to false claims
  // MIN_POOL (RV12-science H1 redesign, DECISIONS 2026-12-17): a player's change (d, se) is formed, exported and pooled
  // once each period holds this many words; below MIN_WORDS it is for pooling only ('pooled'): training gives one player
  // about 4 such words a session (tests/sim/recovery.mjs), so a personal verdict needs far more sessions than weeks
  var P = { PERIOD: 14, MIN_WORDS: 150, MIN_POOL: 20, MIN_SHOW: 60, Z: 1.645, CLAIM_Z: 2.054, LOOK_BACK: 7 };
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
  /* flat: the engine's fit without the research prior (opts.prior false: a flat prior, SD 40 dB), for what the data
     alone say; otherwise the shrunk estimate the screens show */
  function estimate(rows, source, flat) {
    var R = Eng().recovery;
    if (!R || typeof R.estimate !== 'function') return null;
    try { return R.estimate(rows, flat ? { source: source, z: P.Z, prior: false } : { source: source, z: P.Z }); } catch (e) { return null; }
  }
  function isMine(r, source) { var ev = col(r, 'ev'), ch = col(r, 'ch'); return source === 'changes' ? !ev && !!ch : !!ev; }
  /* What the data alone say. The engine shrinks each exercise's cost toward a prior from the literature (4.5 dB against
     talkers, 2 dB in noise, SD 3 dB: js/engine/recovery.js P), which is right for planning but would let the prior
     alone "clear zero" for a player with no data. So a number is shown, and a change claimed, only from the engine's
     flat-prior fit: per exercise its cost with the fit's own SD (seFit) and the SD of the player's general distance
     from the plan (seBase, estimated from the trials without events or changes), each counted once (RV12-science M2:
     the 1.2 build unshrank with an SD that already held the base and then added the base again), then the exercises
     are pooled by precision. f: an estimate made with prior false; part: 'after' (the default) or 'first' (the
     first surprise of each sitting). */
  X.dataOnly = function (f, part) {
    if (!f) return null;
    var nm = 0, den = 0, n = 0;
    Object.keys(f.byEx || {}).forEach(function (ex) {
      var b = f.byEx[ex], c = part === 'first' ? b && b.first : b;
      if (!c || !c.n || !num(c.costDb) || !num(c.seFit) || !(c.seFit > 0)) return;
      var v = c.seFit * c.seFit + (num(b.seBase) ? b.seBase * b.seBase : 0);
      nm += c.costDb / v; den += 1 / v; n += c.n;
    });
    if (!(den > 0)) return null;
    var m = nm / den, s = 1 / Math.sqrt(den);
    return { costDb: r2(m), se: r2(s), lo: r2(m - P.Z * s), hi: r2(m + P.Z * s), n: n };
  };
  function slim(e, d) {
    if (!e) return null;
    var a = e.after || null;
    return { costDb: e.costDb, lo: e.lo, hi: e.hi, n: e.n, data: d || null, counts: a ? { n: a.n, k: a.k, exp: a.exp } : null,
      show: !!d && e.n >= P.MIN_SHOW && (d.lo > 0 || d.hi < 0) };
  }
  function firstOnly(e, flat) {
    var f = e && e.firstEvent;
    if (!f) return null;
    return slim(f, X.dataOnly(flat, 'first'));
  }

  /** The change between the first and the latest period of rows `list` (all rows, ms times) at time tEnd. fr: the first
      period as frozen once complete (X.freeze), used instead of the rows when given. */
  function change(list, source, period, t0, tEnd, fr) {
    var out = { d: null, lo: null, hi: null, se: null, verdict: 'early', claim: false, first: null, latest: null }, ea;
    // the first period once it is over (so it can be frozen at once), from the frozen copy when given
    if (fr) { ea = { n: fr.n, costDb: fr.costDb, lo: fr.lo, hi: fr.hi, after: fr.counts ? { n: fr.counts.n, k: fr.counts.k, exp: fr.counts.exp } : null }; out.first = slim(ea, fr.data || null); }
    else if (tEnd >= t0 + period) { var a = list.filter(function (r) { var t = col(r, 't'); return t >= t0 && t < t0 + period; }); ea = estimate(a, source); out.first = slim(ea, X.dataOnly(estimate(a, source, true))); }
    if (tEnd - period < t0 + period) { out.why = 'The first and the latest ' + Math.round(period / DAY) + ' days still overlap.'; return out; }
    var b = list.filter(function (r) { var t = col(r, 't'); return t > tEnd - period && t <= tEnd; }), eb = estimate(b, source);
    out.latest = slim(eb, X.dataOnly(estimate(b, source, true)));
    if (!ea || !eb || ea.n < P.MIN_POOL || eb.n < P.MIN_POOL) { out.why = 'Each period needs ' + P.MIN_POOL + ' words after surprises before the two are compared.'; return out; }
    // the claim rests on the data alone (each period's prior taken out); the shrunk difference is kept beside it
    var da = out.first.data, dbb = out.latest.data;
    if (!da || !dbb) { out.why = 'Not enough words after surprises in one of the periods.'; return out; }
    var d = da.costDb - dbb.costDb, se = Math.sqrt(da.se * da.se + dbb.se * dbb.se), few = ea.n < P.MIN_WORDS || eb.n < P.MIN_WORDS;
    // below MIN_WORDS a period's change is for pooled files only: no verdict of one player's own
    Object.assign(out, { d: r2(d), lo: r2(d - P.Z * se), hi: r2(d + P.Z * se), se: r2(se), shrunk: r2(ea.costDb - eb.costDb), n1: ea.n, n2: eb.n,
      verdict: few ? 'pooled' : 'unclear', careful: few ? null : d - P.CLAIM_Z * se > 0 ? 'smaller' : d + P.CLAIM_Z * se < 0 ? 'larger' : null });
    if (few) out.why = 'A change of your own is read once each period holds about ' + P.MIN_WORDS + ' words after surprises.';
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
    var all = estimate(list, source), flat = estimate(list, source, true);
    if (!all) { out.engine = false; return out; }
    out.words = all.n; out.now = slim(all, X.dataOnly(flat)); out.curve = all.curve || [];
    out.firstEvent = all.firstEvent ? firstOnly(all, flat) : null;
    // the first period: frozen once complete (opts.first), because the trials record keeps 3,000 rows and after about
    // ten weeks the oldest are gone; otherwise from the rows, from their first trial with a surprise
    var fr = opts.first && num(opts.first.t0) && num(opts.first.n) ? opts.first : null;
    var t0 = fr ? fr.t0 : Math.min.apply(null, mine.map(function (r) { return col(r, 't'); }));
    var tEnd = num(opts.now) ? opts.now : Math.max.apply(null, list.map(function (r) { return col(r, 't'); }));
    var c = change(list, source, period, t0, tEnd, fr);
    out.first = c.first; out.latest = c.latest; out.t0 = t0; out.firstDone = tEnd >= t0 + period;
    delete c.first; delete c.latest;
    out.change = c;
    if (c.d === null || c.verdict === 'pooled') return out;
    // a claim: the careful-side bound clears zero now and at the look a week earlier (two looks on different days)
    var back = c.careful ? change(list.filter(function (r) { return col(r, 't') <= tEnd - P.LOOK_BACK * DAY; }), source, period, t0, tEnd - P.LOOK_BACK * DAY, fr) : null;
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
  /** The first period as kept from a meter (m) once it is complete: {t0, n, costDb, lo, hi, data, counts}, or null. */
  X.firstOf = function (m) {
    if (!m || !m.firstDone || !m.first || !num(m.t0) || !(m.first.n > 0)) return null;
    var f = m.first;
    return { t0: m.t0, n: f.n, costDb: f.costDb, lo: f.lo, hi: f.hi, data: f.data ? { costDb: f.data.costDb, se: f.data.se, lo: f.data.lo, hi: f.data.hi, n: f.data.n } : null,
      counts: f.counts ? { n: f.counts.n, k: f.counts.k, exp: f.counts.exp } : null };
  };
  /** The frozen first period of a source from the store (lab record field recFirst: unknown fields pass the schema). */
  X.frozen = function (source) {
    try { var r = ES.core.store.peek('lab'), f = r && r.recFirst && r.recFirst[source === 'changes' ? 'changes' : 'events']; return f && num(f.t0) ? f : null; } catch (e) { return null; }
  };
  /** The meter from the store's rows with the frozen first period; freezes it the first time it is complete. */
  X.now = function (opts) {
    opts = opts || {};
    var source = opts.source === 'changes' ? 'changes' : 'events', fr = X.frozen(source), m = X.meter(X.rows(), Object.assign({}, opts, { first: fr || undefined }));
    if (!fr) {
      var f = X.firstOf(m);
      if (f) { try { ES.core.store.update('lab', function (rec) { rec.recFirst = rec.recFirst && typeof rec.recFirst === 'object' ? rec.recFirst : {}; if (!rec.recFirst[source]) rec.recFirst[source] = f; }); } catch (e) { /* kept in memory only */ } }
    }
    return m;
  };
})(typeof window !== 'undefined' ? window : globalThis);
