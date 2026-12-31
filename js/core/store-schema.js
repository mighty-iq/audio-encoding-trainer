/* ES.core.storeSchema — record schemas (CONTRACTS §7), the schema guard and the per-field three-way merge.
   Pure: no storage, no DOM; loads in Node. Rules:
   - sanitize() repairs wrong types to defaults, clamps ranges, drops broken entries, never throws, and
     passes unknown fields through untouched (other owners may add fields before this file knows them).
   - merge3(base, ours, theirs): a side that did not change a field yields to the side that did; when both
     changed it, the field's rule decides: lww (newer write), max, min, or, newest (whole entry by a
     time field), and lists/maps/rows merge by id or key so nothing either tab added is lost. */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  var MAX_STR = 4000, MAX_DEPTH = 24, MAX_KEYS = 20000, MAX_ANY = 200000;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function mk(t, def, o) { var x = { t: t, def: def }; if (o) for (var k in o) if (has(o, k)) x[k] = o[k]; return x; }
  var T = {
    num: function (def, o) { return mk('num', def, o); },
    int: function (def, o) { var x = mk('num', def, o); x.int = true; return x; },
    str: function (def, o) { return mk('str', def, o); },
    bool: function (def, o) { return mk('bool', def, o); },
    en: function (vals, def, o) { var x = mk('enum', def, o); x.vals = vals; return x; },
    any: function (def, o) { return mk('any', def, o); },
    obj: function (fields, o) { var x = mk('obj', undefined, o); x.fields = fields; return x; },
    map: function (of, o) { var x = mk('map', undefined, o); x.of = of; return x; },
    list: function (of, o) { var x = mk('list', undefined, o); x.of = of; x.id = x.id || 'id'; return x; },
    rows: function (o) { return mk('rows', undefined, o); },
    /** An array of finite numbers, clamped to [min, max], newest last, capped. */
    nums: function (o) { return mk('nums', undefined, o); }
  };
  var ANY = T.any(undefined);

  function defaults(desc) {
    switch (desc.t) {
      case 'obj':
        var o = {};
        Object.keys(desc.fields).forEach(function (k) { var v = defaults(desc.fields[k]); if (v !== undefined) o[k] = v; });
        return o;
      case 'map': return {};
      case 'list': case 'rows': case 'nums': return [];
      default:
        var v = typeof desc.def === 'function' ? desc.def() : desc.def;
        return v && typeof v === 'object' ? U.copy(v) : v;
    }
  }

  /** JSON-safe deep copy: drops functions, undefined, non-finite numbers, prototype keys, deep nesting. */
  function jsonSafe(v, depth, budget) {
    budget = budget || { n: 0 };
    if (++budget.n > MAX_ANY || depth > MAX_DEPTH) return undefined;
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'string') return v.length > MAX_STR * 25 ? v.slice(0, MAX_STR * 25) : v;
    if (Array.isArray(v)) {
      var a = [];
      for (var i = 0; i < v.length; i++) { var x = jsonSafe(v[i], depth + 1, budget); a.push(x === undefined ? null : x); }
      return a;
    }
    if (typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) {
        if (U.badKey(k)) return;
        var y = jsonSafe(v[k], depth + 1, budget);
        if (y !== undefined) o[k] = y;
      });
      return o;
    }
    return undefined;
  }

  function fits(desc, v) {
    switch (desc.t) {
      case 'obj': case 'map': return U.isObj(v);
      case 'list': case 'rows': case 'nums': return Array.isArray(v);
      case 'num': return typeof v === 'number' && isFinite(v) || v === null && !!desc.nullable;
      case 'str': return typeof v === 'string';
      case 'bool': return typeof v === 'boolean';
      case 'enum': return desc.vals.indexOf(v) >= 0;
      default: return v !== undefined;
    }
  }
  function idOf(desc, item) {
    var v = U.isObj(item) ? item[desc.id] : undefined;
    if ((typeof v === 'string' && v !== '') || (typeof v === 'number' && isFinite(v))) return 'i:' + v;
    return 'j:' + JSON.stringify(item);
  }
  function sortBy(arr, key) {
    return arr.map(function (x, i) { return [x, i]; }).sort(function (a, b) {
      var ka = key(a[0]), kb = key(b[0]);
      return ka < kb ? -1 : ka > kb ? 1 : a[1] - b[1];
    }).map(function (p) { return p[0]; });
  }
  function finishList(desc, arr) {
    if (desc.sort) arr = sortBy(arr, function (x) { var v = U.isObj(x) ? +x[desc.sort] : 0; return isFinite(v) ? v : 0; });
    if (desc.cap && arr.length > desc.cap) arr = arr.slice(arr.length - desc.cap);
    if (typeof desc.finish === 'function') arr = desc.finish(arr);
    return arr;
  }
  function okRow(desc, r) { return Array.isArray(r) && r.length >= (desc.minLen || 1) && typeof r[0] === 'number' && isFinite(r[0]); }
  function rowKey(r) { return r[0] + '|' + r[1]; }
  function finishRows(desc, rows) {
    var seen = new Map(), out = [];
    rows.forEach(function (r) { var k = rowKey(r); if (seen.has(k)) out[seen.get(k)] = r; else { seen.set(k, out.length); out.push(r); } });
    out = sortBy(out, function (r) { return r[0]; });
    if (desc.cap && out.length > desc.cap) out = out.slice(out.length - desc.cap);
    return typeof desc.finish === 'function' ? desc.finish(out) : out;
  }

  /** Repair `val` to fit `desc`. rep counts {fixed, dropped}. Never throws. */
  function sanitize(desc, val, rep, depth) {
    rep = rep || { fixed: 0, dropped: 0 };
    depth = depth || 0;
    if (depth > MAX_DEPTH) { rep.dropped++; return defaults(desc); }
    switch (desc.t) {
      case 'num': {
        if (val === null && desc.nullable) return null;
        var x = typeof val === 'number' ? val
          : typeof val === 'string' && val.trim() !== '' ? Number(val)
          : typeof val === 'boolean' ? +val : NaN;
        if (!isFinite(x)) { if (val !== undefined) rep.fixed++; return defaults(desc); }
        if (typeof val !== 'number') rep.fixed++;
        if (desc.int && Math.round(x) !== x) { x = Math.round(x); rep.fixed++; }
        if (desc.min != null && x < desc.min) { x = desc.min; rep.fixed++; }
        if (desc.max != null && x > desc.max) { x = desc.max; rep.fixed++; }
        return x;
      }
      case 'str': {
        if (val === null && desc.nullable) return null;
        if (typeof val === 'number' && isFinite(val)) { rep.fixed++; val = String(val); }
        if (typeof val !== 'string') { if (val !== undefined) rep.fixed++; return defaults(desc); }
        var max = desc.max || MAX_STR;
        if (val.length > max) { rep.fixed++; return val.slice(0, max); }
        return val;
      }
      case 'bool':
        if (typeof val === 'boolean') return val;
        if (val === 0 || val === 1) { rep.fixed++; return val === 1; }
        if (val !== undefined) rep.fixed++;
        return defaults(desc);
      case 'enum':
        if (desc.vals.indexOf(val) >= 0) return val;
        if (val !== undefined) rep.fixed++;
        return defaults(desc);
      case 'obj': {
        if (!U.isObj(val)) { if (val !== undefined) rep.fixed++; return defaults(desc); }
        var out = {};
        Object.keys(desc.fields).forEach(function (k) {
          var v = sanitize(desc.fields[k], val[k], rep, depth + 1);
          if (v !== undefined) out[k] = v;
        });
        if (!desc.strict) {
          Object.keys(val).forEach(function (k) {
            if (has(desc.fields, k) || U.badKey(k)) return;
            var v = jsonSafe(val[k], depth + 1);
            if (v !== undefined) out[k] = v;
          });
        }
        return out;
      }
      case 'map': {
        if (!U.isObj(val)) { if (val !== undefined) rep.fixed++; return {}; }
        var m = {}, n = 0;
        Object.keys(val).forEach(function (k) {
          if (U.badKey(k) || n >= MAX_KEYS || !fits(desc.of, val[k])) { rep.dropped++; return; }
          m[k] = sanitize(desc.of, val[k], rep, depth + 1);
          n++;
        });
        return typeof desc.finish === 'function' ? desc.finish(m) : m;     // a cap by age or count (store-merge.js)
      }
      case 'list': {
        if (!Array.isArray(val)) { if (val !== undefined) rep.fixed++; return []; }
        var seen = new Map(), arr = [];
        val.forEach(function (item) {
          if (item === null || item === undefined || !fits(desc.of, item)) { rep.dropped++; return; }
          var s = sanitize(desc.of, item, rep, depth + 1), id = desc.keepAll ? 'k:' + arr.length : idOf(desc, s);
          if (seen.has(id)) { arr[seen.get(id)] = s; rep.dropped++; return; }
          seen.set(id, arr.length);
          arr.push(s);
        });
        return finishList(desc, arr);
      }
      case 'nums': {
        if (!Array.isArray(val)) { if (val !== undefined) rep.fixed++; return []; }
        var ns = [];
        val.forEach(function (x) {
          if (typeof x !== 'number' || !isFinite(x)) { rep.dropped++; return; }
          var y = desc.min != null && x < desc.min ? desc.min : desc.max != null && x > desc.max ? desc.max : x;
          if (y !== x) rep.fixed++;
          ns.push(y);
        });
        return desc.cap && ns.length > desc.cap ? ns.slice(ns.length - desc.cap) : ns;
      }
      case 'rows': {
        if (!Array.isArray(val)) { if (val !== undefined) rep.fixed++; return []; }
        var rows = [];
        val.forEach(function (r) { if (okRow(desc, r)) rows.push(jsonSafe(r, depth + 1)); else rep.dropped++; });
        var before = rows.length, done = finishRows(desc, rows);
        rep.dropped += before - done.length;
        return done;
      }
      default: {
        if (val === undefined) return defaults(desc);
        var c = jsonSafe(val, depth);
        return c === undefined ? defaults(desc) : c;
      }
    }
  }

  // ---- three-way merge
  function leaf(desc, a, b, ctx) {
    if (a === undefined) return b;
    if (b === undefined) return a;
    var rule = desc.merge || 'lww';
    if (rule === 'counter' && typeof a === 'number' && typeof b === 'number') {   // both tabs counted: add both gains
      return typeof ctx.base === 'number' ? Math.max(a, b, a + b - ctx.base) : Math.max(a, b);
    }
    if (rule === 'max' && typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
    if (rule === 'min' && typeof a === 'number' && typeof b === 'number') return Math.min(a, b);
    if (rule === 'or') return a || b;
    if (rule === 'fn' && typeof desc.fn === 'function') return desc.fn(a, b, ctx);   // a record's own rule (store-merge.js)
    if (rule === 'newest') {
      var by = desc.by || 'at';
      var ta = U.isObj(a) ? +a[by] : NaN, tb = U.isObj(b) ? +b[by] : NaN;
      if (ta > tb || (isFinite(ta) && !isFinite(tb))) return a;
      if (tb > ta || (isFinite(tb) && !isFinite(ta))) return b;
    }
    if (ctx.stable) return JSON.stringify(a) >= JSON.stringify(b) ? a : b;   // two tabs at once: the same pick in every tab
    return ctx.oursNewer ? a : b;
  }
  function mergeKeys(descOf, base, ours, theirs, ctx) {
    var out = {}, b = U.isObj(base) ? base : {};
    var keys = Object.keys(ours).concat(Object.keys(theirs).filter(function (k) { return !has(ours, k); }));
    // a field's own rule may read its siblings (store v3: the surprise mode follows the side changed last, `at`)
    var cctx = Object.create(ctx || null);
    cctx.up = { base: base, ours: ours, theirs: theirs };
    keys.forEach(function (k) {
      if (U.badKey(k)) return;
      var v = merge3(descOf(k), has(b, k) ? b[k] : undefined, has(ours, k) ? ours[k] : undefined,
        has(theirs, k) ? theirs[k] : undefined, cctx);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  function index(desc, arr) {
    var m = new Map();
    (Array.isArray(arr) ? arr : []).forEach(function (x) { m.set(idOf(desc, x), x); });
    return m;
  }
  function mergeList(desc, base, ours, theirs, ctx) {
    var bm = index(desc, base), om = index(desc, ours), tm = index(desc, theirs), out = [];
    var ids = Array.from(om.keys()).concat(Array.from(tm.keys()).filter(function (k) { return !om.has(k); }));
    ids.forEach(function (id) {
      var v = merge3(desc.of, bm.get(id), om.get(id), tm.get(id), ctx);
      if (v !== undefined) out.push(v);
    });
    return finishList(desc, out);
  }
  function mergeRows(desc, base, ours, theirs) {
    var bk = new Set((Array.isArray(base) ? base : []).map(rowKey));
    var tk = new Set(theirs.map(rowKey)), ok = new Set(ours.map(rowKey));
    // A row one side removed (that was in base) stays removed unless the other side added it anew.
    var rows = ours.filter(function (r) { return tk.has(rowKey(r)) || !bk.has(rowKey(r)); })
      .concat(theirs.filter(function (r) { return !ok.has(rowKey(r)) && !bk.has(rowKey(r)); }));
    return finishRows(desc, rows);
  }
  function deep(desc) { return !desc.merge || desc.merge === 'deep'; }

  /** Merge two edits of one value that share `base`. ctx.oursNewer breaks lww ties; with ctx.stable the tie goes to
      the larger value as JSON instead, the same in every tab whichever merges (store.js: two tabs writing at once). */
  function merge3(desc, base, ours, theirs, ctx) {
    desc = desc || ANY;
    ctx = ctx || { oursNewer: true };
    if (U.deepEqual(ours, theirs)) return ours;
    if (base === undefined && theirs === undefined) return ours;
    if (base === undefined && ours === undefined) return theirs;
    if (U.deepEqual(base, ours)) return theirs;
    if (U.deepEqual(base, theirs)) return ours;
    if (desc.merge === 'counter') return leaf(desc, ours, theirs, { oursNewer: ctx.oursNewer, base: base });
    if (deep(desc)) {
      if (desc.t === 'obj' && U.isObj(ours) && U.isObj(theirs)) {
        return mergeKeys(function (k) { return has(desc.fields, k) ? desc.fields[k] : ANY; }, base, ours, theirs, ctx);
      }
      if (desc.t === 'map' && U.isObj(ours) && U.isObj(theirs)) {
        return mergeKeys(function () { return desc.of; }, base, ours, theirs, ctx);
      }
      if (desc.t === 'list' && Array.isArray(ours) && Array.isArray(theirs)) return mergeList(desc, base, ours, theirs, ctx);
      if (desc.t === 'rows' && Array.isArray(ours) && Array.isArray(theirs)) return mergeRows(desc, base, ours, theirs);
    }
    return leaf(desc, ours, theirs, ctx);
  }

  /** A list finish that keeps the newest entries within `max` characters of JSON (RV11-code M1: one storage budget). */
  function capChars(max) {
    return function (arr) {
      var total = 0;
      for (var i = arr.length - 1; i >= 0; i--) { total += JSON.stringify(arr[i]).length + 1; if (total > max) return arr.slice(i + 1); }
      return arr;
    };
  }

  // ---- v1 schemas (CONTRACTS §7). `v` is the record's schema version. The learner's merge-on-save and the log's
  // compaction live in js/core/store-merge.js (loaded right after this file; without it both are skipped).
  var now = function () { return Date.now(); };
  var SC_ = {};
  var setEntry = T.obj({ ex: T.str(''), n: T.int(0, { min: 0 }), correct: T.int(0, { min: 0 }) });
  var SCHEMAS = {
    profile: { v: 1, desc: T.obj({
      createdAt: T.num(now, { min: 0, merge: 'min' }),
      nickname: T.str('', { max: 40 }),
      settings: T.obj({
        theme: T.en(['system', 'light', 'dark'], 'system'),
        mode: T.en(['edge', 'path', 'variety', 'focus', 'free', 'storm'], 'edge'),   // storm: 1.2 E2 (opt-in)
        sessionMin: T.int(15, { min: 5, max: 60 }),                // 20 from store v4 on (store-merge.js)
        headphones: T.bool(false),
        hpCheck: T.any(null),
        volumeSet: T.num(0, { min: 0, merge: 'max' }),
        playtest: T.bool(false),
        captions: T.bool(false),
        // 1.1 M4 settings.answerTap ("Answer by tapping": a Tap instead link in typed rounds) is not declared here, so a
        // 1.0 profile reads back byte for byte; unknown fields pass through, and the app reads it as !!answerTap.
        free: T.any(null)                                       // Free mode: {exId, dials:{id: value}}
      }),
      welcomeSeen: T.num(0, { min: 0, merge: 'max' }),
      tutorials: T.map(T.any(true, { merge: 'or' })),
      cards: T.map(T.num(0, { min: 0, merge: 'min' }))          // strategy cards already shown: id → first shown
    }) },
    learner: { v: 1, onSet: function (cur, inc) { return SC_.mergeLearner ? SC_.mergeLearner(cur, inc) : inc; },
      // two records that went separate ways: each device draws a seed of its own at its first set, and an import that
      // joined two of them leaves a mark (imp, its time), so that a tab or a backup from before it is told apart
      apart: function (a, b) { return !!(a && b && a.seed && b.seed && (a.seed !== b.seed || (+a.imp || 0) !== (+b.imp || 0))); }, desc: T.obj({
      dials: T.map(T.obj({ m: T.num(0), s: T.num(1, { min: 0 }), n: T.int(0, { min: 0 }), at: T.num(0, { min: 0 }) },
        { merge: 'newest', by: 'at' })),
      breadth: T.map(T.num(0, { min: 0, max: 1 })),
      recent: T.map(T.nums({ min: 0, max: 1, cap: 30 })),         // per-trial proportions, newest last
      edge: T.map(T.nums({ min: 0, max: 1, cap: 20 })),
      cond: T.map(T.obj({ n: T.int(0, { min: 0 }), acc: T.num(0, { min: 0, max: 1 }), at: T.num(0, { min: 0 }) }, { merge: 'newest', by: 'at' })),
      path: T.map(T.obj({ i: T.int(0, { min: 0 }), hist: T.any([]), run: T.int(0, { min: 0 }), n: T.int(0, { min: 0 }), best: T.num(0) },
        { merge: 'newest', by: 'n' })),
      best: T.map(T.num(0, { merge: 'max' })),                    // best ability per dial (higher is better)
      plat: T.map(T.obj({}, { merge: 'newest', by: 'n' })),
      cast: T.map(T.num(0, { min: 0, merge: 'max' })),            // voice → times heard
      n: T.int(0, { min: 0, merge: 'counter' }),                  // trials the learner has seen (both tabs add up)
      seed: T.str('')
    }) },
    log: { v: 1, desc: T.obj({
      sessions: T.list(T.obj({ id: T.str(''), start: T.num(0, { min: 0 }), end: T.num(0, { min: 0 }),
        activeMs: T.num(0, { min: 0 }), mode: T.str('edge'), sets: T.list(setEntry, { keepAll: true }) }, { merge: 'newest', by: 'end' }),
      { id: 'id', sort: 'start', cap: 3000, finish: function (arr) { return SC_.compactLog ? SC_.compactLog(arr) : arr; } })
    }) },
    trials: { v: 1, desc: T.obj({ rows: T.rows({ cap: 3000, minLen: 5 }) }) },
    lab: { v: 1, desc: T.obj({
      runs: T.list(T.obj({ id: T.str(''), probe: T.str(''), at: T.num(0, { min: 0 }), practice: T.bool(false) },
        { merge: 'newest', by: 'at' }), { id: 'id', sort: 'at', cap: 2000 })
    }) },
    game: { v: 1, desc: T.obj({
      venues: T.map(T.obj({})), cast: T.map(T.obj({})),
      badges: T.map(T.num(0, { merge: 'min' })), pbs: T.map(T.num(0, { merge: 'max' })), weekly: T.map(T.obj({}))
    }) },
    diary: { v: 1, desc: T.obj({
      entries: T.list(T.obj({ week: T.str(''), at: T.num(0, { min: 0 }) }, { merge: 'newest', by: 'at' }),
        { id: 'week', sort: 'at', cap: 520 }),
      events: T.list(T.obj({}), { id: 'id', sort: 'at', cap: 2000 })
    }) },
    missions: { v: 1, desc: T.obj({ weeks: T.map(T.obj({}, { merge: 'newest', by: 'at' })) }) },
    // The session in progress (RV M11): its plan and the player's place, so a reload can resume it. Never exported.
    session: { v: 1, desc: T.obj({
      id: T.str(''), at: T.num(0, { min: 0 }), start: T.num(0, { min: 0 }), mode: T.str('edge'), kind: T.str(''), title: T.str(''),
      demo: T.bool(false), setIndex: T.int(0, { min: 0 }), demoTmr: T.num(6), sets: T.list(T.obj({}), { keepAll: true }),
      log: T.any(null), notes: T.any([]), done: T.any(null)
    }) },
    // test builds only; each list also keeps within a share of the storage budget (newest kept; RV11-code M1)
    playtest: { v: 1, desc: T.obj({
      ratings: T.list(T.any(null), { id: 'id', sort: 'at', cap: 400, finish: capChars(25000) }),
      notes: T.list(T.any(null), { id: 'id', sort: 'at', cap: 400, finish: capChars(40000) }),
      errors: T.list(T.any(null), { id: 'id', sort: 'at', cap: 120, finish: capChars(40000) }),
      frames: T.list(T.any(null), { id: 'id', sort: 'at', cap: 80, finish: capChars(12000) }),
      sets: T.list(T.any(null), { id: 'id', sort: 'at', cap: 400, finish: capChars(20000) }),
      screens: T.list(T.any(null), { id: 'id', sort: 'at', cap: 300, finish: capChars(13000) }),
      sx: T.list(T.any(null), { id: 'id', sort: 'at', cap: 400, finish: capChars(15000) }),   // 1.2: surprise activity (playtest.js)
      firstAt: T.num(0, { min: 0, merge: 'min' })
    }) }
  };

  // Migrations: MIGRATIONS[key][fromV] = function (rec, ctx) → record at fromV + 1 (1.1's v1 → v2 steps for learner,
  // log and trials are registered in store-merge.js; ctx.log() gives the log that belongs with a learner record).
  var MIGRATIONS = {};

  function current(key) { return SCHEMAS[key] ? SCHEMAS[key].v : 1; }
  function descOf(key) { return SCHEMAS[key] ? SCHEMAS[key].desc : T.obj({}); }
  /** Bring an older record up to the current schema version. Returns { rec, newer }, plus failed: {from, to, error}
      when a step throws (RV11-code L7): rec is then the record as it was before that step (still at version `from`),
      and the store keeps it at that version, unsaved, so a later version can migrate the untouched original. */
  function migrate(key, rec, ctx) {
    if (!U.isObj(rec)) return { rec: rec, newer: false };
    var v = typeof rec.v === 'number' && isFinite(rec.v) ? Math.floor(rec.v) : current(key);
    if (v > current(key)) return { rec: rec, newer: true };
    var r = rec, guard = 0;
    while (v < current(key) && guard++ < 50) {
      var fn = MIGRATIONS[key] && MIGRATIONS[key][v];
      if (typeof fn === 'function') {
        try { r = fn(U.copy(r), ctx || {}) || r; } catch (e) {
          return { rec: r, newer: false, failed: { from: v, to: current(key), error: String(e && e.message || e) } };
        }
      }
      v++;
    }
    return { rec: r, newer: false };
  }
  function sanitizeRecord(key, rec, rep) {
    var out = sanitize(descOf(key), rec, rep);
    out.v = current(key);
    return out;
  }
  function defaultRecord(key) { var r = defaults(descOf(key)); r.v = current(key); return r; }
  /** Three-way merge of a record; the result is repaired to the schema again, so caps and finishes that a merge of two
      maps does not apply (map finishes, B-08) hold after it. */
  function mergeRecord(key, base, ours, theirs, ctx) {
    // records that went separate ways have no common past for a three-way merge: the rule for saving joins them (store-import.js)
    var sch = SCHEMAS[key], out = sch && sch.apart && sch.apart(ours, theirs) ? sch.onSet(theirs, ours) : merge3(descOf(key), base, ours, theirs, ctx);
    if (U.isObj(out)) { out = sanitize(descOf(key), out); out.v = current(key); }
    return out;
  }

  ES.core.storeSchema = SC_;
  Object.assign(SC_, {
    T: T, SCHEMAS: SCHEMAS, MIGRATIONS: MIGRATIONS, defaults: defaults, sanitize: sanitize, merge3: merge3,
    jsonSafe: jsonSafe, current: current, descOf: descOf, migrate: migrate, sanitizeRecord: sanitizeRecord,
    defaultRecord: defaultRecord, mergeRecord: mergeRecord, capChars: capChars
  });
})(window.ES);
