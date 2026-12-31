/* ES.game.returns — coming back never costs anything (pure; loads in Node). Two moments, both offered as a chance
   to see what stayed with you, never as a warning about absence (no streaks, no lives, no "you missed" texts):
   - After ≥ 2 days away the planner opens with a gentle set (kind 'fresh'); after it we say whether the level held, from the
     set entry's fresh.before/after (the engine's exercise index, higher = better; the number itself is not shown: its sign
     and units read the wrong way for dB dials, RV-claims C10). Source for the wording: in large studies of online training
     games, skill mostly survived breaks and came back within a game or two (Kumar et al. 2022 [full], R5 §5.4) — games, not
     listening, so it is stated as such (C25).
   - Morning check (kind 'overnight'): the first set of a day re-tests the last day's hardest condition with voices kept out of
     that set where the pool allows (transfer to new talkers appeared after sleep: Xie, Earle & Myers 2018 [full], PLAN §7).
     After the set we give the plain count of its first answers that went right (entry.overnight.n), without a verdict or a
     percentage (FC-04).
   Which of them opens the next session is the planner's to say (1.3: planner.tonight(planOptions).sets[0], so the mix, the
   mode and "Not tonight" are in it; planOptions is the shell's, the same as for Start). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var GAMES = 'In large studies of online training games, skill mostly survived breaks and came back within a game or two';

  function E() { return ES.engine || {}; }
  function K() { return ES.game.core; }
  function logOf(opts) {
    if (opts && opts.log) return opts.log;
    try { return ES.core.store.peek('log'); } catch (e) { return { sessions: [] }; }
  }
  function realSessions(log) { return ((log && log.sessions) || []).filter(function (s) { return s && s.start && !s.demo; }); }
  function sameDay(a, b) { return new Date(a).toDateString() === new Date(b).toDateString(); }

  /** The set that opens the next session, when it is one of the two: {kind, exId, daysAway, text} or null. */
  function opening(opts, log, now) {
    var P = E().planner, ss = realSessions(log);
    if (!P || !ss.length) return null;
    var I = ES.ui && ES.ui.sessionInfo, o = { learner: opts.learner || K().learner(), log: { sessions: ss }, now: now, available: opts.available };
    if (typeof P.tonight === 'function') {
      var set = (P.tonight(!opts.log && I && typeof I.planOptions === 'function' ? I.planOptions() : o).sets || [])[0];
      return set && (set.kind === 'fresh' || set.kind === 'overnight') ? set : null;
    }
    var f = P.freshEars(o);                                                // a planner without tonight()
    if (f) return { kind: 'fresh', exId: f.exId, daysAway: f.daysAway };
    var n = ss.some(function (s) { return sameDay(s.start, now); }) ? null : P.overnight(o);
    return n ? { kind: 'overnight', exId: n.exId, text: n.text } : null;
  }
  /** What the next session opens with: {kind: 'fresh'|'overnight', ex, title, text} or null. */
  function upcoming(opts) {
    opts = opts || {};
    var s = null;
    try { s = opening(opts, logOf(opts), opts.now || K().now()); } catch (e) { s = null; }
    if (!s) return null;
    if (s.kind === 'fresh') return { kind: 'fresh', ex: s.exId, days: s.daysAway, title: 'Welcome back', text: 'Your next session opens gently, then shows what stayed. ' + GAMES + '.' };
    return { kind: 'overnight', ex: s.exId, title: 'Morning check', text: (s.text ? s.text + ' ' : '') + 'In one study, accent learning carried over to a new talker only after a night’s sleep; this set lets you check it.' };
  }
  /** Lines for the screen after a fresh or overnight set: [{kind, title, text}] (empty for other sets). opts.results:
      the set's answered trials in order ({correct}), as the shell's set:done hook gives them. */
  function afterSet(entry, opts) {
    opts = opts || {};
    var out = [];
    if (!entry) return out;
    if (entry.fresh && typeof entry.fresh.before === 'number' && typeof entry.fresh.after === 'number') {
      var dlt = entry.fresh.after - entry.fresh.before, days = entry.fresh.daysAway;
      var away = days ? 'after ' + days + ' days away' : 'after your break';
      var text = dlt >= -0.5 ? 'Your level held ' + away + (dlt >= 0.5 ? ', and even rose.' : '.')
        : 'A little rust ' + away + '. ' + GAMES + '.';
      out.push({ kind: 'fresh', title: 'Welcome back', text: text });
    }
    if (entry.overnight && entry.overnight.n) {
      var on = entry.overnight, d = on.focus ? K().dialDef(entry.ex, on.focus) : null;
      var what = d ? d.label.charAt(0).toLowerCase() + d.label.slice(1) : 'the hardest condition';
      // plain counts, no verdict and no percentage: a few answers judge nothing (RV-play P18, FC-04); they are the set's first
      var rs = Array.isArray(opts.results) ? opts.results.slice(0, on.n) : null, at = ' at the hardest level of your last training day' + (d ? ' (' + what + ')' : '') + '.';
      var text2 = rs && rs.length === on.n ? rs.filter(function (r) { return r && r.correct; }).length + ' of ' + on.n + ' right' + at : on.n + ' ' + ES.game.words.noun(entry.ex, on.n) + at;
      out.push({ kind: 'overnight', title: 'Morning check', text: text2 });
    }
    return out;
  }

  ES.game.returns = { upcoming: upcoming, afterSet: afterSet };
})(typeof window !== 'undefined' ? window : globalThis);
