/* ES.game.marks — the Earshot level (plan C1), skill meters measured against the player's own start (C2) and the
   honest start (C3). Pure; loads in Node with the engine.
   - Measuring week (C3): an exercise's first scored set starts it; for MEASURE_DAYS the exercise reads "measuring your
     start" and gives no personal bests, milestones or marks. When it is over, each dial's start is its estimate at
     the end of the next set (taken later for a dial with fewer than START_N updates). A 1.0 player's measuring week
     is long over (migrate.js), so their starts are taken at their first 1.1 set and their marks count from there.
   - Marks (C1, C2): k steps (STEP: 3 dB on a dB dial, one level on an ordinal dial) of careful gain over the start
     (a dial's stress steps, plan D9, count toward no mark or best: the gain stops below them):
     gain = dir·(m − m0) − Z·√(s² + s0²) with Z = 1.28 (the one-sided 90 % bound, core.Z), never beyond the hardest
     level of that dial the player has heard. A mark is passed at the end of a set of its exercise; it is confirmed
     when passed on two different days within WINDOW_DAYS, the second with new trials of that dial; once confirmed it
     is never lost. Yardstick marks (yardstick.js) and venue and encore marks (recap.js) are kept in the same map.
   - The Earshot level = the number of confirmed marks. Its ± band is Glicko-style: a break widens it, it never lowers
     the number: band = √(1 + Σ over families of (that family's share of the marks) × (weeks since the family was last
     trained, beyond a grace week)), rounded, at most the level (R8 §2.3; Whitton 2017 saw a game's transfer gone about
     two months after play stopped, R10 §4). It narrows again as soon as the family is trained.
   - Personal bests (C3): only on the careful value (core.claim), only after the measuring week, only for dials the set
     trained, and only when it beats the best careful value so far by PB_DB (1 dB) or reaches a new whole level; the
     first careful value after the measuring week is the bar. record.js puts them on the set's log entry (the shell
     reads entry.pb/pbs after set:done), so the Results text, the Chimera invitation and the plateau check use them.
   Record (game v2): start[ex] = {at, day, last}; base['ck.dial'] = {m, s, n, at}; marks[id] = {kind, ex, ck, dial, k,
   p:[days], n, at, c}; pbs['ck.dial'] = dir·value of the best careful value. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  // Parameters in one place (calibration: tests/unit/game-calib.test.mjs, docs/dev/progress/game.md).
  var P = { measureDays: 7, startN: 50, minN: 6, stepDb: 1.5, stepOrd: 0.5, z: 1.28, passes: 2, gapDays: 1, newTrials: 1, windowDays: 21, bandBase: 1, graceDays: 7,
    pbDb: 2, pbOrd: 1, pbMain: 1, venueDb: 3 };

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
  function stepWords(d, k, p) {
    if (d.kind === 'ord') return k === 1 ? 'one level' : k === 2 ? 'two levels' : k + ' levels';
    return K().num(k * step(d, p), 1) + ' ' + (d.unit || '');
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
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id, e = K().est(ex, d, ck);
      if (!e || e.prior || !(e.n >= p.startN) || r.base[key]) return;
      r.base[key] = { m: round(e.m, 3), s: round(e.s, 3), n: e.n, at: now };
      bases.push(d.id);
    });
    return { measuring: false, started: started, startDone: startDone, bases: bases };
  }
  function round(x, k) { var f = Math.pow(10, k || 2); return Math.round(x * f) / f; }

  // ---- C1/C2 marks
  function markId(ck, dial, k) { return 'd:' + ck + '.' + dial + '#' + k; }
  /** A start on the careful side (shown beside today's careful value, so the two read on one scale). */
  function careful(d, b) { return b.m - d.dir * K().Z * b.s; }
  /** The hardest step of a dial that may count toward marks and personal bests: below its stress steps (plan D9: a pace
      of ±50 % and beyond, and the uneven talker's matching steps, are stress tests, meta.stress), else null. */
  function countTop(d) { return d && typeof d.stressFrom === 'number' ? d.stressFrom - 1 : null; }
  /** Careful gain of a dial over its start: {g (dial units, harder = +), steps, n, claim} or null. */
  function gainOf(ex, d, ck, b, p) {
    p = p || P;
    var c = K().claim(ex, d, ck);
    if (!c || !b) return null;
    var g = d.dir * (c.m - b.m) - p.z * Math.sqrt(c.s * c.s + b.s * b.s);
    var gt = d.dir * (c.tested - b.m);                       // never beyond the hardest level heard
    if (gt < g) g = gt;
    var top = countTop(d);                                    // nor into the stress steps (D9; fix-2, lead's list B)
    if (top !== null && d.dir * (top - b.m) < g) g = d.dir * (top - b.m);
    return { g: g, steps: g / step(d, p), n: c.n, claim: c };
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
  /** Rungs of the dial ladders in real units (milestones.js: the careful claim at or past the rung, never beyond a level
      heard) count as marks once passed on two days, in the measuring week too (an absolute level needs no start). */
  function checkRungs(r, ex, ck, now, p, out, hold) {
    var MS = ES.game.milestones;
    if (!MS || typeof MS.check !== 'function') return;
    var today = dayKey(now);
    MS.check(r, { ex: ex, dialsOnly: true, anyBadge: true }).forEach(function (m) {
      if (m.kind !== 'dial') return;
      var id = 'r:' + m.id, mk = r.marks[id], n = 0;
      if (mk && mk.c) return;
      contexts(ex).forEach(function (c) { var e = K().est(ex, m.dial, c); if (e && !e.prior) n += e.n || 0; });
      if (!mk) mk = r.marks[id] = { kind: 'rung', ex: ex, dial: m.dial, rung: m.id, p: [], n: 0, at: now };
      pass(mk, n, today, p);
      // in the measuring week passes are kept and nothing is confirmed; the first set after it confirms what week one
      // showed on two days and the estimate still shows (the start's marks, C3)
      if (!hold && mk.p.length >= p.passes) { mk.c = now; r.badges = r.badges || {}; if (!r.badges[m.id]) r.badges[m.id] = now; out.push(describe(id, mk)); }
    });
  }
  // ---- Seek's Trace (plan D8; the m6-seek request 2026-12-03 18:53): its skill meter is the tracking error, from
  // ES.ex.seek.meter() (js/ex/seek.js) — {boards, finished, ceil, low, recent, yard:[m], yardFirst, yardNow, yardN}.
  // Marks: a board finished with the voice at most L dB on its path (the ratchet's ceiling), confirmed on two days; and
  // the yardstick boards' tracking error (fixed +6 dB, three corners) falling by steps of TRACE_YARD of the first.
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
  function checkTrace(r, now, p, out, hold, results) {
    var m = traceMeter(), today = dayKey(now), fin = (results || []).filter(function (x) { return x && x.focus === 'ceil' && x.correct && typeof x.level === 'number'; });
    var low = fin.length ? Math.min.apply(null, fin.map(function (x) { return x.level; })) : null, n = m ? m.finished : fin.length;
    function one(id, mk) {
      var mm = r.marks[id];
      if (mm && mm.c) return;
      if (!mm) mm = r.marks[id] = mk;
      pass(mm, mk.kind === 'traceyard' ? (m ? m.yardN : 0) : n, today, p);
      if (!hold && mm.p.length >= p.passes) { mm.c = now; out.push(describe(id, mm)); }
    }
    if (low !== null) TRACE.forEach(function (L) { if (low <= L + 1e-9) one('t:seek@' + L, { kind: 'trace', ex: 'seek', at: now, ceil: L, p: [], n: 0 }); });
    var yd = traceYardDrop(m);
    if (yd && yd.first > 0) for (var k = 1; k <= Math.min(5, Math.floor(yd.careful / (TRACE_YARD * yd.first) + 1e-9)); k++) one('ty:seek#' + k, { kind: 'traceyard', ex: 'seek', at: now, k: k, p: [], n: 0 });
  }
  /** Pass and confirm marks after a set of ex (inside a store update). o = {results} (the set's answered trials).
      Returns the newly confirmed marks. */
  function check(r, ex, ck, now, p, o) {
    p = p || P;
    r.marks = r.marks || {};
    var out = [], today = dayKey(now), hold = measuring(r, ex, now, p).on;
    if (p.rungs !== 0) checkRungs(r, ex, ck, now, p, out, hold);
    if (ex === 'seek') checkTrace(r, now, p, out, hold, o && o.results);
    if (hold) return out;
    withBase(r, ex, ck).forEach(function (x) {
      var G = gainOf(ex, x.d, ck, x.b, p);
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
  /** A mark in words: {id, kind, ex, name, text}. */
  function describe(id, m) {
    m = m || {};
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
  /** Confirmed marks, newest first: [{id, kind, ex, name, text, at}]. */
  function confirmed(r) {
    var ms = obj(obj(r).marks);
    return Object.keys(ms).filter(function (id) { return ms[id] && typeof ms[id].c === 'number'; })
      .map(function (id) { var x = describe(id, ms[id]); x.at = ms[id].c; x.ex = x.ex || exOfMark(ms[id]); return x; })
      .sort(function (a, b) { return b.at - a.at; });
  }

  /** The Earshot level: {level, band, byFamily:{ex:n}, last:{ex:time}, away:{ex:weeks}}. */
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
    return { level: L, band: band, byFamily: by, away: away, marks: list };
  }

  /** Skill meters (C2), one per family: {ex, name, started, measuring, until, marks, pending, next, starts}. next:
      the closest unconfirmed mark {dial, label, k, frac, goal, startText, nowText, pending}. */
  function meters(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var lv = level(r, now), ms = obj(r.marks);
    return families().map(function (ex) {
      var mm = measuring(r, ex, now), o = { ex: ex, name: exName(ex), started: mm.started, measuring: mm.started && mm.on, until: mm.until,
        marks: lv.byFamily[ex] || 0, pending: 0, next: null, starts: 0 };
      if (!mm.started || mm.on) return o;
      var best = null;
      contexts(ex).forEach(function (ck) {
        withBase(r, ex, ck).forEach(function (x) {
          o.starts++;
          var G = gainOf(ex, x.d, ck, x.b), kc = 0, pend = false;
          while (ms[markId(ck, x.d.id, kc + 1)] && ms[markId(ck, x.d.id, kc + 1)].c) kc++;
          var nx = ms[markId(ck, x.d.id, kc + 1)], tp = countTop(x.d);
          // no next mark that lies in the dial's stress steps (D9): it could never be passed
          if (tp !== null && (kc + 1) * step(x.d) > x.d.dir * (tp - x.b.m) + 1e-9) return;
          if (nx && nx.p && nx.p.length) { pend = true; o.pending++; }
          var frac = G ? Math.max(0, Math.min(1, G.steps - kc)) : 0;
          var cand = { ck: ck, dial: x.d.id, label: x.d.label + (ck.indexOf('@hp') > 0 ? ' (headphones)' : ''), k: kc + 1, frac: pend ? 1 : frac, pending: pend,
            goal: stepWords(x.d, kc + 1) + ' beyond your start', startText: K().levelText(ex, x.d, careful(x.d, x.b)),
            nowText: G ? K().levelText(ex, x.d, G.claim.value) : null, n: G ? G.n : 0 };
          if (!best || cand.frac > best.frac + 1e-9 || (Math.abs(cand.frac - best.frac) < 1e-9 && cand.n > best.n)) best = cand;
        });
      });
      // the next rung of each dial's ladder in real units (C1), measured on the same careful scale
      var cands = rungCands(r, ex, ms);
      if (ex === 'seek') { o.trace = traceMeter(); var tc = traceCand(o.trace, ms); if (tc) cands = [tc]; }   // Seek's meter is the Trace (D8)
      cands.forEach(function (cand) { if (!best || cand.frac > best.frac + 1e-9 || (Math.abs(cand.frac - best.frac) < 1e-9 && cand.n > best.n)) best = cand; });
      o.next = best;
      return o;
    });
  }
  /** Seek: the next Trace rung below the lowest ceiling finished, the bar from the last confirmed rung (or +9 dB). */
  function traceCand(m, ms) {
    if (!m) return null;
    var prev = 9, nx = null;
    for (var i = 0; i < TRACE.length; i++) { var x = ms['t:seek@' + TRACE[i]]; if (x && x.c) prev = TRACE[i]; else { nx = TRACE[i]; break; } }
    if (nx === null) return null;
    var pm = ms['t:seek@' + nx], pend = !!(pm && pm.p && pm.p.length), low = typeof m.low === 'number' ? m.low : null;
    var frac = pend ? 1 : low === null ? 0 : Math.max(0, Math.min(1, (prev - low) / Math.max(1e-6, prev - nx)));
    return { ck: 'seek', dial: 'ceil', label: 'Trace at ' + K().fmtDb(nx), k: 0, frac: frac, pending: pend, rung: 't:seek@' + nx,
      goal: 'finish a board with the voice at ' + K().fmtDb(nx) + ' on its path', startText: null, nowText: low === null ? null : K().fmtDb(low) + ' finished', n: m.finished };
  }
  /** Next-rung candidates of a family: per dial with a claim, the first rung not confirmed, the bar running from the
      last confirmed rung (or the dial's start, or its easy end) to it. */
  function rungCands(r, ex, ms) {
    var MS = ES.game.milestones, out = [], byDial = {};
    if (!MS) return out;
    MS.all().forEach(function (rg) { if (rg.ex === ex) (byDial[rg.dial] = byDial[rg.dial] || []).push(rg); });
    Object.keys(byDial).forEach(function (id) {
      var d = K().dialDef(ex, id), c = null;
      if (!d) return;
      contexts(ex).forEach(function (ck) { var x = K().claim(ex, d, ck); if (x && x.n >= P.minN && (!c || d.dir * (x.value - c.value) > 0)) { c = x; c.ck = ck; } });
      if (!c) return;
      var list = byDial[id], prev = null, nx = null;
      for (var i = 0; i < list.length; i++) { var m = ms['r:' + list[i].id]; if (m && m.c) prev = list[i]; else { nx = list[i]; break; } }
      if (!nx) return;
      var b = obj(r.base)[c.ck + '.' + id], easy = d.dir > 0 ? d.min : d.max;
      var u0 = prev ? d.dir * prev.at : b ? Math.min(d.dir * b.m, d.dir * nx.at - step(d)) : d.dir * easy, u1 = d.dir * nx.at, uc = d.dir * c.value;
      var pm = ms['r:' + nx.id], pend = !!(pm && pm.p && pm.p.length);
      var frac = pend ? 1 : Math.max(0, Math.min(1, (uc - u0) / Math.max(1e-6, u1 - u0)));
      out.push({ ck: c.ck, dial: id, label: nx.name, k: 0, frac: frac, pending: pend, rung: nx.id, goal: nx.text.replace(/, about 7 times in 10\.?$/, '').replace(/\.$/, ''),
        startText: b ? K().levelText(ex, d, careful(d, b)) : null, nowText: K().levelText(ex, d, c.value), n: c.n });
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
    traceMeter: traceMeter, traceYardDrop: traceYardDrop,
    gainOf: gainOf, countTop: countTop, markId: markId, describe: describe, confirmed: confirmed, level: level, meters: meters, bests: bests, dayKey: dayKey, contexts: contexts };
})(typeof window !== 'undefined' ? window : globalThis);
