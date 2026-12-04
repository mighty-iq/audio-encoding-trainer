/* ES.game.marks — the Earshot level (plan C1), skill meters measured against the player's own start (C2) and the
   honest start (C3). Pure; loads in Node with the engine.
   - Measuring week (C3): an exercise's first scored set starts it; for P.measureDays the exercise reads "measuring your
     start" and gives no personal bests, milestones or marks. When it is over, each dial's start is its estimate at the
     end of the next set (taken later for a dial with fewer than P.startN updates) and is frozen there. A 1.0 player's
     measuring week is long over (migrate.js), so their starts are taken at their first 1.1 set.
   - The level counts growth, never time played (ruling R16). A dial's estimate is read through a window of fixed size:
     its SD never falls below what P.winN updates give (the start's own SD scaled to P.winN updates), so its careful side
     does not tighten as trials pile up. Growth = dir·(m − m0) − Z·√(s_w² + s0²) (Z = 1.28, the one-sided 90 % bound,
     core.Z), never beyond the hardest level of that dial the player has heard and never into a dial's stress steps
     (plan D9). One step is P.stepDb (1.5 dB) on a dB dial and P.stepOrd (half a level) on an ordinal dial.
   - Marks (C1, C2), each passed at the end of a set of its exercise and confirmed when passed on two different days
     within P.windowDays, the second with new trials of that dial; once confirmed, never lost:
     · steps beyond the start: k steps of growth;
     · rungs of the ladders in real units (milestones.js). Rungs passed in the measuring week, rungs within the start's
       careful value and rungs of a dial with no start yet are the start: confirmed and shown as "where you started",
       never counted. A later rung counts when the window's careful value is at or past it and the growth is at least
       one step;
     · yardstick gains (yardstick.js), venue masteries and encores (recap.js) and Seek's Trace (below): a mastery or a
       Trace ceiling counts only with growth shown at the time, else it too is the start.
   - The Earshot level = the number of confirmed marks that count. Its ± band is Glicko-style: a break widens it, it
     never lowers the number: band = √(1 + Σ over families of (that family's share of the marks) × (weeks since the
     family was last trained, beyond a grace week)), rounded, at most the level (R8 §2.3; Whitton 2017 saw a game's
     transfer gone about two months after play stopped, R10 §4). It narrows again as soon as the family is trained.
   - Personal bests (C3): only on the careful value (core.claim), only after the measuring week, only for the set's main
     dial, and only when it beats the best careful value so far by P.pbDb (2 dB) or P.pbOrd (one whole level); the
     first careful value after the measuring week is the bar. record.js puts them on the set's log entry (the shell
     reads entry.pb/pbs after set:done), so the Results text, the Chimera invitation and the plateau check use them.
   Record (game v3): start[ex] = {at, day, last, done, low0}; base['ck.dial'] = {m, s, n, at}; marks[id] = {kind, ex, ck,
   dial, k, rung, cls, wk, p:[days], n, at, c, start}; pbs['ck.dial'] = dir·value of the best careful value. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  // Parameters in one place (calibration: tests/unit/game-calib.test.mjs, tests/unit/game-simlib.mjs, docs/dev/progress/game.md).
  // growth: 'careful' reads the gain on its careful side (default); 'literal' compares the two careful values (kept for
  // the calibration sims, docs/dev/DECISIONS.md 2026-12-04).
  var P = { measureDays: 7, startN: 50, minN: 6, stepDb: 1.5, stepOrd: 0.5, z: 1.28, passes: 2, gapDays: 1, newTrials: 1, windowDays: 21, bandBase: 1, graceDays: 7,
    pbDb: 2, pbOrd: 1, pbMain: 1, venueDb: 3, winN: 50, growth: 'careful', zg: 0.25, zs: 1.28, corr: 0.5 };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function dayKey(t) { return ES.game.migrate ? ES.game.migrate.dayKey(t) : new Date(t).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  /** Exercises with a skill meter: every exercise with dials (new ones join by themselves). */
  function families() {
    var D = E().dials || {}, list = E().exercises || Object.keys(D);
    return list.filter(function (ex) { return (D[ex] || []).length > 0; });
  }
  function step(d, p) { p = p || P; return d.kind === 'ord' ? p.stepOrd : d.unit === 'dB' ? p.stepDb : (d.step || 1) * 6; }
  var NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  /** k steps in words, at the real step size: "1.5 dB", or on an ordinal dial "half a level", "one level", "1.5 levels"
      (review C11-01: a step there is half a level). */
  function stepWords(d, k, p) {
    var x = k * step(d, p);
    if (d.kind !== 'ord') return K().num(x, 1) + ' ' + (d.unit || '');
    if (Math.abs(x - 0.5) < 1e-9) return 'half a level';
    var whole = Math.abs(x - Math.round(x)) < 1e-9;
    if (whole && Math.round(x) === 1) return 'one level';
    return (whole && NUM[Math.round(x)] ? NUM[Math.round(x)] : K().num(x, 1)) + ' levels';
  }
  function contexts(ex) {
    var a = [K().ctxKey(ex, false), K().ctxKey(ex, true)];
    return a.filter(function (c, i) { return a.indexOf(c) === i; });
  }
  function dialsOf(ex, ck) {
    var L = K().learner();
    if (!L || typeof L.active !== 'function') return [];
    var seen = {}, out = [];
    // all families and the live dials that have entered; then any other dial of the exercise (a record may hold it)
    L.active(ex, { ctxKey: ck, allFamilies: true }).concat(E().dials && E().dials[ex] || []).forEach(function (d) {
      if (d && !seen[d.id]) { seen[d.id] = 1; out.push(d); }
    });
    return out;
  }

  // ---- C3 measuring week
  /** {started, on, until}: on while the exercise's first week runs (no bests, milestones or marks yet). */
  function measuring(r, ex, now, p) {
    p = p || P;
    var s = obj(obj(r).start)[ex];
    if (!s || typeof s.at !== 'number') return { started: false, on: true, until: null };
    var until = s.at + p.measureDays * DAY;
    return { started: true, on: (now === undefined ? K().now() : now) < until, until: until };
  }
  /** At the end of a set (inside a store update): start the measuring week, note the set, take dial starts once the
      week is over, and set the bar for personal bests. Returns {measuring, started, bases:[dialIds]}. */
  function noteSet(r, ex, ck, now, p) {
    p = p || P;
    r.start = r.start || {}; r.base = r.base || {}; r.pbs = r.pbs || {};
    var started = false;
    if (!r.start[ex]) { r.start[ex] = { at: now, day: dayKey(now) }; started = true; }
    r.start[ex].last = Math.max(r.start[ex].last || 0, now);
    var ms = measuring(r, ex, now, p), bases = [];
    // the bar for personal bests is the best careful value so far: before a dial's start it follows every set silently
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id;
      if (r.base[key]) return;
      var c = K().claim(ex, d, ck);
      var cv = c && countTop(d) !== null && d.dir * (c.value - countTop(d)) > 0 ? countTop(d) : c && c.value;
      if (c && c.n >= p.minN && !(typeof r.pbs[key] === 'number' && r.pbs[key] >= d.dir * cv)) r.pbs[key] = round(d.dir * cv, 3);
    });
    if (ms.on) return { measuring: true, started: started, until: ms.until, bases: bases };
    var startDone = false;
    if (!r.start[ex].done) { r.start[ex].done = now; startDone = !r.start[ex].v1; }   // the week is over (1.0 players: long over)
    // Seek's Trace start (R16): the lowest ceiling finished by now
    if (ex === 'seek' && typeof r.start[ex].low0 !== 'number') { var tm = traceMeter(); if (tm) r.start[ex].low0 = typeof tm.low === 'number' ? tm.low : TRACE[0] + 3; }
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id, e = K().est(ex, d, ck);
      if (!e || e.prior || !(e.n >= p.startN) || r.base[key]) return;
      r.base[key] = { m: round(e.m, 3), s: round(e.s, 3), n: e.n, at: now };
      bases.push(d.id);
    });
    return { measuring: false, started: started, startDone: startDone, bases: bases };
  }
  function round(x, k) { var f = Math.pow(10, k || 2); return Math.round(x * f) / f; }

  // ---- R16: growth over a frozen start, read through a window of fixed size
  function markId(ck, dial, k) { return 'd:' + ck + '.' + dial + '#' + k; }
  /** A start on the careful side (shown beside today's careful value, so the two read on one scale). */
  function careful(d, b, p) { return b.m - d.dir * (p || P).z * b.s; }
  /** The SD a window of p.winN updates gives, read from the start's own: s0·√(n0 / winN), never below s0. */
  function sWin(b, p) { var n0 = b.n > 0 ? b.n : p.winN; return b.s * Math.sqrt(Math.max(1, n0 / p.winN)); }
  /** The hardest step of a dial that may count toward marks and personal bests: below its stress steps (plan D9: a pace
      of ±50 % and beyond, and the uneven talker's matching steps, are stress tests, meta.stress), else null. */
  function countTop(d) { return d && typeof d.stressFrom === 'number' ? d.stressFrom - 1 : null; }
  /** A dial's estimate as the window reads it: {m, s, n, careful, tested, value} (value: never beyond the hardest level
      heard), or null before any trial of the dial. Without a start, the estimate's own SD. */
  function windowOf(ex, d, ck, b, p) {
    p = p || P;
    var c = K().claim(ex, d, ck);
    if (!c) return null;
    var s = b ? Math.max(c.s, sWin(b, p)) : c.s, cv = c.m - d.dir * (typeof p.zw === 'number' ? p.zw : p.z) * s;
    return { m: c.m, s: s, n: c.n, careful: cv, tested: c.tested, value: d.dir * (cv - c.tested) > 0 ? c.tested : cv };
  }
  /** Growth of a dial over its start: {g (dial units, harder = +), steps, n, win} or null. z: the bound on the gain
      (default p.zg, the growth gate of rungs, masteries and Trace ceilings; step marks use p.zs). */
  function gainOf(ex, d, ck, b, p, z) {
    p = p || P;
    if (!b) return null;
    var w = windowOf(ex, d, ck, b, p);
    if (!w) return null;
    var lit = p.growth === 'literal', ref = lit ? careful(d, b, p) : b.m, zz = typeof z === 'number' ? z : p.zg;
    var g = lit ? d.dir * (w.careful - ref) : d.dir * (w.m - b.m) - zz * Math.sqrt(w.s * w.s + b.s * b.s);
    var gt = d.dir * (w.tested - ref);                        // never beyond the hardest level heard
    if (gt < g) g = gt;
    var top = countTop(d);                                    // nor into the stress steps (D9; fix-2, lead's list B)
    if (top !== null && d.dir * (top - ref) < g) g = d.dir * (top - ref);
    return { g: g, steps: g / step(d, p), n: w.n, win: w, claim: w };
  }
  function basesOf(r, ex, d) {
    return contexts(ex).map(function (ck) { var b = obj(obj(r).base)[ck + '.' + d.id]; return b && typeof b.m === 'number' ? { ck: ck, b: b } : null; }).filter(Boolean);
  }
  /** The exercise's own growth in one context: the mean, over its dials with a start, of dir·(m − m0) in steps. A dial's
      estimate can move for reasons that are not growth (a start taken before it settled, one dial absorbing what
      another did); growth of the exercise as a whole corroborates it (p.corr). */
  function exGrowth(r, ex, ck, p) {
    p = p || P;
    var sum = 0, k = 0;
    withBase(r, ex, ck).forEach(function (x) {
      var e = K().est(ex, x.d, ck);
      if (!e || e.prior || !(e.n >= p.minN)) return;
      sum += x.d.dir * (e.m - x.b.m) / step(x.d, p); k++;
    });
    return k ? sum / k : null;
  }
  /** One step of growth for dial d in context ck, corroborated by its exercise (p.corr), or null: {G}. */
  function grownIn(r, ex, d, ck, b, p) {
    var G = gainOf(ex, d, ck, b, p);
    if (!G || !(G.n >= p.minN) || G.steps < 1 - 1e-9) return null;
    if (p.corr) { var xg = exGrowth(r, ex, ck, p); if (xg === null || xg < p.corr - 1e-9) return null; }
    return G;
  }
  /** Has a dial grown at least one step over its start (in either context): the growth that lets a rung, a mastery or
      a Trace ceiling count. Returns the best {ck, G} or null. */
  function grown(r, ex, dialId, p) {
    p = p || P;
    var d = typeof dialId === 'object' ? dialId : K().dialDef(ex, dialId), best = null;
    if (!d) return null;
    basesOf(r, ex, d).forEach(function (x) {
      var G = grownIn(r, ex, d, x.ck, x.b, p);
      if (G && (!best || G.g > best.G.g)) best = { ck: x.ck, G: G };
    });
    return best;
  }
  function withBase(r, ex, ck) {
    var base = obj(obj(r).base), out = [];
    dialsOf(ex, ck).forEach(function (d) { var b = base[ck + '.' + d.id]; if (b && typeof b.m === 'number') out.push({ d: d, b: b }); });
    return out;
  }
  /** One pass of a mark on `today` (rules above). Returns true when this pass confirms it. */
  function pass(m, n, today, p) {
    m.p = (m.p || []).filter(function (dk) { var dd = dayDiff(dk, today); return dd >= 0 && dd <= p.windowDays; });
    if (m.p.indexOf(today) >= 0) return false;
    if (m.p.length && (!(n >= (m.n || 0) + p.newTrials) || dayDiff(m.p[m.p.length - 1], today) < p.gapDays)) return false;   // a later day, with new trials
    m.p.push(today); m.n = n;
    return m.p.length >= p.passes;
  }
  /** Pass a mark of an absolute kind (rung, mastery, Trace ceiling) under its class (R16): 'start' marks are confirmed
      as where you started (mk.start), 'growth' marks count. Passes count under one class only (a change clears them);
      in the measuring week passes are kept (mk.wk: the start) and nothing is confirmed. Returns true when confirmed. */
  function passAs(mk, cls, ok, n, today, now, hold, p) {
    if (mk.cls !== cls) { mk.cls = cls; mk.p = []; mk.n = 0; }
    if (!ok) return false;
    pass(mk, n, today, p);
    if (hold) { mk.wk = 1; return false; }
    if (mk.p.length < p.passes) return false;
    mk.c = now;
    if (cls === 'start') mk.start = 1;
    return true;
  }
  /** The careful claim of a dial reaches level `at` in some context, from at least minN updates (milestones.reached
      with a minimum of its own). */
  function reachedN(ex, d, at, minN) {
    return contexts(ex).some(function (ck) { var c = K().claim(ex, d, ck); return !!c && c.n >= minN && d.dir * (c.value - at) >= -1e-9; });
  }
  /** Rungs of the dial ladders in real units (milestones.js), by class (R16): a rung passed in the measuring week,
      within a frozen start's careful value or of a dial with no start yet is the start (passed when the careful claim
      reaches it, milestones.reached); a later rung counts when the window's careful value reaches it with at least
      one step of growth. */
  function checkRungs(r, ex, ck, now, p, out, hold) {
    var MS = ES.game.milestones;
    if (!MS || typeof MS.all !== 'function') return;
    var today = dayKey(now);
    MS.all().forEach(function (rg) {
      if (rg.ex !== ex) return;
      var id = 'r:' + rg.id, mk = r.marks[id], d = K().dialDef(ex, rg.dial);
      if ((mk && mk.c) || !d) return;
      var bs = basesOf(r, ex, d);
      var cls = hold || (mk && mk.wk) || !bs.length || bs.some(function (x) { return d.dir * (careful(d, x.b, p) - rg.at) >= -1e-9; }) ? 'start' : 'growth';
      var ok = cls === 'start' ? reachedN(ex, d, rg.at, p.startMinN || MS.MIN_N)
        : bs.some(function (x) { var G = grownIn(r, ex, d, x.ck, x.b, p); return !!G && d.dir * (G.win.value - rg.at) >= -1e-9; });
      if (!mk && !ok) return;
      var n = 0;
      contexts(ex).forEach(function (c) { var e = K().est(ex, d, c); if (e && !e.prior) n += e.n || 0; });
      if (!mk) mk = r.marks[id] = { kind: 'rung', ex: ex, dial: rg.dial, rung: rg.id, cls: cls, p: [], n: 0, at: now };
      if (passAs(mk, cls, ok, n, today, now, hold, p)) {
        r.badges = r.badges || {};
        if (!r.badges[rg.id]) r.badges[rg.id] = now;
        out.push(describe(id, mk));
      }
    });
  }
  // ---- Seek's Trace (plan D8; the m6-seek request 2026-12-03 18:53): its skill meter is the tracking error, from
  // ES.ex.seek.meter() (js/ex/seek.js) — {boards, finished, ceil, low, recent, yard:[m], yardFirst, yardNow, yardN}.
  // Marks: a board finished with the voice at most L dB on its path (the ratchet's ceiling), confirmed on two days; and
  // the yardstick boards' tracking error (fixed +6 dB, three corners) falling by steps of TRACE_YARD of the first. R16:
  // ceilings at or above the lowest one finished by the end of Seek's measuring week (start.seek.low0) are the start; a
  // lower one counts only while the yardstick boards show at least one step of drop (the Trace's growth).
  var TRACE = [6, 3, 0, -3, -6, -9, -12, -15, -18], TRACE_YARD = 0.15;
  function traceMeter() {
    var S = ES.ex && ES.ex.seek;
    try { var m = S && typeof S.meter === 'function' ? S.meter() : null; return m && m.boards > 0 ? m : null; } catch (e) { return null; }
  }
  function sdOf(a) { if (a.length < 2) return 0; var mu = a.reduce(function (x, y) { return x + y; }, 0) / a.length; return Math.sqrt(a.reduce(function (s, x) { return s + (x - mu) * (x - mu); }, 0) / (a.length - 1)); }
  // first = the mean of the first two yardstick boards, now = of the last two; their difference read on the careful side
  // with the boards' own spread inside each pair (at least 0.1 m: two boards say little about it)
  function traceYardDrop(m) {
    var y = m && Array.isArray(m.yard) ? m.yard.filter(function (x) { return typeof x === 'number' && isFinite(x); }) : [];
    if (y.length < 4) return null;
    var a = y.slice(0, 2), b = y.slice(-2), first = (a[0] + a[1]) / 2, now = (b[0] + b[1]) / 2;
    var sd = Math.max(0.1, Math.sqrt((sdOf(a) * sdOf(a) + sdOf(b) * sdOf(b)) / 2));
    return { first: first, now: now, careful: first - now - K().Z * sd, n: y.length };
  }
  /** A set's answers that may count (ruling R14 c): not set aside, not "not there", and not answerable from memory. */
  function counts(x) { return !!x && !x.aside && !x.notThere && x.memoryPossible !== true; }
  function checkTrace(r, now, p, out, hold, results) {
    var m = traceMeter(), today = dayKey(now), fin = (results || []).filter(function (x) { return counts(x) && x.focus === 'ceil' && x.correct && typeof x.level === 'number'; });
    var low = fin.length ? Math.min.apply(null, fin.map(function (x) { return x.level; })) : null, n = m ? m.finished : fin.length;
    var yd = traceYardDrop(m), grew = !!(yd && yd.first > 0 && yd.careful >= TRACE_YARD * yd.first - 1e-9), low0 = obj(obj(r.start).seek).low0;
    if (low !== null) TRACE.forEach(function (L) {
      var id = 't:seek@' + L, mm = r.marks[id];
      if ((mm && mm.c) || low > L + 1e-9) return;
      var cls = hold || (mm && mm.wk) || typeof low0 !== 'number' || L >= low0 - 1e-9 ? 'start' : 'growth';
      if (!mm) mm = r.marks[id] = { kind: 'trace', ex: 'seek', at: now, ceil: L, cls: cls, p: [], n: 0 };
      if (passAs(mm, cls, cls === 'start' || grew, n, today, now, hold, p)) out.push(describe(id, mm));
    });
    if (hold || !yd || !(yd.first > 0)) return;
    for (var k = 1; k <= Math.min(5, Math.floor(yd.careful / (TRACE_YARD * yd.first) + 1e-9)); k++) {
      var id = 'ty:seek#' + k, mk = r.marks[id];
      if (mk && mk.c) continue;
      if (!mk) mk = r.marks[id] = { kind: 'traceyard', ex: 'seek', at: now, k: k, p: [], n: 0 };
      if (pass(mk, m ? m.yardN : 0, today, p)) { mk.c = now; out.push(describe(id, mk)); }
    }
  }
  /** Pass and confirm marks after a set of ex (inside a store update). o = {results} (the set's answered trials).
      Returns the newly confirmed marks, the start's ones flagged `start` (record.js shows them apart). */
  function check(r, ex, ck, now, p, o) {
    p = p || P;
    r.marks = r.marks || {};
    var out = [], today = dayKey(now), hold = measuring(r, ex, now, p).on;
    if (p.rungs !== 0) checkRungs(r, ex, ck, now, p, out, hold);
    if (ex === 'seek') checkTrace(r, now, p, out, hold, o && o.results);
    if (hold) return out;
    withBase(r, ex, ck).forEach(function (x) {
      var G = gainOf(ex, x.d, ck, x.b, p, p.zs);
      if (!G || G.n < p.minN) return;
      var kmax = Math.min(20, Math.floor(G.steps + 1e-9));
      for (var k = 1; k <= kmax; k++) {
        var id = markId(ck, x.d.id, k), m = r.marks[id];
        if (m && m.c) continue;
        if (!m) m = r.marks[id] = { kind: 'dial', ex: ex, ck: ck, dial: x.d.id, k: k, p: [], n: 0, at: now };
        if (pass(m, G.n, today, p)) { m.c = now; out.push(describe(id, m)); }
      }
    });
    return out;
  }
  /** A mark in words: {id, kind, ex, name, text, start}. */
  function describe(id, m) {
    var o = describe0(id, m || {});
    if (m && m.start) o.start = true;
    return o;
  }
  function describe0(id, m) {
    if (m.kind === 'dial') {
      var d = K().dialDef(m.ex, m.dial);
      var label = d ? d.label : m.dial, hp = String(m.ck || '').indexOf('@hp') > 0 ? ' (headphones)' : '';
      return { id: id, kind: 'dial', ex: m.ex, dial: m.dial, k: m.k, at: m.c || 0,
        name: exName(m.ex) + ' · ' + label + hp, text: label + hp + ': ' + (d ? stepWords(d, m.k) : m.k) + ' beyond your start' };
    }
    if (m.kind === 'rung') {
      var MS = ES.game.milestones, all = MS ? MS.all() : [], rg = all.filter(function (x) { return x.id === m.rung; })[0];
      return { id: id, kind: 'rung', ex: m.ex, dial: m.dial, at: m.c || 0, name: rg ? rg.name : m.rung, text: rg ? rg.text : '' };
    }
    if (m.kind === 'trace') return { id: id, kind: 'trace', ex: 'seek', at: m.c || 0, name: 'Seek · Trace at ' + K().fmtDb(m.ceil),
      text: 'Trace: a board finished with the voice at ' + K().fmtDb(m.ceil) + ' on its path' };
    if (m.kind === 'traceyard') return { id: id, kind: 'traceyard', ex: 'seek', at: m.c || 0, name: 'Seek · Trace yardstick',
      text: 'Trace yardstick: tracking error ' + Math.round(m.k * TRACE_YARD * 100) + ' % below your first (careful)' };
    var Y = ES.game.yardstick, R = ES.game.recap;
    if (m.kind === 'yard' && Y && Y.describeMark) return Y.describeMark(id, m);
    if ((m.kind === 'venue' || m.kind === 'encore') && R && R.describeMark) return R.describeMark(id, m);
    return { id: id, kind: m.kind || 'mark', ex: m.ex || null, at: m.c || 0, name: m.name || id, text: m.text || '' };
  }
  function exOfMark(m) {
    if (m.ex) return m.ex;
    var V = m.venue && ES.game.data ? ES.game.data.venue(m.venue) : null;
    return V ? V.head.ex : null;
  }
  /** Does a confirmed mark count toward the level (R16: the start's marks do not)? */
  function counted(m) { return !!m && typeof m.c === 'number' && !m.start; }
  function listOf(r, pred) {
    var ms = obj(obj(r).marks);
    return Object.keys(ms).filter(function (id) { return pred(ms[id]); })
      .map(function (id) { var x = describe(id, ms[id]); x.at = ms[id].c; x.ex = x.ex || exOfMark(ms[id]); return x; })
      .sort(function (a, b) { return b.at - a.at; });
  }
  /** Confirmed marks that count, newest first: [{id, kind, ex, name, text, at}]. */
  function confirmed(r) { return listOf(r, counted); }
  /** Where you started (R16): the start's confirmed marks, newest first; shown, never counted. */
  function startMarks(r) { return listOf(r, function (m) { return !!m && typeof m.c === 'number' && !!m.start; }); }

  /** The Earshot level: {level, band, byFamily:{ex:n}, away:{ex:weeks}, marks, started}. */
  function level(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var list = confirmed(r), by = {}, L = list.length, st = obj(r.start), away = {}, s2 = P.bandBase * P.bandBase;
    list.forEach(function (m) { var f = m.ex || '_'; by[f] = (by[f] || 0) + 1; });
    Object.keys(by).forEach(function (f) {
      var last = st[f] && st[f].last ? st[f].last : 0, wk = last ? Math.max(0, (now - last) / DAY - P.graceDays) / 7 : 0;
      away[f] = Math.round(wk * 10) / 10;
      s2 += (by[f] / L) * wk;
    });
    var band = L ? Math.min(L, Math.round(Math.sqrt(s2))) : 0;
    return { level: L, band: band, byFamily: by, away: away, marks: list, started: startMarks(r).length };
  }

  /** Skill meters (C2), one per family: {ex, name, started, measuring, until, marks, pending, next, starts}. next:
      the closest unconfirmed mark {dial, label, k, frac, goal, startText, nowText, pending}. */
  function meters(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var mb = obj(r.mbest);
    return meters0(r, now).map(function (o) {
      var b = mb[o.ex], n = o.next;
      if (n && b && b.key === nextKey(n) && !n.pending && b.frac > n.frac + 1e-9) { n.frac = b.frac; n.held = true; }
      return o;
    });
  }
  function meters0(r, now, only) {
    var lv = level(r, now), ms = obj(r.marks);
    return families().filter(function (ex) { return !only || ex === only; }).map(function (ex) {
      var mm = measuring(r, ex, now), o = { ex: ex, name: exName(ex), started: mm.started, measuring: mm.started && mm.on, until: mm.until,
        marks: lv.byFamily[ex] || 0, pending: 0, next: null, starts: 0 };
      if (!mm.started || mm.on) return o;
      var best = null;
      contexts(ex).forEach(function (ck) {
        withBase(r, ex, ck).forEach(function (x) {
          o.starts++;
          var G = gainOf(ex, x.d, ck, x.b, P, P.zs), kc = 0, pend = false;
          while (ms[markId(ck, x.d.id, kc + 1)] && ms[markId(ck, x.d.id, kc + 1)].c) kc++;
          var nx = ms[markId(ck, x.d.id, kc + 1)], tp = countTop(x.d);
          // no next mark that lies in the dial's stress steps (D9): it could never be passed
          if (tp !== null && (kc + 1) * step(x.d) > x.d.dir * (tp - x.b.m) + 1e-9) return;
          if (nx && nx.p && nx.p.length) { pend = true; o.pending++; }
          var frac = G ? Math.max(0, Math.min(1, G.steps - kc)) : 0;
          var cand = { ck: ck, dial: x.d.id, label: x.d.label + (ck.indexOf('@hp') > 0 ? ' (headphones)' : ''), k: kc + 1, frac: pend ? 1 : frac, pending: pend,
            goal: stepWords(x.d, kc + 1) + ' beyond your start', startText: K().levelText(ex, x.d, careful(x.d, x.b)),
            nowText: G ? K().levelText(ex, x.d, G.win.value) : null, n: G ? G.n : 0 };
          if (!best || cand.frac > best.frac + 1e-9 || (Math.abs(cand.frac - best.frac) < 1e-9 && cand.n > best.n)) best = cand;
        });
      });
      // the next rung of each dial's ladder beyond the start (C1, R16), measured on the same careful scale
      var cands = rungCands(r, ex, ms);
      if (ex === 'seek') { o.trace = traceMeter(); var tc = traceCand(o.trace, ms, obj(obj(r.start).seek).low0); if (tc) cands = [tc]; }   // Seek's meter is the Trace (D8)
      cands.forEach(function (cand) { if (!best || cand.frac > best.frac + 1e-9 || (Math.abs(cand.frac - best.frac) < 1e-9 && cand.n > best.n)) best = cand; });
      o.next = best;
      return o;
    });
  }
  // ---- the bar never goes back without a mark (RV11-play P17): the fullest it has been toward the same next mark is
  // kept (record.js after each learning set) and shown, "held", when today's estimate reads lower
  function nextKey(n) { return n ? (n.rung || (n.ck + '.' + n.dial + '#' + n.k)) : null; }
  function noteMeter(r, ex, now) {
    var m = meters0(r, now, ex)[0], k = m && nextKey(m.next);
    if (!k) return;
    r.mbest = r.mbest || {};
    var b = r.mbest[ex];
    if (!b || b.key !== k || m.next.frac > b.frac + 1e-9) r.mbest[ex] = { key: k, frac: round(m.next.frac, 3), at: now };
  }
  /** Seek: the next Trace ceiling below the start's lowest (R16), the bar from the last confirmed one (or the start). */
  function traceCand(m, ms, low0) {
    if (!m) return null;
    var prev = typeof low0 === 'number' ? Math.min(9, low0) : 9, nx = null;
    for (var i = 0; i < TRACE.length; i++) {
      var L = TRACE[i], x = ms['t:seek@' + L];
      if (typeof low0 === 'number' && L >= low0 - 1e-9) continue;      // the start's ceilings
      if (x && x.c) { prev = L; continue; }
      nx = L; break;
    }
    if (nx === null) return null;
    var pm = ms['t:seek@' + nx], pend = !!(pm && pm.cls === 'growth' && pm.p && pm.p.length), low = typeof m.low === 'number' ? m.low : null;
    var frac = pend ? 1 : low === null ? 0 : Math.max(0, Math.min(1, (prev - low) / Math.max(1e-6, prev - nx)));
    return { ck: 'seek', dial: 'ceil', label: 'Trace at ' + K().fmtDb(nx), k: 0, frac: frac, pending: pend, rung: 't:seek@' + nx,
      goal: 'finish a board with the voice at ' + K().fmtDb(nx) + ' on its path while your yardstick boards show a drop', startText: typeof low0 === 'number' ? K().fmtDb(low0) + ' finished' : null,
      nowText: low === null ? null : K().fmtDb(low) + ' finished', n: m.finished };
  }
  /** Next-rung candidates of a family (R16): per dial with a start, the first rung beyond the start's careful value not
      confirmed; the bar runs from the last rung confirmed (or the start's careful value) to that rung, or to one step
      of growth beyond the start when that is further: both are needed. */
  function rungCands(r, ex, ms) {
    var MS = ES.game.milestones, out = [], byDial = {};
    if (!MS) return out;
    MS.all().forEach(function (rg) { if (rg.ex === ex) (byDial[rg.dial] = byDial[rg.dial] || []).push(rg); });
    Object.keys(byDial).forEach(function (id) {
      var d = K().dialDef(ex, id), best = null;
      if (!d) return;
      basesOf(r, ex, d).forEach(function (x) {
        var w = windowOf(ex, d, x.ck, x.b);
        if (w && w.n >= P.minN && (!best || d.dir * (careful(d, x.b) - careful(d, best.b)) > 0)) best = { ck: x.ck, b: x.b, w: w };
      });
      if (!best) return;
      var c0 = careful(d, best.b), us = d.dir * c0, u0 = us, nx = null;
      for (var i = 0; i < byDial[id].length; i++) {
        var rg = byDial[id][i], m = ms['r:' + rg.id];
        if (m && m.c) { u0 = Math.max(u0, d.dir * rg.at); continue; }  // the bar starts at the last rung confirmed
        if (d.dir * rg.at <= us + 1e-9) continue;                        // the start's rungs
        nx = rg; break;
      }
      if (!nx) return;
      var u1 = Math.max(d.dir * nx.at, us + step(d)), uc = d.dir * best.w.value;
      if (u1 - u0 < 1e-6) u0 = us;
      var pm = ms['r:' + nx.id], pend = !!(pm && pm.cls === 'growth' && pm.p && pm.p.length);
      var frac = pend ? 1 : Math.max(0, Math.min(1, (uc - u0) / Math.max(1e-6, u1 - u0)));
      out.push({ ck: best.ck, dial: id, label: nx.name, k: 0, frac: frac, pending: pend, rung: nx.id, goal: nx.text.replace(/, about 7 times in 10\.?$/, '').replace(/\.$/, ''),
        startText: K().levelText(ex, d, c0), nowText: K().levelText(ex, d, best.w.value), n: best.w.n });
    });
    return out;
  }

  /** C3 personal bests for a finished set (inside a store update): [{dial, m}] on the careful value, or [] in the
      measuring week, for partial and fixed-item sets. Updates r.pbs. */
  function bests(r, entry, ex, ck, now, p) {
    p = p || P;
    r.pbs = r.pbs || {};
    if (!entry || entry.partial || entry.learn === false || measuring(r, ex, now, p).on) return [];
    var foci = !p.pbMain && entry.foci && typeof entry.foci === 'object' ? Object.keys(entry.foci) : entry.focus ? [entry.focus] : [], out = [];
    foci.forEach(function (id) {
      var d = K().dialDef(ex, id);
      if (!d) return;
      var key = ck + '.' + id, c = K().claim(ex, d, ck);
      if (!c || c.n < p.minN || !(r.base && r.base[key])) return;           // bests start with the dial's start (noteSet)
      var top = countTop(d), v = top !== null && d.dir * (c.value - top) > 0 ? top : c.value;   // stress steps set no best (D9)
      var u = d.dir * v, best = r.pbs[key];
      if (typeof best !== 'number') { r.pbs[key] = round(u, 3); return; }
      var better = d.kind === 'ord' ? (p.pbOrd > 0 ? u >= best + p.pbOrd - 1e-9 : Math.floor(u + 1e-9) > Math.floor(best + 1e-9)) : u >= best + p.pbDb - 1e-9;
      if (better) { r.pbs[key] = round(u, 3); out.push({ dial: id, m: round(v, 2), careful: true }); }
    });
    return out;
  }

  // ---- C2 "how sure were you?" (Long & Aleven 2013: confidence prompts beside skill bars helped weaker learners,
  // R8 §2.2): at most one tap a session (record.js), in about one session in three, compared with the measured result.
  // The tap asks how sure the answers felt during the set (the score is already on the screen), then sets the feeling
  // beside the measured result. Each answer stands for a chance of being right.
  var GUESS = [['Mostly guessing', 0.4], ['Unsure', 0.55], ['Fairly sure', 0.75], ['Very sure', 0.9]];
  var sure = {
    GUESS: GUESS,
    due: function (sid) { var h = ES.core && ES.core.hash ? ES.core.hash('sure:' + sid) : 0; return h % 3 === 0; },
    /** Record a tap (inside a store update) and say how it compares: {diff, text}. */
    record: function (r, o) {
      var g = +o.guess, pr = Math.max(0, Math.min(1, +o.prop || 0));
      r.sure = (Array.isArray(r.sure) ? r.sure : []).concat([[o.at || K().now(), o.ex || '', round(g, 2), round(pr, 3)]]).slice(-60);
      return sure.say(g, pr);
    },
    say: function (g, pr) {
      var d = g - pr, pct = Math.round(pr * 100) + ' %', lab = (GUESS.filter(function (x) { return x[1] === g; })[0] || ['Unsure'])[0].toLowerCase();
      var felt = 'You felt ' + lab + ' and got ' + pct + ' right';
      return { diff: d, text: Math.abs(d) <= 0.15 ? felt + ': your feeling matched your ear.'
        : d > 0 ? felt + ': less than it felt. In noise a near miss can feel like a hit; the replay with the words shows which.'
        : felt + ': more than it felt. Your ear is ahead of your confidence.' };
    },
    /** Over the taps so far: {n, bias} (felt − result, mean). */
    summary: function (r) {
      var a = Array.isArray(obj(r).sure) ? r.sure : [];
      if (!a.length) return { n: 0, bias: 0 };
      return { n: a.length, bias: round(a.reduce(function (s, x) { return s + (x[2] - x[3]); }, 0) / a.length, 2) };
    }
  };
  ES.game.sure = sure;

  ES.game.marks = { P: P, DAY: DAY, TRACE: TRACE, families: families, step: step, stepWords: stepWords, measuring: measuring, noteSet: noteSet, check: check, pass: pass,
    passAs: passAs, traceMeter: traceMeter, traceYardDrop: traceYardDrop, careful: careful, windowOf: windowOf, grown: grown, counts: counts, counted: counted,
    gainOf: gainOf, countTop: countTop, markId: markId, describe: describe, confirmed: confirmed, startMarks: startMarks, level: level, meters: meters, rungCands: rungCands, bests: bests,
    exGrowth: exGrowth, noteMeter: noteMeter, dayKey: dayKey, contexts: contexts };
})(typeof window !== 'undefined' ? window : globalThis);
