/* ES.game.marks — the Earshot level (plan C1), skill meters (C2) and the honest start (C3). Pure; loads in Node with the
   engine.
   - The level describes what a player handles now; it makes no growth claim (ruling R16, second amendment,
     CONTRACTS-v1.1 §7). Level = the number of rungs confirmed: absolute levels of the dials (the ladders in real units,
     milestones.js), venue masteries and encores (recap.js) and Seek's Trace ceilings. A rung is passed when the careful
     value of its dial read from a fixed-size recent window of the exercise's scored trials (window.js: m − P.zw·SD in
     the dial's harder direction, never beyond the hardest level heard) is at or past it, and confirmed when passed on two
     different days within P.windowDays, the second on mostly new trials (P.renew); it is never taken away and nothing
     is subtracted. Improvement is claimed only by the Lab's verdicts.
   - Measuring week (C3): an exercise's first scored set starts it; for P.measureDays the exercise reads "measuring your
     start": its passes are kept and nothing is confirmed, and no personal bests; the first set after it confirms what
     the week showed on two days. Until a first exercise's week is over, the level reads "measuring"; then "your level".
     A 1.0 player's measuring week is long over (migrate.js). Each dial's start (base) is still taken after the week: the
     bar for personal bests and surprise firsts.
   - The ± band is Glicko-style: a break widens it, it never lowers the number: band = √(1 + Σ over families of (that
     family's share of the level) × (weeks since the family was last trained, beyond a grace week)), rounded, at most
     the level (R8 §2.3; Whitton 2017 saw a game's transfer gone about two months after play stopped, R10 §4).
   - 1.2 B-15: a mark's two days are sitting days (core.sitDay: the day a sitting started; a sitting across midnight is
     one day), not calendar days, and a later pass needs a later day (a clock set back never adds one).
   - Personal bests (C3): only on the careful value (core.claim), only after the measuring week, only for the set's main
     dial, and only when it beats the best careful value so far by P.pbDb (2 dB) or P.pbOrd (one whole level).
   Record (game v5): start[ex] = {at, day, last, done}; base['ck.dial'] = {m, s, n, at}; marks[id] = {kind, ex, dial,
   rung, wk, p:[days], n, at, c}; west, gbuf (window.js); tb (Trace boards); pbs['ck.dial']. Marks of earlier rules
   (step marks 'd:', growth 'g:', yardsticks 'y:') stay in the record and are not counted. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  // Parameters in one place (calibration: tests/unit/game-calib.test.mjs, tests/unit/game-simlib.mjs --r16).
  // zw: the careful side of a rung read from the window (2: the one-sided 98 % bound); renew: a later pass needs as many
  // new trials of the dial as the window held at the last pass (R16 second amendment, calibrated: game-simlib --r16)
  var P = { measureDays: 7, startN: 50, minN: 6, stepDb: 1.5, stepOrd: 0.5, z: 1.28, zw: 2, renew: 1, passes: 2, gapDays: 1, newTrials: 1, windowDays: 21, bandBase: 1, graceDays: 7,
    pbDb: 2, pbOrd: 1, pbMain: 1, venueDb: 3, traceN: 12, traceFin: 2, traceShare: 0.6 };
  var COUNTED = { rung: 1, venue: 1, encore: 1, trace: 1 };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function dayKey(t) { return ES.game.migrate ? ES.game.migrate.dayKey(t) : new Date(t).toISOString().slice(0, 10); }
  function dayDiff(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  function round(x, k) { var f = Math.pow(10, k || 2); return Math.round(x * f) / f; }
  /** Exercises with a skill meter: every exercise with dials (new ones join by themselves). */
  function families() {
    var D = E().dials || {}, list = E().exercises || Object.keys(D);
    return list.filter(function (ex) { return (D[ex] || []).length > 0; });
  }
  function step(d, p) { p = p || P; return d.kind === 'ord' ? p.stepOrd : d.unit === 'dB' ? p.stepDb : (d.step || 1) * 6; }
  var NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  /** k steps in words, at the real step size: "1.5 dB", or on an ordinal dial "half a level", "one level", "1.5 levels"
      (review C11-01: a step there is half a level). Marks of earlier rules still read with it. */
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
    L.active(ex, { ctxKey: ck, allFamilies: true }).concat(E().dials && E().dials[ex] || []).forEach(function (d) {
      if (d && !seen[d.id]) { seen[d.id] = 1; out.push(d); }
    });
    return out;
  }
  /** The hardest step of a dial that may count toward personal bests: below its stress steps (plan D9), else null. */
  function countTop(d) { return d && typeof d.stressFrom === 'number' ? d.stressFrom - 1 : null; }

  // ---- C3 measuring week
  /** {started, on, until}: on while the exercise's first week runs. */
  function measuring(r, ex, now, p) {
    p = p || P;
    var s = obj(obj(r).start)[ex];
    if (!s || typeof s.at !== 'number') return { started: false, on: true, until: null };
    var until = s.at + p.measureDays * DAY;
    return { started: true, on: (now === undefined ? K().now() : now) < until, until: until };
  }
  /** At the end of a set (inside a store update): start the measuring week, note the set, take dial starts once the
      week is over, and set the bar for personal bests. Returns {measuring, started, startDone, bases}. */
  function noteSet(r, ex, ck, now, p) {
    p = p || P;
    r.start = r.start || {}; r.base = r.base || {}; r.pbs = r.pbs || {};
    var started = false;
    if (!r.start[ex]) { r.start[ex] = { at: now, day: dayKey(now) }; started = true; }
    r.start[ex].last = Math.max(r.start[ex].last || 0, now);
    var ms = measuring(r, ex, now, p), bases = [];
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id;
      if (r.base[key]) return;
      var c = K().claim(ex, d, ck);
      var cv = c && countTop(d) !== null && d.dir * (c.value - countTop(d)) > 0 ? countTop(d) : c && c.value;
      if (c && c.n >= p.minN && !(typeof r.pbs[key] === 'number' && r.pbs[key] >= d.dir * cv)) r.pbs[key] = round(d.dir * cv, 3);
    });
    if (ms.on) return { measuring: true, started: started, until: ms.until, bases: bases };
    var startDone = false;
    if (!r.start[ex].done) { r.start[ex].done = now; startDone = !r.start[ex].v1; }
    dialsOf(ex, ck).forEach(function (d) {
      var key = ck + '.' + d.id, e = K().est(ex, d, ck);
      if (!e || e.prior || !(e.n >= p.startN) || r.base[key]) return;
      r.base[key] = { m: round(e.m, 3), s: round(e.s, 3), n: e.n, at: now };
      bases.push(d.id);
    });
    return { measuring: false, started: started, startDone: startDone, bases: bases };
  }

  // ---- rungs
  /** One pass of a mark on `today` (wn: the window's trials of the dial behind this pass). Returns true when this pass
      confirms it. A later pass needs a later day and new trials: at least P.newTrials, and P.renew times the window's
      trials at the last pass, so that two passes rest on mostly different trials. */
  function pass(m, n, today, p, wn) {
    m.p = (m.p || []).filter(function (dk) { var dd = dayDiff(dk, today); return dd >= 0 && dd <= p.windowDays; });
    if (m.p.indexOf(today) >= 0) return false;
    var need = Math.max(p.newTrials, Math.ceil((p.renew || 0) * (m.wn || 0)));
    if (m.p.length && (!(n >= (m.n || 0) + need) || dayDiff(m.p[m.p.length - 1], today) < p.gapDays)) return false;   // a later day, with new trials
    m.p.push(today); m.n = n;
    if (typeof wn === 'number') m.wn = wn;
    return m.p.length >= p.passes;
  }
  /** Pass a rung, a mastery or a Trace ceiling; in the measuring week passes are kept (wk) and nothing is confirmed.
      Returns true when confirmed. */
  function passAs(mk, ok, n, today, now, hold, p, wn) {
    if (!ok) return false;
    pass(mk, n, today, p, wn);
    if (hold) { mk.wk = 1; return false; }
    if (mk.p.length < p.passes) return false;
    mk.c = now;
    return true;
  }
  /** The careful value of a dial in context ck (core.est: the window's estimate while record.js reads through it):
      m − P.zw·SD in the dial's harder direction, never beyond the hardest level heard; null without data. */
  function careful(ex, d, ck, p) {
    var e = K().est(ex, d, ck), t = K().testedMax(ex, d.id);
    if (!e || e.prior || !e.n || t === null) return null;
    var c = e.m - d.dir * (p || P).zw * e.s;
    return { value: d.dir * (c - t) > 0 ? t : c, n: e.n };
  }
  /** Does the careful value reach level `at` in some context? {ok, wn}: wn, the window's trials of the dial there. */
  function reached(ex, d, at, minN, p) {
    var out = { ok: false, wn: 0 };
    contexts(ex).forEach(function (ck) {
      var c = careful(ex, d, ck, p);
      if (c && c.n >= minN && d.dir * (c.value - at) >= -1e-9) { out.ok = true; out.wn = Math.max(out.wn, c.n); }
    });
    return out;
  }
  // 1.2 B-15: `day` is the sitting day (core.sitDay: a sitting across midnight passes on one day), else the calendar day
  function checkRungs(r, ex, now, p, out, hold, day) {
    var MS = ES.game.milestones;
    if (!MS || typeof MS.all !== 'function') return;
    var today = day || dayKey(now);
    MS.all().forEach(function (rg) {
      if (rg.ex !== ex) return;
      var id = 'r:' + rg.id, mk = r.marks[id], d = K().dialDef(ex, rg.dial);
      if ((mk && mk.c) || !d) return;
      var rc = reached(ex, d, rg.at, MS.MIN_N, p), ok = rc.ok;
      if (!mk && !ok) return;
      var n = 0;
      contexts(ex).forEach(function (c) { var e = K().est(ex, d, c, true); if (e && !e.prior) n += e.n || 0; });
      if (!mk) mk = r.marks[id] = { kind: 'rung', ex: ex, dial: rg.dial, rung: rg.id, p: [], n: 0, at: now };
      if (passAs(mk, ok, n, today, now, hold, p, rc.wn)) {
        r.badges = r.badges || {};
        if (!r.badges[rg.id]) r.badges[rg.id] = now;
        out.push(describe(id, mk));
      }
    });
  }
  // ---- Seek's Trace (plan D8): its skill meter is the tracking error, from ES.ex.seek.meter() (js/ex/seek.js). Its
  // rungs are ceilings: in the last P.traceN boards (the set results, game.tb), at least P.traceFin finished with the
  // voice at most L dB on the path, and at least P.traceShare of the boards played there finished — a fixed window, so a
  // lucky board among many does not make one.
  var TRACE = [6, 3, 0, -3, -6, -9, -12, -15, -18], TRACE_YARD = 0.15;
  function traceMeter() {
    var S = ES.ex && ES.ex.seek;
    try { var m = S && typeof S.meter === 'function' ? S.meter() : null; return m && m.boards > 0 ? m : null; } catch (e) { return null; }
  }
  function sdOf(a) { if (a.length < 2) return 0; var mu = a.reduce(function (x, y) { return x + y; }, 0) / a.length; return Math.sqrt(a.reduce(function (s, x) { return s + (x - mu) * (x - mu); }, 0) / (a.length - 1)); }
  /** The yardstick boards' tracking error: first two against the last two (shown on Progress, not counted). */
  function traceYardDrop(m) {
    var y = m && Array.isArray(m.yard) ? m.yard.filter(function (x) { return typeof x === 'number' && isFinite(x); }) : [];
    if (y.length < 4) return null;
    var a = y.slice(0, 2), b = y.slice(-2), first = (a[0] + a[1]) / 2, now = (b[0] + b[1]) / 2;
    var sd = Math.max(0.1, Math.sqrt((sdOf(a) * sdOf(a) + sdOf(b) * sdOf(b)) / 2));
    return { first: first, now: now, careful: first - now - K().Z * sd, n: y.length };
  }
  /** A set's answers that may count (ruling R14 c): not set aside, not "not there", and not answerable from memory. */
  function counts(x) { return !!x && !x.aside && !x.notThere && x.memoryPossible !== true; }
  function checkTrace(r, now, p, out, hold, results, day) {
    var today = day || dayKey(now), boards = (results || []).filter(function (x) { return counts(x) && x.focus === 'ceil' && typeof x.level === 'number'; });
    r.tb = (Array.isArray(r.tb) ? r.tb : []).concat(boards.map(function (x) { return [now, x.level, x.correct ? 1 : 0]; })).slice(-p.traceN);
    if (!boards.length) return;
    var n = (r.tbn || 0) + boards.length; r.tbn = n;
    TRACE.forEach(function (L) {
      var id = 't:seek@' + L, mm = r.marks[id];
      if (mm && mm.c) return;
      var at = r.tb.filter(function (b) { return b[1] <= L + 1e-9; }), fin = at.filter(function (b) { return b[2]; }).length;
      var ok = fin >= p.traceFin && fin / at.length >= p.traceShare - 1e-9;
      if (!mm && !ok) return;
      if (!mm) mm = r.marks[id] = { kind: 'trace', ex: 'seek', at: now, ceil: L, p: [], n: 0 };
      if (passAs(mm, ok, n, today, now, hold, p)) out.push(describe(id, mm));
    });
  }
  /** Pass and confirm rungs after a set of ex (inside a store update; record.js reads through the window). o =
      {results}. Returns the newly confirmed ones. */
  function check(r, ex, ck, now, p, o) {
    p = p || P;
    r.marks = r.marks || {};
    var out = [], hold = measuring(r, ex, now, p).on, day = o && typeof o.day === 'string' ? o.day : null;
    if (p.rungs !== 0) checkRungs(r, ex, now, p, out, hold, day);
    if (ex === 'seek') checkTrace(r, now, p, out, hold, o && o.results, day);
    return out;
  }
  /** A mark in words: {id, kind, ex, name, text}. */
  function describe(id, m) {
    m = m || {};
    if (m.kind === 'rung') {
      var MS = ES.game.milestones, all = MS ? MS.all() : [], rg = all.filter(function (x) { return x.id === m.rung; })[0];
      return { id: id, kind: 'rung', ex: m.ex, dial: m.dial, at: m.c || 0, name: rg ? rg.name : m.rung, text: rg ? rg.text : '' };
    }
    if (m.kind === 'trace') return { id: id, kind: 'trace', ex: 'seek', at: m.c || 0, name: 'Seek · Trace at ' + K().fmtDb(m.ceil),
      text: 'You finished Trace boards with the voice at ' + K().fmtDb(m.ceil) + ' on the path' };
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
  function exOfMark(m) {
    if (m.ex) return m.ex;
    var V = m.venue && ES.game.data ? ES.game.data.venue(m.venue) : null;
    return V ? V.head.ex : null;
  }
  /** Does a confirmed mark count toward the level: a rung, a mastery or encore, a Trace ceiling. */
  function counted(m) { return !!m && typeof m.c === 'number' && !!COUNTED[m.kind]; }
  /** RV11b-C8: confirmed marks of earlier rules (steps beyond a start, growth and yardstick marks), which only test builds
      of 1.1 wrote: they stay in the record and count toward nothing, so a test player's level may read lower after the
      update; Progress says why. */
  function oldMarks(r) {
    var ms = obj(obj(r).marks);
    return Object.keys(ms).filter(function (id) { var m = ms[id]; return !!m && typeof m.c === 'number' && !COUNTED[m.kind] && !m.start; }).length;
  }
  /** Rungs confirmed (what the level counts), newest first: [{id, kind, ex, name, text, at}]. */
  function confirmed(r) {
    var ms = obj(obj(r).marks);
    return Object.keys(ms).filter(function (id) { return counted(ms[id]); })
      .map(function (id) { var x = describe(id, ms[id]); x.at = ms[id].c; x.ex = x.ex || exOfMark(ms[id]); return x; })
      .sort(function (a, b) { return b.at - a.at; });
  }
  /** The Earshot level: {level, band, byFamily, away, marks, measuring, until}: measuring until a first exercise's week
      is over. */
  function level(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var list = confirmed(r), by = {}, L = list.length, st = obj(r.start), away = {}, s2 = P.bandBase * P.bandBase, until = null, done = false;
    list.forEach(function (m) { var f = m.ex || '_'; by[f] = (by[f] || 0) + 1; });
    Object.keys(by).forEach(function (f) {
      var last = st[f] && st[f].last ? st[f].last : 0, wk = last ? Math.max(0, (now - last) / DAY - P.graceDays) / 7 : 0;
      away[f] = Math.round(wk * 10) / 10;
      s2 += (by[f] / L) * wk;
    });
    Object.keys(st).forEach(function (ex) {
      var s = st[ex]; if (!s || typeof s.at !== 'number') return;
      var u = s.at + P.measureDays * DAY;
      if (s.v1 || s.done || now >= u) done = true; else if (until === null || u < until) until = u;
    });
    var band = L ? Math.min(L, Math.round(Math.sqrt(s2))) : 0;
    return { level: L, band: band, byFamily: by, away: away, marks: list, measuring: !done && !L, until: !done && !L ? until : null };
  }

  /** Skill meters (C2), one per exercise: {ex, name, started, measuring, until, marks, next, trace}. next: the nearest
      rung not confirmed yet, read on the window's careful scale {rung, label, goal, frac, nowText, pending, held}. The bar
      never goes back without a mark (RV11-play P17): the fullest it has been toward the same rung is kept and shown. */
  function meters(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var mb = obj(r.mbest);
    return meters0(r, now).map(function (o) {
      var b = mb[o.ex], n = o.next;
      if (n && b && b.key === n.rung && !n.pending && b.frac > n.frac + 1e-9) { n.frac = b.frac; n.held = true; }
      return o;
    });
  }
  function meters0(r, now, only) {
    var lv = level(r, now), ms = obj(r.marks), MS = ES.game.milestones, W = obj(obj(r).west);
    return families().filter(function (ex) { return !only || ex === only; }).map(function (ex) {
      var mm = measuring(r, ex, now), o = { ex: ex, name: exName(ex), started: mm.started, measuring: mm.started && mm.on, until: mm.until,
        marks: lv.byFamily[ex] || 0, pending: 0, next: null };
      if (ex === 'seek') o.trace = traceMeter();
      if (!mm.started || !MS) return o;
      var wd = obj(obj(W[ex]).d), best = null, byDial = {}, left = false;
      MS.all().forEach(function (rg) { if (rg.ex === ex) (byDial[rg.dial] = byDial[rg.dial] || []).push(rg); });
      Object.keys(byDial).forEach(function (id) {
        var d = K().dialDef(ex, id), w = null;
        if (!d) return;
        contexts(ex).forEach(function (ck) { var x = wd[ck + '.' + id]; if (x && (!w || d.dir * (x.m - w.m) > 0)) w = x; });
        if (!w) return;
        var cv = w.m - d.dir * P.zw * w.s, ht = K().testedMax(ex, id);
        if (ht !== null && d.dir * (cv - ht) > 0) cv = ht;
        var list = byDial[id], prev = null, nx = null;
        for (var i = 0; i < list.length; i++) { var m = ms['r:' + list[i].id]; if (m && m.c) prev = list[i]; else { nx = list[i]; break; } }
        if (!nx) return;
        left = true;
        var easy = d.dir > 0 ? d.min : d.max, u0 = prev ? d.dir * prev.at : Math.min(d.dir * easy, d.dir * nx.at - step(d)), u1 = d.dir * nx.at;
        var pm = ms['r:' + nx.id], pend = !!(pm && pm.p && pm.p.length);
        var frac = pend ? 1 : Math.max(0, Math.min(1, (d.dir * cv - u0) / Math.max(1e-6, u1 - u0)));
        var cand = { rung: nx.id, dial: id, label: nx.name, goal: nx.text.replace(/, about 7 times in 10\.?$/, '').replace(/\.$/, ''), frac: frac, pending: pend,
          nowText: K().levelText(ex, d, cv), n: w.n };
        if (!best || cand.frac > best.frac + 1e-9) best = cand;
      });
      if (best && best.pending) o.pending++;
      o.next = best;
      // every ladder with a window estimate is climbed, and no ladder is left without one: the meter is full
      o.top = !best && !left && Object.keys(byDial).length > 0 && Object.keys(byDial).every(function (id) { return byDial[id].every(function (rg) { var m = ms['r:' + rg.id]; return m && m.c; }); });
      return o;
    });
  }
  /** The careful side in words: the one-sided bound of P.zw as a percentage (2 → 98). */
  function boundPct(z) {
    z = typeof z === 'number' ? z : P.zw;
    var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
    var q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return Math.round(100 * (z >= 0 ? 1 - q : q));
  }
  /** Every exercise's window estimates as one map for core.useWindow: {'ck.dial': {m, s, n}}. */
  function windowMap(r) {
    var W = obj(obj(r).west), out = {};
    Object.keys(W).forEach(function (ex) { var d = obj(obj(W[ex]).d); Object.keys(d).forEach(function (k) { out[k] = d[k]; }); });
    return out;
  }
  /** fn() with core.est and core.claim reading the window estimates (the scale of the meters and rungs). */
  function throughWindow(r, fn) {
    K().useWindow(windowMap(r || K().rec()));
    try { return fn(); } finally { K().useWindow(null); }
  }
  function noteMeter(r, ex, now) {
    var m = meters0(r, now, ex)[0], n = m && m.next;
    if (!n) return;
    r.mbest = r.mbest || {};
    var b = r.mbest[ex];
    if (!b || b.key !== n.rung || n.frac > b.frac + 1e-9) r.mbest[ex] = { key: n.rung, frac: round(n.frac, 3), at: now };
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

  ES.game.marks = { P: P, DAY: DAY, TRACE: TRACE, families: families, step: step, stepWords: stepWords, measuring: measuring, noteSet: noteSet, check: check,
    pass: pass, passAs: passAs, traceMeter: traceMeter, traceYardDrop: traceYardDrop, counts: counts, counted: counted, countTop: countTop,
    describe: describe, confirmed: confirmed, level: level, meters: meters, noteMeter: noteMeter, bests: bests, dayKey: dayKey, contexts: contexts,
    windowMap: windowMap, throughWindow: throughWindow, careful: careful, boundPct: boundPct, oldMarks: oldMarks };
})(typeof window !== 'undefined' ? window : globalThis);
