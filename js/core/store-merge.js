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
  /* One storage budget for every record together (RV11-code M1): BUDGET_CHARS characters of JSON, under the 2.5 M a
     browser may allow per site. Shares (largest first): the log 700 K, trial rows 600 K, the Lab's runs, the game record
     and the learner (their own caps keep each near 150–250 K after a year of daily play), the session in progress, a
     test build's playtest lists (150 K: store-schema.js) and the small records. tests/unit/core.budget.test.mjs plays a
     simulated year of daily 1.1 sessions against a 2.5 M-character quota. */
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
    if (!inc.taught && cur.taught) out.taught = U.copy(cur.taught);
    return out;
  }

  /* The session log (RV M10; RV11-code M1): full entries for the newest KEEP_FULL sessions, and older sessions as a
     summary per set, except each exercise's newest KEEP_SETS sets, which stay whole wherever they are (the plateau check
     reads its window's averages, foci and warm-ups; a rarely played exercise's window reaches far back). The log is
     capped by size too (LOG_MAX_CHARS, the oldest summaries going first), so a year of daily sessions fits its share. */
  var KEEP_FULL = 100, KEEP_SETS = 16, LOG_MAX_CHARS = 700000;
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
    return e;
  }
  var COMPACT = { ex: 1, n: 1, correct: 1, focus: 1, idx: 1, fv: 1, partial: 1, kind: 1, venue: 1, week: 1, pb: 1, learn: 1, answered: 1, heard: 1, trace: 1 };
  function isCompact(t) { for (var k in t) if (Object.prototype.hasOwnProperty.call(t, k) && !COMPACT[k]) return false; return true; }
  /** An older session as its summary; `keep(set)` names the sets that stay whole. Idempotent. */
  function compactSession(x, keep) {
    if (!U.isObj(x)) return x;
    var o = x;
    if (x.c !== 1) {
      o = { id: x.id, start: x.start, end: x.end, activeMs: x.activeMs, mode: x.mode, c: 1 };
      ['kind', 'demo', 'answered'].forEach(function (k) { if (x[k] !== undefined && x[k] !== false) o[k] = x[k]; });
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

  SC.mergeLearner = mergeLearner;
  SC.compactLog = compactLog;
  SC.mergeDays = mergeDays;
  SC.KEEP_FULL = KEEP_FULL;
  SC.KEEP_SETS = KEEP_SETS;
  SC.TRIALS_MAX_CHARS = TRIALS_MAX_CHARS;
  SC.TRIALS_FULL_CHARS = TRIALS_FULL_CHARS;
  SC.LOG_MAX_CHARS = LOG_MAX_CHARS;
  SC.CONF_KEEP = CONF_KEEP;
  SC.BUDGET_CHARS = BUDGET_CHARS;
})(window.ES);
