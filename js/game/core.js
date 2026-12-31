/* ES.game.core — shared helpers for the game layer (pure; loads in Node with the engine).
   - learner(): the engine's app learner (store-bound; synced before reading) or one set by tests.
   - est(ex, dialId): the player's threshold estimate {m, s, n} for the dial in the current context, read from the
     learner's record WITHOUT the engine's day-drift: time away never shrinks a level on any game screen; only
     trials move it (the engine keeps its drift for planning).
   - predict(ex, dials, opts): the engine's accuracy model at a full dial setting as delivered (engine delivery
     limits), with those same estimates; opts.shift = {dialId: k} reads that dial k SDs toward easy (venues.condEarshot
     moves one dial at a time); opts.keep = dialId leaves that dial on its own axis (the dial an earshot is solved on).
   - useWindow(map): while record.js reads marks, est() and claim() read the window's estimates (window.js).
   - claim(ex, dial): what the game may say a player reaches — the careful side of the estimate, m − Z·SD in the
     dial's harder direction with Z = 1.28 (the one-sided 90 % bound: 1 SD left Far at 12–14 % overclaimed in the
     calibration, docs/dev/progress/game.md), never beyond the hardest level of that dial the player has actually
     been tested at (trials ring buffer, focus dial); null before any trial of that dial (fix round 2, RV-play P2,
     FRESH-B C3). Venue earshots use the same Z (venues.condEarshot).
   - Formatting of dial levels in real units (dB with a true minus, metres, level names).
   - The game record (store key `game`, CONTRACTS §7), read without copying and written between sets only. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var LN2PI8 = Math.PI / 8;
  var Z = 1.28;                                         // careful side: the one-sided 90 % bound of an estimate
  var override = null;

  function E() { return ES.engine || {}; }
  function learner() {
    if (override) return override;
    var L = E().learner;
    if (L && typeof L.sync === 'function') { try { L.sync(); } catch (e) { /* storage blocked: memory state */ } }
    return L || null;
  }
  function setLearner(lr) { override = lr || null; }
  function store() { return ES.core && ES.core.store; }
  function settings() {
    try { var p = store() && store().peek('profile'); return (p && p.settings) || {}; } catch (e) { return {}; }
  }
  function headphones() { return !!settings().headphones; }
  function dialDef(ex, id) { var f = E().dialDef; return typeof f === 'function' ? f(ex, id) : null; }
  function ctxKey(ex, hp) {
    var L = learner();
    if (L && typeof L.ctxKey === 'function') return L.ctxKey(ex, hp === undefined ? headphones() : hp);
    return ex;
  }
  function model() { return E().model || { target: 0.72, lapse: 0.04 }; }

  // While marks are read (record.js), estimates come from the window of the exercise's recent trials (window.js; ruling
  // R16, second amendment): {'ck.dial': {m, s, n}}; a dial the window cannot read reads as the prior (no claim).
  var winOv = null;
  function useWindow(map) { winOv = map || null; }
  /** {m, s, n, at, prior} for a dial: the stored posterior without day-drift, else the prior; inside useWindow the
      window's estimate (raw: the posterior even then). */
  function est(ex, id, ck, raw) {
    var L = learner(), d = typeof id === 'object' ? id : dialDef(ex, id);
    if (!d) return null;
    ck = ck || ctxKey(ex);
    if (winOv && !raw) {
      var w = winOv[ck + '.' + d.id];
      return w ? { m: w.m, s: w.s, n: w.n || 0, at: 0 } : { m: d.prior.m, s: d.prior.s, n: 0, at: 0, prior: true };
    }
    var st = L && L.state && L.state.dials || {}, r = st[ck + '.' + d.id];
    if (!r && ck.indexOf('@hp') > 0) {
      var base = st[ck.split('@')[0] + '.' + d.id];        // the engine seeds a headphone context from the plain one
      if (base) r = { m: base.m + (d.id === 'tmr' ? -3 : 0), s: Math.max(base.s, d.prior.s * 0.7), n: 0, at: base.at };
    }
    if (!r || typeof r.m !== 'number') return { m: d.prior.m, s: d.prior.s, n: 0, at: 0, prior: true };
    return { m: r.m, s: Math.min(typeof r.s === 'number' ? r.s : d.prior.s, d.prior.s * 1.5), n: r.n || 0, at: r.at || 0 };
  }
  function L01(z) { return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)); }
  /** Mean accuracy per slot the engine's model expects at a full dial setting (missing active dials at comfort). */
  function predict(ex, dials, opts) {
    opts = opts || {};
    var L = learner(), md = model();
    if (!L || typeof L.active !== 'function') return null;
    var ck = opts.ctxKey || ctxKey(ex), zs = L.zStar(ex, ck);
    var fam = opts.family !== undefined ? opts.family : (typeof L.familyOf === 'function' ? L.familyOf(ex, dials) : undefined);
    var act = L.active(ex, { ctxKey: ck, family: fam }), F = 1, ps = [], full = {};
    Object.keys(dials || {}).forEach(function (k0) { full[k0] = dials[k0]; });
    act.forEach(function (d, i) {
      var p = est(ex, d, ck), sh = opts.shift && opts.shift[d.id];
      if (sh) p = { m: p.m - d.dir * sh * p.s, s: p.s, n: p.n };
      ps[i] = p;
      if (full[d.id] === undefined || full[d.id] === null) full[d.id] = comfortLevel(d, p, zs);
    });
    // the setting as the generator delivers it (engine delivery limits: Crowd stops at 0 dB for any number of other
    // voices; 1.1 plan A1, ruling R4), so a venue's earshot never names a level its sets cannot play. opts.keep: a dial left on
    // its own axis (the dial a venue's earshot is solved on; venues.condEarshot caps it at the limit afterwards)
    if (E().deliver) {
      var held = opts.keep ? full[opts.keep] : undefined;
      full = E().deliver(ex, full);                    // `full` is this function's own copy, so it may be changed
      if (opts.keep && held !== undefined) full[opts.keep] = held;
    }
    for (var i = 0; i < act.length; i++) {
      var d = act[i], p = ps[i], b = d.slope, k = 1 / Math.sqrt(1 + LN2PI8 * b * b * p.s * p.s);
      F *= L01(k * (zs - b * d.dir * (full[d.id] - p.m)));
    }
    var g = typeof L.gammaOf === 'function' ? L.gammaOf(ex, full) : 0.25;
    return g + (1 - g - md.lapse) * F;
  }
  // The level where a dial's own component reaches the engine's comfort share (fc), snapped toward easy.
  function comfortLevel(d, p, zs) {
    var md = model(), fc = md.fc || 0.92, b = d.slope, k = Math.sqrt(1 + LN2PI8 * b * b * p.s * p.s);
    var x = p.m + d.dir * (zs - k * Math.log(fc / (1 - fc))) / b;
    if (d.kind === 'ord') return Math.max(d.min, Math.min(d.max, Math.floor(x + 1e-9)));
    var s = d.step || 0.5, v = d.dir > 0 ? Math.floor(x / s + 1e-9) * s : Math.ceil(x / s - 1e-9) * s;
    return Math.max(d.min, Math.min(d.max, v));
  }

  // ---- what the player has actually been tested at: the hardest focus level per exercise and dial
  var testedFn = null, tCache = { key: '', map: null };
  function setTested(fn) { testedFn = fn || null; tCache.key = ''; }
  function testedIndex() {
    var rows = [];
    try { var tr = store() && store().peek('trials'); rows = (tr && tr.rows) || []; } catch (e) { rows = []; }
    var last = rows.length ? rows[rows.length - 1] : null, key = rows.length + ':' + (last ? last[0] : 0);
    if (tCache.key === key && tCache.map) return tCache.map;
    var map = {};
    rows.forEach(function (r) {
      var ex = r[1], id = r[2], x = r[3];
      if (!ex || !id || typeof x !== 'number' || !isFinite(x)) return;
      var d = dialDef(ex, id), k = ex + '.' + id;
      if (!d) return;
      if (map[k] === undefined || d.dir * (x - map[k]) > 0) map[k] = x;
    });
    tCache.key = key; tCache.map = map;
    return map;
  }
  // The levels of the set that has just ended (record.js, while it settles the set): the shell writes the trial log after
  // that, and a rung, a venue or a best reads what the player has heard, that set included (1.3: a first set can show a rung).
  var heardNow = null;
  /** results: the set's answers ([{focus, level, aside}]) of exercise ex, or null to forget them again. */
  function useHeard(ex, results) {
    heardNow = null;
    if (!ex || !Array.isArray(results)) return;
    heardNow = {};
    results.forEach(function (x) {
      var d = x && !x.aside && x.focus ? dialDef(ex, x.focus) : null, k = ex + '.' + (x && x.focus);
      if (d && typeof x.level === 'number' && isFinite(x.level) && (heardNow[k] === undefined || d.dir * (x.level - heardNow[k]) > 0)) heardNow[k] = x.level;
    });
  }
  /** Hardest level of dial `id` the player has been tested at (dial units), or null. */
  function testedMax(ex, id) {
    var v = testedFn ? testedFn(ex, id) : testedIndex()[ex + '.' + id], h = heardNow ? heardNow[ex + '.' + id] : undefined;
    if (typeof v !== 'number' || !isFinite(v)) v = null;
    if (h === undefined) return v;
    var d = dialDef(ex, id);
    return v === null || (d && d.dir * (h - v) > 0) ? h : v;
  }
  /** {m, s, n, careful, tested, value, capped} or null: value = the easier of the careful estimate and the hardest
      tested level. Both Crowd contexts share the tested levels (the ring buffer keeps no context). */
  function claim(ex, id, ck) {
    var d = typeof id === 'object' ? id : dialDef(ex, id);
    if (!d) return null;
    var e = est(ex, d, ck), t = testedMax(ex, d.id);
    if (!e || e.prior || !e.n || t === null) return null;
    var careful = e.m - d.dir * Z * e.s, capped = d.dir * (careful - t) > 0;
    return { m: e.m, s: e.s, n: e.n, careful: careful, tested: t, value: capped ? t : careful, capped: capped };
  }

  // ---- real units
  var MINUS = '−';
  function num(x, dec) {
    var p = Math.pow(10, dec || 0), r = Math.round(Math.abs(x) * p) / p, s = r.toFixed(dec || 0);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return (x < 0 && r !== 0 ? MINUS : '') + s;
  }
  function fmtDb(x, signed) {
    var r = Math.round(x * 2) / 2;
    return (r > 0 && signed !== false ? '+' : '') + num(r, 1) + ' dB';
  }
  function fmtM(x) { return num(x, x < 10 ? 1 : 0) + ' m'; }
  /** Display text of a level x (dial units: dB, or a level index for ordinal dials). The shell's shared formatter
      (ES.ui.fmt.level, RV-play P3) is used when it exists, so the game and the results facts read alike. */
  function levelText(ex, id, x) {
    var d = typeof id === 'object' ? id : dialDef(ex, id);
    if (!d || typeof x !== 'number' || !isFinite(x)) return '–';
    var F = ES.ui && ES.ui.fmt;
    if (F && typeof F.level === 'function') { try { var t = F.level(ex, d.id, x); if (typeof t === 'string' && t) return t; } catch (e) { /* own formatting */ } }
    if (d.kind === 'ord') {
      var i = Math.max(d.min, Math.min(d.max, Math.floor(x + 1e-9)));
      return d.levels ? String(d.levels[i]) : String(i);
    }
    if (d.unit === 'dB') return fmtDb(x);
    if (d.unit === 'm') return fmtM(x);
    return num(x, 1) + (d.unit ? ' ' + d.unit : '');
  }
  /** A level name as a noun phrase: the part before its comma, with an article when it has none ("an easier accented
      voice, +10 dB" → "an easier accented voice"; "clear line" → "a clear line"), so texts read right whatever the
      engine's level wording. */
  function phrase(t) {
    var s = String(t === undefined || t === null ? '' : t).split(',')[0].trim();
    return !s || /^(a|an|the|one|two|three|\d)/i.test(s) ? s : (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
  }
  /** True when level a is harder than level b on dial d. */
  function harder(d, a, b) { return d.dir * (a - b) > 1e-9; }
  /** Ability in logits (higher = better), the engine's own scale for personal bests. */
  function ability(d, m) { return d.dir * d.slope * m; }

  // ---- the game record (v2: js/game/migrate.js). rec() never copies: read it, never change it outside update().
  var memRec = null;                                     // no store (Node tools): one record in memory
  function MG() { return ES.game.migrate; }
  function rec() {
    var s = store();
    var r = null;
    try { r = s && s.peek ? s.peek('game') : null; } catch (e) { r = null; }
    if (r && typeof r === 'object') return r;            // readers treat a missing field as empty (never mutate it here)
    if (!s || !s.peek) return memRec || (memRec = MG() ? MG().blank() : { v: 1, venues: {}, cast: {}, badges: {}, pbs: {}, weekly: {} });
    return MG() ? MG().blank() : { v: 1, venues: {}, cast: {}, badges: {}, pbs: {}, weekly: {} };
  }
  function update(fn) {
    var s = store();
    if (!s || typeof s.update !== 'function') { fn(rec()); return false; }
    try {
      return s.update('game', function (r) {
        if (MG()) MG().ensure(r);
        else ['venues', 'cast', 'badges', 'pbs', 'weekly'].forEach(function (k) { if (!r[k] || typeof r[k] !== 'object') r[k] = {}; });
        fn(r);
      });
    } catch (e) { return false; }
  }
  function setRec(r) { memRec = r || null; }
  function now() { return Date.now(); }
  /** 1.2 B-15: the day a mark is passed on is the sitting day, as a calendar key 'YYYY-MM-DD': the set's own training
      day (flow.end's entry.day), else the engine's dose.dayOf (the day the sitting started: a sitting across midnight is
      one day, a pause over 45 minutes starts a new one), else the calendar day. */
  function sitDay(t, entry) {
    var d = entry && typeof entry.day === 'string' && entry.day ? entry.day : null, D = E().dose, L = learner(), m0 = d ? Date.parse(d) : NaN;
    // the set's training day stands only if it is the day of t or the day before (a sitting across midnight)
    if (d && !(isFinite(m0) && t - m0 >= -432e5 && t - m0 < 1728e5)) d = null;
    if (!d && D && typeof D.dayOf === 'function' && L) { try { d = D.dayOf(L, t); } catch (e) { d = null; } }
    var ms = d ? Date.parse(d) : NaN, x = new Date(isFinite(ms) ? ms : t);
    return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
  }

  // ---- sound packs of a game plan (PLAN-v1.1 D1; review RV11-code H1)
  /** Names of the packs that hold the clips some trials play (their sound and the replays after them), sorted: the
      engine's complete walk (ES.engine.packs.packsOf) when present, else a walk of every clip id in audio and feedback. */
  function clipPacksOf(trials) {
    var PO = E().packs && E().packs.packsOf;
    if (typeof PO === 'function') { try { var got = PO(trials || []); if (Array.isArray(got)) return got.slice().sort(); } catch (e) { /* the walk below */ } }
    var man = ES.data && ES.data.manifest && ES.data.manifest.clips, out = {};
    if (!man) return [];
    function walk(x, depth) {
      if (x === null || x === undefined || depth > 12) return;
      if (typeof x === 'string') { var c = Object.prototype.hasOwnProperty.call(man, x) ? man[x] : null; if (c && c.pack) out[c.pack] = 1; return; }
      if (Array.isArray(x)) { for (var i = 0; i < x.length; i++) walk(x[i], depth + 1); return; }
      if (typeof x === 'object') for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k)) walk(x[k], depth + 1);
    }
    (trials || []).forEach(function (t) { if (t) { walk(t.audio, 0); walk(t.feedback, 0); } });
    return Object.keys(out).sort();
  }
  /** 1.2 parity rule (DECISIONS 2026-12-11 01:06 UTC; B-06): is pack `name` carried by every build, i.e. not marked
      `single: false` in data/packs.js? The single offline file leaves those packs out (tools/audio/single_subset.mjs:
      its pack table and manifest hold no trace of them), so what must mean the same between players or builds (the
      weekly, the daily minute, yardsticks) draws only from the others; web-only packs are training variety. */
  function everyBuild(name) {
    var p = ES.data && ES.data.packs && ES.data.packs[name];
    return !(p && p.single === false);
  }
  /** The packs a fixed set (the weekly, the daily minute, a yardstick) draws from, the same on every device and in
      every build: the packs staged 'first' and the exercise's own (packsNeeded in the 'all' phase), without the packs
      the single offline file leaves out (everyBuild). */
  function fixedPacks(ex) {
    var P = (ES.data && ES.data.packs) || {}, fn = E().packsNeeded, out = {};
    Object.keys(P).forEach(function (n) { if (P[n] && P[n].stage === 'first') out[n] = 1; });
    try { (typeof fn === 'function' ? fn([ex], { phase: null }) || [] : []).forEach(function (n) { out[n] = 1; }); } catch (e) { /* no pack table */ }
    return Object.keys(out).filter(everyBuild).sort();
  }
  /** fn() with the items' incidental draws (babble, maskers, beds) limited to fixedPacks(ex) when the engine has that
      scope (ES.engine.items.data.fromPacks), so a fixed set stays identical on every device whatever it has loaded. */
  function fixedScope(ex, fn) {
    var D = E().items && E().items.data;
    return D && typeof D.fromPacks === 'function' ? D.fromPacks(fixedPacks(ex), fn) : fn();
  }
  /** A game plan (the weekly, the daily minute, a yardstick) names its pack phase and packs the way the planner's
      plans do (ES.engine.packsNeeded): its trials are made outside any first-day phase (the weekly and the daily minute
      are identical for everyone; a yardstick comes after the measuring week), so each set reads 'all' packs, and
      set.clipPacks names exactly the packs its fixed trials play from, for the shell's gate to load before the first
      trial (a babble or a bed can come from another exercise's pack). plan.packs leaves out the packs the single
      offline file does not carry (everyBuild): a fixed set never plays from them (fixedScope), so a plan names the same
      packs in both builds. Returns the plan. */
  function withPacks(plan) {
    if (!plan || !Array.isArray(plan.sets)) return plan;
    var fn = E().packsNeeded, all = {};
    plan.phase = 'all';
    plan.sets.forEach(function (s) {
      s.packs = 'all';
      // a set without fixed trials (Wild Night's stops: the engine makes them per player as the set runs) names no
      // clipPacks, so the shell's gate loads its exercise's packs as for any set (js/ui/packgate.js reads a clipPacks
      // list as "a fixed-item set: exactly these packs")
      if (typeof s.make !== 'function') { delete s.clipPacks; return; }
      var ts = [];
      for (var i = 0; i < (s.trials | 0); i++) { try { ts.push(s.make(i)); } catch (e) { break; } }
      s.clipPacks = clipPacksOf(ts);
      s.clipPacks.forEach(function (n) { all[n] = 1; });
    });
    try { (typeof fn === 'function' ? fn(plan, { phase: null }) || [] : []).forEach(function (n) { all[n] = 1; }); } catch (e) { /* no pack table */ }
    plan.packs = Object.keys(all).filter(everyBuild).sort();
    return plan;
  }

  ES.game.core = { learner: learner, setLearner: setLearner, settings: settings, headphones: headphones, dialDef: dialDef,
    ctxKey: ctxKey, model: model, est: est, predict: predict, comfortLevel: comfortLevel, levelText: levelText, fmtDb: fmtDb,
    claim: claim, testedMax: testedMax, setTested: setTested, useHeard: useHeard, useWindow: useWindow, Z: Z, phrase: phrase, clipPacksOf: clipPacksOf, withPacks: withPacks, fixedPacks: fixedPacks, fixedScope: fixedScope, everyBuild: everyBuild,
    fmtM: fmtM, num: num, harder: harder, ability: ability, rec: rec, update: update, setRec: setRec, now: now, sitDay: sitDay, MINUS: MINUS };
})(typeof window !== 'undefined' ? window : globalThis);
