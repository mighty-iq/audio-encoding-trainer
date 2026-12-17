/* ES.game.composure — composure marks and events weathered (1.2; PLAN-v1.2 C4, and the marks of C5; R19 §7.2 (5, 7),
   §8.5, §8.6; R8 §8.2 personal-gain marks, §9 no streaks). Pure; loads in Node.
   - Events weathered (C4): every sudden event in an answered trial counts once (training sets, pressure runs and the
     Wild Night): a running total and a tally per kind. Totals only: nothing counts days in a row, nothing decays or is
     taken away, and a missed day changes nothing (tests/unit/game-v12.test.mjs).
   - Words through surprises: the scored words the engine tags 'during' or 'after' an event (during an event or a
     change, or starting within about 2 s after its end: events.js tag) on event trials; a right word on a trial where
     the player used a coping action ("Say that again", "Lean in") counts half (CONTRACTS-v1.2 §2.4). The player's
     normal: the words without a surprise in the same sets (clear words of event trials, and the trials without an
     event of sets that had events).
   - Composure marks against the player's own baseline (R19 §8.5: personal-gain marks, so a slow habituator earns them
     too; §8.6: a claim only when the band clears zero). Each through-word is expected right at the plan's accuracy
     without the event (meta.planned + the event's planned cost), each normal word at the plan's accuracy, so a
     window's cost = (through right − expected)/n − (normal right − expected)/m: a player above or below the plan
     everywhere does not read as composure. Surprises differ by step (rung), so everything is compared at the same step
     (RV12-science M6): each step has its own baseline, the first P.baseN through-words met at that step (with the normal
     words of the same sets), frozen; once a step's baseline is set, its later words fill the current window (all steps
     together) until it holds P.winN words; the window's gain is the precision-weighted mean over the steps it shares
     with a baseline of (window cost − baseline cost). A window passes mark k when that gain beats (k − 1)·P.step on the
     careful side (gain − P.z·SE, SE from the binomial variances); mark k is confirmed when two windows, one right after
     the other, pass it and end on different sitting days (B-15), after mark k − 1. A confirmed mark is never lost.
     Calibration (tests/unit/game-v12.test.mjs: windows over sittings resampled from the real engine's word counts and
     steps, tests/sim/fixtures/composure-traces.json made by tests/sim/recovery.mjs): see P.calib*. Marks come slowly by
     design; events weathered and pressure runs give the quick feedback, and the Lab's Through check measures carry-over
     to surprises never trained.
   - Wild Night trials count toward events weathered and the words in all, never toward the windows (a night is eased
     and roved: R20 §5.3).
   - Pressure-run passes are composure marks too (pressure.js keeps the runs in the store's `pressure` record).
   Record (game v6): comp = {at, ev, evk: {kind: n}, w: [caught, n], nm: [right, n], wv: 2, rb: {step: sums + {at, day,
   done}}, ra: {step: sums}, wn: words in the current window, wins: [{at, day, n, g, se, cg}], pass: {k: {n, day}},
   marks: {k: {c, day, g}}, ms: {events weathered milestone: at}}; sums = {c, n, e, v, rc, m, pe, pv}; step '0' holds
   rows without a step. A record from before wv 2 (one baseline over all steps) keeps its totals and marks and starts
   its per-step baselines afresh. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  // Parameters in one place (calibrated with the window simulation in tests/unit/game-v12.test.mjs)
  // band: the z of the 90 % band the screens draw around a window's gain (z is the careful side marks use)
  // z: the careful side of a window (one-sided 97.5 %); calibFalse, calibTrue: first composure marks in calibWeeks of
  // the engine's real traces (16 players × 26 weeks, tests/sim/fixtures/composure-traces.json) for a cost that never
  // changes (same at every step, or more at higher steps: 2.0 and 2.3 % in 800 runs each) and for a cost that falls by
  // about 10 points over six weeks (13 %, median week 13). The engine after B-07 gives about 1.6 times more windows (its
  // traces over 10 weeks: 0.8 and 1.3 %), hence 1.96 and not 1.88 (2.5 and 2.9 %). Marks come slowly by design
  var P = { baseN: 40, winN: 60, step: 0.05, z: 1.96, band: 1.645, passes: 2, repair: 0.5, maxK: 6, keepWins: 12, wv: 2,
    calibWeeks: 26, calibFalse: '2 %', calibTrue: '13 %' };
  var WEATHERED = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
  var KIND_NAMES = { siren: ['siren', 'sirens'], horn: ['car horn', 'car horns'], alarm: ['alarm', 'alarms'], impact: ['crash', 'crashes'], cheer: ['cheer', 'cheers'],
    laugh: ['burst of laughter', 'bursts of laughter'], shout: ['shout', 'shouts'], callout: ['name called out', 'names called out'], jump: ['crowd jump', 'crowd jumps'] };
  var SUMS = ['c', 'n', 'e', 'v', 'rc', 'm', 'pe', 'pv'];

  function num(x) { return typeof x === 'number' && isFinite(x); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sums() { var o = {}; SUMS.forEach(function (k) { o[k] = 0; }); return o; }
  function addTo(a, b) { SUMS.forEach(function (k) { a[k] = r3((a[k] || 0) + (num(b[k]) ? b[k] : 0)); }); return a; }
  function blank() { return { at: 0, ev: 0, evk: {}, w: [0, 0], nm: [0, 0], wv: P.wv, rb: {}, ra: {}, wn: 0, wins: [], pass: {}, marks: {}, ms: {} }; }
  function ensure(r) {
    var c = r.comp;
    if (!c || typeof c !== 'object' || Array.isArray(c)) c = r.comp = blank();
    // a record from before the per-step windows (wv 2): totals and marks stay, the windows start afresh
    if (c.wv !== P.wv) { delete c.base; delete c.acc; c.rb = {}; c.ra = {}; c.wn = 0; c.pass = {}; c.wins = []; c.wv = P.wv; }
    var b = blank();
    Object.keys(b).forEach(function (k) { if (c[k] === undefined || c[k] === null) c[k] = b[k]; });
    if (!Array.isArray(c.w) || c.w.length !== 2) c.w = [0, 0];
    if (!Array.isArray(c.nm) || c.nm.length !== 2) c.nm = [0, 0];
    ['rb', 'ra', 'pass', 'marks', 'ms', 'evk'].forEach(function (k) { c[k] = obj(c[k]); });
    if (!num(c.wn)) c.wn = 0;
    return c;
  }

  // ---- one answered trial in compact form
  function isEvent(trial) { var m = trial && trial.meta && trial.meta.ev; return !!(m && Array.isArray(m.list) && m.list.length); }
  /** The plan's accuracy for a trial without its event (meta.planned + the planned event cost), or null. */
  function expected(trial) {
    var m = (trial && trial.meta) || {}, pl = m.planned, d = m.decision || {};
    if (!num(pl)) return null;
    return clamp(pl + (num(d.ev) ? d.ev : 0), 0.02, 0.99);
  }
  /** A trial's composure row, or null when it does not count: set-aside answers, "not there" trials, answers memory
      could give (R14 c), demos and tutorials. {ev: [kinds] | null, c, n, e, v, rc, m, pe, pv, tags: bool}. */
  function rowOf(trial, result) {
    if (!trial || !result || typeof result.prop !== 'number') return null;
    var m = trial.meta || {}, s = trial.setting || {};
    // "I didn't catch it" (result.again) is a miss like any other: every slot wrong
    if (m.demo || s.tutorial || result.aside || result.isCatch || m.catch || m.memoryPossible === true) return null;
    var row = sums(), p = expected(trial), slots = Array.isArray(result.slots) ? result.slots : [];
    row.ev = null;
    if (isEvent(trial)) {
      row.ev = m.ev.list.map(function (e) { return e && typeof e.kind === 'string' ? e.kind : 'event'; });
      if (num(m.ev.rung)) row.rg = m.ev.rung;                          // the surprise step: windows compare at the same step
      var tags = Array.isArray(m.tags) ? m.tags : null, half = result.act === 'again' || result.act === 'lean' ? P.repair : 1, tc = 0, tn = 0, cc = 0, cn = 0;
      if (tags && slots.length) {
        tags.forEach(function (t, i) {
          if (!slots[i]) return;
          var ok = slots[i].correct ? 1 : 0;
          if (t === 'during' || t === 'after') { tn++; tc += ok * half; } else { cn++; cc += ok; }
        });
      } else if (result.tags && typeof result.tags === 'object') {          // the engine's counts (events.counts)
        var T = result.tags, d = T.during || [0, 0], a = T.after || [0, 0], cl = T.clear || [0, 0];
        tn = (d[1] | 0) + (a[1] | 0); tc = ((d[0] | 0) + (a[0] | 0)) * half; cn = cl[1] | 0; cc = cl[0] | 0;
      }
      row.c = r3(tc); row.n = tn; row.rc = cc; row.m = cn;
      if (p !== null) { row.e = r3(tn * p); row.v = r3(tn * p * (1 - p)); row.pe = r3(cn * p); row.pv = r3(cn * p * (1 - p)); row.ok = 1; }
      return row;
    }
    // a trial without an event: its words are the normal (kept only if its set had events: onSet)
    var n = slots.length || Math.max(1, ((trial.question && trial.question.slots) || []).length), right = slots.length ? slots.filter(function (x) { return x && x.correct; }).length : Math.round(clamp(result.prop, 0, 1) * n);
    row.rc = right; row.m = n;
    if (num(m.planned)) { var q = clamp(m.planned, 0.02, 0.99); row.pe = r3(n * q); row.pv = r3(n * q * (1 - q)); row.ok = 1; }
    return row;
  }

  // ---- the window rule
  /** A window's cost against the plan (the general distance from the plan taken out) and its variance; null if empty.
      The variance comes from the share actually right (smoothed: (right + 1)/(words + 2)), never below the plan's: a
      step whose surprises cost a lot moves the share toward one half, where words vary most (RV12-science M6: with the
      plan's variance alone, costly steps passed windows too often). */
  function cost(w) {
    if (!w || !(w.n > 0)) return null;
    var po = (w.c + 1) / (w.n + 2), a = (w.c - w.e) / w.n, va = Math.max(w.v / w.n, po * (1 - po)) / w.n;
    if (w.m > 0) { var qo = (w.rc + 1) / (w.m + 2); a -= (w.rc - w.pe) / w.m; va += Math.max(w.pv / w.m, qo * (1 - qo)) / w.m; }
    return { a: a, va: va };
  }
  /** Gain of window w over the baseline b: {g, se, cg} (cg = the careful side), or null. */
  function gain(w, b, p) {
    p = p || P;
    var x = cost(w), y = cost(b);
    if (!x || !y) return null;
    var g = x.a - y.a, se = Math.sqrt(x.va + y.va);
    return { g: r3(g), se: r3(se), cg: r3(g - p.z * se) };
  }
  /** Gain of a window over the baselines at the same steps (ra, rb: {step: sums}): the precision-weighted mean over the
      steps the window shares with a set baseline. {g, se, cg, n} or null. */
  function gainSteps(ra, rb, p) {
    p = p || P;
    var num0 = 0, den = 0, n = 0;
    Object.keys(ra || {}).forEach(function (k) {
      var b = rb && rb[k], x = cost(ra[k]), y = b && b.done ? cost(b) : null;
      if (!x || !y) return;
      var v = x.va + y.va;
      if (!(v > 0)) return;
      num0 += (x.a - y.a) / v; den += 1 / v; n += ra[k].n;
    });
    if (!(den > 0)) return null;
    var g = num0 / den, se = Math.sqrt(1 / den);
    return { g: r3(g), se: r3(se), cg: r3(g - p.z * se), n: n };
  }
  /** A finished window (inside onSet): passes and confirmations. Returns the marks confirmed. */
  function closeWindow(c, ra, now, day, p) {
    var gn = gainSteps(ra, c.rb, p), out = [];
    c.wins = (c.wins || []).concat([{ at: now, day: day, n: gn ? gn.n : 0, g: gn ? gn.g : null, se: gn ? gn.se : null, cg: gn ? gn.cg : null }]).slice(-p.keepWins);
    if (!gn) return out;
    for (var k = 1; k <= p.maxK; k++) {
      if (c.marks[k]) continue;
      if (k > 1 && !c.marks[k - 1]) { delete c.pass[k]; continue; }
      var thr = (k - 1) * p.step, ps = c.pass[k];
      if (gn.cg >= thr - 1e-9 && (k > 1 || gn.cg > 0)) {
        if (ps && ps.day === day) continue;                          // a second pass needs another sitting day (B-15)
        var n = (ps ? ps.n : 0) + 1;
        c.pass[k] = { n: n, day: day };
        if (n >= p.passes) { c.marks[k] = { c: now, day: day, g: gn.g }; delete c.pass[k]; out.push(markOf(k, c.marks[k])); }
      } else delete c.pass[k];                                       // two windows, one right after the other
    }
    return out;
  }
  function markOf(k, m) {
    var t = k === 1 ? 'Surprises cost you less than when you first met them at the same step' : 'Surprises cost you at least ' + Math.round((k - 1) * P.step * 100) + ' points of accuracy less than when you first met them at the same step';
    return { kind: 'through', k: k, at: m.c, name: 'Composure mark ' + k, text: t + ': two windows of ' + P.winN + ' words through surprises, one right after the other, read on the careful side.' };
  }

  // ---- in memory during a set (record.js calls noteTrial from trial:done)
  var pending = [];
  /** Keep a trial's row until its set ends (set: the set's index in the session, so a tutorial's trials between sets
      never join a set). */
  function noteTrial(trial, result, set) {
    var row = rowOf(trial, result);
    if (row) { if (typeof set === 'number') row.si = set; pending.push(row); }
    return row;
  }
  /** The rows noted for set `set` (all of them without an index); the store is left alone. */
  function takePending(set) {
    var p = pending; pending = [];
    return typeof set === 'number' ? p.filter(function (x) { return x.si === undefined || x.si === set; }) : p;
  }

  /** After a set (inside a store update). o = {now, day (sitting day key), src: 'train' | 'pressure' | 'wild', rows (the
      set's rows; default: the ones noted since the last set)}. Returns the news: {set: {events, c, n, rc, m} | null,
      weathered: {total, milestone} | null, marks: [...], window: {g, se, cg} | null}. */
  function onSet(r, o, p) {
    p = p || P;
    o = o || {};
    var rows = o.rows || takePending(), evRows = rows.filter(function (x) { return x.ev; });
    var out = { set: null, weathered: null, marks: [], window: null };
    if (!evRows.length) return out;                                   // a set without events adds nothing
    var c = ensure(r), now = num(o.now) ? o.now : Date.now(), day = String(o.day || ''), learn = o.src !== 'wild';
    var st = { events: 0, c: 0, n: 0, rc: 0, m: 0, kinds: {} }, before = c.ev;
    rows.forEach(function (x) {
      if (x.ev) { st.events += x.ev.length; x.ev.forEach(function (k) { st.kinds[k] = (st.kinds[k] || 0) + 1; c.evk[k] = (c.evk[k] || 0) + 1; }); st.c += x.c; st.n += x.n; }
      if (!learn && !x.ev) return;                                     // the Wild Night's normal is not the player's normal
      st.rc += x.rc; st.m += x.m;
    });
    c.ev += st.events;
    c.w = [r3(c.w[0] + st.c), c.w[1] + st.n];
    if (learn) c.nm = [c.nm[0] + st.rc, c.nm[1] + st.m];
    c.at = now;
    out.set = { events: st.events, kinds: st.kinds, c: r3(st.c), n: st.n, rc: st.rc, m: st.m };
    WEATHERED.forEach(function (x) { if (before < x && c.ev >= x && !c.ms[x]) { c.ms[x] = now; out.weathered = { total: c.ev, milestone: x }; } });
    if (!out.weathered) out.weathered = { total: c.ev, milestone: null };
    if (!learn) return out;
    // windows at the same step: a set's rows go in their order; its words without a surprise take the step of its
    // surprises; each step's first p.baseN through-words (and the normal words with them) are its baseline, frozen;
    // later words fill the current window until it holds p.winN words
    var setStep = rows.filter(function (x) { return x.ev && num(x.rg); }).map(function (x) { return x.rg; })[0];
    rows.forEach(function (x) {
      if (!x.ok) return;
      var k = String(num(x.rg) ? x.rg : num(setStep) ? setStep : 0), b = c.rb[k] = c.rb[k] || sums();
      if (!b.done) {
        addTo(b, x);
        if (b.n >= p.baseN) { b.done = true; b.at = now; b.day = day; }
        return;
      }
      var a = c.ra[k] = c.ra[k] || sums();
      addTo(a, x); c.wn = (c.wn || 0) + (x.n || 0);
      if (c.wn >= p.winN) {
        var w = c.ra;
        c.ra = {}; c.wn = 0;
        var got = closeWindow(c, w, now, day, p);
        out.window = gainSteps(w, c.rb, p);
        out.marks = out.marks.concat(got);
      }
    });
    return out;
  }

  // ---- reading
  /** The player's composure in numbers: {ev, evk, through: {c, n}, normal: {right, n}, marks: [...], base, wins, next}. */
  function summary(r, pressureRec) {
    var c = obj(obj(r).comp), ms = [];
    Object.keys(obj(c.marks)).forEach(function (k) { var m = c.marks[k]; if (m && num(m.c)) ms.push(markOf(+k, m)); });
    passes(pressureRec).forEach(function (x) { ms.push(x); });
    ms.sort(function (a, b) { return a.at - b.at; });
    var w = Array.isArray(c.w) ? c.w : [0, 0], nm = Array.isArray(c.nm) ? c.nm : [0, 0], per = c.wv === P.wv ? obj(c.rb) : {};
    // base: the first step whose baseline is set; toBase: words still needed by the baseline of the step met last
    var steps = Object.keys(per).map(function (k) { var b = obj(per[k]); return { step: +k, n: b.n || 0, done: !!b.done, at: b.at || null }; });
    var done = steps.filter(function (s) { return s.done; }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    var open = steps.filter(function (s) { return !s.done; }).sort(function (a, b) { return b.step - a.step; })[0];
    return { ev: c.ev | 0, evk: obj(c.evk), through: { c: w[0] || 0, n: w[1] | 0 }, normal: { right: nm[0] | 0, n: nm[1] | 0 }, marks: ms,
      base: done.length ? { n: done[0].n, at: done[0].at, steps: done.length } : null, steps: steps.sort(function (a, b) { return a.step - b.step; }),
      toBase: open ? Math.max(0, P.baseN - open.n) : done.length ? 0 : P.baseN, toWindow: done.length ? Math.max(0, P.winN - (c.wn | 0)) : null,
      wins: Array.isArray(c.wins) ? c.wins.slice() : [] };
  }
  /** Pressure runs passed (counted ones), as composure marks. */
  function passes(pr) {
    var runs = pr && Array.isArray(pr.runs) ? pr.runs : [];
    return runs.filter(function (x) { return x && x.counted !== false && x.hit === true; }).map(function (x) {
      return { kind: 'pressure', at: x.at, name: 'Pressure run passed', ex: x.ex, target: x.target, share: x.share,
        text: 'A counted pressure run at ' + Math.round((x.target || 0) * 100) + ' %: ' + Math.round((x.share || 0) * 100) + ' % of the words through surprises.' };
    });
  }
  function pct(a, b) { return b > 0 ? Math.round(a / b * 100) : null; }
  /** "Through surprises you caught 7 of 9 words (without surprises: 74 %)." — the half credit of repaired words rounds
      down (FRESH-12 L17: "your normal" was never explained). */
  function throughText(c, n, rc, m) {
    if (!(n > 0)) return '';
    var k = Math.floor(c + 1e-9), half = c - k > 0.25;
    return 'Through surprises you caught ' + k + (half ? '½' : '') + ' of ' + n + ' word' + (n === 1 ? '' : 's') + (m > 0 ? ' (without surprises: ' + pct(rc, m) + ' %)' : '') + '.';
  }
  function kindWords(kind, n) { var w = KIND_NAMES[kind] || [kind, kind + 's']; return n + ' ' + (n === 1 ? w[0] : w[1]); }
  function weatheredText(n) { return n + (n === 1 ? ' surprise' : ' surprises') + ' weathered'; }

  ES.game.composure = { P: P, WEATHERED: WEATHERED, KIND_NAMES: KIND_NAMES, blank: blank, ensure: ensure, rowOf: rowOf, expected: expected, isEvent: isEvent, cost: cost, gain: gain, gainSteps: gainSteps,
    noteTrial: noteTrial, takePending: takePending, onSet: onSet, summary: summary, passes: passes, markOf: markOf, throughText: throughText, kindWords: kindWords,
    weatheredText: weatheredText, sums: sums, _reset: function () { pending = []; } };
})(typeof window !== 'undefined' ? window : globalThis);
