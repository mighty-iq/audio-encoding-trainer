/* Earshot engine — learner model (CONTRACTS §5, store key `learner` §7).
   Per (context, dial) a posterior over the threshold θ: the level where p = target (0.72) with the other dials
   at comfort. Model: p = γ + (1 − γ − λ) · Π_i F_i(x_i), F_i(x) = L(z* − β_i·dir_i·(x − θ_i)), one logistic
   component per active dial; z* makes θ the target level when the other typical dials sit at comfort (F = fc).
   The posterior is stored as a Gaussian {m, s}; each trial multiplies it on an 81-point grid by the trial's
   per-slot likelihood (proportion correct, slots discounted for correlation), then moment-matches. A random-walk
   drift per trial and per day away lets the estimate follow learning (QUEST-style posteriors assume a stationary
   observer: R5 §1.2). Warm-up trials (first items of a new condition: R2 §1.0) do not move thresholds.
   1.3 P3 (R22 §5): a dial never met starts from the player's standing on the dials already met (standing, startOf), and
   while every answer at the limit of an exercise has been right its estimates keep a wide spread (updateRaw). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.engine = ES.engine || {};
  var E = ES.engine;
  var LN2PI8 = Math.PI / 8, GRID = 61, DAY = 86400000;
  var HELD_W = 0.3;   // weight of a held condition step's own update on a trial whose level dial carried the staircase

  function L(z) { return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)); }
  function logit(p) { p = Math.min(1 - 1e-9, Math.max(1e-9, p)); return Math.log(p / (1 - p)); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  E.math = { L: L, logit: logit, clamp: clamp };

  function dialsOf(ex) { return (E.dials && E.dials[ex]) || []; }
  function dialDef(ex, id) { var a = dialsOf(ex); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function meta(ex) { return (E.dialMeta && E.dialMeta[ex]) || { gamma: 0.25, slots: 1 }; }
  function M() { return E.model; }
  E.dialDef = dialDef;

  // Context: Crowd with headphones keeps its own posteriors (spatial dial changes what "comfort" means).
  function ctxKey(ex, hp) {
    var m = meta(ex);
    return m.hpContext && hp ? ex + '@hp' : ex;
  }
  function isHp(ck) { return ck.indexOf('@hp') > 0; }
  function baseEx(ck) { return ck.split('@')[0]; }
  // Dials active in a context; for family exercises, only the named family (plus shared non-family dials).
  // Live-voice dials (D9: `d.live`) are active only for kinds listed in opts.live (the kinds that have entered the
  // context, stage.js); a learner instance passes its own (handshake with dials.js installLive, requests 15:36).
  var ACT = {};
  function liveKey(opts) { return Array.isArray(opts.live) ? opts.live.slice().sort().join(',') : ''; }
  function active(ex, opts) {
    opts = opts || {};
    var ak = ex + '|' + (opts.ctxKey || '') + '|' + (opts.headphones ? 1 : 0) + '|' + opts.family + '|' + (opts.allFamilies ? 1 : 0) + '|' + liveKey(opts);
    if (ACT[ak]) return ACT[ak];
    return (ACT[ak] = activeRaw(ex, opts));
  }
  function activeRaw(ex, opts) {
    var hp = opts.ctxKey ? isHp(opts.ctxKey) : !!opts.headphones, lv = Array.isArray(opts.live) ? opts.live : [];
    return dialsOf(ex).filter(function (d) {
      if (d.live) return lv.indexOf(typeof d.live === 'string' ? d.live : d.id) >= 0 && !(d.family && opts.family !== d.family && !opts.allFamilies);
      if (d.requires === 'headphones' && !(hp && meta(ex).hpContext)) return false;
      if (d.family && opts.family !== undefined && opts.family !== null && d.family !== opts.family) return false;
      if (d.family && (opts.family === undefined || opts.family === null)) return !!opts.allFamilies;
      return true;
    });
  }
  function nTyp(ex, ck) {
    if (meta(ex).families) return 1;
    return Math.max(1, active(ex, { ctxKey: ck }).length);   // never live dials: z* (the threshold's meaning) stays 1.0's
  }
  var ZS = {};
  function zStar(ex, ck) {
    var zk = ex + '|' + ck;
    if (ZS[zk] !== undefined) return ZS[zk];
    return (ZS[zk] = zStarRaw(ex, ck));
  }
  function zStarRaw(ex, ck) {
    var m = meta(ex), md = M();
    var fT = (md.target - m.gamma) / (1 - m.gamma - md.lapse);
    return logit(Math.min(0.995, fT / Math.pow(md.fc, nTyp(ex, ck) - 1)));
  }

  // Entries of the wrong shape (a damaged import, review M9) are dropped one by one, never the whole record.
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function props(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  var CLEAN = {
    dials: function (r) { return num(r.m) && num(r.s) && r.s > 0 ? { m: r.m, s: r.s, n: num(r.n) && r.n >= 0 ? r.n : 0, at: num(r.at) ? r.at : 0,
      h: Array.isArray(r.h) ? r.h.filter(num).slice(-10) : [], f: num(r.f) ? r.f : 0, lf: num(r.lf) ? r.lf : undefined, u: num(r.u) ? r.u : 0 } : null; },
    breadth: function (b) { return num(b) ? Math.max(0, Math.min(1, b)) : null; },
    recent: function (a) { return Array.isArray(a) ? a.filter(num).map(function (x) { return Math.max(0, Math.min(1, x)); }).slice(-30) : null; },
    edge: function (a) { return Array.isArray(a) ? a.filter(num).map(function (x) { return Math.max(0, Math.min(1, x)); }).slice(-20) : null; },
    cond: function (c) { return c && typeof c === 'object' && num(c.n) && c.n >= 0 ? { n: Math.floor(c.n), acc: num(c.acc) ? Math.max(0, Math.min(1, c.acc)) : 0.7, at: num(c.at) ? c.at : 0 } : null; },
    path: function (p) {
      if (!(p && typeof p === 'object' && num(p.i) && p.i >= 0)) return null;
      var o = { i: Math.floor(p.i), hist: Array.isArray(p.hist) ? p.hist.filter(num).slice(-15) : [], run: num(p.run) ? p.run : 0, n: num(p.n) ? p.n : 0, best: num(p.best) ? p.best : 0 };
      // B3 (v2): days the stage's last step was passed, and a mastered stage under review
      if (Array.isArray(p.pass)) o.pass = p.pass.filter(function (d) { return typeof d === 'string'; }).slice(-4);
      if (p.rv && typeof p.rv === 'object' && num(p.rv.step) && num(p.rv.left)) o.rv = { step: Math.floor(p.rv.step), left: p.rv.left, ld: str(p.rv.ld) };
      return o;
    },
    best: function (b) { return num(b) ? b : null; },
    plat: function (p) {
      if (!p || typeof p !== 'object') return null;
      var o = {};
      ['k', 'at', 'n', 'forceN', 'anchorBoost', 'rest', 'listenN', 'doseN'].forEach(function (k) { if (num(p[k])) o[k] = p[k]; });
      ['last', 'forceFocus', 'sid'].forEach(function (k) { if (typeof p[k] === 'string') o[k] = p[k]; });
      if (Array.isArray(p.hist)) o.hist = p.hist.filter(function (k) { return typeof k === 'string'; }).slice(-6);
      if (Array.isArray(p.tried)) o.tried = p.tried.filter(function (k) { return typeof k === 'string'; }).slice(-8);
      return o;
    },
    cast: function (c) { return num(c) && c >= 0 ? c : null; },
    // v2 (1.1): day tallies (B1), stage records and per-set pushes (B2), levels per day, live kinds (D9), mastered
    // levels (B3), conditions seen, talker-block voices, breadth days, unlocks, 1.0 training days (migration)
    days: function (a) { return Array.isArray(a) ? a.filter(function (r) { return Array.isArray(r) && typeof r[0] === 'string' && num(r[1]) && num(r[2]); })
      .map(function (r) { return [r[0], Math.max(0, r[1]), Math.max(0, r[2]), r[3] === 'edge' ? 'edge' : 'other']; }).slice(-40) : null; },
    stage: function (r) {
      if (!r || typeof r !== 'object' || ['blocked', 'runs', 'random'].indexOf(r.s) < 0) return null;
      var w = r.sw && typeof r.sw === 'object' ? r.sw : {};
      var o = { s: r.s, since: str(r.since), d: str(r.d), days: nn(r.days), n: nn(r.n), back: nn(r.back), at: nn(r.at),
        sw: { sn: nn(w.sn), ss: num(w.ss) ? w.ss : 0, rn: nn(w.rn), rs: num(w.rs) ? w.rs : 0 } };
      if (num(r.dn)) o.dn = nn(r.dn);                 // the stage's own count of the day's trials until 1.2.1: kept, no longer read (stage.js roll)
      return o;
    },
    sched: function (r) { return r && typeof r === 'object' ? { push: r.push === 'variety' ? 'variety' : 'difficulty', d: str(r.d), at: nn(r.at) } : null; },
    lvl: function (a) { return Array.isArray(a) ? a.filter(function (r) { return Array.isArray(r) && typeof r[0] === 'string' && num(r[1]); }).slice(-12) : null; },
    live: function (o) { if (!o || typeof o !== 'object') return null; var x = {}; Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') x[k] = o[k]; }); return x; },
    mast: function (r) { return r && typeof r === 'object' && Array.isArray(r.days) ? { days: r.days.filter(function (d) { return typeof d === 'string'; }).slice(-4),
      done: str(r.done), left: nn(r.left), ld: str(r.ld) } : null; },
    cseen: function (c) { return num(c) && c >= 0 ? c : null; },
    tvoice: function (a) { return Array.isArray(a) ? a.filter(function (v) { return typeof v === 'string'; }).slice(-3) : null; },
    bday: function (d) { return typeof d === 'string' ? d : null; },
    unlock: function (d) { return typeof d === 'string' ? d : null; },
    v1days: function (n) { return num(n) && n >= 0 ? n : null; },
    // M4 (answers.js): answer formats per context, correct response times, "not there" counts, error profiles, the
    // player's own confusions (answer → words picked for it)
    fmt: function (r) {
      if (!r || typeof r !== 'object') return null;
      var o = { s: Math.max(0, Math.min(3, Math.floor(nn(r.s)))), d: str(r.d), k: Math.floor(nn(r.k)), n6: nn(r.n6), nt: nn(r.nt), at: nn(r.at) };
      if (num(r.fb) && r.fb > 0) o.fb = Math.min(9, Math.floor(r.fb));     // sets in a row that could not play the step (answers.setFormat)
      if (num(r.z6)) o.z6 = Math.max(0, Math.min(3, r.z6)); if (num(r.zt)) o.zt = Math.max(-1.5, Math.min(3, r.zt));
      return o;
    },
    rt: function (a) { return Array.isArray(a) ? a.filter(function (x) { return num(x) && x >= 0 && x < 600000; }).slice(-200) : null; },
    fa: function (r) { return r && typeof r === 'object' && num(r.n) ? { n: Math.floor(nn(r.n)), fa: Math.min(Math.floor(nn(r.fa)), Math.floor(nn(r.n))), at: nn(r.at) } : null; },
    ep: function (r) { if (!r || typeof r !== 'object') return null; var o = {}; Object.keys(r).forEach(function (k) { if (num(r[k]) && r[k] >= 0 && /^[a-z]{1,12}$/.test(k)) o[k] = r[k]; }); return o; },
    conf: function (a) { return Array.isArray(a) ? a.filter(function (w) { return typeof w === 'string' && w.length < 40; }).slice(-6) : null; },
    // R7: hearings per half-second of each recorded bed over the last three calendar weeks (items/beds.js)
    bedx: function (r) {
      if (!r || typeof r !== 'object' || !num(r.w) || !Array.isArray(r.c)) return null;
      var c = r.c.slice(0, 3).map(function (x) { return typeof x === 'string' ? x.replace(/[^0-9a-z]/g, '').slice(0, 400) : ''; });
      while (c.length < 3) c.push('');
      return { w: Math.floor(r.w), c: c, at: nn(r.at) };
    },
    // A3 (fix-2): per exercise, the exercise's heard-item count n and, per item (a hash of its text), n when last heard
    items: function (r) {
      if (!r || typeof r !== 'object' || !num(r.n)) return null;
      var k = {}, src = r.k && typeof r.k === 'object' ? r.k : {};
      Object.keys(src).forEach(function (h) { if (/^[0-9a-z]{1,12}$/.test(h) && num(src[h]) && src[h] >= 0) k[h] = Math.floor(src[h]); });
      var o = { n: Math.floor(nn(r.n)), k: k, at: nn(r.at) };
      // 1.3 P8: the day of each item's last hearing and how many hearings counted (Conversation, Strange voices)
      ['d', 'c'].forEach(function (f) {
        if (!r[f] || typeof r[f] !== 'object') return;
        var m = o[f] = {}; Object.keys(r[f]).forEach(function (h) { if (/^[0-9a-z]{1,12}$/.test(h) && num(r[f][h]) && r[f][h] >= 0) m[h] = Math.floor(r[f][h]); });
      });
      return o;
    },
    // D8 Seek Trace: the ratchet's record per game (state.trace.seek), cleaned by its owner (items/seek.js trace.clean;
    // null for anything that is not a v1 record). Before that file has loaded, a v1 record is kept as stored, so a
    // learner read early never drops it (requests 2026-12-03 18:53 UTC, m6-seek).
    trace: function (r) {
      var S = E.items && E.items.seek && E.items.seek.trace;
      if (S && typeof S.clean === 'function') return S.clean(r);
      return r && typeof r === 'object' && r.v === 1 ? JSON.parse(JSON.stringify(r)) : null;
    },
    // 1.2 (store v3; merge: the newer `at` per key): the events ladder per exercise (events.js), scene changes and
    // switches per exercise context (scene.js), surprise dose blocks (composure.js); each cleaned by its owner module
    // when loaded, else kept when it is a plain object with a numeric `at` (a record read before the module loads)
    ev: function (r) { return cleanBy('events', r); },
    scn: function (r) { return cleanBy('scene', r); },
    evb: function (r) { return cleanBy('composure', r); }
  };
  function cleanBy(mod, r) {
    var M = E[mod];
    if (M && typeof M.clean === 'function') return M.clean(r);
    return r && typeof r === 'object' && !Array.isArray(r) && num(r.at) ? JSON.parse(JSON.stringify(r)) : null;
  }
  function str(x) { return typeof x === 'string' ? x : ''; }
  function nn(x) { return num(x) && x >= 0 ? x : 0; }
  // 3 (Earshot 1.2, store v3): the ev, scn and evb maps; a v2 record loads as it is (they start empty)
  // 4 (Earshot 1.3, store v4): items carry d and c for Conversation and Strange voices; a v3 record loads as it is
  var VERSION = 4;
  function create(initial, clock) {
    var self = {};
    self.clock = clock || function () { return Date.now(); };
    self.state = fresh();
    if (initial) load(initial);

    function fresh() { return { v: VERSION, n: 0, dials: {}, breadth: {}, recent: {}, edge: {}, cond: {}, path: {}, best: {}, plat: {}, cast: {},
      days: {}, stage: {}, sched: {}, lvl: {}, live: {}, mast: {}, cseen: {}, tvoice: {}, bday: {}, unlock: {}, v1days: {}, bedx: {},
      fmt: {}, rt: {}, fa: {}, ep: {}, conf: {}, trace: {}, items: {}, ev: {}, scn: {}, evb: {} }; }
    // A 1.0 (v1) record loads without loss: every v1 field is kept as it was, v2 maps start empty (the store's
    // migration, E.migrate.learner, adds the 1.0 training days from the log); fields a v2 record carries are kept.
    function load(obj) {
      var s = fresh();
      // a 1.0 record: add what the 1.0 log tells about past training days (migrate.js), never dropping a field
      if (obj && typeof obj === 'object' && !(num(obj.v) && obj.v >= VERSION) && E.migrate) {
        var lg = null;
        try { lg = ES.core && ES.core.store && ES.core.store.peek ? ES.core.store.peek('log') : null; } catch (e) { lg = null; }
        obj = E.migrate.learner(obj, lg);
      }
      if (obj && typeof obj === 'object' && (obj.v === undefined || (num(obj.v) && obj.v <= VERSION))) {
        Object.keys(CLEAN).forEach(function (k) {
          var src = props(obj[k]);
          Object.keys(src).forEach(function (id) { var v = CLEAN[k](src[id]); if (v !== null && v !== undefined) s[k][id] = v; });
        });
        s.n = num(obj.n) && obj.n >= 0 ? Math.floor(obj.n) : 0;
        if (typeof obj.seed === 'string') s.seed = obj.seed;
        if (num(obj.first) && obj.first > 0) s.first = obj.first;
        if (num(obj.imp) && obj.imp > 0) s.imp = obj.imp;                  // the last import that joined two records (store-import.js)
        if (typeof obj.d0 === 'string' && obj.d0) s.d0 = obj.d0;           // D1: the day a new 1.1 player began (packs.js)
        if (obj.taught && typeof obj.taught.d === 'string' && typeof obj.taught.ex === 'string') s.taught = { d: obj.taught.d, ex: obj.taught.ex };
        // the sitting going on: its day and last activity (dose.js; a sitting across midnight is one training day)
        if (obj.sit && typeof obj.sit.d === 'string' && obj.sit.d && num(obj.sit.at) && obj.sit.at > 0) s.sit = { d: obj.sit.d, at: obj.sit.at };
        var a = obj.assign;
        if (a && ['blocked-first', 'serial-first'].indexOf(a.schedule) >= 0 && (a.amount === 40 || a.amount === 80)) s.assign = { schedule: a.schedule, amount: a.amount, at: nn(a.at) };
      }
      self.state = s;
      self._bound = true; // an explicit load wins over the lazy read from the store
      return self;
    }
    function key(ck, id) { return ck + '.' + id; }
    // The live kinds that have entered this context (stage.js writes state.live[ck] = {kind: day entered}).
    function withLive(ex, opts) {
      opts = opts || {};
      if (opts.live !== undefined) return opts;
      var ck = opts.ctxKey || ctxKey(ex, opts.headphones), on = (self.state.live || {})[ck];
      if (!on || !Object.keys(on).length) return opts;
      var o = {}; Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
      o.live = Object.keys(on);
      return o;
    }

    /* 1.3 P3: the player's standing on the dials already met, in prior SDs (0 = the average player, + = stronger), from
       every exercise but skipEx (E.model.share: numbers and their source). */
    function standing(skipEx) {
      var h = M().share, st = self.state.dials, sw = 0, sz = 0;
      if (!h || !(h.k > 0)) return 0;
      Object.keys(st).forEach(function (k) {
        var r = st[k], i = k.lastIndexOf('.'), x = baseEx(k.slice(0, i)), d;
        if (!(r.n >= h.minN) || x === skipEx || !(d = dialDef(x, k.slice(i + 1))) || d.live) return;
        var w = Math.max(0, 1 - r.s * r.s / (d.prior.s * d.prior.s));
        sw += w; sz += w * clamp(d.dir * (r.m - d.prior.m) / d.prior.s, -h.clip, h.clip);
      });
      return h.k * sz / (sw + 1);
    }
    /** Where a dial of this exercise starts for this player going by the other exercises alone (the average level without them). */
    function startOf(ex, d) { return d.prior.m + (d.live ? 0 : d.dir * d.prior.s * standing(ex)); }

    // Posterior with day-drift applied lazily (not stored until the next update).
    function post(ex, d, ck) {
      var r = self.state.dials[key(ck || ex, d.id)];
      var pr = d.prior;
      if (!r && isHp(ck || '') ) {
        // seed the headphone context from the plain context (spatial release makes TMR easier: ~-4 dB at comfort)
        var base = self.state.dials[key(baseEx(ck), d.id)];
        if (base) r = { m: base.m + (d.id === 'tmr' ? -3 : 0), s: Math.max(base.s, pr.s * 0.7), n: 0, at: base.at };
      }
      if (!r) return { m: pr.m + (d.live ? 0 : d.dir * pr.s * standing()), s: pr.s, n: 0, at: 0, prior: true };
      var s2 = r.s * r.s;
      if (r.at) {
        var days = Math.min(30, Math.max(0, (self.clock() - r.at) / DAY));
        var qd = d.drift * 4;
        s2 += qd * qd * days;
      }
      return { m: r.m, s: Math.min(Math.sqrt(s2), pr.s * 1.5), n: r.n || 0, at: r.at || 0 };
    }
    function est(ex, id, ck) {
      var d = typeof id === 'object' ? id : dialDef(ex, id);
      var p = post(ex, d, ck || ex);
      return { m: p.m, s: p.s, n: p.n };
    }
    // Expected component E[F(x)] over θ ~ N(m, s²) (probit approximation).
    function compE(ex, d, x, ck, zs, offsetLogit) {
      var p = post(ex, d, ck), b = d.slope;
      var k = 1 / Math.sqrt(1 + LN2PI8 * b * b * p.s * p.s);
      return L(k * ((zs === undefined ? zStar(ex, ck) : zs) - b * d.dir * (x - p.m) - (offsetLogit || 0)));
    }
    // Same as compE with a posterior p = {m, s} already looked up (hot paths: controller, update).
    function compP(d, x, p, zs, offsetLogit) {
      var b = d.slope, k = 1 / Math.sqrt(1 + LN2PI8 * b * b * p.s * p.s);
      return L(k * (zs - b * d.dir * (x - p.m) - (offsetLogit || 0)));
    }
    function solveP(d, need, p, zs, offsetLogit) {
      var b = d.slope, k = Math.sqrt(1 + LN2PI8 * b * b * p.s * p.s);
      return p.m + d.dir * (zs - (offsetLogit || 0) - k * logit(need)) / b;
    }
    // Level x (unclamped, continuous) at which E[F] = need.
    function solve(ex, d, need, ck, zs, offsetLogit) {
      var p = post(ex, d, ck), b = d.slope;
      var k = Math.sqrt(1 + LN2PI8 * b * b * p.s * p.s);
      var z = (zs === undefined ? zStar(ex, ck) : zs) - (offsetLogit || 0);
      return p.m + d.dir * (z - k * logit(need)) / b;
    }
    function gammaOf(ex, dials) {
      var m = meta(ex);
      if (m.gammaOf) return m.gammaOf(dials || {});
      var b9 = E.B9 !== false && FLOOR[ex] ? FLOOR[ex](dials || {}) : null;
      return b9 !== null ? b9 : m.gamma;
    }
    // Item difficulty: on the exercise's primary dB dial when active, else a logit shift on the focus component.
    function offsetFor(ex, d, dials, offsetDb, focus) {
      if (!offsetDb) return 0;
      var m = meta(ex);
      if (m.primary && dials && dials[m.primary] !== undefined && dials[m.primary] !== null) {
        return d.id === m.primary ? d.slope * offsetDb : 0;
      }
      return d.id === focus ? 0.25 * offsetDb : 0;
    }
    function snapDial(d, x) {
      if (d.kind === 'ord') return clamp(x, d.min, d.max);
      return clamp(Math.round(x / d.step) * d.step, d.min, d.max);
    }
    // Trial features (CONTRACTS-v1.1 §6): {offsetDb (item difficulty), levelRank, tmrDb, offsets (dB per scored
    // word, from the render report), sw (planned switch cost, accuracy units)} → a difficulty offset in dB on the
    // primary dial (positive = harder, like an item's offsetDb).
    function featDb(ex, dials, f) {
      if (!f) return 0;
      var db = f.offsetDb || 0;
      // Crowd with level roving (A1): a target that is not the loudest voice. With one other voice, a quieter target
      // scored about as at 0 dB whatever the difference (Brungart 2001, R10 §1), so the dial's |ΔL| counts as 0 dB;
      // with more voices the delivered ratio to the loudest other voice counts when the generator reports it.
      if (ex === 'crowd' && f.levelRank > 1 && dials && typeof dials.tmr === 'number') {
        var k = Math.round(dials.talkers || 0);
        if (k === 0) db += Math.max(0, dials.tmr);
        else if (typeof f.tmrDb === 'number') db += dials.tmr - f.tmrDb;
      }
      // scored words quieter than the planned level (live voices, the always-on floor) are harder
      if (Array.isArray(f.offsets) && f.offsets.length) db -= f.offsets.reduce(function (a, x) { return a + (num(x) ? x : 0); }, 0) / f.offsets.length;
      // 1.2 A1 (scene.js): the masker lead's learned offset (a short lead is harder, a long one easier)
      if (num(f.leadDb)) db += f.leadDb;
      return db;
    }
    function featuresOf(trial) {
      var m = (trial && trial.meta) || {}, f = { offsetDb: m.offsetDb || 0 };
      if (num(m.levelRank)) f.levelRank = m.levelRank;
      if (num(m.tmrDb)) f.tmrDb = m.tmrDb;
      if (Array.isArray(m.offsets)) f.offsets = m.offsets.filter(num);
      if (m.decision && num(m.decision.sw)) f.sw = m.decision.sw;
      // 1.2 A1: the trial's masker lead as an item feature (scene.js learns its gain per context)
      var ck0 = m.ctxKey || ctxKey(trial.ex, false);
      if (num(m.lead) && E.scene) { f.lead = m.lead; f.leadDb = E.scene.leadDb(self, ck0, m.lead); }
      // M4: how the trial was answered (typed, or six options) and that format's learned offset (answers.js)
      var fm = fmtOf(trial);
      if (fm) { f.fmt = fm; f.fmtZ = E.answers ? E.answers.fmtZ(self, m.ctxKey || ctxKey(trial.ex, false), fm) : 0; }
      // 1.2 A4: a retro-cue trial carries its learned offset on the hearing term, as a format does
      if (trial.question && trial.question.retro && E.scene) f.fmtZ = (f.fmtZ || 0) + E.scene.retroZ(self, ck0);
      // typed slots: their floors (B9 where the tapped step has it; RV11-science M4)
      if (fm === 'type' && trial.question && Array.isArray(trial.question.slots) && trial.question.slots.length) {
        f.typedG = trial.question.slots.reduce(function (a, sl) { return a + typedFloor(trial.ex, sl); }, 0) / trial.question.slots.length;
        // B-01: a mixed question (one typed, the others tapped): each slot keeps its own floor and offset
        if (trial.question.mixed) {
          var zT = f.fmtZ || 0;
          f.slotG = trial.question.slots.map(function (sl) { return sl.mode === 'tap' ? slotFloor(sl) : typedFloor(trial.ex, sl); });
          f.slotZ = trial.question.slots.map(function (sl) { return sl.mode === 'tap' ? 0 : zT; });
          f.fmtZ = 0; delete f.typedG;
        }
      }
      return f;
    }
    function fmtOf(trial) {
      var q = (trial && trial.question) || {}, a = trial && trial.setting && trial.setting.answer;
      if (q.answered === 'type') return 'type';
      if (a && a.n === 6 && q.answered !== 'type') return 'six';
      return null;
    }
    // p (mean per-slot accuracy) for a dial setting; missing active dials are taken at comfort. The third argument
    // is a number (an item's dB offset, 1.0) or the trial's features (1.1).
    function predict(ex, dials, offsetDb, opts) {
      opts = opts || {};
      var feat = offsetDb && typeof offsetDb === 'object' ? offsetDb : null;
      if (feat) offsetDb = featDb(ex, dials, feat);
      var ck = opts.ctxKey || ctxKey(ex, opts.headphones), zs = zStar(ex, ck), md = M();
      var act = active(ex, withLive(ex, { ctxKey: ck, family: opts.family !== undefined ? opts.family : familyOf(ex, dials), live: opts.live }));
      var focus = opts.focus || (act[0] && act[0].id), F = 1;
      // the model at the setting given; callers pass delivered settings (delivery limits, dials.js): the controller's
      // plans, flow's p for what a generator delivered (spec.setting.dials) and the game's venue earshots
      for (var i = 0; i < act.length; i++) {
        var d = act[i], x = dials && dials[d.id] !== undefined && dials[d.id] !== null ? dials[d.id] : snapDial(d, solve(ex, d, md.fc, ck, zs));
        F *= compE(ex, d, x, ck, zs, offsetFor(ex, d, dials, offsetDb, focus));
      }
      var zf = opts.fmtZ !== undefined ? opts.fmtZ : feat && feat.fmtZ ? feat.fmtZ : 0;
      // B-01: a mixed question, slot by slot (its own floor and offset each)
      if (feat && Array.isArray(feat.slotG) && feat.slotG.length && opts.gamma === undefined && opts.fmtZ === undefined) {
        var pm = 0, F0 = F;
        feat.slotG.forEach(function (gi, i) { var zi = feat.slotZ ? feat.slotZ[i] || 0 : 0, Fi = zi ? L(logit(F0) - zi) : F0; pm += gi + (1 - gi - md.lapse) * Fi; });
        pm /= feat.slotG.length;
        return feat.sw ? Math.max(Math.min.apply(null, feat.slotG), pm - feat.sw) : pm;
      }
      if (zf) F = L(logit(F) - zf);
      var g = opts.gamma !== undefined ? opts.gamma : feat && feat.fmt === 'type' && E.answers ? (typeof feat.typedG === 'number' ? feat.typedG : typedGammaOf(ex, dials)) : gammaOf(ex, dials);
      var p = g + (1 - g - md.lapse) * F;
      return feat && feat.sw ? Math.max(g, p - feat.sw) : p;
    }
    function familyOf(ex, dials) {
      if (!meta(ex).families || !dials) return undefined;
      var a = dialsOf(ex);
      for (var i = 0; i < a.length; i++) if (a[i].family && dials[a[i].id] !== undefined && dials[a[i].id] !== null) return a[i].family;
      return undefined;
    }

    // B9: a slot whose options hold k other voices' words has a floor of 1/(1 + k) — in Crowd nearly every error is
    // another voice's word (Brungart 2001; Darwin 2003: R10 §1–2) — else 1/options (or the slot's own gamma).
    function slotFloor(sl) {
      if (sl.gamma !== undefined) return sl.gamma;
      var n = Math.max(1, (sl.options || []).length), k = maskersOf(sl);
      // options the sentence rules out do not count (RV11b-C2: Repair's six options in a strong-context frame; answers.fitOf)
      if (typeof sl.fit === 'number' && sl.fit >= 1 && sl.fit < n) n = Math.floor(sl.fit);
      return k > 0 ? 1 / (1 + Math.min(k, n - 1)) : 1 / n;
    }
    function maskersOf(sl) { var k = 0; if (E.B9 !== false && sl.foils) Object.keys(sl.foils).forEach(function (f) { if (sl.foils[f] === 'masker') k++; }); return k; }
    // A typed slot (RV11-science M4): B9's floor where the slot holds other voices' words, the tapped floor in Voices
    // (names and words of the voices the player knows), else typedGamma (a typed guess is nearly never right)
    function typedFloor(ex, sl) {
      if (sl.gamma !== undefined) return sl.gamma;
      var A = E.answers && E.answers.P;
      if (maskersOf(sl) > 0 || (A && A.typedTapFloor && A.typedTapFloor[ex])) return slotFloor(sl);
      return A ? A.typedGamma : 0.02;
    }
    // the floor the plan uses for a typed set before its trial exists: the exercise's own where typed slots keep it
    function typedGammaOf(ex, dials) { var A = E.answers && E.answers.P; return A && A.typedTapFloor && A.typedTapFloor[ex] ? gammaOf(ex, dials) : A ? A.typedGamma : 0.02; }
    // ---- update ----
    function gridUpdate(d, pr, loglik, w) {
      var span = Math.max(4.5 * pr.s, 2 / d.slope), lo = pr.m - span, hi = pr.m + span;
      var step = (hi - lo) / (GRID - 1), lp = new Array(GRID), mx = -Infinity, i, th;
      for (i = 0; i < GRID; i++) {
        th = lo + i * step;
        var z = (th - pr.m) / pr.s;
        lp[i] = -0.5 * z * z + w * loglik(th);
        if (lp[i] > mx) mx = lp[i];
      }
      var sw = 0, s1 = 0, s2 = 0;
      for (i = 0; i < GRID; i++) { th = lo + i * step; var wt = Math.exp(lp[i] - mx); sw += wt; s1 += wt * th; }
      var mean = s1 / sw;
      for (i = 0; i < GRID; i++) { th = lo + i * step; s2 += Math.exp(lp[i] - mx) * (th - mean) * (th - mean); }
      return { m: mean, s: Math.sqrt(s2 / sw) };
    }
    // The app's learner (E.learner) reads its record from the store on first use and writes it back after every
    // update (updates happen at answer time, between stimuli). Other instances (simulations) are never bound.
    function sync() {
      if (self._bound || !self._default) return;
      try {
        var S = ES.core && ES.core.store;
        if (!S || !S.peek) return;
        var rec = S.peek('learner');
        if (rec && typeof rec === 'object' && rec.dials) load(rec);
        self._bound = true;
      } catch (e) { /* storage blocked: keep memory state */ }
    }
    // persistence is the caller's: the shell calls learner.save() after every answer and at set ends
    function update(trial, result) {
      sync();
      return updateRaw(trial, result);
    }
    function updateRaw(trial, result) {
      // learn:false (Weekly Night Out, review M8): nothing in the record changes, on any path
      if (trial && trial.setting && trial.setting.learn === false) return { updated: [], warmup: false, skipped: 'learn:false' };
      // A6: a "not there" trial never moves a threshold or the accuracy records (flow keeps its false-alarm count)
      if (trial && trial.meta && trial.meta.catch) return { updated: [], warmup: false, skipped: 'catch' };
      // R14 c: a trial this player may answer from memory (meta.memoryPossible, set by the generators) trains and is
      // logged, but moves no threshold and no accuracy record; only its exposure counts (the condition and voice heard)
      // 1.2 B10 (events.js): an event trial trains and is logged; it moves no threshold, no accuracy record and never the
      // level (its words feed the recovery model instead); only its exposure counts, as for a memory-possible trial
      var only = null;                                       // C-07: per slot, whether it counts (an event trial), else null
      if (trial && trial.meta && (trial.meta.memoryPossible === true || trial.meta.storm === true || (trial.meta.ev && trial.meta.ev.list && trial.meta.ev.list.length))) {
        var why = trial.meta.memoryPossible === true ? 'memory' : trial.meta.storm === true ? 'storm' : 'event';
        var st0 = self.state, cid0 = trial.ex + ':' + (trial.meta.cond || 'base'), c0 = st0.cond[cid0] = st0.cond[cid0] || { n: 0, acc: 0.7, at: 0 };
        st0.n++; c0.n++; c0.at = self.clock();
        if (trial.ex === 'voices' && trial.meta.voices && trial.meta.voices[0]) st0.cast[trial.meta.voices[0]] = (st0.cast[trial.meta.voices[0]] || 0) + 1;
        // 1.3 C-07 (CONTRACTS-v1.3 K22 amends 1.2's B10 for the learner alone): the words of an event trial that no event or
        // change touched ('clear') were heard as in any trial, so they move the threshold (Far lost 20 to 28 % of its evidence);
        // the accuracy records, the condition's accuracy, formats, response times, the game's window and the level still leave it out
        only = why === 'event' ? clearSlots(trial, result) : null;
        if (!only || c0.n <= 3) return { updated: [], warmup: false, skipped: why };
      }
      var st = self.state, ex = trial.ex, set = trial.setting || {}, md = M();
      var ck = (trial.meta && trial.meta.ctxKey) || ctxKey(ex, false);
      var prop = result && typeof result.prop === 'number' ? result.prop : 0;
      var slots = (trial.question && trial.question.slots) || [];
      var typedIn = fmtOf(trial) === 'type' && E.answers, mixed = !!(typedIn && trial.question && trial.question.mixed);
      var k = Math.max(1, slots.length), g = 0, gs = slots.map(function (sl) { return typedIn && !(mixed && sl.mode === 'tap') ? typedFloor(ex, sl) : slotFloor(sl); });
      gs.forEach(function (x) { g += x; });
      g = slots.length ? g / slots.length : gammaOf(ex, set.dials);
      var newCond = false;
      if (!only) {
      st.n++;
      var rec = st.recent[ex] = st.recent[ex] || [];
      rec.push(Math.round(prop * 100) / 100);
      if (rec.length > 30) rec.splice(0, rec.length - 30);
      var cond = (trial.meta && trial.meta.cond) || 'base', cid = ex + ':' + cond;
      var c = st.cond[cid] = st.cond[cid] || { n: 0, acc: 0.7, at: 0 };
      newCond = c.n < 3 && !(trial.meta && trial.meta.task === 'meet'); // first items of a condition: rapid adaptation, no threshold update
      c.n++; c.acc = c.n === 1 ? 0.5 * c.acc + 0.5 * prop : 0.85 * c.acc + 0.15 * prop; c.at = self.clock();
      if (!set.warmup && !set.anchor) {
        var er = st.edge[ex] = st.edge[ex] || [];
        er.push(Math.round(prop * 100) / 100);
        if (er.length > 20) er.splice(0, er.length - 20);
        // 1.1 widens variety by readiness at set starts (stage.js, plan B2); the 1.0 rule ran per trial
        if (E.SCHEDULE === '1.0' || !E.stage) breadthRule(ex);
      }
      if (ex === 'voices' && trial.meta && trial.meta.voices && trial.meta.voices[0]) {
        var cv = trial.meta.voices[0]; st.cast[cv] = (st.cast[cv] || 0) + 1;
      }
      }
      var out = { updated: [], warmup: !!set.warmup || newCond };
      if (set.warmup || set.noUpdate || newCond || set.tutorial) return out;
      var dials = set.dials || {}, fam = familyOf(ex, dials);
      var act = active(ex, withLive(ex, { ctxKey: ck, family: fam })).filter(function (d) { return dials[d.id] !== undefined && dials[d.id] !== null; });
      if (!act.length) return out;
      var zs = zStar(ex, ck), feat = featuresOf(trial), offDb = featDb(ex, dials, { offsetDb: feat.offsetDb, levelRank: feat.levelRank, tmrDb: feat.tmrDb, leadDb: feat.leadDb }), zf = feat.fmtZ || 0;

      var posts = act.map(function (d) { return post(ex, d, ck); });
      // the other dials' components at their estimates (plug-in, fix3-game's R16 drift 2026-12-04): their predictive
      // E[F] with a wide posterior understates how easy their comfort levels are for this player, and the dial that
      // learns absorbed that gap trial after trial (non-learners' estimates crept harder by about a step in 8 weeks)
      var plug = function (p) { return { m: p.m, s: 0, n: p.n }; };
      var comps = act.map(function (d, i) { return compP(d, dials[d.id], plug(posts[i]), zs, offsetFor(ex, d, dials, offDb, set.focus)); });
      // per-slot offsets (the render report's local level of each scored word, A1/D9) and outcomes, when known
      var rs = result && Array.isArray(result.slots) && result.slots.length === slots.length ? result.slots : null;
      var wo = feat.offsets && feat.offsets.length === slots.length ? feat.offsets : null, sw = feat.sw || 0;
      // 1.2 A5 (scene.js): scored words just after a scene change are left out until the change cost is estimated, then
      // carry it (accuracy units, like the switch cost); without per-slot results the trial counts as before
      var nm = E.scene && rs ? E.scene.nearMask(self, trial) : null;
      if (only) nm = nm ? { skip: nm.skip.map(function (x, i) { return x || !only[i]; }), near: nm.near, cost: nm.cost } : { skip: only.map(function (x) { return !x; }), cost: 0 };
      if (nm && nm.skip.every(Boolean)) return out;
      // Only the focus dial learns from a trial: its threshold is defined with the others at comfort, and dials held
      // at one level carry no information that could separate their thresholds from the focus dial's (updating them
      // too lets confounded posteriors wander off). Every dial is the focus often enough (bandit + staleness).
      var fid = set.focus && dials[set.focus] !== undefined ? set.focus : act[0].id;
      var keff = Math.pow(k, 0.7), now = self.clock();
      // 1.3 P3: every answer at the limit of this exercise right so far (fewer than 20 of them)
      var e0 = st.edge[ex] || [], wide = M().wide > 0 && e0.length > 0 && e0.length < 20 && e0.every(function (v) { return v >= 1; }) ? M().wide : 0;
      // 1.1 B2 runs: when the trial held a condition step (the focus dial at a fixed step for the run) and the
      // exercise's level dial carried the staircase (decision.primary), the dial that moved is the one the trial
      // informs: it learns first and fully; the held step learns at a fraction (HELD_W), from the updated level, so its
      // threshold still follows across runs at different steps (lead request 2026-12-03: Crowd's tmr never learned in
      // a blocked set that held another dial)
      var prim = trial.meta && trial.meta.decision && trial.meta.decision.primary;
      // 1.3 P2: with a second dial past comfort (decision.second) that dial brought the plan to the target: it learns fully
      var sec = trial.meta && trial.meta.decision && trial.meta.decision.second;
      var plan = sec && sec !== fid && dials[sec] !== undefined && act.some(function (d) { return d.id === sec; }) ? [[sec, 1]].concat(atEnd(ex, ck, dials, fid) ? [] : [[fid, HELD_W]])
        : prim && prim !== fid && dials[prim] !== undefined && act.some(function (d) { return d.id === prim; }) ? heldPlan(ex, ck, dials, prim, fid, act) : [[fid, 1]];
      plan.forEach(function (step, si) {
      if (si > 0) {
        posts = act.map(function (d) { return post(ex, d, ck); });
        comps = act.map(function (d, i) { return compP(d, dials[d.id], plug(posts[i]), zs, offsetFor(ex, d, dials, offDb, set.focus)); });
      }
      act.forEach(function (d, j) {
        if (d.id !== step[0]) return;
        var w = step[1];
        var others = 1;
        for (var i = 0; i < act.length; i++) if (i !== j) others *= comps[i];
        var pr = posts[j];
        var dr = Math.max(d.drift * (M().driftScale || 1), wide * d.prior.s);
        pr = { m: pr.m, s: Math.sqrt(pr.s * pr.s + dr * dr), n: pr.n };
        var x = dials[d.id], off = offsetFor(ex, d, dials, offDb, set.focus);
        var nUsed = nm ? nm.skip.filter(function (b) { return !b; }).length : rs ? rs.length : 0;
        var nu = gridUpdate(d, pr, rs && (wo || nm || mixed || gs.some(function (v) { return Math.abs(v - g) > 1e-9; })) ? function (th) {
          // B9 floors and word offsets per slot: the slots' log-likelihoods, discounted for correlation as below
          var ll = 0;
          for (var si = 0; si < rs.length; si++) {
            if (nm && nm.skip[si]) continue;
            var o2 = wo ? offsetFor(ex, d, dials, offDb - wo[si], set.focus) : off, F2 = L(zs - d.slope * d.dir * (x - th) - o2) * others;
            var z2 = feat.slotZ ? feat.slotZ[si] || 0 : zf;
            if (z2) F2 = L(logit(F2) - z2);
            var c2 = nm && nm.near && nm.near[si] ? nm.cost : 0;
            var p2 = Math.min(1 - 1e-6, Math.max(gs[si] + 1e-6, gs[si] + (1 - gs[si] - md.lapse) * F2 - sw - c2));
            ll += rs[si].correct ? Math.log(p2) : Math.log(1 - p2);
          }
          return keff * (nUsed / rs.length) / Math.max(1, nUsed) * ll;
        } : function (th) {
          var F = L(zs - d.slope * d.dir * (x - th) - off) * others;
          if (zf) F = L(logit(F) - zf);
          var p = Math.min(1 - 1e-6, Math.max(g + 1e-6, g + (1 - g - md.lapse) * F - sw));
          return keff * (prop * Math.log(p) + (1 - prop) * Math.log(1 - p));
        }, w);
        var pad = d.kind === 'ord' ? 4 : 12, sMin = 0.25 / d.slope;
        var r = st.dials[key(ck, d.id)] || { h: [], f: 0 };
        r.m = Math.round(clamp(nu.m, d.min - pad, d.max + pad) * 1000) / 1000;
        r.s = Math.round(clamp(nu.s, sMin, d.prior.s * 1.5) * 1000) / 1000;
        r.n = Math.round(((pr.n || 0) + w) * 100) / 100; r.at = now;
        if (d.id === set.focus) { r.f = (r.f || 0) + 1; r.lf = st.n; }
        r.u = (r.u || 0) + 1;
        if (r.u % 8 === 0) { r.h = r.h || []; r.h.push(Math.round(d.dir * d.slope * r.m * 1000) / 1000); if (r.h.length > 10) r.h.shift(); }
        st.dials[key(ck, d.id)] = r;
        out.updated.push(d.id);
      });
      });
      return out;
    }
    /* Which dials learn from a held-step trial (fix3-game's R16 drift, 2026-12-04): the level dial that carried the
       staircase fully and the held step at HELD_W, except that a level dial delivered at its delivery limit (Crowd's
       0 dB, R4) with its estimate already past that limit learns nothing from it (the trial cannot tell how far past)
       and the held step learns fully: before, the stuck level dial absorbed the held step's evidence without end. */
    function heldPlan(ex, ck, dials, prim, fid, act) {
      var dp = dialDef(ex, prim), dh = dialDef(ex, fid);
      if (!dp || !dh) return [[prim, 1], [fid, HELD_W]];
      var pp = post(ex, dp, ck), ph = post(ex, dh, ck), lim = E.limits && E.limits.hardAt ? E.limits.hardAt(ex, prim, dials) : null;
      if (lim !== null && Math.abs(dials[prim] - lim) < 1e-9 && dp.dir * (pp.m - lim) >= 0) return [[fid, 1]];
      return [[prim, 1], [fid, HELD_W]];
    }
    // C-07: which scored words of an event trial no event touched ([bool]), null when none, when they are not known word by word,
    // or when the player asked to hear it again or louder (response.act: another sound than the plan's)
    function clearSlots(trial, result) {
      var tg = trial.meta.tags, rs = result && result.slots;
      if (!Array.isArray(tg) || !Array.isArray(rs) || tg.length !== rs.length || result.again || result.act) return null;
      var a = tg.map(function (t) { return t === 'clear'; });
      return a.some(Boolean) ? a : null;
    }
    // 1.3 P2: a dial at its hardest delivered step with its estimate already past it: a trial cannot tell how far past
    function atEnd(ex, ck, dials, id) {
      var d = dialDef(ex, id), lim = E.limits && E.limits.hardAt ? E.limits.hardAt(ex, id, dials) : null, end = lim !== null ? lim : d.dir > 0 ? d.max : d.min;
      return Math.abs(dials[id] - end) < 1e-9 && d.dir * (post(ex, d, ck).m - end) >= 0;
    }
    // Variety (breadth) widens when accuracy over the last 20 edge trials ≥ 0.75 (the player is ahead of the edge
    // target 0.72), narrows below 0.55 (PLAN §7). Anchors and warm-ups are left out: they are easy by design.
    function breadthRule(ex) {
      var st = self.state, rec = st.edge[ex], b = st.breadth[ex];
      if (b === undefined) b = st.breadth[ex] = 0.2;
      var cnt = (st.cond['_b:' + ex] = st.cond['_b:' + ex] || { n: 0, acc: 0, at: 0 });
      cnt.n++;
      if (rec.length < 20 || cnt.n < 10) return;
      var a = 0; for (var i = rec.length - 20; i < rec.length; i++) a += rec[i]; a /= 20;
      if (a >= 0.75) { st.breadth[ex] = Math.min(1, Math.round((b + 0.1) * 100) / 100); cnt.n = 0; }
      else if (a < 0.55) { st.breadth[ex] = Math.max(0, Math.round((b - 0.15) * 100) / 100); cnt.n = 0; }
    }

    // ---- summary for the UI (values in real units) ----
    function valueText(d, m) {
      if (d.kind === 'cont') return (m > 0 ? '+' : m < 0 ? '−' : '') + Math.abs(Math.round(m * 2) / 2) + ' ' + d.unit;
      var i = clamp(Math.round(m), d.min, d.max);
      return d.levels[i];
    }
    function summary(ex, opts) {
      opts = opts || {};
      sync();
      var ck = opts.ctxKey || ctxKey(ex, opts.headphones);
      var list = active(ex, withLive(ex, { ctxKey: ck, allFamilies: true })).map(function (d) {
        var p = post(ex, d, ck), reach = p.m > d.max ? (d.dir > 0 ? 'beyond' : 'floor') : p.m < d.min ? (d.dir > 0 ? 'floor' : 'beyond') : 'in';
        var lvl = d.kind === 'ord' ? clamp(Math.round(p.m), d.min, d.max) : null;
        return { id: d.id, label: d.label, unit: d.unit, kind: d.kind, family: d.family || null, m: p.m, s: p.s, n: p.n,
          level: lvl, value: d.kind === 'ord' ? d.values[lvl] : Math.round(p.m * 2) / 2, text: valueText(d, p.m), reach: reach,
          ability: d.dir * d.slope * p.m };
      });
      var rec = self.state.recent[ex] || [], acc = null;
      if (rec.length) { acc = 0; rec.forEach(function (v) { acc += v; }); acc /= rec.length; }
      return { ex: ex, ctxKey: ck, dials: list, breadth: self.state.breadth[ex] === undefined ? 0.2 : self.state.breadth[ex], acc: acc,
        target: M().target };
    }
    function save() {
      try { if (ES.core && ES.core.store && ES.core.store.set) return ES.core.store.set('learner', self.state); } catch (e) { /* guarded */ }
      return false;
    }

    self.sync = sync;
    self.create = create;
    self.load = load;
    self.toJSON = function () { return JSON.parse(JSON.stringify(self.state)); };
    self.save = save;
    self.reset = function () { self.state = fresh(); return self; };
    self.ctxKey = ctxKey;
    self.active = function (ex, opts) { return active(ex, withLive(ex, opts)); };
    self.zStar = zStar;
    self.post = post;
    self.standing = standing;
    self.startOf = startOf;
    self.est = est;
    self.compE = compE;
    self.compP = compP;
    self.solveP = solveP;
    self.solve = solve;
    self.snap = snapDial;
    self.offsetFor = offsetFor;
    self.gammaOf = gammaOf;
    self.slotFloor = slotFloor;
    self.typedFloor = typedFloor;
    self.typedGammaOf = typedGammaOf;
    self.featuresOf = featuresOf;
    self.featDb = featDb;
    self.predict = predict;
    self.update = update;
    self.summary = summary;
    self.familyOf = familyOf;
    // Voices met outside a scored trial (the Voices tutorial's meet steps) count as met, so 'who' trials can ask
    // about them. Takes one id or a list; returns the learner. The app's learner saves at once (a tutorial can be
    // the last thing in a visit); other instances leave saving to their owner.
    self.noteMet = function (v) {
      sync();
      var st = self.state, n = 0;
      st.cast = st.cast || {};
      (Array.isArray(v) ? v : [v]).forEach(function (id) { if (typeof id === 'string' && id) { st.cast[id] = (st.cast[id] || 0) + 1; n++; } });
      if (n && self._default) save();
      return self;
    };
    self.met = function () { sync(); return Object.keys(self.state.cast || {}); };
    self.ability = function (ex, id, ck) { var d = dialDef(ex, id), p = post(ex, d, ck || ex); return d.dir * d.slope * p.m; };
    return self;
  }

  // B9 per exercise for predictions (the controller's plans): Crowd's slots hold every other voice's word.
  var FLOOR = {
    crowd: function (dl) { var d = dialDef('crowd', 'talkers'), i = Math.round(+dl.talkers || 0), k = d && d.values ? d.values[Math.max(0, Math.min(d.values.length - 1, i))] : 1;
      return 1 / (1 + Math.min(3, k)); }
  };
  E.learnerFloor = FLOOR;
  E.activeDials = active;
  // the D9 live dials join ES.engine.dials now that active() leaves them out until their kind has entered
  if (typeof E.installLive === 'function') E.installLive();
  E.LEARNER_VERSION = VERSION;
  E.learner = create();
  E.learner._default = true;
  // Accept an instance or a stored record; a record means "the app's learner" (synced from the store).
  E.lrOf = function (x) {
    if (x && x.state && typeof x.update === 'function') return x;
    E.learner.sync();
    return E.learner;
  };
})(typeof window !== 'undefined' ? window : globalThis);
