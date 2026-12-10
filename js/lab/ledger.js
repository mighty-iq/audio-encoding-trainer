/* ES.lab.ledger — what a player has already heard in the Lab (plan E5) and how fast they answered (plan E3). Pure
   helpers over run records (Node tests pass the runs); the store-backed calls read ES.lab.records.
   - E5 items: sentence probes never give a player a sentence twice (a repeated sentence list gained 2.7 dB from item
     learning, unique lists 0.3 dB; Yund & Woods 2010, docs/research/v1.1/R11 §7). Each run keeps the ids of its
     target sentences in run.items; seen() is their union. Generated probes (Matrix, Rooms, New voice, Space; Digits)
     keep a code of each sentence or triplet in their trial rows (column CODE), and avoid() is the set of codes a
     new run must not repeat.
   - E3 response time: each trial row keeps the time from the moment the answer keys open to the first tap or key
     (RT1) and to the answer (RT_DONE), in ms. rtPoints() gives, per run on one device, the median RT1 of fully
     correct trials adjusted to one reference difficulty (≈ 150 ms per 3 dB of SNR for sentences in steady noise:
     Visentin et al., R4 §4c; we use 50 ms per dB for every dB probe, an assumption), so the trend reads "the same
     difficulty, answered faster". Browser timing differs across devices by tens of ms (R4 §6d), so only runs made on
     the device of the latest run count. device() is a short code of coarse device facts (system, browser family,
     screen size, touch), never the raw user agent. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var G = L.ledger = {};
  // Trial-row columns shared by the listening probes (1.0 rows have the first five).
  G.COL = { I: 0, LEVEL: 1, K: 2, N: 3, X: 4, RT1: 5, RT_DONE: 6, CODE: 7, RANK: 8 };
  G.RT_MIN = 150; G.RT_MAX = 30000;   // ms: faster cannot follow the sound; slower is a pause, not effort
  G.MS_PER_DB = 50;                    // ms of RT per dB of SNR (R4 §4c: ≈ 150 ms per 3 dB step)
  var FAMILY = { matrix: 'matrix', rooms: 'matrix', newvoice: 'matrix', space: 'matrix', through: 'matrix', newplace: 'matrix', digits: 'digits' };

  function ok(r) { return r && !r.aborted && r.probe; }
  /** Ids of every sentence a player heard as a target in any run (E5). */
  G.seen = function (runs) {
    var s = {};
    (runs || []).forEach(function (r) { if (ok(r) && Array.isArray(r.items)) r.items.forEach(function (id) { if (typeof id === 'string') s[id] = (s[id] || 0) + 1; }); });
    return s;
  };
  /** When each seen sentence was last heard (ms), for the rare case that a pool runs dry. */
  G.lastHeard = function (runs) {
    var s = {};
    (runs || []).forEach(function (r) { if (ok(r) && Array.isArray(r.items)) r.items.forEach(function (id) { if (!(s[id] >= r.at)) s[id] = r.at; }); });
    return s;
  };
  /** Codes of generated items (matrix sentences, digit triplets) heard in runs of the same family as `probe`. 1.2
      (store v3, B-08): an older run slimmed by the store keeps its codes in run.codes instead of its trial rows. */
  G.avoid = function (runs, probe) {
    var fam = FAMILY[probe], s = {};
    if (!fam) return s;
    (runs || []).forEach(function (r) {
      if (!ok(r) || FAMILY[r.probe] !== fam) return;
      var rows = Array.isArray(r.trials) ? r.trials : [];
      rows.forEach(function (t) { var c = Array.isArray(t) ? t[G.COL.CODE] : null; if (typeof c === 'number' && isFinite(c)) s[c] = 1; });
      if (!rows.length && Array.isArray(r.codes)) r.codes.forEach(function (c) { if (typeof c === 'number' && isFinite(c)) s[c] = 1; });
    });
    return s;
  };
  G.family = function (probe) { return FAMILY[probe] || null; };

  // ---- E3: device code and response times
  function hash(str) { return ES.core && ES.core.hash ? ES.core.hash(str) : (function () { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; })(); }
  /** Coarse device facts → a short code: same device and browser family → same code across browser updates. */
  G.deviceFacts = function (nav, scr) {
    var n = nav || root.navigator || {}, s = scr || root.screen || {}, ua = String(n.userAgent || '');
    var os = /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && (n.maxTouchPoints || 0) > 1) ? 'ios'
      : /windows/i.test(ua) ? 'windows' : /mac os x|macintosh/i.test(ua) ? 'mac' : /cros/i.test(ua) ? 'chromeos' : /linux/i.test(ua) ? 'linux' : 'other';
    var br = /edg\//i.test(ua) ? 'edge' : /firefox|fxios/i.test(ua) ? 'firefox' : /samsungbrowser/i.test(ua) ? 'samsung' : /chrome|crios|chromium/i.test(ua) ? 'chrome' : /safari/i.test(ua) ? 'safari' : 'other';
    var w = +s.width || 0, h = +s.height || 0;
    return [os, br, Math.min(w, h) + 'x' + Math.max(w, h), (n.maxTouchPoints || 0) > 0 ? 'touch' : 'mouse'].join('|');
  };
  G.device = function (nav, scr) { var x = hash('dev:' + G.deviceFacts(nav, scr)).toString(16); return 'd' + ('0000000' + x).slice(-8); };

  function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  G.median = median;
  /** The RT summary of one run: median RT1 of fully correct trials (raw and adjusted to `ref`), its standard error
      (from the median absolute deviation), and n. null when fewer than 3 such trials. */
  G.rtOf = function (run, def, ref) {
    var rows = (run && run.trials) || [], C = G.COL, per = def && def.rtPerUnit, raw = [], adj = [];
    if (!per && per !== 0) return null;
    // 1.2: a slimmed run (records.slim) keeps [level, RT1] of its fully right answers in run.rtk
    if (!rows.length && run && Array.isArray(run.rtk)) rows = run.rtk.map(function (p) { var t = []; t[C.LEVEL] = p[0]; t[C.RT1] = p[1]; t[C.K] = 1; t[C.N] = 1; return t; });
    rows.forEach(function (t) {
      if (!Array.isArray(t)) return;
      var rt = t[C.RT1], k = t[C.K], n = t[C.N], x = t[C.LEVEL];
      if (typeof rt !== 'number' || rt < G.RT_MIN || rt > G.RT_MAX || !(n > 0) || k !== n) return;
      raw.push(rt);
      adj.push(rt + (per && typeof x === 'number' && typeof ref === 'number' ? per * (x - ref) : 0));
    });
    if (adj.length < 3) return null;
    var m = median(adj), mad = median(adj.map(function (v) { return Math.abs(v - m); })) * 1.4826;
    var se = Math.max(40, 1.2533 * Math.max(mad, 60) / Math.sqrt(adj.length));
    return { med: Math.round(median(raw)), adj: Math.round(m), se: Math.round(se), n: adj.length };
  };
  /** Trend points for E3: runs of the probe on the device of the latest run (with dev codes), oldest first. */
  G.rtPoints = function (list, def) {
    var withDev = (list || []).filter(function (r) { return r && r.dev; });
    if (!withDev.length || !def || def.rtPerUnit == null) return { dev: null, points: [], ref: null, other: 0 };
    var dev = withDev[withDev.length - 1].dev, mine = withDev.filter(function (r) { return r.dev === dev; });
    var meas = (list || []).filter(function (r) { return !r.practice && r.est && typeof r.est.m === 'number'; });
    var ref = def.rtPerUnit ? (meas.length ? meas[0].est.m : (mine[0] && mine[0].est ? mine[0].est.m : null)) : 0;
    var pts = [], t0 = mine.length ? mine[0].at : 0;
    mine.forEach(function (r, i) {
      var s = G.rtOf(r, def, ref);
      if (s) pts.push({ t: (r.at - t0) / 864e5, y: s.adj, s: s.se, med: s.med, n: s.n, practice: !!r.practice, r: r.ordinal || (i + 1), at: r.at });
    });
    return { dev: dev, points: pts, ref: ref, other: withDev.length - mine.length };
  };
})(typeof window !== 'undefined' ? window : globalThis);
