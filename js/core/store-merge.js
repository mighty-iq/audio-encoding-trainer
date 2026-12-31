/* ES.core.storeSchema.mergeLearner / compactLog — store hooks for two records (RV M1, M10), used by the learner and
   log schemas in store-schema.js — the store's v2 (Earshot 1.1, CONTRACTS-v1.1 §0 and §3) and its v3 (Earshot 1.2,
   CONTRACTS-v1.2 §2.4: surprise and scene-change settings, pressure runs, Wild Night, three-year caps) and its v4
   (Earshot 1.3, CONTRACTS-v1.3 §4: the mix, real session minutes, heard items with their day). Pure.
   Store v2: learner, log and trials move to schema 2. The steps from v1 are the engine's (js/engine/migrate.js:
   ES.engine.migrate.learner(rec, log), .log(rec), .trials(rec)), looked up when a record is read, because the engine
   loads after the core; without the engine a record keeps its fields and only its version changes. A 1.0 or 1.0.1
   save loads without loss: every v1 field stays as it was, and nothing is written back until the app changes a
   record. The learner's new maps (days, stage, sched, lvl, live, mast, cseen, tvoice, bday, unlock, v1days; then bedx,
   fmt, rt, fa, ep, conf, the day string d0, trace, and items) merge per key: days and levels per day (both tabs' days kept), stage records by the newer move then more trials, schedules by
   the newer write, mastered levels by progress, live kinds as a union, counts by the larger value; bed hearings,
   answer formats, false alarms, error profiles and Seek Trace records by the newer write, response-time lists by the
   longer, confusions last-writer, d0 the earlier day, heard items (A3) by the larger count and later hearing. */
(function (ES) {
  'use strict';
  var U = ES.core.util, SC = ES.core.storeSchema, T = SC.T;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function num(x) { x = +x; return isFinite(x) ? x : 0; }

  // ---- v2 merge rules for the learner's 1.1 maps (two-way; the three-way merge calls them when both sides changed)
  function dayTime(d) { var t = Date.parse(d); return isFinite(t) ? t : 0; }
  /** Day rows [day, …numbers…, role?] of two sides: every day of either side, per day the larger count per column. */
  function dayRows(a, b, cap, keepB) {
    var out = [], at = {};
    [a, b].forEach(function (arr, side) {
      (Array.isArray(arr) ? arr : []).forEach(function (r) {
        if (!Array.isArray(r) || typeof r[0] !== 'string') return;
        var i = at[r[0]];
        if (i === undefined) { at[r[0]] = out.length; out.push(r.slice()); return; }
        var o = out[i];
        if (keepB) { if (side === 1) out[i] = r.slice(); return; }
        for (var j = 1; j < r.length; j++) {
          if (typeof r[j] === 'number') o[j] = Math.max(num(o[j]), r[j]);
          else if (r[j] === 'edge') o[j] = 'edge';
          else if (o[j] === undefined) o[j] = r[j];
        }
      });
    });
    out = out.map(function (r, i) { return [r, i]; }).sort(function (x, y) { return dayTime(x[0][0]) - dayTime(y[0][0]) || x[1] - y[1]; })
      .map(function (p) { return p[0]; });
    return cap && out.length > cap ? out.slice(out.length - cap) : out;
  }
  var mergeDays = function (a, b) { return dayRows(a, b, 40, false); };          // dose.js: [day, scored, heard, role]
  var mergeLvl = function (a, b) { return dayRows(a, b, 12, true); };            // stage.js: [day, level]
  function mergeStage(a, b) {                                                   // the newer move, then more trials
    if (!U.isObj(a)) return b; if (!U.isObj(b)) return a;
    var ta = num(a.at), tb = num(b.at);
    return ta !== tb ? (ta > tb ? a : b) : num(a.n) > num(b.n) ? a : b;
  }
  function mergeMast(a, b) {                                                    // a mastered level, then more days passed
    if (!U.isObj(a)) return b; if (!U.isObj(b)) return a;
    if (!!a.done !== !!b.done) return a.done ? a : b;
    var da = Array.isArray(a.days) ? a.days.length : 0, db = Array.isArray(b.days) ? b.days.length : 0;
    return (da - db || num(b.left) - num(a.left) || dayTime(b.done) - dayTime(a.done)) > 0 ? a : b;    // then fewer reviews left, then mastered earlier
  }
  /** Kinds that came in ({kind: day}: live voices, scene changes; none ever leaves) of two sides, each with its earlier day. */
  function kinds(a, b) {
    var o = U.isObj(a) ? U.copy(a) : {};
    if (U.isObj(b)) Object.keys(b).forEach(function (k) { if (!U.badKey(k) && (!has(o, k) || dayTime(b[k]) < dayTime(o[k]))) o[k] = b[k]; });
    return o;
  }

  /** d0 (a day string): the earlier of two days the player began, any non-empty one over none. */
  function earlierDay(a, b) {
    if (!a) return b; if (!b) return a;
    var ta = dayTime(a), tb = dayTime(b);
    return ta && (!tb || ta <= tb) ? a : b;
  }
  /** Per key of two maps of numbers the larger one; undefined when neither side has the map. */
  function larger(a, b) {
    if (!U.isObj(a) && !U.isObj(b)) return undefined;
    var o = {};
    [a, b].forEach(function (m) { if (U.isObj(m)) Object.keys(m).forEach(function (h) { if (!U.badKey(h)) o[h] = Math.max(num(o[h]), num(m[h])); }); });
    return o;
  }
  /** A3 item records ({n, k: {hash: n when last heard}, at} per exercise): the larger count, and each item's later hearing.
      Store v4 (1.3 P8), for Conversation and Strange voices: d {hash: day number of the last hearing}, c {hash: hearings that
      counted}; per item the later day and the larger count. */
  function mergeItems(a, b) {
    if (!U.isObj(a)) return b; if (!U.isObj(b)) return a;
    var ka = U.isObj(a.k) ? a.k : {}, kb = U.isObj(b.k) ? b.k : {}, k = {};
    Object.keys(ka).concat(Object.keys(kb)).forEach(function (h) { if (U.badKey(h)) return; k[h] = Math.max(num(ka[h]), num(kb[h])); });
    var o = { n: Math.max(num(a.n), num(b.n)), k: k, at: Math.max(num(a.at), num(b.at)) };
    ['d', 'c'].forEach(function (f) { var m = larger(a[f], b[f]); if (m) o[f] = m; });
    return o;
  }
  /** rt lists (≤ 200 response times per exercise, newest last): the longer one. */
  function longer(a, b) { return (Array.isArray(b) ? b.length : -1) >= (Array.isArray(a) ? a.length : -1) ? b : a; }

  // ---- store v2: versions, migrations (the engine's), field rules
  function engineMigrate() { var E = ES.engine; return E && E.migrate && typeof E.migrate.learner === 'function' ? E.migrate : null; }
  SC.SCHEMAS.learner.v = 2; SC.SCHEMAS.log.v = 2; SC.SCHEMAS.trials.v = 2;
  SC.MIGRATIONS.learner = { 1: function (rec, ctx) { var M = engineMigrate(); return M ? M.learner(rec, ctx && typeof ctx.log === 'function' ? ctx.log() : null) : rec; } };
  SC.MIGRATIONS.log = { 1: function (rec) { var M = engineMigrate(); return M ? M.log(rec) : rec; } };
  SC.MIGRATIONS.trials = { 1: function (rec) { var M = engineMigrate(); return M ? M.trials(rec) : rec; } };
  /* One storage budget for every record together (RV11-code M1): BUDGET_CHARS characters of JSON, under the 2.5 M a
     browser may allow per site. Shares (largest first; store v3, B-08, for three years of daily play): trial rows
     600 K, the log 680 K (1.3: a day holds more sets), the Lab's runs 300 K, the game record (its window of recent trials included) and the learner
     (their own caps keep each near 150–250 K), a test build's playtest lists (150 K: store-schema.js), pressure runs
     30 K, Wild Nights about 22 K, the session in progress and the small records. tests/unit/core.budget.test.mjs plays
     three simulated years of daily sessions against a 2.5 M-character quota. */
  var BUDGET_CHARS = 2200000;
  // v2 trial rows are wider (B6: condition, clips, maskers' words, the noise mix…). The ring keeps its 3,000 rows in
  // TRIALS_MAX_CHARS: the newest TRIALS_FULL_CHARS of them whole, older ones slimmed by the engine (its row format:
  // ES.engine.features.slim keeps levels, answers, conditions and timing, the columns calibration and the game read,
  // and leaves out the item-level strings), the oldest dropped past the cap. Without the engine rows stay whole.
  var TRIALS_MAX_CHARS = 600000, TRIALS_FULL_CHARS = 150000;
  function slimmer() { var F = ES.engine && ES.engine.features; return F && typeof F.slim === 'function' ? F.slim : null; }
  SC.SCHEMAS.trials.desc.fields.rows.finish = function (rows) {
    var total = 0, slim = slimmer(), out = rows;
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i], len = JSON.stringify(r).length + 1;
      if (slim && total + len > TRIALS_FULL_CHARS) {
        var r2 = slim(r);
        if (r2 !== r) { if (out === rows) out = rows.slice(); out[i] = r2; len = JSON.stringify(r2).length + 1; }
      }
      total += len;
      if (total > TRIALS_MAX_CHARS) return out.slice(i + 1);
    }
    return out;
  };
  /* The learner's growing maps, capped where they are stored (RV11-code M1): confusions (A2, answers.js) keep the
     CONF_KEEP words last written (the engine moves a word to the end when it notes a confusion with it); bed hearings
     (R7, items/beds.js) drop a recording whose newest week is more than two weeks before the newest of all, because
     its three-week counts are all zero by then. Heard items (A3) are capped by the engine (items/common.js FRESH.cap). */
  var CONF_KEEP = 400;
  function capConf(m) {
    var ks = Object.keys(m);
    if (ks.length <= CONF_KEEP) return m;
    var o = {};
    ks.slice(ks.length - CONF_KEEP).forEach(function (k) { o[k] = m[k]; });
    return o;
  }
  function freshBeds(m) {
    var ks = Object.keys(m), top = -Infinity;
    ks.forEach(function (k) { var w = U.isObj(m[k]) ? +m[k].w : NaN; if (isFinite(w) && w > top) top = w; });
    if (!isFinite(top)) return m;
    var o = null;
    ks.forEach(function (k) { var w = U.isObj(m[k]) ? +m[k].w : NaN; if (isFinite(w) && w < top - 2) { o = o || U.copy(m); delete o[k]; } });
    return o || m;
  }
  var LF = SC.SCHEMAS.learner.desc.fields;
  LF.days = T.map(T.any([], { merge: 'fn', fn: mergeDays }));
  LF.stage = T.map(T.obj({}, { merge: 'fn', fn: mergeStage }));
  LF.sched = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.lvl = T.map(T.any([], { merge: 'fn', fn: mergeLvl }));
  LF.live = T.map(T.map(T.str('')));                                            // context → kind → day entered (union)
  LF.mast = T.map(T.any(null, { merge: 'fn', fn: mergeMast }));
  LF.cseen = T.map(T.num(0, { min: 0, merge: 'max' }));
  LF.tvoice = T.map(T.any([]));
  LF.bday = T.map(T.str(''));
  LF.unlock = T.map(T.str(''));
  LF.v1days = T.map(T.num(0, { min: 0, merge: 'max' }));
  // engine 1.1 follow-ups and M4 (requests 2026-12-03 17:59 and 18:29 UTC): recorded-bed hearings per bed (R7), the day a
  // 1.1 player began (D1), answer formats, response times, "not there" false alarms, error profiles, confusions
  LF.bedx = T.map(T.obj({}, { merge: 'newest', by: 'at' }), { finish: freshBeds });
  LF.d0 = T.str('', { merge: 'fn', fn: earlierDay });
  LF.fmt = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.rt = T.map(T.any([], { merge: 'fn', fn: longer }));
  LF.fa = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.ep = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.conf = T.map(T.any([]), { finish: capConf });
  // D8 Seek Trace (requests 2026-12-03 18:53 UTC): the ratchet's record per game (trace.seek), the newer `at` wins
  LF.trace = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  // A3 (fix-2): heard items per exercise; counts and hearings by the larger value
  LF.items = T.map(T.any({}, { merge: 'fn', fn: mergeItems }));
  // store v3 (engine12, requests 2026-12-10 22:32 UTC): the events ladder per exercise (ev), scene changes and switches per
  // context (scn), surprise dose blocks (evb, one key 'b'); each by the newer `at` per key
  LF.ev = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.scn = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.evb = T.map(T.obj({}, { merge: 'newest', by: 'at' }));

  // The learner is saved from the engine's in-memory state, which may predate records another tab wrote; saving
  // merges per record instead of replacing the whole object (RV M1): newer `at` per dial and condition, more
  // trials per path and plateau entry, max for bests and voice counts, and the per-exercise lists (recent, edge,
  // breadth) from the side whose dials for that exercise are newer; the 1.1 maps by the rules above.
  /** 'crowd.tmr', 'crowd:base', 'crowd' and its headphone context 'crowd@hp' → 'crowd'. */
  function exOf(key) { return String(key).split(/[^A-Za-z]/)[0]; }
  function newestByEx(dials) {
    var o = {};
    Object.keys(dials || {}).forEach(function (k) { var e = exOf(k), at = +((dials[k] || {}).at) || 0; if (!(o[e] >= at)) o[e] = at; });
    return o;
  }
  /** The record to keep when `inc` is saved over `cur` (a tab's state; for an import the record with more answers over the
      other: store.js importAll). Where both are equally new, `inc` stays. Records that went separate ways follow
      store-import.js where the newer write need not be the better one. */
  function mergeLearner(cur, inc) {
    if (!U.isObj(cur) || !U.isObj(inc)) return inc;
    var out = twoTabs(cur, inc);
    return SC.apart && SC.SCHEMAS.learner.apart(cur, inc) ? SC.apart(cur, inc, out) : out;
  }
  function twoTabs(cur, inc) {
    var out = U.copy(inc);
    function per(field, pick) {
      var a = U.isObj(cur[field]) ? cur[field] : {}, b = U.isObj(inc[field]) ? inc[field] : {}, o = {};
      Object.keys(a).concat(Object.keys(b)).forEach(function (k) {
        if (U.badKey(k) || has(o, k)) return;
        o[k] = !has(b, k) ? a[k] : !has(a, k) ? b[k] : pick(a[k], b[k], k);
      });
      out[field] = o;
    }
    var byAt = function (a, b) { return num(a && a.at) > num(b && b.at) ? a : b; };
    var byN = function (a, b) { return num(a && a.n) > num(b && b.n) ? a : b; };
    var max = function (a, b) { return Math.max(num(a), num(b)); }, theirs = function (a, b) { return b; };
    // an answer format's `at` is its last step up or down: at the same step the side with more answers in it is further on
    var byFormat = function (a, b) { var d = num(a.at) - num(b.at); return d > 0 || (!d && num(a.n6) + num(a.nt) + num(a.k) > num(b.n6) + num(b.nt) + num(b.k)) ? a : b; };
    var laterDay = function (a, b) { return dayTime(a) > dayTime(b) ? a : b; };
    var ca = newestByEx(cur.dials), cb = newestByEx(inc.dials);
    var byEx = function (a, b, k) { return (ca[exOf(k)] || 0) > (cb[exOf(k)] || 0) ? a : b; };
    per('dials', byAt); per('cond', byAt); per('path', byN); per('plat', byN);
    per('best', max); per('cast', max);
    per('recent', byEx); per('edge', byEx); per('breadth', byEx);
    out.n = Math.max(num(cur.n), num(inc.n));
    if (!inc.seed && cur.seed) out.seed = cur.seed;
    var isIn = function (ck, kind) { return [cur, inc].some(function (r) { return U.isObj(r.live) && U.isObj(r.live[ck]) && has(r.live[ck], kind); }); };
    // 1.1 maps (only where either side has them, so a v1 record stays as it was)
    var V2 = { days: mergeDays, stage: mergeStage, sched: byAt, lvl: mergeLvl, mast: mergeMast, cseen: max, v1days: max, tvoice: byEx, bday: laterDay, unlock: function (a, b, k) { return isIn(k, b) ? a : b; },
      bedx: byAt, fmt: byFormat, fa: byAt, ep: byAt, rt: longer, conf: theirs, trace: byAt, items: mergeItems, ev: byAt, evb: byAt,
      live: kinds, scn: function (a, b) { var o = U.copy(byAt(a, b)); o.k = kinds(a.k, b.k); return o; } };
    Object.keys(V2).forEach(function (f) { if (U.isObj(cur[f]) || U.isObj(inc[f])) per(f, V2[f]); });
    // confusions in the saving side's order (its most recent last; CONF_KEEP keeps the end), the other side's own first
    if (U.isObj(cur.conf) || U.isObj(inc.conf)) {
      var ca0 = U.isObj(cur.conf) ? cur.conf : {}, cb0 = U.isObj(inc.conf) ? inc.conf : {}, co = {};
      Object.keys(ca0).forEach(function (k) { if (!U.badKey(k) && !has(cb0, k)) co[k] = ca0[k]; });
      Object.keys(cb0).forEach(function (k) { if (!U.badKey(k)) co[k] = cb0[k]; });
      out.conf = co;
    }
    if (num(cur.first) > 0 && !(num(inc.first) > 0 && inc.first <= cur.first)) out.first = cur.first;     // the earliest first day
    if (cur.d0 || inc.d0) out.d0 = earlierDay(cur.d0, inc.d0);                                            // D1: the day training began
    if (U.isObj(cur.assign) && cur.assign.schedule && (!U.isObj(inc.assign) || num(cur.assign.at) < num(inc.assign.at))) out.assign = U.copy(cur.assign);   // assigned once (B7)
    if (U.isObj(cur.taught) && !(U.isObj(inc.taught) && dayTime(inc.taught.d) >= dayTime(cur.taught.d))) out.taught = U.copy(cur.taught);
    if (U.isObj(cur.sit) && !(U.isObj(inc.sit) && num(inc.sit.at) >= num(cur.sit.at))) out.sit = U.copy(cur.sit);         // the sitting going on
    if (num(cur.imp) > num(inc.imp)) out.imp = cur.imp;
    // a kind that came in has used up its unlock; the union of both sides would bring the deleted key back, and the next
    // kind would then come in without having to wait for the exercise's level
    if (U.isObj(out.unlock)) Object.keys(out.unlock).forEach(function (k) { if (isIn(k, out.unlock[k])) delete out.unlock[k]; });
    return out;
  }

  /* The session log (RV M10; RV11-code M1): full entries for the newest KEEP_FULL sessions, and older sessions as a
     summary per set, except each exercise's newest KEEP_SETS sets, which stay whole wherever they are (the plateau check
     reads its window's averages, foci and warm-ups; a rarely played exercise's window reaches far back). The log is
     capped by size too (LOG_MAX_CHARS, the oldest summaries going first), so a year of daily sessions fits its share. */
  var KEEP_FULL = 60, KEEP_SETS = 16, LOG_MAX_CHARS = 680000;
  function compactSet(t) {
    var e = { ex: t.ex, n: t.n, correct: t.correct };
    if (t.focus) e.focus = t.focus;
    if (typeof t.idx === 'number') e.idx = t.idx;
    if (typeof t.fv === 'number') e.fv = t.fv;
    else if (t.focus && U.isObj(t.end) && typeof t.end[t.focus] === 'number') e.fv = t.end[t.focus];
    ['partial', 'kind', 'venue', 'week', 'pb'].forEach(function (k) { if (t[k] !== undefined && t[k] !== false) e[k] = t[k]; });
    if (t.learn === false) e.learn = false;                                     // fixed-item sets never taught the learner
    if (typeof t.answered === 'number') e.answered = t.answered;                // set-aside trials (L5: n counts the scored)
    if (num(t.heard) > 0) e.heard = t.heard;                                     // listen-only items (1.1, B1)
    if (U.isObj(t.trace) && num(t.trace.b) > 0) e.trace = { b: t.trace.b };     // Seek Trace boards: not Search trials (D8)
    V3_SET.concat(V4_SET).forEach(function (k) { if (t[k] !== undefined && t[k] !== null && t[k] !== false) e[k] = t[k]; });   // store v3 (1.2), v4 (1.3)
    return e;
  }
  /* 1.2 set fields kept in a compacted set (store v3): ev (event tallies of a surprise set: B10, C4), tags (words right
     and scored during / after / clear of events and changes), act (coping actions used, C1), notice (C2), tense (C3 taps),
     stopped (the stop control ended the set's surprises), storm (E2) and surprise (the set's surprise mode). */
  var V3_SET = ['ev', 'tags', 'act', 'notice', 'tense', 'stopped', 'storm', 'surprise'];
  var COMPACT = { ex: 1, n: 1, correct: 1, focus: 1, idx: 1, fv: 1, partial: 1, kind: 1, venue: 1, week: 1, pb: 1, learn: 1, answered: 1, heard: 1, trace: 1 };
  /* 1.3 (store v4): pushed (the dials the set pushed, with their trials), aim ({dial, at}), challenge ('hard'), eased (the
     guard played it Normal); of a session: lead (who opened the plan and why), mix (its key), minutes, plan (1: a planned one). */
  var V4_SET = ['pushed', 'aim', 'challenge', 'eased'], KEEP_SESSION = ['kind', 'demo', 'answered', 'lead', 'mix', 'minutes', 'plan'];
  V3_SET.concat(V4_SET).forEach(function (k) { COMPACT[k] = 1; });
  function isCompact(t) { for (var k in t) if (Object.prototype.hasOwnProperty.call(t, k) && !COMPACT[k]) return false; return true; }
  /** An older session as its summary; `keep(set)` names the sets that stay whole. Idempotent. */
  function compactSession(x, keep) {
    if (!U.isObj(x)) return x;
    var o = x;
    if (x.c !== 1) {
      o = { id: x.id, start: x.start, end: x.end, activeMs: x.activeMs, mode: x.mode, c: 1 };
      KEEP_SESSION.forEach(function (k) { if (x[k] !== undefined && x[k] !== false) o[k] = x[k]; });
    }
    var sets = (Array.isArray(x.sets) ? x.sets : []).filter(U.isObj), changed = x.c !== 1;
    var out = sets.map(function (t) { if ((keep && keep(t)) || isCompact(t)) return t; changed = true; return compactSet(t); });
    if (!changed) return x;
    if (o === x) o = Object.assign({}, x);
    o.sets = out;
    return o;
  }
  function compactLog(arr) {
    var cut = Math.max(0, arr.length - KEEP_FULL), i, per = {}, whole = new Set();
    // each exercise's newest KEEP_SETS sets, counted from the newest session back
    for (i = arr.length - 1; i >= 0; i--) {
      var ss = U.isObj(arr[i]) && Array.isArray(arr[i].sets) ? arr[i].sets : [];
      for (var j = ss.length - 1; j >= 0; j--) {
        var t = ss[j];
        if (!U.isObj(t) || typeof t.ex !== 'string') continue;
        per[t.ex] = (per[t.ex] || 0) + 1;
        if (per[t.ex] <= KEEP_SETS) whole.add(t);
      }
    }
    var keep = function (t) { return whole.has(t); };
    for (i = 0; i < cut; i++) arr[i] = compactSession(arr[i], keep);
    var size = JSON.stringify(arr).length;
    if (size > LOG_MAX_CHARS && arr.length > KEEP_FULL) {
      var drop = 0;
      while (size > LOG_MAX_CHARS && drop < arr.length - KEEP_FULL) { size -= JSON.stringify(arr[drop]).length + 1; drop++; }
      arr = arr.slice(drop);
    }
    return arr;
  }

  /* ---- store v3 (Earshot 1.2; CONTRACTS-v1.2 §2.4; plan B7, C1–C5, E1 and G B-08). Versions: profile 2, learner 3,
     log 3, trials 3; new records `pressure` (C5 pressure runs) and `wild` (E1 Wild Night results), 1 each; lab, game,
     diary, missions, session and playtest keep theirs. A 1.1 save loads without loss: every field stays as it was, the
     profile gains the surprise and scene-change settings at their defaults (surprises off for everyone, every kind on),
     the learner, log and trial rows take the engine's v2 → v3 steps when it has them (ES.engine.migrate.v3: learner,
     log, trials), else only their version changes (a row column a 1.1 row lacks reads as null). The bumps keep a 1.1 tab
     (an old cached page) from writing over 1.2 fields: it meets a newer schema and goes read-only. */
  var SURPRISE_KINDS = ['siren', 'horn', 'alarm', 'impact', 'cheer', 'shout', 'callout', 'jump'];
  var CHANGE_KINDS = ['swell', 'join', 'walk'];
  var MODES = ['off', 'soft', 'full'];
  // Two sides that both changed the mode or the call sign (two tabs, or a backup imported over this device's choice):
  // the side the player changed last (`at`, stamped on every settings change) wins; on a tie the milder mode, so a
  // conflict never turns surprises on or up by itself (CONTRACTS-v1.2 §0). A kind or scene change switched off on
  // either side of a merge without a common base stays off (opt-outs stick).
  function milder(a, b) { var ia = MODES.indexOf(a), ib = MODES.indexOf(b); return ia < 0 ? b : ib < 0 ? a : ia <= ib ? a : b; }
  function stamped(tie) {
    return function (a, b, ctx) {
      var u = ctx && ctx.up, ta = u && U.isObj(u.ours) ? num(u.ours.at) : 0, tb = u && U.isObj(u.theirs) ? num(u.theirs.at) : 0;
      return ta !== tb ? (ta > tb ? a : b) : tie(a, b);
    };
  }
  function bothOn(a, b) { return a !== false && b !== false; }
  function switches(keys) { var f = {}; keys.forEach(function (k) { f[k] = T.bool(true, { merge: 'fn', fn: bothOn }); }); return T.obj(f); }
  /** Times (ms) from two tabs: the union, oldest first, the last `cap`. */
  function unionTimes(cap) {
    return function (a, b) {
      var s = {};
      [a, b].forEach(function (x) { (Array.isArray(x) ? x : []).forEach(function (t) { if (typeof t === 'number' && isFinite(t)) s[t] = 1; }); });
      var out = Object.keys(s).map(Number).sort(function (x, y) { return x - y; });
      return out.length > cap ? out.slice(out.length - cap) : out;
    };
  }
  /** A map finish that keeps the `cap` entries with the newest `at` (ties: the larger key). */
  function newestEntries(cap) {
    return function (m) {
      var ks = Object.keys(m);
      if (ks.length <= cap) return m;
      var keep = ks.map(function (k) { return [k, U.isObj(m[k]) ? num(m[k].at) : 0]; })
        .sort(function (x, y) { return y[1] - x[1] || (x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : 0); }).slice(0, cap);
      var o = {};
      keep.forEach(function (p) { o[p[0]] = m[p[0]]; });
      return o;
    };
  }
  /** Wild Night results of one week from two tabs: the fuller run (more trials answered), then the newer. */
  function fuller(a, b) {
    if (!U.isObj(a)) return b; if (!U.isObj(b)) return a;
    if (num(a.n) !== num(b.n)) return num(a.n) > num(b.n) ? a : b;
    return num(b.at) >= num(a.at) ? b : a;
  }

  var PS = SC.SCHEMAS.profile.desc.fields.settings.fields;
  // B7: the surprise layer, off until the player opts in. kinds: a switch per event kind; myCall: "your call sign" for
  // notice-then-return (C2); sampleAt / briefedAt: when the sample event was heard and the briefing read; unlocked: the
  // day each venue family opened for surprises (the engine says which are open; the shell records the first day and
  // shows its Home card once); stops: the last times the stop control was used (a safety signal, R19 §5.4 and §8.2).
  PS.surprise = T.obj({
    mode: T.en(MODES, 'off', { merge: 'fn', fn: stamped(milder) }),
    at: T.num(0, { min: 0, merge: 'max' }),
    kinds: switches(SURPRISE_KINDS),
    myCall: T.str('', { max: 40, merge: 'fn', fn: stamped(function (a, b) { return a || b; }) }),
    sampleAt: T.num(0, { min: 0, merge: 'max' }),
    briefedAt: T.num(0, { min: 0, merge: 'max' }),
    unlocked: T.map(T.str('', { max: 40, merge: 'fn', fn: earlierDay })),
    stops: T.nums({ min: 0, cap: 20, merge: 'fn', fn: unionTimes(20) })
  });
  PS.changes = switches(CHANGE_KINDS);                     // A2: per-kind opt-outs for the scene changes (on by default)
  SC.SCHEMAS.profile.v = 2;
  SC.SCHEMAS.learner.v = 3; SC.SCHEMAS.log.v = 3; SC.SCHEMAS.trials.v = 3;
  function engineV3(key) { var M = ES.engine && ES.engine.migrate && ES.engine.migrate.v3; return M && typeof M[key] === 'function' ? M[key] : null; }
  ['learner', 'log', 'trials'].forEach(function (key) {
    SC.MIGRATIONS[key][2] = function (rec) { var fn = engineV3(key); return fn ? fn(rec) : rec; };
  });
  // C5: pressure runs (one counted attempt a day at a target the player picked; a miss loses nothing). goal: the
  // target picked ({ex, target, at}); runs: {id, at, day, ex, …} as the game writes them, joined by id between tabs.
  var PRESSURE_CAP = 200, PRESSURE_CHARS = 30000, WILD_WEEKS = 160;
  SC.SCHEMAS.pressure = { v: 1, desc: T.obj({
    goal: T.any(null, { merge: 'newest', by: 'at' }),
    runs: T.list(T.obj({ id: T.str(''), at: T.num(0, { min: 0 }), day: T.str(''), ex: T.str('') }, { merge: 'newest', by: 'at' }),
      { id: 'id', sort: 'at', cap: PRESSURE_CAP, finish: SC.capChars(PRESSURE_CHARS) })
  }) };
  // E1: Wild Night, one entry per week key ({at, n, …} as the game writes it), the newest WILD_WEEKS weeks.
  SC.SCHEMAS.wild = { v: 1, desc: T.obj({
    weeks: T.map(T.obj({ at: T.num(0, { min: 0 }) }, { merge: 'fn', fn: fuller }), { finish: newestEntries(WILD_WEEKS) })
  }) };

  /* ---- store v4 (Earshot 1.3; CONTRACTS-v1.3 §4). Versions: profile 3, learner 4, log 4, trials 4, game 7 (set by
     js/game/migrate.js). Nothing is dropped: the learner, the log and the trial rows only change version, the profile's
     session length becomes real minutes (a "15-minute" session of 1.2 took about 19: R22), so a stored length gets the
     label of what it always was (30 becomes 25: three exercises of 40 answers, the most a session holds, take about 24). The step runs when a record or a backup of an older version is read, so an import of an
     older backup is converted too, and only once. A 1.2 tab that meets these records goes read-only. */
  var MINUTES = { 10: 15, 15: 20, 20: 25, 30: 25 }, LENGTHS = [10, 15, 20, 25];
  function realMinutes(m) {
    m = num(m);
    if (!(m > 0)) return 20;
    if (MINUTES[m]) return MINUTES[m];
    return LENGTHS.reduce(function (best, c) { return Math.abs(c - m * 1.25) < Math.abs(best - m * 1.25) ? c : best; }, LENGTHS[0]);
  }
  SC.realMinutes = realMinutes;
  PS.sessionMin = T.int(20, { min: 5, max: 60 });
  PS.mix = T.any(null, { merge: 'newest', by: 'at' });       // X1: {v, ex: {id: 'more' | 'off'}, goal, at} (js/engine/mix.js cleans it)
  SC.MIGRATIONS.profile = SC.MIGRATIONS.profile || {};
  SC.MIGRATIONS.profile[2] = function (rec) {
    if (U.isObj(rec.settings) && rec.settings.sessionMin !== undefined) rec.settings.sessionMin = realMinutes(rec.settings.sessionMin);
    return rec;
  };
  SC.SCHEMAS.profile.v = 3;
  SC.SCHEMAS.learner.v = 4; SC.SCHEMAS.log.v = 4; SC.SCHEMAS.trials.v = 4;
  ['learner', 'log', 'trials'].forEach(function (key) { SC.MIGRATIONS[key][3] = function (rec) { rec.v = 4; return rec; }; });

  /* B-08 (one budget over three years): the Lab keeps its newest runs whole (LAB_FULL_CHARS); older runs are kept
     slimmed: every field but the per-trial rows, which shrink to the item codes the Lab must not repeat (`codes`, from
     the ledger's CODE column). ES.lab.records.slim(run), when the Lab has it, does the slimming instead. Baselines stay
     whole. Past LAB_MAX_CHARS the oldest slimmed runs that are not baselines go. The game's weekly entries keep the
     newest WEEKLY_KEEP weeks. */
  var LAB_FULL_CHARS = 100000, LAB_MAX_CHARS = 300000, WEEKLY_KEEP = 104;
  function codeCol() { var G = ES.lab && ES.lab.ledger; return G && G.COL && typeof G.COL.CODE === 'number' ? G.COL.CODE : 7; }
  function slimRun(r) {
    var R = ES.lab && ES.lab.records;
    if (R && typeof R.slim === 'function') { try { return R.slim(r) || r; } catch (e) { return r; } }
    if (!U.isObj(r) || !Array.isArray(r.trials) || !r.trials.length) return r;
    var c = codeCol(), codes = [];
    r.trials.forEach(function (t) { var x = Array.isArray(t) ? t[c] : null; if (typeof x === 'number' && isFinite(x) && codes.indexOf(x) < 0) codes.push(x); });
    var o = {};
    Object.keys(r).forEach(function (k) { if (k !== 'trials') o[k] = r[k]; });
    o.trials = [];
    if (codes.length) o.codes = codes;
    o.slim = 1;
    return o;
  }
  function isBaseline(r) { return U.isObj(r) && r.kind === 'baseline'; }
  function compactLab(arr) {
    var total = 0, out = arr, size = function (x) { return JSON.stringify(x).length + 1; };
    for (var i = arr.length - 1; i >= 0; i--) {
      var r = arr[i], len = size(r);
      if (total + len > LAB_FULL_CHARS && !isBaseline(r)) {
        var r2 = slimRun(r);
        if (r2 !== r) { if (out === arr) out = arr.slice(); out[i] = r2; len = size(r2); }
      }
      total += len;
    }
    if (total <= LAB_MAX_CHARS) return out;
    var drop = {};
    for (var j = 0; j < out.length && total > LAB_MAX_CHARS; j++) {
      if (isBaseline(out[j]) || !(out[j] && out[j].slim)) continue;
      drop[j] = 1; total -= size(out[j]);
    }
    return out.filter(function (x, k) { return !drop[k]; });
  }
  SC.SCHEMAS.lab.desc.fields.runs.finish = compactLab;
  SC.SCHEMAS.game.desc.fields.weekly.finish = function (m) {
    var ks = Object.keys(m).sort();
    if (ks.length <= WEEKLY_KEEP) return m;
    var o = {};
    ks.slice(ks.length - WEEKLY_KEEP).forEach(function (k) { o[k] = m[k]; });
    return o;
  };

  SC.mergeLearner = mergeLearner;
  SC.compactLog = compactLog;
  SC.V3 = { SURPRISE_KINDS: SURPRISE_KINDS, CHANGE_KINDS: CHANGE_KINDS, MODES: MODES, LAB_FULL_CHARS: LAB_FULL_CHARS, LAB_MAX_CHARS: LAB_MAX_CHARS,
    WEEKLY_KEEP: WEEKLY_KEEP, PRESSURE_CAP: PRESSURE_CAP, WILD_WEEKS: WILD_WEEKS, slimRun: slimRun, compactLab: compactLab, milder: milder };
  SC.mergeDays = mergeDays;
  SC.KEEP_FULL = KEEP_FULL;
  SC.KEEP_SETS = KEEP_SETS;
  SC.TRIALS_MAX_CHARS = TRIALS_MAX_CHARS;
  SC.TRIALS_FULL_CHARS = TRIALS_FULL_CHARS;
  SC.LOG_MAX_CHARS = LOG_MAX_CHARS;
  SC.CONF_KEEP = CONF_KEEP;
  SC.BUDGET_CHARS = BUDGET_CHARS;
})(window.ES);
