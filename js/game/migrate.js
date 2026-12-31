/* ES.game.migrate — the game record v2 (Earshot 1.1, CONTRACTS-v1.1 §9 "Store"): fields, merge rules and the v1 → v2
   step. Pure; loads in Node. Installed into ES.core.storeSchema when this file loads; the store reads and migrates
   records at init(), which app.js calls after every script has loaded, so a v2 record is never mistaken for a newer
   schema. A 1.0 or 1.0.1 game record loads without loss: venues, cast, badges, pbs, weekly and last stay as they were.
   New fields (each with the plan item that writes it):
   - start {ex: {at, day}}            C3 the first scored set of each exercise: its measuring week starts there.
   - base {'ck.dial': {m, s, n, at}}  C2 each dial's start (its estimate when the measuring week is over).
   - marks {id: {p:[days], n, c, at}} C1 passes on distinct days, the dial's trial count at the last pass, confirmed at.
   - pbs {'ck.dial': value}           C3 the best careful value so far, in logits of ability (v1 field, unused in 1.0).
   - yard {ex: {tier, runs:[…]}}      C2 yardstick sets per exercise.
   - season, seasons                  C4 the current chapter and the cards of finished ones.
   - plan, gift                       C5 the weekly plan the player set; the last welcome-back gift.
   - daily {day: {…}}, crew           C8 the daily minute per UTC day; C6 friends' codes.
   - sure [[at, ex, guess, prop]]     C2 "how sure were you?" taps.
   - firsts {'ex.dial': u}, variety   C7 the hardest level answered right (u = dir·level); weekly variety tallies.
   - keep                             B8 the lighter rhythm offered at a season's end and the Lab re-check.
   - gifts {id: at}                   C5 rooms given as welcome-back gifts once every cast voice is met (RV11-play P7).
   - mbest {ex: {key, frac, at}}      C2 the fullest each meter's bar has been toward its next mark (RV11-play P17).
   - gbuf {ex: [rows]}, west {ex: {at, d}}   R16 (second amendment): the window of recent scored trials and its
                                      estimates (window.js), which the level's rungs and the meters read.
   - tb [[at, level, done]], tbn      R16: Seek's last Trace boards and their count (marks.js: Trace ceilings).
   - flog [at]                        R16: the firsts found (recap.js), for the season goal "find N firsts".
   Merge (two tabs): starts and dial starts keep the earliest; marks join their pass days and stay confirmed; runs,
   taps and codes join by time; seasons keep the later chapter; plans and gifts the newer write; venues keep the first
   opening and every visit, voices the larger counts, a week's Night Out its first finished card.
   v2 → v3 (ruling R16, the level counts growth): confirmed marks are kept as they are and still count (never taken
   away); passes not yet confirmed are cleared, so every mark confirmed from now on follows the new rules against the
   dial starts already taken (marks.js reads each start's careful value from base).
   v3 → v4 (R16 amended: the level counts growth per exercise): a mark that counted under the earlier rules stays
   counted (legacy, never taken away); rungs, masteries and Trace ceilings confirmed from now on are achievements.
   v4 → v5 (R16 second amendment: the level counts the rungs a player handles now, read from a recent window):
   confirmed rungs, masteries, encores and Trace ceilings stay confirmed and count; marks of the earlier rules (step
   and growth marks, yardsticks) stay in the record and are not counted; passes not yet confirmed are cleared, so
   every rung confirmed from now on was passed through the window; the growth starts (gstart, gseen) go. Only test
   builds of 1.1 wrote v2–v4 records. A 1.0 record goes v1 → v2 → v3 → v4 → v5 → v6.
   v5 → v6 (Earshot 1.2): nothing changes in what was there; new fields comp (C4 composure: events weathered, words
   through surprises, the frozen baseline and windows, composure marks; composure.js) and storm (E2: the mode Storm
   replaced; storm.js). Two tabs: comp keeps the side with more words through surprises (then the newer), with the
   larger count of events weathered and every confirmed mark of both sides (a mark is never lost); storm the newer.
   v6 → v7 (Earshot 1.3, S3): nothing that was there changes. New fields: first (each dial's first firm reading, S5: an old
   record's dial starts), up13 (S9: what the level read before the update, and the finished sessions), inv (K19). The rungs that the
   stored window already shows under the new rule are counted at once (marks.absorb), so a first set after the update does
   not hand out a pile of rungs. A mark of 1.2.1 counts with every easier rung of the finer ladder (marks.tally): the level
   rises or stays. Two tabs: the earlier first reading; the side of up13 that had the higher level. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var V = 7;
  var FIELDS_V1 = ['venues', 'cast', 'badges', 'pbs', 'weekly'];
  var MAPS_V2 = ['start', 'base', 'marks', 'yard', 'seasons', 'daily', 'firsts', 'variety', 'last', 'gifts', 'mbest', 'gbuf', 'west', 'first'];
  var LISTS = ['sure', 'tb', 'flog'];

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function bad(k) { return k === '__proto__' || k === 'constructor' || k === 'prototype'; }
  function copy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function dayKey(t) {
    var d = new Date(t);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  /** The empty v2 fields (a fresh record, or what a v1 record gains). */
  function blank() {
    var r = { v: V };
    FIELDS_V1.concat(MAPS_V2).forEach(function (k) { r[k] = {}; });
    LISTS.forEach(function (k) { r[k] = []; });
    return r;
  }
  /** Ensure every container field exists on r (in place); returns r. */
  function ensure(r) {
    FIELDS_V1.concat(MAPS_V2).forEach(function (k) { if (!isObj(r[k])) r[k] = {}; });
    LISTS.forEach(function (k) { if (!Array.isArray(r[k])) r[k] = []; });
    return r;
  }

  /** v1 → v2: every v1 field kept; `start` from the log (the first set of each exercise), so a 1.0 player's measuring
      week is already over and each dial's start is taken at their first 1.1 set (their marks count from there). */
  function fromV1(rec, log) {
    var r = isObj(rec) ? copy(rec) : {};
    ensure(r);
    var first = {};
    ((isObj(log) && Array.isArray(log.sessions)) ? log.sessions : []).forEach(function (s) {
      if (!isObj(s) || s.demo || !num(s.start)) return;
      (Array.isArray(s.sets) ? s.sets : []).forEach(function (t) {
        if (!isObj(t) || typeof t.ex !== 'string' || t.ex === 'demo' || bad(t.ex) || t.learn === false || !(t.n > 0)) return;
        if (!num(first[t.ex]) || s.start < first[t.ex]) first[t.ex] = s.start;
      });
    });
    Object.keys(first).forEach(function (ex) { if (!isObj(r.start[ex])) r.start[ex] = { at: first[ex], day: dayKey(first[ex]), v1: true }; });
    r.v = V;
    return r;
  }

  /** v2 → v3 (R16): keep every confirmed mark; clear the passes of marks not confirmed yet (they were passed under the
      old rules); a record written by an older 1.1 build. */
  function fromV2(rec) {
    var r = isObj(rec) ? copy(rec) : {};
    ensure(r);
    Object.keys(r.marks).forEach(function (id) {
      var m = r.marks[id];
      if (!isObj(m)) { delete r.marks[id]; return; }
      if (num(m.c)) return;
      m.p = []; m.n = 0; delete m.cls; delete m.wk;
    });
    r.v = V;
    return r;
  }

  /** v3 → v4 (R16 amended): marks that counted keep counting (legacy). */
  function fromV3(rec) {
    var r = isObj(rec) ? copy(rec) : {};
    ensure(r);
    Object.keys(r.marks).forEach(function (id) {
      var m = r.marks[id];
      if (isObj(m) && num(m.c) && !m.start && m.kind !== 'grow') m.legacy = 1;
    });
    r.v = V;
    return r;
  }

  /** v4 → v5 (R16 second amendment): confirmed marks stay (marks.js counts rungs, masteries, encores and Trace
      ceilings); passes not confirmed yet are cleared; the growth starts go. */
  function fromV4(rec) {
    var r = isObj(rec) ? copy(rec) : {};
    ensure(r);
    Object.keys(r.marks).forEach(function (id) {
      var m = r.marks[id];
      if (!isObj(m)) { delete r.marks[id]; return; }
      if (num(m.c)) return;
      m.p = []; m.n = 0; delete m.wk; delete m.cls;
    });
    delete r.gstart; delete r.gseen;
    r.v = V;
    return r;
  }
  /** v5 → v6 (1.2): nothing to change; comp and storm are new and start empty. */
  function fromV5(rec) {
    var r = isObj(rec) ? copy(rec) : {};
    ensure(r);
    r.v = V;
    return r;
  }
  /** Sessions of a log with at least one complete training set (rhythm.sitting's rule). */
  function finished(log) {
    var FIXED = { weekly: 1, daily: 1, yardstick: 1, wild: 1 };
    return (isObj(log) && Array.isArray(log.sessions) ? log.sessions : []).filter(function (s) {
      return isObj(s) && !s.demo && num(s.start) && !FIXED[s.kind] && (Array.isArray(s.sets) ? s.sets : []).some(function (t) {
        return isObj(t) && t.n >= 1 && !t.partial && t.learn !== false && !FIXED[t.kind];
      });
    }).length;
  }
  /** v6 → v7 (1.3): the first firm readings from the dial starts, what the level read, the rungs the window shows now. */
  function fromV6(rec, log) {
    var r = isObj(rec) ? copy(rec) : {}, MK = ES.game.marks, was = 0;
    ensure(r);
    Object.keys(r.marks).forEach(function (id) { if (!isObj(r.marks[id])) delete r.marks[id]; else if (MK && MK.counted(r.marks[id])) was++; });
    Object.keys(r.base).forEach(function (key) {
      var b = r.base[key];
      if (isObj(b) && num(b.m) && num(b.s) && !isObj(r.first[key])) r.first[key] = { m: b.m, s: b.s, n: num(b.n) ? b.n : 0, at: num(b.at) ? b.at : 0 };
    });
    if (!isObj(r.up13)) r.up13 = { at: Date.now(), was: was, n: finished(log) };
    try { if (MK && MK.absorb) MK.absorb(r); } catch (e) { /* no engine here: the first set counts them */ }
    r.v = V;
    return r;
  }

  // ---- merge rules (two-way: the three-way merge calls them when both sides changed a value)
  function earliest(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    return num(a.at) && (!num(b.at) || a.at <= b.at) ? a : b;
  }
  function mergeStart(a, b) {                                            // the earliest start, the latest set
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = copy(earliest(a, b)), l = [a.last, b.last].filter(num);
    if (l.length) o.last = Math.max.apply(null, l);
    return o;
  }
  function mergeMark(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var days = {}, o = {};
    if (Array.isArray(a.p) || Array.isArray(b.p)) {                       // passes on days: the rule before 1.3
      (Array.isArray(a.p) ? a.p : []).concat(Array.isArray(b.p) ? b.p : []).forEach(function (d) { if (typeof d === 'string') days[d] = 1; });
      o.p = Object.keys(days).sort().slice(-6);
    }
    if (num(a.n) || num(b.n)) o.n = Math.max(num(a.n) ? a.n : 0, num(b.n) ? b.n : 0);
    var c = [a.c, b.c].filter(num);
    if (c.length) o.c = Math.min.apply(null, c);
    var at = [a.at, b.at].filter(num);
    if (at.length) o.at = Math.min.apply(null, at);
    var wn = [a.wn, b.wn].filter(num);                                   // the window's trials behind the last pass
    if (wn.length) o.wn = Math.max.apply(null, wn);
    ['k', 'kind', 'ex', 'ck', 'dial', 'step', 'tier', 'venue', 'rung', 'ceil', 'cls'].forEach(function (k) { if (a[k] !== undefined) o[k] = a[k]; else if (b[k] !== undefined) o[k] = b[k]; });
    // R16: a pass in the measuring week keeps a mark with the start; a confirmed mark keeps the class of the side that
    // confirmed it first
    if (a.wk || b.wk) o.wk = 1;
    if (num(o.c)) { var first = num(a.c) && (!num(b.c) || a.c <= b.c) ? a : b; if (first.start) o.start = 1; if (first.cls !== undefined) o.cls = first.cls; if (first.legacy) o.legacy = 1; }
    return o;
  }
  function byAt(list) {
    var seen = {}, out = [];
    list.forEach(function (x) {
      var at = Array.isArray(x) ? x[0] : isObj(x) ? x.at : null;
      if (!num(at)) return;
      var k = String(at) + '|' + (Array.isArray(x) ? x[1] : x.code || x.k || '');
      if (seen[k]) return;
      seen[k] = 1; out.push(x);
    });
    return out.sort(function (p, q) { return (Array.isArray(p) ? p[0] : p.at) - (Array.isArray(q) ? q[0] : q.at); });
  }
  function joinRows(cap) {
    return function (a, b) { var out = byAt((Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : [])); return out.length > cap ? out.slice(out.length - cap) : out; };
  }
  function mergeYard(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = copy(a.at >= b.at ? a : b);
    o.runs = joinRows(40)(a.runs, b.runs);
    o.tier = Math.max(num(a.tier) ? a.tier : 0, num(b.tier) ? b.tier : 0);
    return o;
  }
  function at0(x) { return num(x) ? x : 0; }
  function least(x, y) { return at0(x) && at0(y) ? Math.min(x, y) : at0(x) || at0(y); }        // the earlier of two times, any over none
  /** A venue: opened when it first opened on either side, every visit of both. A best says nothing without its dial's
      direction: of two states of one record (they share a visit) the best set last is the better one, else the best of the
      side with more visits stays. */
  function mergeVenue(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var ha = Array.isArray(a.h) ? a.h : [], hb = Array.isArray(b.h) ? b.h : [], seen = {};
    var one = ha.length === hb.length || ha.some(function (x) { return hb.some(function (y) { return x[0] === y[0]; }); });
    var o = copy(one ? (at0(b.bestAt) > at0(a.bestAt) ? b : a) : ha.length > hb.length ? a : b);
    if (least(a.open, b.open)) o.open = least(a.open, b.open);
    if (ha.length || hb.length) {
      o.h = ha.concat(hb).filter(function (x) { return Array.isArray(x) && num(x[0]) && !seen[x[0]] && (seen[x[0]] = 1); }).sort(function (x, y) { return x[0] - y[0]; }).slice(-80);   // record.js HIST
    }
    return o;
  }
  /** A voice of the cast (cast.js {met, n heard, id picked out, at, nKnown}): the larger counts, met when it first was. */
  function mergeVoice(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = copy(at0(b.id) > at0(a.id) || (at0(b.id) === at0(a.id) && at0(b.n) > at0(a.n)) ? b : a);
    if (least(a.met, b.met)) o.met = least(a.met, b.met);
    ['n', 'id', 'at'].forEach(function (k) { if (num(a[k]) || num(b[k])) o[k] = Math.max(at0(a[k]), at0(b[k])); });
    return o;
  }
  /** A week's Night Out (weekly.js): its first finished card stays, else the side with more stops; practice runs of both. */
  function mergeWeek(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var na = Object.keys(isObj(a.stops) ? a.stops : {}).length, nb = Object.keys(isObj(b.stops) ? b.stops : {}).length;
    var o = copy(at0(a.done) && at0(b.done) ? (a.done <= b.done ? a : b) : at0(a.done) ? a : at0(b.done) ? b : na >= nb ? a : b);
    if (Array.isArray(a.practice) || Array.isArray(b.practice)) o.practice = joinRows(40)(a.practice, b.practice);
    return o;
  }
  function mergeSeason(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    if ((a.i | 0) !== (b.i | 0)) return (a.i | 0) > (b.i | 0) ? a : b;
    var o = copy(num(a.at) && num(b.at) && b.at > a.at ? b : a);
    if (!o.goal) o.goal = a.goal || b.goal;                              // a goal picked in either tab stays picked
    return o;
  }
  function mergeDaily(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = copy(num(a.at) && (!num(b.at) || a.at <= b.at) ? a : b);    // the first run of the day is its card
    o.practice = joinRows(20)(a.practice, b.practice);
    return o;
  }
  function mergeSet(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = {};
    ['v', 'r', 'n', 'c'].forEach(function (k) {
      var s = {};
      (Array.isArray(a[k]) ? a[k] : []).concat(Array.isArray(b[k]) ? b[k] : []).forEach(function (x) { if (typeof x === 'string') s[x] = 1; });
      o[k] = Object.keys(s).slice(0, 200);
    });
    o.t = Math.max(num(a.t) ? a.t : 0, num(b.t) ? b.t : 0);
    return o;
  }
  function mergeBuf(a, b) {                                              // window rows from two tabs: joined by time
    var seen = {}, out = [];
    (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).forEach(function (row) {
      if (!Array.isArray(row) || !num(row[0])) return;
      var k = row[0] + '|' + row[1] + '|' + row[3] + '|' + JSON.stringify(row[2]) + '|' + row[7];
      if (seen[k]) return;
      seen[k] = 1; out.push(row);
    });
    out.sort(function (p, q) { return p[0] - q[0]; });
    return out.length > 150 ? out.slice(out.length - 150) : out;
  }
  function lastAt(x) { return Array.isArray(x) && x.length && Array.isArray(x[x.length - 1]) && num(x[x.length - 1][0]) ? x[x.length - 1][0] : -1; }
  function mergeTb(a, b) {                                               // Trace boards: a rolling window, the newer side
    if (!Array.isArray(a)) return b; if (!Array.isArray(b)) return a;
    var la = lastAt(a), lb = lastAt(b);
    return la > lb || (la === lb && a.length >= b.length) ? a : b;
  }
  function mergeTimes(a, b) {                                            // firsts found: times joined, at most 200
    var seen = {}, out = [];
    (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).forEach(function (t) { if (num(t) && !seen[t]) { seen[t] = 1; out.push(t); } });
    out.sort(function (p, q) { return p - q; });
    return out.length > 200 ? out.slice(out.length - 200) : out;
  }
  /** 1.2 C4: composure from two tabs (composure.js): the side with more words through surprises (then the newer) for
      the running windows, the larger count of events weathered (and per kind), every confirmed mark of either side
      (the earlier confirmation), the earlier time of each milestone. */
  function mergeComp(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var wa = Array.isArray(a.w) && num(a.w[1]) ? a.w[1] : 0, wb = Array.isArray(b.w) && num(b.w[1]) ? b.w[1] : 0;
    var o = copy(wa !== wb ? (wa > wb ? a : b) : (num(b.at) && (!num(a.at) || b.at > a.at) ? b : a));
    o.ev = Math.max(num(a.ev) ? a.ev : 0, num(b.ev) ? b.ev : 0);
    o.evk = {};
    [a.evk, b.evk].forEach(function (m) { Object.keys(isObj(m) ? m : {}).forEach(function (k) { if (!bad(k) && num(m[k])) o.evk[k] = Math.max(o.evk[k] || 0, m[k]); }); });
    o.marks = {};
    [a.marks, b.marks].forEach(function (m) {
      Object.keys(isObj(m) ? m : {}).forEach(function (k) { var x = m[k]; if (bad(k) || !isObj(x) || !num(x.c)) return; if (!o.marks[k] || x.c < o.marks[k].c) o.marks[k] = copy(x); });
    });
    o.ms = {};
    [a.ms, b.ms].forEach(function (m) { Object.keys(isObj(m) ? m : {}).forEach(function (k) { if (!bad(k) && num(m[k])) o.ms[k] = num(o.ms[k]) ? Math.min(o.ms[k], m[k]) : m[k]; }); });
    var bs = Math.max(num(a.blockSaid) ? a.blockSaid : 0, num(b.blockSaid) ? b.blockSaid : 0);
    if (bs) o.blockSaid = bs;
    return o;
  }
  /** 1.3 S9: what the level read before the update: the side that had the higher one, of the earlier update. */
  function mergeUp(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = copy(at0(b.was) > at0(a.was) || (at0(b.was) === at0(a.was) && at0(b.n) > at0(a.n)) ? b : a);
    if (least(a.at, b.at)) o.at = least(a.at, b.at);
    o.n = Math.max(at0(a.n), at0(b.n));
    return o;
  }
  function mergeCrew(a, b) {
    if (!isObj(a)) return b; if (!isObj(b)) return a;
    var o = copy(num(a.at) && num(b.at) && b.at > a.at ? b : a);
    o.codes = joinRows(12)(a.codes, b.codes);
    return o;
  }

  /** Install the v2 schema into the store (idempotent). Returns true when installed. */
  function install(SC) {
    SC = SC || (ES.core && ES.core.storeSchema);
    if (!SC || !SC.SCHEMAS || !SC.SCHEMAS.game || !SC.T) return false;
    var T = SC.T, F = SC.SCHEMAS.game.desc.fields;
    SC.SCHEMAS.game.v = V;
    SC.MIGRATIONS.game = { 1: function (rec, ctx) { var r = fromV1(rec, ctx && typeof ctx.log === 'function' ? ctx.log() : null); r.v = 2; return r; },
      2: function (rec) { var r = fromV2(rec); r.v = 3; return r; }, 3: function (rec) { var r = fromV3(rec); r.v = 4; return r; },
      4: function (rec) { var r = fromV4(rec); r.v = 5; return r; }, 5: function (rec) { var r = fromV5(rec); r.v = 6; return r; },
      6: function (rec, ctx) { return fromV6(rec, ctx && typeof ctx.log === 'function' ? ctx.log() : null); } };
    var FN = function (fn, def) { return T.any(def === undefined ? null : def, { merge: 'fn', fn: fn }); };
    // the entries' own rules; the maps keep what store-merge.js gave them (the cap on weeks)
    F.venues.of = T.obj({}, { merge: 'fn', fn: mergeVenue });
    F.cast.of = T.obj({}, { merge: 'fn', fn: mergeVoice });
    F.weekly.of = T.obj({}, { merge: 'fn', fn: mergeWeek });
    F.start = T.map(FN(mergeStart));
    F.base = T.map(FN(earliest));
    F.marks = T.map(FN(mergeMark));
    F.yard = T.map(FN(mergeYard));
    F.season = FN(mergeSeason);
    F.seasons = T.map(T.any(null, { merge: 'newest', by: 'at' }));
    F.plan = T.any(null, { merge: 'newest', by: 'at' });
    F.gift = T.any(null, { merge: 'newest', by: 'at' });
    F.daily = T.map(FN(mergeDaily));
    F.crew = FN(mergeCrew);
    F.sure = FN(joinRows(60), []);
    F.firsts = T.map(T.num(0, { merge: 'max' }));
    F.variety = T.map(FN(mergeSet));
    F.keep = T.any(null, { merge: 'newest', by: 'at' });
    F.last = T.map(T.any(null));
    F.gifts = T.map(T.num(0, { merge: 'max' }));
    F.mbest = T.map(T.any(null, { merge: 'newest', by: 'at' }));
    F.gbuf = T.map(FN(mergeBuf, []));
    F.west = T.map(T.any(null, { merge: 'newest', by: 'at' }));
    F.tb = FN(mergeTb, []);
    F.tbn = T.num(0, { merge: 'max' });
    F.flog = FN(mergeTimes, []);
    F.comp = FN(mergeComp);                                              // 1.2 C4
    F.storm = T.any(null, { merge: 'newest', by: 'at' });                // 1.2 E2
    F.first = T.map(FN(earliest));                                       // 1.3 S5
    F.up13 = FN(mergeUp);                                                // 1.3 S9
    F.inv = T.num(0, { merge: 'max' });                                  // 1.3 K19: when the last invitation showed
    return true;
  }

  ES.game.migrate = { V: V, blank: blank, ensure: ensure, fromV1: fromV1, fromV2: fromV2, fromV3: fromV3, fromV4: fromV4, fromV5: fromV5, fromV6: fromV6, finished: finished, install: install, dayKey: dayKey,
    rules: { venue: mergeVenue, voice: mergeVoice, week: mergeWeek, earliest: earliest, start: mergeStart, mark: mergeMark, yard: mergeYard, season: mergeSeason, daily: mergeDaily, set: mergeSet, crew: mergeCrew, rows: joinRows,
      buf: mergeBuf, tb: mergeTb, times: mergeTimes, comp: mergeComp, up: mergeUp } };
  install();
})(typeof window !== 'undefined' ? window : globalThis);
