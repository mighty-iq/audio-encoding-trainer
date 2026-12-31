/* ES.game.marks — the rungs a player has shown and the Earshot level (plan C1), the first week and personal bests (C3), and
   since 1.3 one plain rule (plan S3, RV13-contracts K7, K14, K22). Pure; loads in Node with the engine.
   - A rung (milestones.js: a step of a dial's ladder) counts as soon as the careful reading of the exercise's recent scored
     trials passes it once: the window's estimate (window.js) moved to the easy side, never beyond the hardest level heard: by
     P.zw SDs in an exercise's first P.lateDays days (2.58: the one-sided 99.5 % bound), by P.zLate after them (3.09: 99.9 %).
     Every evening is one more look, and a lucky one counts for good: with 2.58 throughout, 3 of 14 simulated players held a
     rung their hearing does not support by day 180. No second day, no measuring week. A harder rung carries the easier ones
     of its dial. Venue masteries and encores (recap.js) and Seek's Trace ceilings follow the same rule: one pass, no week.
     Never taken away. Price, simulated (docs/research/v1.3/R22-speed.md §6; tests/unit/game-rungs.mjs): see above.
   - The level is the number of rungs shown. It says what a player has shown so far, so it also climbs while new exercises
     and conditions are tried; it makes no claim of growth (ruling R16, second amendment: that is the Lab's).
   - What the level counted in an earlier version stays counted: a mark of 1.2.1 counts with every easier rung of the finer
     ladder (tally), whatever the record looks like, so a level never falls on an update, an import or a merge.
   - The first week (C3, K7): for P.weekDays from an exercise's first scored set its dial starts (base) wait, and with them
     personal bests, surprise firsts, the first yardstick and Wild Night (anyWeekOver). No screen calls it measuring.
   - The ± band is Glicko-style: a break widens it, it never lowers the number: band = √(1 + Σ over exercises of (its share
     of the level) × (weeks since it was last trained, beyond a grace week)), rounded, at most the level (R8 §2.3; Whitton
     2017 saw a game's transfer gone about two months after play stopped, R10 §4). It stays in the values, no screen shows it.
   - Personal bests (C3): only on the careful value (core.claim), only after the first week, only for the set's main dial,
     and only when it beats the best careful value so far by P.pbDb (2 dB) or P.pbOrd (one whole level).
   - The first firm reading of each dial is kept (first) for "Hear the difference" (S5, contrast.js).
   Record (game v7): start[ex] = {at, day, last, done}; base, first['ck.dial'] = {m, s, n, at}; marks[id] = {kind, ex, dial,
   rung | venue | ceil, at, c}; west, gbuf (window.js); tb (Trace boards); pbs['ck.dial']; mbest[ex] (next's bar). Marks of
   earlier rules (step marks 'd:', growth 'g:', yardsticks 'y:') and passes that waited for a second day stay in the record
   and are not counted. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  // Parameters in one place. zLate, lateDays: tests/unit/game-rungs.mjs (numbers in the header). zw: R22 §6 (99 % left 3 of 76 simulated players with a rung their hearing does not support,
  // 99.5 % 1 of 48). weekDays, startN, pb*: 1.1's C3. firstN: assumption (see contrast.js, where it is measured).
  var P = { weekDays: 7, startN: 50, minN: 6, stepDb: 1.5, stepOrd: 0.5, z: 1.28, zw: 2.58, zLate: 3.09, lateDays: 14, bandBase: 1, graceDays: 7,
    pbDb: 2, pbOrd: 1, pbMain: 1, venueDb: 3, traceN: 12, traceFin: 2, traceShare: 0.6, firstN: 30 };
  var COUNTED = { rung: 1, venue: 1, encore: 1, trace: 1 };

  function K() { return ES.game.core; }
  function MS() { return ES.game.milestones; }
  function E() { return ES.engine || {}; }
  function dayKey(t) { return ES.game.migrate ? ES.game.migrate.dayKey(t) : new Date(t).toISOString().slice(0, 10); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  function round(x, k) { var f = Math.pow(10, k || 2); return Math.round(x * f) / f; }
  /** Exercises with rungs: every exercise with dials (new ones join by themselves). */
  function families() {
    var D = E().dials || {}, list = E().exercises || Object.keys(D);
    return list.filter(function (ex) { return (D[ex] || []).length > 0; });
  }
  /** A small step of a dial (1.5 dB, half a level): how far past its start a surprise first must lie. */
  function step(d, p) { p = p || P; return d.kind === 'ord' ? p.stepOrd : d.unit === 'dB' ? p.stepDb : (d.step || 1) * 6; }
  /** k steps in words, at the real step size: "1.5 dB", "half a level", "one level" (marks of earlier rules read with it). */
  function stepWords(d, k, p) {
    var x = k * step(d, p), NUM = ES.game.words.NUM;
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
    L.active(ex, { ctxKey: ck, allFamilies: true }).concat(E().dials && E().dials[ex] || []).forEach(function (d) {
      if (d && !seen[d.id]) { seen[d.id] = 1; out.push(d); }
    });
    return out;
  }
  /** The hardest step of a dial that may count toward personal bests: below its stress steps (plan D9), else null. */
  function countTop(d) { return d && typeof d.stressFrom === 'number' ? d.stressFrom - 1 : null; }

  // ---- the first week of an exercise (C3; K7)
  /** {started, on, until}: on while the exercise's first week runs. */
  function firstWeek(r, ex, now, p) {
    p = p || P;
    var s = obj(obj(r).start)[ex];
    if (!s || typeof s.at !== 'number') return { started: false, on: true, until: null };
    var until = s.at + p.weekDays * DAY;
    return { started: true, on: (now === undefined ? K().now() : now) < until, until: until };
  }
  /** Is some exercise's first week over (Wild Night's opening)? {over, until: the first end still to come}. */
  function anyWeekOver(r, now, p) {
    p = p || P; now = now === undefined ? K().now() : now;
    var st = obj(obj(r).start), over = false, until = null;
    Object.keys(st).forEach(function (ex) {
      var s = st[ex]; if (!s || typeof s.at !== 'number') return;
      var u = s.at + p.weekDays * DAY;
      if (s.v1 || s.done || now >= u) over = true; else if (until === null || u < until) until = u;
    });
    return { over: over, until: over ? null : until };
  }
  /** At the end of a set (inside a store update): start the exercise's first week, note the set, take dial starts once the
      week is over, and set the bar for personal bests. Returns {week, until, bases}. */
  function noteSet(r, ex, ck, now, p) {
    p = p || P;
    r.start = r.start || {}; r.base = r.base || {}; r.pbs = r.pbs || {};
    if (!r.start[ex]) r.start[ex] = { at: now, day: dayKey(now) };
    r.start[ex].last = Math.max(r.start[ex].last || 0, now);
    var wk = firstWeek(r, ex, now, p), bases = [];
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id;
      if (r.base[key]) return;
      var c = K().claim(ex, d, ck);
      var cv = c && countTop(d) !== null && d.dir * (c.value - countTop(d)) > 0 ? countTop(d) : c && c.value;
      if (c && c.n >= p.minN && !(typeof r.pbs[key] === 'number' && r.pbs[key] >= d.dir * cv)) r.pbs[key] = round(d.dir * cv, 3);
    });
    if (wk.on) return { week: true, until: wk.until, bases: bases };
    if (!r.start[ex].done) r.start[ex].done = now;
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id, e = K().est(ex, d, ck);
      if (!e || e.prior || !(e.n >= p.startN) || r.base[key]) return;
      r.base[key] = { m: round(e.m, 3), s: round(e.s, 3), n: e.n, at: now };
      bases.push(d.id);
    });
    return { week: false, until: null, bases: bases };
  }
  /** The first firm reading of each dial (inside a store update, after window.onSet): the window's estimate once it holds
      P.firstN trials that pushed the dial. Never replaced. */
  function noteFirst(r, ex, now, p) {
    p = p || P;
    r.first = r.first || {};
    var d = obj(obj(obj(r).west)[ex]).d || {};
    Object.keys(d).forEach(function (key) { var w = d[key]; if (!r.first[key] && w && w.n >= p.firstN) r.first[key] = { m: w.m, s: w.s, n: w.n, at: now }; });
  }

  // ---- the careful reading
  /** The bound of an exercise's rungs at a time: P.zw in its first P.lateDays days, P.zLate after them. */
  function zOf(r, ex, now, p) {
    p = p || P;
    var s = obj(obj(r).start)[ex];
    return p.zLate && s && (s.v1 || typeof s.at !== 'number' || (now === undefined ? K().now() : now) >= s.at + p.lateDays * DAY) ? p.zLate : p.zw;
  }
  /** The hardest level of a dial in the window's own answers, or null. */
  function inWindow(r, ex, d) {
    var rows = obj(obj(r).gbuf)[ex], h = null;
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      var x = Array.isArray(row) && row[3] === d.id ? obj(row[2])[d.id] : null;
      if (typeof x === 'number' && (h === null || d.dir * (x - h) > 0)) h = x;
    });
    return h;
  }
  /** What the recent answers of an exercise show of a dial: the window's estimate moved zOf SDs to the easy side, the better
      of its contexts (Crowd with and without headphones), never beyond the hardest level heard: {value, n: the answers that
      pushed the dial, heard} or null without enough of them. r.west[ex].d = {'ck.dial': {m, s, n}} (window.js); own: only the
      window's own answers count as heard (a record without its trial log: absorb). */
  function reading(r, ex, d, p, own, now) {
    p = p || P;
    var z = zOf(r, ex, now, p), wd = obj(obj(obj(obj(r).west)[ex]).d), best = null, h = inWindow(r, ex, d), t = own ? null : K().testedMax(ex, d.id);
    if (t !== null && (h === null || d.dir * (t - h) > 0)) h = t;
    Object.keys(wd).forEach(function (key) {
      var w = wd[key];
      if (key.slice(key.lastIndexOf('.') + 1) !== d.id || !w || !(w.n >= p.minN) || typeof w.m !== 'number' || typeof w.s !== 'number') return;
      var c = w.m - d.dir * z * w.s;
      if (best === null || d.dir * (c - best.value) > 0) best = { value: c, n: w.n, heard: h };
    });
    if (best && h !== null && d.dir * (best.value - h) > 0) best.value = h;
    return best;
  }

  // ---- what counts
  function counted(m) { return !!m && typeof m.c === 'number' && !!COUNTED[m.kind]; }
  function exOfMark(m) {
    if (m.ex) return m.ex;
    var V = m.venue && ES.game.data ? ES.game.data.venue(m.venue) : null;
    return V ? V.head.ex : null;
  }
  // Seek's Trace (plan D8): ceilings in dB, the lower the harder
  var TRACE = [6, 3, 0, -3, -6, -9, -12, -15, -18];
  /** A ladder's rungs that the marks on it carry: every rung at or below the hardest mark, with the time it was first shown
      (the earliest mark at least as hard). marks: [{id, at, c}], rungs: [{id, at}], dir: which way is harder. Marks that stand
      on no rung of this build's ladder count for themselves. */
  function carried(marks, rungs, dir) {
    var out = [], on = {};
    rungs.forEach(function (rg) {
      on[rg.id] = 1;
      var c = null;
      marks.forEach(function (m) { if (dir * (m.at - rg.at) >= -1e-9 && (c === null || m.c < c)) c = m.c; });
      if (c !== null) out.push({ id: rg.id, at: rg.at, c: c });
    });
    marks.forEach(function (m) { if (!on[m.id]) out.push({ id: m.id, at: m.at, c: m.c }); });
    return out;
  }
  /** Everything the level counts: [{id, kind, ex, dial, at, c}] (at: the rung's level, c: when it was first shown). */
  function tally(r) {
    var ms = obj(obj(r).marks), out = [], by = {}, trace = [];
    Object.keys(ms).forEach(function (id) {
      var m = ms[id];
      if (!counted(m)) return;
      if (m.kind === 'trace') { trace.push({ id: id, at: m.ceil, c: m.c }); return; }
      if (m.kind !== 'rung') { out.push({ id: id, kind: m.kind, ex: exOfMark(m), dial: null, at: null, c: m.c, venue: m.venue }); return; }
      var i = String(m.rung).lastIndexOf('@'), at = i > 0 ? parseFloat(String(m.rung).slice(i + 1)) : NaN, key = m.ex + '.' + m.dial;
      (by[key] = by[key] || { ex: m.ex, dial: m.dial, marks: [] }).marks.push({ id: id, at: isFinite(at) ? at : 0, c: m.c });
    });
    Object.keys(by).forEach(function (key) {
      var b = by[key], d = K().dialDef(b.ex, b.dial), lad = d && MS() ? MS().laddersOf(b.ex).filter(function (l) { return l.dial === b.dial; })[0] : null;
      carried(b.marks, lad ? lad.rungs.map(function (rg) { return { id: 'r:' + rg.id, at: rg.at }; }) : [], d ? d.dir : 1)
        .forEach(function (x) { out.push({ id: x.id, kind: 'rung', ex: b.ex, dial: b.dial, at: x.at, c: x.c }); });
    });
    if (trace.length) carried(trace, TRACE.map(function (L) { return { id: 't:seek@' + L, at: L }; }), -1).forEach(function (x) { out.push({ id: x.id, kind: 'trace', ex: 'seek', dial: 'ceil', at: x.at, c: x.c }); });
    return out;
  }
  /** The hardest rung shown on each dial: {'ex.dial': its level}. */
  function tops(list) {
    var top = {};
    list.forEach(function (x) {
      if (x.kind !== 'rung' && x.kind !== 'trace') return;
      var key = x.ex + '.' + x.dial, d = x.kind === 'trace' ? { dir: -1 } : K().dialDef(x.ex, x.dial) || { dir: 1 };
      if (top[key] === undefined || d.dir * (x.at - top[key]) > 0) top[key] = x.at;
    });
    return top;
  }

  // ---- new rungs
  /** Every rung of ex that the careful reading passes and no mark carries yet is counted; returns their marks' ids. */
  function passRungs(r, ex, now, p, own) {
    var out = [];
    if (!MS()) return out;
    var top = tops(tally(r));
    MS().laddersOf(ex).forEach(function (lad) {
      var d = K().dialDef(ex, lad.dial), v = d ? reading(r, ex, d, p, own, now) : null, t = top[ex + '.' + lad.dial];
      if (!v || v.heard === null) return;
      lad.rungs.forEach(function (rg) {
        if (d.dir * (v.value - rg.at) < -1e-9 || (t !== undefined && d.dir * (rg.at - t) <= 1e-9)) return;
        r.marks['r:' + rg.id] = { kind: 'rung', ex: ex, dial: lad.dial, rung: rg.id, at: now, c: now };
        out.push('r:' + rg.id);
      });
    });
    return out;
  }
  /** The rungs that a record's stored window shows already, counted when it comes to 1.3 (migrate.js: before the store and the
      learner are there), at the time of the window. Returns how many. */
  function absorb(r, p) {
    var n = 0;
    r.marks = r.marks || {};
    families().forEach(function (ex) { var w = obj(obj(r.west)[ex]); if (w.d && typeof w.at === 'number') n += passRungs(r, ex, w.at, p || P, true).length; });
    return n;
  }
  // Trace's rungs are ceilings: in the last P.traceN boards (the set's results, game.tb), at least P.traceFin finished with the
  // voice at most L dB on the path, and at least P.traceShare of the boards played there finished: a fixed window, so a
  // lucky board among many does not make one.
  /** A set's answers that may count (ruling R14 c): not set aside, not "not there", and not answerable from memory. */
  function counts(x) { return !!x && !x.aside && !x.notThere && x.memoryPossible !== true; }
  function checkTrace(r, now, p, results) {
    var boards = (results || []).filter(function (x) { return counts(x) && x.focus === 'ceil' && typeof x.level === 'number'; }), out = [];
    r.tb = (Array.isArray(r.tb) ? r.tb : []).concat(boards.map(function (x) { return [now, x.level, x.correct ? 1 : 0]; })).slice(-p.traceN);
    if (!boards.length) return out;
    r.tbn = (r.tbn || 0) + boards.length;
    var top = tops(tally(r))['seek.ceil'], best = null;
    TRACE.forEach(function (L) {
      var at = r.tb.filter(function (b) { return b[1] <= L + 1e-9; }), fin = at.filter(function (b) { return b[2]; }).length;
      if (fin >= p.traceFin && fin / at.length >= p.traceShare - 1e-9) best = L;           // the hardest one the boards show
    });
    TRACE.forEach(function (L) {
      if (best === null || L < best || (top !== undefined && L >= top)) return;
      r.marks['t:seek@' + L] = { kind: 'trace', ex: 'seek', ceil: L, at: now, c: now };
      out.push(describe('t:seek@' + L, r.marks['t:seek@' + L]));
    });
    return out;
  }
  function traceMeter() {
    var S = ES.ex && ES.ex.seek;
    try { var m = S && typeof S.meter === 'function' ? S.meter() : null; return m && m.boards > 0 ? m : null; } catch (e) { return null; }
  }
  /** The rungs a set of ex has shown for the first time (inside a store update, after window.onSet), as descriptions,
      easiest first per dial. o = {results}. */
  function check(r, ex, ck, now, p, o) {
    p = p || P;
    r.marks = r.marks || {};
    return passRungs(r, ex, now, p).map(function (id) { return describe(id, r.marks[id]); }).concat(ex === 'seek' ? checkTrace(r, now, p, o && o.results) : []);
  }

  /** A mark in words: {id, kind, ex, dial, name, words, text, at, own}. */
  function describe(id, m) {
    m = m || {};
    if (m.kind === 'rung') {
      var rg = MS() ? MS().rung(m.rung || String(id).replace(/^r:/, '')) : null;
      return { id: id, kind: 'rung', ex: m.ex, dial: m.dial, at: m.c || 0, name: rg ? rg.name : m.rung, words: rg ? rg.words : m.rung, text: rg ? rg.text : '', own: !!(rg && rg.own) };
    }
    if (m.kind === 'trace') {
      var t = ES.game.words.rung('seek', 'ceil', m.ceil);
      return { id: id, kind: 'trace', ex: 'seek', dial: 'ceil', at: m.c || 0, name: t.name, words: t.name, text: t.text.replace(', about 7 times in 10.', '.'), own: false };
    }
    if (m.kind === 'dial') {
      var d = K().dialDef(m.ex, m.dial), label = d ? d.label : m.dial, hp = String(m.ck || '').indexOf('@hp') > 0 ? ' (headphones)' : '';
      return { id: id, kind: 'dial', ex: m.ex, dial: m.dial, k: m.k, at: m.c || 0, name: exName(m.ex) + ' · ' + label + hp, text: label + hp + ': ' + (d ? stepWords(d, m.k) : m.k) + ' beyond your start' };
    }
    if (m.kind === 'traceyard') return { id: id, kind: 'traceyard', ex: 'seek', at: m.c || 0, name: 'Seek · Trace yardstick', text: 'Trace yardstick boards' };
    var Y = ES.game.yardstick, R = ES.game.recap;
    if (m.kind === 'yard' && Y && Y.describeMark) return Y.describeMark(id, m);
    if ((m.kind === 'venue' || m.kind === 'encore') && R && R.describeMark) return R.describeMark(id, m);
    return { id: id, kind: m.kind || 'mark', ex: m.ex || null, at: m.c || 0, name: m.name || id, text: m.text || '' };
  }
  /** RV11b-C8: marks of earlier rules (steps beyond a start, growth and yardstick marks), which only test builds of 1.1 wrote:
      they stay in the record and count toward nothing; Progress says why. */
  function oldMarks(r) {
    var ms = obj(obj(r).marks);
    return Object.keys(ms).filter(function (id) { var m = ms[id]; return !!m && typeof m.c === 'number' && !COUNTED[m.kind] && !m.start; }).length;
  }
  /** Everything the level counts, in words, newest first: [{id, kind, ex, dial, name, words, text, at}]. */
  function confirmed(r) {
    return tally(r).map(function (x) {
      var o = describe(x.id, x.kind === 'rung' ? { kind: 'rung', ex: x.ex, dial: x.dial, rung: x.id.replace(/^r:/, ''), c: x.c } : x.kind === 'trace' ? { kind: 'trace', ceil: x.at, c: x.c } : { kind: x.kind, ex: x.ex, venue: x.venue, c: x.c });
      o.at = x.c; o.ex = o.ex || x.ex;
      return o;
    }).sort(function (a, b) { return b.at - a.at; });
  }
  /** The Earshot level: {level, band, byFamily, away, marks}. measuring is always false (old callers read it). */
  function level(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var list = tally(r), by = {}, L = list.length, st = obj(r.start), away = {}, s2 = P.bandBase * P.bandBase;
    list.forEach(function (m) { var f = m.ex || '_'; by[f] = (by[f] || 0) + 1; });
    Object.keys(by).forEach(function (f) {
      var last = st[f] && st[f].last ? st[f].last : 0, wk = last ? Math.max(0, (now - last) / DAY - P.graceDays) / 7 : 0;
      away[f] = Math.round(wk * 10) / 10;
      s2 += (by[f] / L) * wk;
    });
    return { level: L, band: L ? Math.min(L, Math.round(Math.sqrt(s2))) : 0, byFamily: by, away: away, marks: list, measuring: false, until: null };
  }
  /** How many rungs the level counted before time t (a season's start). */
  function levelAt(r, t) { return tally(r || K().rec()).filter(function (x) { return x.c < t; }).length; }

  // ---- ladders and the next rung (S3, S4, S7)
  /** Does this player's device play the dial (Crowd's direction only with headphones)? */
  function playable(d) { return !d.requires || d.requires !== 'headphones' || K().headphones(); }
  /** An exercise's ladders, its main dial first: [{dial, label, now, nowText, n, rungs: [{id, at, name, words, text, value, own,
      shown: ms | 0}], next, playable}]. now: where the careful reading of the recent answers stands (dial units), or null; n: the
      answers behind it; next: the easiest rung not shown. */
  function ladders(ex, r) {
    r = r || K().rec();
    var when = {};
    tally(r).forEach(function (x) { if (x.ex === ex && x.kind === 'rung') when[x.id] = x.c; });
    return MS().laddersOf(ex).map(function (lad) {
      var d = K().dialDef(ex, lad.dial), rd = reading(r, ex, d), cv = rd ? rd.value : null, next = null;
      var rungs = lad.rungs.map(function (rg) {
        var o = { id: rg.id, at: rg.at, name: rg.name, words: rg.words, text: rg.text, value: rg.value, own: rg.own, shown: when['r:' + rg.id] || 0 };
        if (!o.shown && !next) next = o;
        return o;
      });
      return { dial: lad.dial, label: lad.label, now: cv, n: rd ? rd.n : 0, nowText: cv === null ? '' : K().levelText(ex, d, cv), rungs: rungs, next: next, playable: playable(d) };
    }).filter(function (l) { return l.playable || l.rungs.some(function (rg) { return rg.shown; }); });
  }
  /** Can a set be aimed at this setting (S4)? {ok, why, set}: the planner's answer (ES.engine.planner.aim), and its reason. */
  function aimAt(ex, dial, at, now) {
    var A = E().planner && E().planner.aim, log = null;
    if (ex === 'seek') return { ok: false, why: 'seek', set: null };
    if (typeof A !== 'function') return { ok: false, why: 'engine', set: null };
    try { log = ES.core.store.peek('log'); } catch (e) { log = null; }
    try {
      var a = A({ learner: K().learner(), exId: ex, dial: dial, at: at, headphones: K().headphones(), now: now === undefined ? K().now() : now, log: log || { sessions: [] } }) || {};
      return { ok: !!a.ok, why: a.ok ? null : a.why || 'engine', set: a.ok ? a.set || null : null };
    } catch (e) { return { ok: false, why: 'engine', set: null }; }
  }
  /** The nearest next rung of an exercise: {id, ex, dial, at, name, words, text, frac, aim: {ok, why, set}} or null (not trained yet, or
      every rung shown). frac: how far the careful reading stands on the way from the rung before to this one, 0 to 1; it never
      goes back while the rung is the next one (mbest; RV11-play P17). o = {rec, now, aim: false (leave the planner out)}. */
  function next(ex, o) {
    o = o || {};
    var r = o.rec || K().rec(), best = null;
    if (!obj(r.start)[ex]) return null;
    ladders(ex, r).forEach(function (l) {
      if (!l.next || !l.playable) return;
      var frac = fracOf(ex, l);
      if (!best || (frac !== null && (best.frac === null || frac > best.frac + 1e-9))) best = { id: l.next.id, ex: ex, dial: l.dial, label: l.label, at: l.next.at, name: l.next.name, words: l.next.words, text: l.next.text, frac: frac, nowText: l.nowText, n: l.n };
    });
    if (!best) return null;
    var b = obj(r.mbest)[ex];
    best.frac = best.frac || 0;
    if (b && b.key === best.id && b.frac > best.frac + 1e-9) { best.frac = b.frac; best.held = true; }
    if (o.aim !== false) best.aim = aimAt(ex, best.dial, best.at, o.now);
    return best;
  }
  /** How far the reading stands between the rung before a ladder's next one (or one step easier) and that rung; null unread. */
  function fracOf(ex, l) {
    if (l.now === null) return null;
    var d = K().dialDef(ex, l.dial), i = l.rungs.indexOf(l.next), prev = i > 0 ? l.rungs[i - 1].at : d.dir > 0 ? d.min : d.max, u0 = d.dir * prev, u1 = d.dir * l.next.at;
    return Math.max(0, Math.min(1, (d.dir * l.now - u0) / Math.max(1e-6, u1 - u0)));
  }
  /** How far a rung is, after a set aimed at it (S4): {shown, steps: the rungs from the last one shown to this one, frac: where the
      careful reading stands between the two, text} or null for a level that is no rung. */
  function toRung(ex, dial, at, r) {
    var l = ladders(ex, r).filter(function (x) { return x.dial === dial; })[0], d = K().dialDef(ex, dial);
    var i = l ? l.rungs.map(function (x) { return Math.abs(x.at - at) < 1e-9; }).indexOf(true) : -1, j = -1;
    if (i < 0) return null;
    if (l.rungs[i].shown) return { shown: true, steps: 0, frac: 1, text: 'You have shown this rung.' };
    l.rungs.forEach(function (x, k) { if (x.shown) j = k; });
    var from = j >= 0 ? l.rungs[j].at : d.dir > 0 ? d.min : d.max, u = function (x) { return d.dir * x; };
    var f = l.now === null ? 0 : Math.max(0, Math.min(1, (u(l.now) - u(from)) / Math.max(1e-6, u(at) - u(from)))), pct = Math.min(95, Math.round(f * 20) * 5);
    return { shown: false, steps: i - j, frac: f, text: 'Not shown yet. ' + (pct >= 5 ? 'Your recent answers are about ' + pct + ' % of the way there' : 'Your recent answers are still at the start of the way') +
      (j >= 0 ? ' from your last rung' : '') + (i - j > 1 ? ', which is ' + (i - j) + ' rungs back.' : '.') };
  }
  /** Keep the furthest the bar has stood toward an exercise's next rung (inside a store update; RV11-play P17). */
  function noteMeter(r, ex, now) {
    var n = next(ex, { rec: r, now: now, aim: false });
    if (!n) return;
    r.mbest = r.mbest || {};
    var b = r.mbest[ex];
    if (!b || b.key !== n.id || n.frac > b.frac + 1e-9) r.mbest[ex] = { key: n.id, frac: round(n.frac, 3), at: now };
  }
  /** The exercises that are on in the player's mix (ES.engine.mix) and can run here. */
  function exercisesOn() {
    var list = families().filter(function (ex) { var S = ES.ui && ES.ui.session; return !S || typeof S.runnable !== 'function' || S.runnable(ex); }), M = E().mix;
    try { return M && typeof M.on === 'function' ? M.on(M.of(K().settings()), list) : list; } catch (e) { return list; }
  }
  /** The k nearest next rungs of the exercises that are on, the nearest first. */
  function nearest(k, o) {
    return exercisesOn().map(function (ex) { return next(ex, o); }).filter(Boolean).sort(function (a, b) { return b.frac - a.frac; }).slice(0, k === undefined ? 1 : k);
  }
  /** One entry an exercise for the 1.2 Progress screen: {ex, name, started, marks, next, trace, top}. */
  function meters(r, now) {
    r = r || K().rec();
    var lv = level(r, now);
    return families().map(function (ex) {
      var n = next(ex, { rec: r, now: now, aim: false }), st = !!obj(r.start)[ex];
      var o = { ex: ex, name: exName(ex), started: st, measuring: false, until: null, marks: lv.byFamily[ex] || 0, pending: 0,
        next: n ? { rung: n.id, dial: n.dial, label: n.name, goal: n.text.replace(/, about 7 times in 10\.?$/, '').replace(/\.$/, ''), frac: n.frac, pending: false, held: n.held, nowText: n.nowText, n: n.n } : null, top: st && !n };
      if (ex === 'seek') o.trace = traceMeter();
      return o;
    });
  }
  // Why a rung cannot be aimed at, in the player's words (the reasons of ES.engine.planner.aim).
  var WHY = {
    seek: 'Seek has no Aim: its boards follow you as you play.', headphones: 'This one needs headphones. Say in Settings that you wear them.',
    later: 'You have not met this kind of voice in training yet. It comes by itself.', build: 'This version of the app plays no harder than that.',
    stock: 'You heard most of the talks lately, and only fresh ones count. Try again in a few days.', today: 'You already aimed in this exercise today. Aim again tomorrow.',
    stage: 'This is a fine step. It comes a little later, once this exercise mixes its difficulties.',
    hard: function () { var A = E().planner && E().planner.AIM; return 'Too far ahead for now. Aim starts where about ' + Math.round(((A && A.minP) || 0.55) * 100) + ' % would go right.'; },
    unknown: 'This rung cannot be played here.', engine: 'Aim is not ready here.' };
  /** The reason as a sentence, or '' when the rung can be aimed at. */
  function whyText(why) { var w = why ? WHY[why] || WHY.unknown : ''; return typeof w === 'function' ? w() : w; }
  /** The careful side in words: a one-sided bound as a percentage (2.58 → 99.5). */
  function boundPct(z) {
    z = typeof z === 'number' ? z : P.zw;
    var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
    var q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return Math.round(1000 * (z >= 0 ? 1 - q : q)) / 10;
  }
  /** How a rung counts, for "How this is counted" (S7): every number read from the code. */
  function ruleText() {
    return 'A rung counts as soon as your recent answers in an exercise (up to the last ' + ES.game.window.P.n + ') show it with ' + boundPct(P.zw) + ' % certainty, or ' + boundPct(P.zLate) + ' % once you have trained the exercise for ' + Math.round(P.lateDays / 7) + ' weeks: every evening is one more chance for a lucky one. A harder rung brings the easier ones with it. ' +
      'It stays yours. Your level is the number of rungs you have shown so far, so it also climbs while you try new things.';
  }
  /** Every exercise's window estimates as one map for core.useWindow: {'ck.dial': {m, s, n}}. */
  function windowMap(r) {
    var W = obj(obj(r).west), out = {};
    Object.keys(W).forEach(function (ex) { var d = obj(obj(W[ex]).d); Object.keys(d).forEach(function (k) { out[k] = d[k]; }); });
    return out;
  }
  /** fn() with core.est and core.claim reading the window's estimates (the scale of the rungs). */
  function throughWindow(r, fn) {
    K().useWindow(windowMap(r || K().rec()));
    try { return fn(); } finally { K().useWindow(null); }
  }

  /** C3 personal bests for a finished set (inside a store update): [{dial, m}] on the careful value, or [] in the
      exercise's first week, for partial and fixed-item sets. Updates r.pbs. */
  function bests(r, entry, ex, ck, now, p) {
    p = p || P;
    r.pbs = r.pbs || {};
    if (!entry || entry.partial || entry.learn === false || firstWeek(r, ex, now, p).on) return [];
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

  // ---- S9: one card for a player who comes from an earlier version
  var CARD13 = 'update13', SESSIONS13 = 6;
  /** {was: the level before the update, now, sessions, card} until the card was seen (profile.cards[card]); null for a player
      without a record from before: a level, or SESSIONS13 finished sessions. */
  ES.game.update13 = function () {
    var u = obj(K().rec()).up13, seen = null;
    if (!u || typeof u.at !== 'number' || !(u.was > 0 || u.n >= SESSIONS13)) return null;
    try { seen = obj(obj(ES.core.store.peek('profile')).cards)[CARD13]; } catch (e) { seen = null; }
    return seen ? null : { was: u.was || 0, now: level().level, sessions: u.n || 0, card: CARD13 };
  };

  ES.game.marks = { P: P, DAY: DAY, TRACE: TRACE, families: families, step: step, stepWords: stepWords, firstWeek: firstWeek, anyWeekOver: anyWeekOver, noteSet: noteSet, noteFirst: noteFirst,
    check: check, traceMeter: traceMeter, counts: counts, counted: counted, countTop: countTop, describe: describe, tally: tally, tops: tops, confirmed: confirmed, level: level, levelAt: levelAt, absorb: absorb,
    ladders: ladders, next: next, nearest: nearest, aimAt: aimAt, whyText: whyText, toRung: toRung, noteMeter: noteMeter, exercisesOn: exercisesOn, meters: meters, bests: bests, dayKey: dayKey, contexts: contexts,
    windowMap: windowMap, throughWindow: throughWindow, reading: reading, zOf: zOf, boundPct: boundPct, ruleText: ruleText, oldMarks: oldMarks,
    measuring: firstWeek };                                              // the old name of firstWeek (tests/sim/speed.mjs --variants)
})(typeof window !== 'undefined' ? window : globalThis);
