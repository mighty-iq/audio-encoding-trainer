/* ES.core.storeSchema.mergeLearner / compactLog — store hooks for two records (RV M1, M10), used by the learner and
   log schemas in store-schema.js — and the store's v2 (Earshot 1.1, CONTRACTS-v1.1 §0 and §3). Pure.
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
    return da > db ? a : b;
  }

  /** d0 (a day string): the earlier of two days the player began, any non-empty one over none. */
  function earlierDay(a, b) {
    if (!a) return b; if (!b) return a;
    var ta = dayTime(a), tb = dayTime(b);
    return ta && (!tb || ta <= tb) ? a : b;
  }
  /** A3 item records ({n, k: {hash: n when last heard}, at} per exercise): the larger count, and each item's later hearing. */
  function mergeItems(a, b) {
    if (!U.isObj(a)) return b; if (!U.isObj(b)) return a;
    var ka = U.isObj(a.k) ? a.k : {}, kb = U.isObj(b.k) ? b.k : {}, k = {};
    Object.keys(ka).concat(Object.keys(kb)).forEach(function (h) { if (U.badKey(h)) return; k[h] = Math.max(num(ka[h]), num(kb[h])); });
    return { n: Math.max(num(a.n), num(b.n)), k: k, at: Math.max(num(a.at), num(b.at)) };
  }
  /** rt lists (≤ 200 response times per exercise, newest last): the longer one. */
  function longer(a, b) { return (Array.isArray(b) ? b.length : -1) >= (Array.isArray(a) ? a.length : -1) ? b : a; }

  // ---- store v2: versions, migrations (the engine's), field rules
  function engineMigrate() { var E = ES.engine; return E && E.migrate && typeof E.migrate.learner === 'function' ? E.migrate : null; }
  SC.SCHEMAS.learner.v = 2; SC.SCHEMAS.log.v = 2; SC.SCHEMAS.trials.v = 2;
  SC.MIGRATIONS.learner = { 1: function (rec, ctx) { var M = engineMigrate(); return M ? M.learner(rec, ctx && typeof ctx.log === 'function' ? ctx.log() : null) : rec; } };
  SC.MIGRATIONS.log = { 1: function (rec) { var M = engineMigrate(); return M ? M.log(rec) : rec; } };
  SC.MIGRATIONS.trials = { 1: function (rec) { var M = engineMigrate(); return M ? M.trials(rec) : rec; } };
  // v2 trial rows are wider (B6: condition, clips, maskers' words, the noise mix…), so the ring buffer of 3,000 rows is
  // also capped at TRIALS_MAX_CHARS of JSON, the oldest rows going first, which keeps it beside the log's cap.
  var TRIALS_MAX_CHARS = 1000000;
  SC.SCHEMAS.trials.desc.fields.rows.finish = function (rows) {
    var total = 0;
    for (var i = rows.length - 1; i >= 0; i--) { total += JSON.stringify(rows[i]).length + 1; if (total > TRIALS_MAX_CHARS) return rows.slice(i + 1); }
    return rows;
  };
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
  LF.bedx = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.d0 = T.str('', { merge: 'fn', fn: earlierDay });
  LF.fmt = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.rt = T.map(T.any([], { merge: 'fn', fn: longer }));
  LF.fa = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.ep = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  LF.conf = T.map(T.any([]));
  // D8 Seek Trace (requests 2026-12-03 18:53 UTC): the ratchet's record per game (trace.seek), the newer `at` wins
  LF.trace = T.map(T.obj({}, { merge: 'newest', by: 'at' }));
  // A3 (fix-2): heard items per exercise; counts and hearings by the larger value
  LF.items = T.map(T.any({}, { merge: 'fn', fn: mergeItems }));

  // The learner is saved from the engine's in-memory state, which may predate records another tab wrote; saving
  // merges per record instead of replacing the whole object (RV M1): newer `at` per dial and condition, more
  // trials per path and plateau entry, max for bests and voice counts, and the per-exercise lists (recent, edge,
  // breadth) from the side whose dials for that exercise are newer; the 1.1 maps by the rules above.
  function exOf(key) { return String(key).split(/[.:]/)[0]; }
  function newestByEx(dials) {
    var o = {};
    Object.keys(dials || {}).forEach(function (k) { var e = exOf(k), at = +((dials[k] || {}).at) || 0; if (!(o[e] >= at)) o[e] = at; });
    return o;
  }
  function mergeLearner(cur, inc) {
    if (!U.isObj(cur) || !U.isObj(inc)) return inc;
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
    var ca = newestByEx(cur.dials), cb = newestByEx(inc.dials);
    var byEx = function (a, b, ex) { return (ca[ex] || 0) > (cb[ex] || 0) ? a : b; };
    per('dials', byAt); per('cond', byAt); per('path', byN); per('plat', byN);
    per('best', max); per('cast', max);
    per('recent', byEx); per('edge', byEx); per('breadth', byEx);
    out.n = Math.max(num(cur.n), num(inc.n));
    if (!inc.seed && cur.seed) out.seed = cur.seed;
    // 1.1 maps (only where either side has them, so a v1 record stays as it was)
    var V2 = { days: mergeDays, stage: mergeStage, sched: byAt, lvl: mergeLvl, mast: mergeMast, cseen: max, v1days: max, tvoice: theirs, bday: theirs, unlock: theirs,
      bedx: byAt, fmt: byAt, fa: byAt, ep: byAt, rt: longer, conf: theirs, trace: byAt, items: mergeItems,
      live: function (a, b) { var o = U.isObj(a) ? U.copy(a) : {}; if (U.isObj(b)) Object.keys(b).forEach(function (k) { if (!U.badKey(k) && !has(o, k)) o[k] = b[k]; }); return o; } };
    Object.keys(V2).forEach(function (f) { if (U.isObj(cur[f]) || U.isObj(inc[f])) per(f, V2[f]); });
    if (num(cur.first) > 0 && !(num(inc.first) > 0 && inc.first <= cur.first)) out.first = cur.first;     // the earliest first day
    if (cur.d0 || inc.d0) out.d0 = earlierDay(cur.d0, inc.d0);                                            // D1: the day training began
    if (U.isObj(cur.assign) && cur.assign.schedule && (!U.isObj(inc.assign) || num(cur.assign.at) < num(inc.assign.at))) out.assign = U.copy(cur.assign);   // assigned once (B7)
    if (!inc.taught && cur.taught) out.taught = U.copy(cur.taught);
    return out;
  }

  // The session log keeps full entries for the newest sessions and a summary per set for older ones, and is
  // capped by size, so 3,000 sessions stay well under storage limits (RV M10).
  var KEEP_FULL = 200, LOG_MAX_CHARS = 2200000;
  function compactSession(x) {
    if (!U.isObj(x) || x.c === 1) return x;
    var o = { id: x.id, start: x.start, end: x.end, activeMs: x.activeMs, mode: x.mode, c: 1 };
    ['kind', 'demo', 'answered'].forEach(function (k) { if (x[k] !== undefined && x[k] !== false) o[k] = x[k]; });
    o.sets = (Array.isArray(x.sets) ? x.sets : []).filter(U.isObj).map(function (t) {
      var e = { ex: t.ex, n: t.n, correct: t.correct };
      if (t.focus) e.focus = t.focus;
      if (typeof t.idx === 'number') e.idx = t.idx;
      if (t.focus && U.isObj(t.end) && typeof t.end[t.focus] === 'number') e.fv = t.end[t.focus];
      ['partial', 'kind', 'venue', 'week', 'pb'].forEach(function (k) { if (t[k] !== undefined && t[k] !== false) e[k] = t[k]; });
      if (t.learn === false) e.learn = false;                                     // fixed-item sets never taught the learner
      if (num(t.heard) > 0) e.heard = t.heard;                                     // listen-only items (1.1, B1)
      if (U.isObj(t.trace) && num(t.trace.b) > 0) e.trace = { b: t.trace.b };     // Seek Trace boards: not Search trials (D8)
      return e;
    });
    return o;
  }
  function compactLog(arr) {
    var cut = Math.max(0, arr.length - KEEP_FULL), i;
    for (i = 0; i < cut; i++) arr[i] = compactSession(arr[i]);
    var size = JSON.stringify(arr).length;
    if (size > LOG_MAX_CHARS && arr.length > KEEP_FULL) {
      var drop = Math.ceil((size - LOG_MAX_CHARS) / (size / arr.length)) + 1;
      arr = arr.slice(Math.min(drop, arr.length - KEEP_FULL));
    }
    return arr;
  }

  SC.mergeLearner = mergeLearner;
  SC.compactLog = compactLog;
  SC.mergeDays = mergeDays;
  SC.KEEP_FULL = KEEP_FULL;
  SC.TRIALS_MAX_CHARS = TRIALS_MAX_CHARS;
  SC.LOG_MAX_CHARS = LOG_MAX_CHARS;
})(window.ES);
