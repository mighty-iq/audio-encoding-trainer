/* Earshot engine — composure logic (1.2; PLAN-v1.2 C5–C6; CONTRACTS-v1.2 §2.4; R19 §8.2, §8.5). C1–C3 (coping actions,
   notice-then-return, tension taps) live with the events (events.js); this file holds what spans sets and days.
   - C5 pressure run (R19 §8.5; pressure training g = 0.67 in sport and police, new for listening): one counted attempt
     a day at a surprise set with a target the player picked from three around their own recent share of words caught
     through surprises; a miss loses nothing and the next day brings a new attempt. The engine gives the targets, the
     set's options (flow.start: every trial after the first two carries an event at the player's rung) and the verdict;
     the record of runs is the game's (store `pressure`, shell's schema: runs [{id, at, day, ex, …}]).
   - C6 dose (R19 §8.2: one session already helps and effects grow to about 4–7 sessions; Saunders 1996, Low 2021):
     blocks of 6–8 surprise sessions (sitting days with at least one event trial; the size drawn per block from the
     player's seed), then a held-out check in the Lab is due (lab12's "Through" probe calls checked() when it is done,
     which starts the next block). State: learner.state.evb.b = {k, n, need, days, due, at}.
   - The first event of each sitting is marked (meta.ev.first; R19 §8.2: logged apart as the first-event cost). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var P = {
    BLOCK: [6, 8],
    // C5: the set (trials, every one after the first two with an event), the targets around the player's share of
    // words caught through surprises (−5, 0, +5 points, 5-point steps, within 30–95 %), the share before any data
    PRESSURE: { trials: 12, steps: [-0.05, 0, 0.05], min: 0.3, max: 0.95, prior: 0.6, minWords: 20 }
  };
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function dayOf(lr, t) { return E.dose && E.dose.dayOf ? E.dose.dayOf(lr, t) : new Date(typeof t === 'number' ? t : lr.clock()).toDateString(); }

  // ---- C6 dose blocks
  function blockRec(lr, make) {
    var st = lr.state;
    if (!st.evb || typeof st.evb !== 'object') { if (!make) return null; st.evb = {}; }
    if (!st.evb.b && make) st.evb.b = newBlock(lr, 0);
    return st.evb.b || null;
  }
  function newBlock(lr, k) {
    var r = ES.core.rng(String(lr.state.seed || 'p') + ':block:' + k), need = P.BLOCK[0] + Math.floor(r.next() * (P.BLOCK[1] - P.BLOCK[0] + 1));
    return { k: k, n: 0, need: need, days: [], due: false, at: lr.clock() };
  }
  /** The block as the shell and the Lab read it: {k, n, need, due, days}. */
  function block(lr) { lr = E.lrOf(lr); var b = blockRec(lr, false); return b ? JSON.parse(JSON.stringify(b)) : { k: 0, n: 0, need: null, due: false, days: [] }; }
  /** An answered event trial on `day` (events.after): the day counts once in the block; due when it is full. */
  function noteDay(lr, day) {
    var b = blockRec(lr, true);
    if (b.days.indexOf(day) >= 0 || (b.days.length && !E.stage.newer(b.days[b.days.length - 1], day))) return b;
    b.days = b.days.concat([day]).slice(-P.BLOCK[1]); b.n++; b.at = lr.clock();
    if (b.n >= b.need) b.due = true;
    return b;
  }
  /** The Lab's held-out check was done (lab12's Through probe): the next block starts. */
  function checked(lr) {
    lr = E.lrOf(lr);
    var b = blockRec(lr, true), nb = newBlock(lr, b.k + 1);
    lr.state.evb.b = nb;
    return nb;
  }

  // ---- C5 pressure runs
  /** The player's share of words caught on event trials (during and after their events), from the events ladder's
      decayed tallies (events.js rec.tg), or null with fewer than minWords such words. */
  function share(lr, ex) {
    var r = E.events && E.events.rec(E.lrOf(lr), ex, false), tg = r && r.tg;
    if (!tg || tg[1] < P.PRESSURE.minWords) return null;
    return Math.round(tg[0] / tg[1] * 1000) / 1000;
  }
  /** Three targets to pick from: [{target, label, def}] around the player's share (the middle one suggested). */
  function targets(lr, ex) {
    var s = share(lr, ex), base = s === null ? P.PRESSURE.prior : s, out = [];
    P.PRESSURE.steps.forEach(function (d, i) {
      var t = clamp(Math.round((base + d) * 20) / 20, P.PRESSURE.min, P.PRESSURE.max);
      if (!out.some(function (o) { return o.target === t; })) out.push({ target: t, label: Math.round(t * 100) + ' % of the words through surprises', def: i === 1 });
    });
    if (!out.some(function (o) { return o.def; })) out[Math.floor(out.length / 2)].def = true;
    return { base: s, list: out };
  }
  /** Whether today's counted attempt is still open: a store `pressure` record's runs ({day, counted}) on this day. */
  function open(lr, record, day) {
    lr = E.lrOf(lr);
    var d = day || dayOf(lr), runs = record && Array.isArray(record.runs) ? record.runs : [];
    return !runs.some(function (r) { return r && r.day === d && r.counted !== false; });
  }
  /** flow.start options for a pressure run at `target` in exercise ex (the shell adds learner, seed, headphones). It
      trains like any surprise set (event trials never move a threshold or the level) and is counted when open(). */
  function options(lr, ex, target, opts) {
    opts = opts || {};
    return { trials: P.PRESSURE.trials, kind: 'pressure', pressure: { target: clamp(+target || P.PRESSURE.prior, P.PRESSURE.min, P.PRESSURE.max), counted: opts.counted !== false } };
  }
  /** The verdict from the set record (flow.end's ev.tags): {got, n, share, target, hit}; null when no event word was
      scored (a run without events is no attempt). */
  function result(setRecord, target) {
    var tg = setRecord && setRecord.ev && setRecord.ev.tags;
    if (!tg) return null;
    var got = tg.during[0] + tg.after[0], n = tg.during[1] + tg.after[1];
    if (!n) return null;
    var sh = Math.round(got / n * 1000) / 1000, t = num(target) ? target : null;
    return { got: got, n: n, share: sh, target: t, hit: t === null ? null : sh >= t - 1e-9, stopped: !!setRecord.ev.stopped };
  }

  function clean(x) {
    if (!x || typeof x !== 'object' || !num(x.at)) return null;
    var days = (Array.isArray(x.days) ? x.days : []).filter(function (d) { return typeof d === 'string'; }).slice(-P.BLOCK[1]);
    return { k: num(x.k) && x.k >= 0 ? Math.floor(x.k) : 0, n: num(x.n) && x.n >= 0 ? Math.floor(x.n) : 0, need: clamp(num(x.need) ? Math.round(x.need) : P.BLOCK[0], P.BLOCK[0], P.BLOCK[1]),
      days: days, due: !!x.due, at: x.at };
  }

  E.composure = { P: P, block: block, noteDay: noteDay, checked: checked, share: share, targets: targets, open: open, options: options, result: result, clean: clean,
    pressure: { targets: targets, open: open, options: options, result: result, share: share } };
})(typeof window !== 'undefined' ? window : globalThis);
