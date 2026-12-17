/* ES.game.pressure — the pressure run (1.2; PLAN-v1.2 C5; R19 §3.4, §8.5: pressure training, g = 0.67 in sport and
   police, new for listening; Low 2021: pressure inside a supportive setting). Pure; loads in Node.
   - One counted attempt a day (the sitting day: ES.engine.dose.dayOf; B-15) at a surprise set of an exercise whose
     venue family is open for surprises, with a target the player picks from three around their own share of words
     caught through surprises (ES.engine.composure.pressure.targets: −5, 0, +5 points). Every trial after the first two
     carries an event at the player's own rung; the trials train like any surprise set (event trials never move a
     threshold or the level: B10).
   - A pass (share ≥ target) on the counted attempt becomes a composure mark (composure.js: passes). A miss loses
     nothing: the next day brings a new attempt ("try again tomorrow"). Nothing counts days in a row.
   - A run that ends early, or whose surprises were stopped with the stop control, never counts as an attempt: the
     day's attempt stays open (the stop control is a safety control and costs nothing: R19 §6.4). Runs after the
     day's counted attempt are practice and say so.
   - Only for players who switched surprises on (settings.surprise.mode Soft or Full) once a venue family is open.
   - Planned in Edge whatever the training mode (RV12-code M2). Before it starts, check(ex) dry-runs it: a run that could
     not score (no surprise can come, or its surprises would all come after the words that count) says why and is offered
     as practice only (FRESH-12 H1). Two tabs never both count a run on one day (RV12-code L3).
   Record: the store's `pressure` record (store v3, shell): goal = {ex, target, at} (the last target picked), runs =
   [{id, at, day, ex, target, got, n, share, hit, counted, why}] (the newest 200). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var P = { order: ['crowd', 'conversation', 'repair', 'far'] };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function store() { return ES.core && ES.core.store; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  function rec() {
    try { var r = store() && store().peek ? store().peek('pressure') : null; if (r && typeof r === 'object') return r; } catch (e) { /* none */ }
    return { goal: null, runs: [] };
  }
  function update(fn) {
    var s = store();
    if (!s || typeof s.update !== 'function') { var r = rec(); fn(r); return false; }
    try { return s.update('pressure', function (r) { if (!Array.isArray(r.runs)) r.runs = []; fn(r); }); } catch (e) { return false; }
  }
  /** The sitting day of a moment (B-15), in the engine's day form; the calendar day without the engine. */
  function dayOf(t) {
    var D = E().dose, lr = K().learner();
    try { if (D && typeof D.dayOf === 'function' && lr) return D.dayOf(lr, t); } catch (e) { /* calendar */ }
    return new Date(num(t) ? t : K().now()).toDateString();
  }
  function settings() { try { return E().events ? E().events.settings() : { mode: 'off', unlocked: {} }; } catch (e) { return { mode: 'off', unlocked: {} }; } }
  function runnable(ex) {
    var g = E().items && E().items[ex];
    try { return !!g && typeof g.make === 'function' && (!g.ready || g.ready()); } catch (e) { return false; }
  }

  /** Exercises a pressure run can use: [{ex, name, family, open, events}] (open: surprises on and the family unlocked). */
  function exercises() {
    var S = settings(), V = E().events, lr = K().learner();
    return P.order.filter(runnable).map(function (ex) {
      var fam = V ? V.familyOf(ex) : null, r = V && lr ? V.rec(lr, ex, false) : null;
      return { ex: ex, name: exName(ex), family: fam, open: S.mode !== 'off' && !!fam && !!(S.unlocked || {})[fam], events: r ? Object.keys(r.k || {}).reduce(function (a, k) { return a + (r.k[k] | 0); }, 0) : 0 };
    });
  }
  /** Is today's counted attempt open (the engine's rule on the store record)? */
  function openToday(now, r) {
    var C = E().composure, lr = K().learner();
    r = r || rec();
    try { if (C && C.pressure && lr) return C.pressure.open(lr, r, dayOf(now)); } catch (e) { /* below */ }
    var d = dayOf(now);
    return !(r.runs || []).some(function (x) { return x && x.day === d && x.counted !== false; });
  }
  /** The state for the screen and Home: {on, mode, list, open, today: run | null, last, runs, passes, suggest}. */
  function status(now) {
    now = num(now) ? now : K().now();
    var S = settings(), list = exercises(), r = rec(), d = dayOf(now), runs = (r.runs || []).filter(function (x) { return x && typeof x === 'object'; });
    var today = runs.filter(function (x) { return x.day === d && x.counted !== false; }).slice(-1)[0] || null;
    var open = list.filter(function (x) { return x.open; }), goal = r.goal && typeof r.goal === 'object' ? r.goal : null;
    var suggest = goal && open.some(function (x) { return x.ex === goal.ex; }) ? goal.ex : open.slice().sort(function (a, b) { return b.events - a.events; }).map(function (x) { return x.ex; })[0] || null;
    return { on: S.mode !== 'off', mode: S.mode, list: list, ready: open.length > 0, open: openToday(now, r), today: today, last: runs.slice(-1)[0] || null,
      runs: runs.filter(function (x) { return x.counted !== false; }).length, passes: runs.filter(function (x) { return x.counted !== false && x.hit === true; }).length, suggest: suggest, goal: goal };
  }
  /** Three targets for ex ({base, list: [{target, label, def}]}); the last target picked for ex is preselected. */
  function targets(ex) {
    var C = E().composure, lr = K().learner(), t = null;
    try { t = C && C.pressure && lr ? C.pressure.targets(lr, ex) : null; } catch (e) { t = null; }
    if (!t) t = { base: null, list: [{ target: 0.55, label: '55 % of the words through surprises', def: false }, { target: 0.6, label: '60 % of the words through surprises', def: true }, { target: 0.65, label: '65 % of the words through surprises', def: false }] };
    var g = rec().goal;
    if (g && g.ex === ex && t.list.some(function (x) { return Math.abs(x.target - g.target) < 1e-9; })) t.list.forEach(function (x) { x.def = Math.abs(x.target - g.target) < 1e-9; });
    return t;
  }
  /** Remember the target picked (the store's goal: newer wins between tabs). */
  function pick(ex, target, now) { update(function (r) { r.goal = { ex: ex, target: target, at: num(now) ? now : K().now() }; }); }
  /** The session plan for a pressure run (the shell runs set.flow through flow.start). */
  function plan(ex, target, opts) {
    opts = opts || {};
    var C = E().composure, lr = K().learner(), counted = opts.practice ? false : openToday(opts.now);
    var flow = C && C.pressure && lr ? C.pressure.options(lr, ex, target, { counted: counted }) : { trials: 12, kind: 'pressure', pressure: { target: target, counted: counted } };
    var set = { exId: ex, trials: flow.trials || 12, kind: 'pressure', title: 'Pressure run · ' + exName(ex), target: flow.pressure.target, counted: flow.pressure.counted, flow: flow };
    // its own plan in Edge whatever the training mode (RV12-code M2, DECISIONS 2026-12-17 17:37 UTC): Path and Free sets
    // have no schedule, so a run in them planned no surprise and could never count; profile.settings.mode stays as it is
    return { kind: 'pressure', title: 'Pressure run', mode: 'edge', sets: [set], done: { name: 'pressure', params: { after: true } } };
  }
  /* Can a run in ex score (FRESH-12 H1: a run with no words through surprises can never count, and must say so before
     it starts)? A dry run of the run's own plan on a copy of the learner, CHECK.runs runs' worth of trials on other seeds
     with every pack counted in (nothing is stored, nothing is played), counts the scored words it would tag during or
     after a surprise. → {ok, why: null | 'none' (no surprise can come) | 'floor' (they cost more words than a set may
     lose, so they come after the words that count) | 'tail' (here, at this step, they come after the words that count)
     | 'few', words (per run), events, text} or null when the engine cannot tell. */
  var CHECK = { runs: 3, minWords: 2 };
  function check(ex, opts) {
    opts = opts || {};
    var Eg = E(), lr = K().learner(), C = Eg.composure;
    if (!Eg.flow || !Eg.events || !lr || !lr.state || !Eg.learner || typeof Eg.learner.create !== 'function') return null;
    try {
      var copy = Eg.learner.create(JSON.parse(JSON.stringify(lr.state)), lr.clock || function () { return K().now(); });
      var base = C && C.pressure ? C.pressure.options(copy, ex, 0.6, { counted: false }) : { trials: 12, kind: 'pressure', pressure: { target: 0.6, counted: false } };
      var day = dayOf(opts.now), words = 0, events = 0, tail = 0, floor = 0, hp = K().headphones ? K().headphones() : false;
      var answer = function (spec) {
        var sl = (spec.question && spec.question.slots) || [], ans = sl.map(function (x) { return x.answer; });
        return spec.question && spec.question.mode === 'type' ? { mode: 'type', typed: ans.map(String) } : { picks: ans };
      };
      var go = function () {
        for (var k = 0; k < CHECK.runs; k++) {
          var sc = Eg.flow.start(ex, Object.assign({}, base, { learner: copy, mode: 'edge', seed: 'pressure-check:' + day + ':' + ex + ':' + k, headphones: hp, surprise: opts.surprise }));
          for (var spec, guard = 0; (spec = Eg.flow.next(sc)) && guard < 80; guard++) {
            var m = spec.meta || {};
            if (spec.audio && spec.audio.events && m.ev) {
              events++;
              if (m.ev.list.every(function (e) { return e.how === 'tail'; })) { tail++; if (m.ev.floor) floor++; }
              Eg.events.tag(spec, null);
              (m.tags || []).forEach(function (t) { if (t === 'during' || t === 'after') words++; });
            }
            Eg.flow.answer(sc, spec, answer(spec));
          }
        }
      };
      var packs = Object.keys((ES.data && ES.data.packs) || {}), D = Eg.items && Eg.items.data;
      if (packs.length && D && typeof D.fromPacks === 'function') D.fromPacks(packs, go); else go();
      var per = words / CHECK.runs, ok = per >= CHECK.minWords;
      var why = ok ? null : !events ? 'none' : tail === events ? (floor * 2 >= tail ? 'floor' : 'tail') : 'few';
      return { ok: ok, why: why, words: Math.round(per * 10) / 10, events: events / CHECK.runs, text: ok ? '' : whyText(ex, why, per) };
    } catch (e) { return null; }
  }
  function whyText(ex, why, per) {
    var nm = exName(ex), soft = settings().mode === 'soft';
    if (why === 'none') return 'With the kinds of surprise switched on now, none can come in ' + nm + ' yet, so a run here would have nothing to score and could not count.';
    if (why === 'floor') return 'Right now a surprise costs you so many words in ' + nm + ' that a run would play its surprises after the words that count, so it could not count. Sets with surprises measure that again as you train; this page checks each time you open it.';
    if (why === 'tail') return 'At your surprise step, the sounds in ' + nm + ' come after the words that count, so a run here would have nothing to score and could not count. Pick another exercise' + (soft ? ', or choose Full in Settings' : '') + '.';
    return 'A run in ' + nm + ' would score about ' + Math.round(per) + ' word' + (Math.round(per) === 1 ? '' : 's') + ' through surprises, too few to count. Pick another exercise.';
  }
  /** After a pressure set (outside the game record's update: the store's own record). entry = the set record (flow.end:
      ev.pressure carries the verdict); o = {now, id, partial}. Returns the news {run, pass, practice, text} or null. */
  function onSet(entry, o) {
    o = o || {};
    var ev = entry && entry.ev, pv = ev && ev.pressure;
    if (!entry || !pv) return null;
    var now = num(o.now) ? o.now : K().now(), day = dayOf(now), n = pv.n | 0, partial = !!(o.partial || entry.partial), stopped = !!(ev.stopped || pv.stopped || entry.stopped);
    var counted = pv.counted !== false && !partial && !stopped && n > 0, why = !n ? 'no event words' : partial ? 'ended early' : stopped ? 'surprises stopped' : pv.counted === false ? 'practice' : null;
    var run = { id: String(o.id || ('p' + now)), at: now, day: day, ex: entry.ex, target: num(pv.target) ? pv.target : null, got: pv.got | 0, n: n,
      share: num(pv.share) ? pv.share : null, hit: counted ? pv.hit === true : null, counted: counted };
    if (why) run.why = why;
    var first = false, late = false;
    update(function (r) {
      // RV12-code L3: another tab may have stored that day's counted run meanwhile; then this one is practice
      if (run.counted && (r.runs || []).some(function (x) { return x && x.id !== run.id && x.day === day && x.counted !== false; })) {
        run.counted = false; run.hit = null; run.why = 'practice'; late = true;
      }
      first = run.counted && run.hit && !(r.runs || []).some(function (x) { return x && x.counted !== false && x.hit === true; });
      r.runs = (r.runs || []).filter(function (x) { return !(x && x.id === run.id); }).concat([run]);
    });
    var practice = pv.counted === false || late;
    return { run: run, pass: run.counted && run.hit === true, first: !!first, practice: practice, text: say(run, practice) };
  }
  function pct(x) { return Math.round((x || 0) * 100) + ' %'; }
  /** The run in words: a pass, a miss (nothing lost), practice, or a run that did not count. */
  function say(run, practice) {
    var got = run.got + ' of ' + run.n + ' word' + (run.n === 1 ? '' : 's') + ' through surprises (' + pct(run.share) + ')', tg = run.target !== null ? 'target ' + pct(run.target) : 'no target';
    if (!run.n) return 'This run had no words after surprises to score, so it did not count. Today’s counted attempt is still open.';
    if (practice) return 'Practice run: ' + got + ', ' + tg + '. Practice runs never count; today’s counted attempt is done.';
    if (!run.counted) return 'This run ' + (run.why === 'surprises stopped' ? 'had its surprises stopped' : 'ended early') + ', so it did not count: today’s counted attempt is still open. ' + got + '.';
    if (run.hit) return 'Pressure run passed: ' + got + ', ' + tg + '. It counts as a composure mark.';
    return 'Pressure run: ' + got + ', ' + tg + '. Nothing is lost: try again tomorrow.';
  }

  ES.game.pressure = { P: P, rec: rec, update: update, dayOf: dayOf, exercises: exercises, openToday: openToday, status: status, targets: targets, pick: pick, plan: plan,
    check: check, CHECK: CHECK, onSet: onSet, say: say };
})(typeof window !== 'undefined' ? window : globalThis);
