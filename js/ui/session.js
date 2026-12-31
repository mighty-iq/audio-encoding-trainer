/* ES.ui.session — one training session: plan → sets → results → log (PLAN §7; CONTRACTS §5, §7, §11).
   Real sets run through the engine's set runner (ES.engine.flow: start → next → answer → end), which owns the
   controller, generators, scoring and learner updates; the shell saves the learner between trials and the log at
   set ends, never during a stimulus. Real sessions need the planner, the audio engine and voice clips; until then
   (or with ES_CONFIG.demo) a demo session of tone trials keeps the flow testable. While a set runs ES.ui.inSet is
   true, so Chimera invitations wait for the screen between sets. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, S = null, MAX_REPLACE = 3, SS = ES.ui.sessionStore;
  ES.ui.inSet = false;

  function store() { return ES.core.store; }
  function report(where, e) {
    if (win.console) console.error('[session ' + where + ']', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'session', msg: where + ': ' + String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }
  function settings() { return store().peek('profile').settings || {}; }
  var I = ES.ui.sessionInfo, NAMES = I.NAMES, flowOk = I.flowOk, engineReady = I.engineReady, runnable = I.runnable,
    realAvailable = I.realAvailable, exInfo = I.exInfo, labInfo = I.labInfo, focusLevel = I.focusLevel, levelText = I.levelText,
    pbText = I.pbText, fallbackEntry = I.fallbackEntry, needsTutorial = I.needsTutorial;
  function E() { return ES.engine; }
  var behind = false;                                             // another tab changed the learner's record during a set
  /** The engine's learner follows the stored record (other tabs may have trained or imported a backup); call outside sets. */
  function syncLearner() {
    var L = E().learner;
    behind = false;
    if (L && typeof L.load === 'function') { try { L.load(store().get('learner')); } catch (e) { report('learner load', e); } }
  }
  /** Weekly Night Out and other replays of fixed items never teach the learner (RV M8): learn:false on the session
      or the set, or setting.noUpdate / meta.learn === false on the trial. */
  function noLearn(set, trial) {
    return !!((S && S.learn === false) || (set && set.plan && set.plan.learn === false) ||
      (trial && trial.setting && trial.setting.noUpdate) || (trial && trial.meta && trial.meta.learn === false));
  }
  function saveLearner() {
    var L = E().learner;
    if (L && typeof L.save === 'function') { try { L.save(); } catch (e) { report('learner save', e); } }
  }

  // "Not tonight" (1.3 X3, K5): kept in memory with the training day, gone when the day changes or the page reloads
  var skips = { day: '', ex: [] };
  function trainingDay(now) { var D = E().dose; return D && typeof D.dayOf === 'function' && E().lrOf ? D.dayOf(E().lrOf(), now) : U.dayKey(now); }
  /** The exercises the player does not want tonight. */
  function skipped(now) { return skips.day === trainingDay(now || Date.now()) ? skips.ex.slice() : []; }
  /** Leave an exercise out of tonight's plan (skip(ex, false): put it back). The planner keeps the last one that can play. */
  function skip13(exId, on) {
    var list = skipped().filter(function (x) { return x !== exId; });
    if (on !== false) list.push(exId);
    skips = { day: trainingDay(Date.now()), ex: list };
    return list.slice();
  }

  /** The planned session: {sets, demo, notes, entry: {lead, mix, minutes, plan} for the log, empty: the planner's own words
      when nothing can play}. The options are Home's (ES.ui.sessionInfo.planOptions). */
  function buildPlan(mode, only) {
    if (realAvailable()) {
      try {
        var o = I.planOptions({ mode: mode, only: only }), p = E().planner.session(o);
        var sets = (p && p.sets || []).filter(function (s) { return s && runnable(s.exId); }), notes = (p && p.notes || []).slice();
        // K4: what the planner reads back from the log; an extra Storm session from its own list is not the evening's plan
        var entry = { lead: p && p.lead || null, mix: p && p.mix || '', minutes: p && p.minutes || o.minutes };
        if (!(Array.isArray(only) && only.length)) entry.plan = 1;
        if (sets.length) return { sets: sets, demo: false, notes: notes, entry: entry };
        var why = notes.filter(function (n) { return n && n.text && (n.kind === 'mix' || n.kind === 'nodata'); })[0];
        if (why) return { sets: [], demo: false, notes: notes, empty: why.text };
      } catch (e) { report('planner', e); }
    }
    return { sets: ES.ui.demo.plan().sets, demo: true, notes: [] };
  }

  function active() { return !!(S && !S.done); }
  function state() { return S; }
  function currentSet() { return S ? S.sets[S.setIndex] : null; }

  /** Start a session (call from the Start tap, so sound can unlock). opts (the game's venue sets and the Weekly
      Night Out): {sets:[planner-shaped sets, may carry make(i, ctx), title, pin, focus, family, learn], kind, title,
      done:{name, params}, learn:false (never teaches the learner: RV M8), mode (one session in that mode), only:[exId]
      (a planned session from those exercises alone)}. → the session, or null when nothing in the mix can play here (the
      planner's words are shown; the demo never stands in for a mix). */
  function start(opts) {
    opts = opts && typeof opts === 'object' ? opts : {};
    var id = U.uid('s');
    syncLearner();
    // 1.2 (game12, requests 2026-12-10 23:20): opts.mode plays one planned session in that mode (Storm) and leaves
    // profile.settings.mode as it is
    var mode = typeof opts.mode === 'string' && opts.mode ? opts.mode : settings().mode || 'edge';
    var plan = opts.sets ? { sets: opts.sets.filter(function (x) { return x && (typeof x.make === 'function' ? !!ES.engine.score : runnable(x.exId)); }), demo: false, notes: [] } : buildPlan(mode, opts.only);
    if (plan.empty) { if (ES.ui.toast) ES.ui.toast(plan.empty); return null; }
    if (!plan.sets.length) plan = { sets: ES.ui.demo.plan().sets, demo: true, notes: [] };
    S = { id: id, start: Date.now(), mode: mode, demo: plan.demo, setIndex: 0, done: false, demoTmr: 6, rows: [], notes: plan.notes,
      kind: opts.kind || null, title: opts.title || null, doneRoute: opts.done || null, learn: opts.learn === false ? false : undefined,
      sets: plan.sets.map(function (p, i) {
        return { index: i, exId: p.exId, n: Math.max(1, p.trials | 0 || 20), plan: p, results: [], pb: false, activeStart: 0, plateau: null, demo: plan.demo, sc: null };
      }) };
    S.log = { id: S.id, start: S.start, end: S.start, activeMs: 0, mode: S.mode, sets: [] };
    if (S.demo) S.log.demo = true;
    if (S.kind) S.log.kind = S.kind;
    if (plan.entry) Object.keys(plan.entry).forEach(function (k) { S.log[k] = plan.entry[k]; });
    ES.core.clock.start();
    beginSet(0);
    persist();
    return S;
  }
  /** The set's engine context. A set that must not teach the learner (RV M8) runs a learn:false flow. After a
      reload the stored snapshot is resumed (same trial count, anchors and replacement cap; RV M11). */
  function openFlow(set) {
    var p = set.plan;
    // "today's amount reached" (B1) is shown on the screen of the set in which it turns true (custom views too)
    if (!set.demo && typeof set.doseBefore !== 'boolean' && typeof p.make !== 'function') set.doseBefore = !!I.today(set.exId).reached;
    if (set.demo || set.sc || !flowOk() || typeof p.make === 'function') return;
    try {
      if (set.snap && typeof E().flow.resume === 'function') {     // custom views (Seek) pick up set.sc too
        set.sc = E().flow.resume(set.snap, {});
        set.snap = null;
        if (set.sc) { if (noLearn(set)) set.sc.learn = false; return; }
      }
      var free = S.mode === 'free' && settings().free && settings().free.exId === set.exId ? settings().free.dials || null : null;
      // a custom view (Seek) opens its own flow, except that Free mode's hand-set dials must reach it
      if (exInfo(set.exId).view === 'custom' && !(free && Object.keys(free).length)) return;
      var fo = { mode: S.mode, seed: S.id + ':' + set.index, headphones: !!settings().headphones, kind: p.kind,
        hint: p.hint, avoidVoices: p.avoidVoices, daysAway: p.daysAway, lab: labInfo(), trials: Math.max(1, set.n - set.results.length),
        pin: p.pin, focus: typeof p.focus === 'string' ? p.focus : undefined, family: typeof p.family === 'string' ? p.family : undefined,
        overrides: free && Object.keys(free).length ? free : null, role: p.role, check: p.check === true ? true : undefined,
        listen: p.listen === false ? false : undefined, learn: noLearn(set) ? false : undefined, packs: p.packs === 'first' || p.packs === 'all' || p.packs === 'present' ? p.packs : undefined,
        // 1.3: the player's Challenge (never for a session with a kind of its own; the engine leaves out the other fixed
        // sets: K21) and the rung an aimed set plays (S4)
        challenge: !S.kind && settings().challenge === 'hard' ? 'hard' : undefined, aim: p.aim || undefined,
        answer: p.answer && p.answer.force ? p.answer : undefined };
      // 1.2 (game12, requests 2026-12-10 23:20): a plan set may carry flow.start options the engine built (Wild Night's
      // stop.flow, a pressure run's options); they go over the defaults, but a set that must not teach stays learn:false
      // and surprises stopped this session stay off (B7)
      if (p.flow && typeof p.flow === 'object') Object.keys(p.flow).forEach(function (k) { if (!U.badKey(k)) fo[k] = p.flow[k]; });
      if (noLearn(set)) fo.learn = false;
      if (S.evOff) fo.surprise = { mode: 'off' };
      set.sc = E().flow.start(set.exId, fo);
    } catch (e) { report('flow.start', e); set.sc = null; }
  }
  /** C-13: play the current set with the packs that are loaded (the gate's "Play with these"): its engine context opens
      again on them. */
  function usePresent() {
    var set = currentSet();
    if (!set || set.finished) return;
    set.plan.packs = 'present'; set.sc = null; set.snap = null;
    openFlow(set);
    persist();
  }
  function beginSet(i) {
    if (!S || !S.sets[i]) { finish(); return; }
    S.setIndex = i;
    var set = S.sets[i];
    set.activeStart = ES.core.clock.activeMs();
    if (needsTutorial(set.exId)) { ES.ui.inSet = false; ES.core.router.go('tutorial', { exId: set.exId, set: i }, { replace: i > 0 }); return; }
    openFlow(set);                                   // the set's engine context opens only when its trials start
    ES.ui.inSet = true;
    ES.core.router.go('play', { set: i }, { replace: i > 0 });
  }
  /** After a tutorial run inside a session: start the set it was guarding. */
  function afterTutorial() {
    if (!active()) return false;
    var set = currentSet();
    set.activeStart = ES.core.clock.activeMs();
    openFlow(set);
    ES.ui.inSet = true;
    ES.core.router.go('play', { set: S.setIndex }, { replace: true });
    return true;
  }

  /** The next trial of the current set, or null when the engine says the set is complete. */
  function makeTrial() {
    var set = currentSet(), i = set.results.length, seed = S.id + ':' + set.index + ':' + i + (set.salt ? ':r' + set.salt : '');
    if (set.demo || set.exId === 'demo') {
      var rng = ES.core.rng(seed), last2 = set.results.slice(-2);
      var anchor = (i > 0 && i % 5 === 4) || (last2.length === 2 && !last2[0].correct && !last2[1].correct);
      return ES.ui.demo.make(rng, { tmr: anchor ? Math.min(ES.ui.demo.MAX_TMR, S.demoTmr + 6) : S.demoTmr, twoSlots: i % 3 === 2, anchor: anchor });
    }
    var t;
    if (typeof set.plan.make === 'function') {          // fixed trials (the Weekly Night Out): identical for everyone
      t = set.plan.make(i, { mode: S.mode, set: set.plan, index: i, results: set.results.slice(), headphones: !!settings().headphones });
      if (!t) return null;
    } else if (set.sc) {
      if (set.ahead && !noLearn(set) && ES.ui.surprise && !ES.ui.surprise.on()) calmAhead(set);     // switched off in Settings meanwhile
      set.ahead = null;
      var drawn = !set.sc.pending;
      t = set.sc.pending || E().flow.next(set.sc);    // an aborted trial stays pending, so it is shown again, not re-drawn
      if (!t) return null;
      if (drawn) persist();                           // a reload now replaces this trial instead of replaying it (M11)
      return finishTrial(t, seed, set);
    } else {
      var r2 = ES.core.rng(seed), learner = store().peek('learner');
      var ctx = { mode: S.mode, rng: r2.fork('controller'), recent: (learner.recent || {})[set.exId] || [], breadth: (learner.breadth || {})[set.exId] || 0,
        set: set.plan, index: i, prev: set.results.slice(-5), headphones: !!settings().headphones };
      var setting = E().controller.next(set.exId, ctx);
      t = E().items[set.exId].make(r2.fork('items'), setting, ctx);
      if (!t.setting) t.setting = setting;
    }
    // a replacement of a trial the flow did not draw: a new render seed (the flow draws new items itself; RV M6)
    if (set.salt && t._salt !== set.salt) {
      t.seed = String(t.seed != null ? t.seed : seed) + ':r' + set.salt;
      if (t.setting) t.setting.seed = t.seed;
      t._salt = set.salt;
    }
    return finishTrial(t, seed, set);
  }
  /** 1.3 K20: the next trial, drawn during the wait after a right answer. It stays pending, so leaving charges nothing.
      Null where the set is over, a listen-only block comes first, or the set does not run through the engine's flow. */
  /** A trial drawn ahead with a surprise, after the surprises were stopped or switched off: another one comes in its place at
      no charge; in a fixed set, whose sounds are the same for everyone, it stays and loses the surprise. */
  function calmAhead(set) {
    var sc = set && set.sc, t = sc && sc.pending;
    if (!t || set.ahead !== t || !t.meta || !t.meta.ev) return;
    set.ahead = null;
    try { if (noLearn(set)) ES.ui.trialView.stripEvents(t); else E().flow.skip(sc, { free: true, bad: [] }); } catch (e) { report('flow.skip', e); }
  }
  function drawAhead() {
    var set = currentSet(), F = E().flow;
    if (!set || set.finished || set.demo || !set.sc || set.sc.pending || typeof set.plan.make === 'function' || set.results.length >= set.n) return null;
    if (typeof F.listenDue === 'function' ? F.listenDue(set.sc) : set.lastOut && set.lastOut.listen) return null;
    return (set.ahead = makeTrial());
  }
  function finishTrial(t, seed, set) {
    if (t.seed == null) t.seed = seed;
    if (!t.ex) t.ex = set.exId;
    return t;
  }
  /** How a trial is scored: the demo scorer; the set's flow (updates the learner, counts toward the set) for
      trials the flow made; plain ES.engine.score for anything else (tutorial trials: no learner update). */
  function scorer(trial) {
    if (trial && trial.meta && trial.meta.demo) return ES.ui.demo.score;
    var set = currentSet(), fromFlow = !!(trial && trial.meta && trial.meta.decision);
    if (set && set.sc && fromFlow) return function (t, r) {
      // a trial flagged not to teach (RV M8) still advances the set, with the learner left alone
      var sc = set.sc, was = sc.learn, quiet = noLearn(set, t);
      if (quiet) sc.learn = false;
      try { var out = E().flow.answer(sc, t, r); } finally { if (quiet) sc.learn = was; }
      set.lastOut = out;
      I.m4Out(S, out);                                  // M4: a fast tap set aside (said once a session)
      var dp = t.meta && t.meta.decision && t.meta.decision.path;
      if (dp) set.pathAt = dp;                          // Path mode: where the set is, and its moves (RV P4)
      if (out.path && (out.path.advanced || out.path.back)) set.pathMoves = (set.pathMoves || []).concat([{ advanced: !!out.path.advanced, back: !!out.path.back, i: out.path.i }]);
      return out.result;
    };
    return function (t, r) { return E().score(t, r); };
  }
  /** Tutorial trials never touch the learner or the set. */
  function plainScorer(trial) {
    if (trial && trial.meta && trial.meta.demo) return ES.ui.demo.score;
    return function (t, r) { return E().score(t, r); };
  }
  /** Record an answered trial (at answer time, after the stimulus). opts.learned: the caller's flow already
      updated the learner (custom views that drive ES.engine.flow themselves). */
  function record(trial, result, resp, opts) {
    var set = currentSet();
    if (!set) return;
    var rec = I.recOf(trial, result, focusLevel);
    set.results.push(rec);
    var row = I.rowOf(trial, set.exId, rec, result);
    S.rows.push(row);
    try { Object.defineProperty(trial, '_row', { value: row, configurable: true, writable: true, enumerable: false }); } catch (e) { /* frozen */ }
    if (trial.meta && trial.meta.demo) S.demoTmr = ES.ui.demo.nextTmr(S.demoTmr, rec.correct);
    else if (!noLearn(set, trial)) {
      var L = E().learner;
      if (!set.sc && !(opts && opts.learned) && L && typeof L.update === 'function') { try { L.update(trial, result); } catch (e) { report('learner', e); } }
      saveLearner();                                  // persistence is the shell's: after every answer, between stimuli
    }
    persist();
    ES.hooks.emit('trial:done', { trial: trial, result: result, response: resp, set: set.index, index: set.results.length - 1, demo: !!set.demo });
  }
  /** A trial that could not be played (skipped) or was interrupted twice (voided) is replaced by a NEW trial; it is
      never charged to the player. After MAX_REPLACE replacements the set ends early and is logged as partial. */
  /* fix4-ui (RV11b-code H2b): why a trial could not be played. Only a sound that could not be loaded, decoded or
     prepared in time is the connection's or the device's ('sounds'); a trial the app failed to make, or a render that
     threw for another reason, is the app's ('error'), and the Results screen says so. */
  var SOUND_FAIL = /pack .*(could not be loaded|took too long|loaded without)|cannot load the pack|missing clip|cannot decode|decode failed|Web Audio is not available|took too long to prepare|offline render|no sound to play|^skipped$/i;
  function failKind(reason, engineKind) {
    var r = String(reason || 'skipped');
    if (r === 'voided') return 'voided';
    if (engineKind === 'material') return 'material';       // the engine's tag (flow.errorKind): nothing in this build
    if (engineKind === 'code' || /^generator:/.test(r)) return /in this build/.test(r) ? 'material' : 'error';
    return SOUND_FAIL.test(r) ? 'sounds' : 'error';
  }
  function replaceTrial(trial, reason, engineKind) {
    var set = currentSet();
    if (!set) return false;
    set.replacements = (set.replacements || 0) + 1;
    var kind = failKind(reason, engineKind);
    set.fails = set.fails || {}; set.fails[kind] = (set.fails[kind] || 0) + 1;
    if (reason !== 'voided') report('skip', reason || 'skipped');
    var ended = set.replacements > MAX_REPLACE;
    if (set.sc) {
      // the flow drops the pending trial unscored and draws a new item at the same level; an error marks its clips bad
      if (typeof E().flow.skip === 'function') {
        try { var r = E().flow.skip(set.sc, { reason: reason === 'voided' ? 'void' : reason === 'skipped' || !reason ? 'skip' : 'error' }); if (r && r.ended) ended = true; }
        catch (e) { report('flow.skip', e); set.sc.pending = null; }
      } else {
        set.sc.pending = null;
        if (set.sc.rng && typeof set.sc.rng.fork === 'function') set.sc.rng = set.sc.rng.fork('r' + set.replacements);
      }
    }
    if (ended) {
      // the screen says why (RV P16): sounds only when a sound really failed to load or prepare (H2b)
      endSetEarly({ partial: true, reason: kind === 'voided' ? 'voided' : set.fails.sounds ? 'sounds' : set.fails.error ? 'error' : 'material' });
      return false;
    }
    set.salt = set.replacements;
    persist();
    return true;
  }
  function skip(trial, err) { return replaceTrial(trial, err ? String(err.message || err) : 'skipped'); }
  /** One definition of a session (round 2): it holds at least one answered trial. Only such sessions are logged;
      log.sessions[].answered carries the count for every counter (week ring, today's note, the planner). */
  function writeLog() {
    S.log.end = Date.now();
    S.log.activeMs = (S.activeBase || 0) + ES.core.clock.activeMs();
    S.log.answered = (S.log.sets || []).reduce(function (a, x) { return a + ((x && (typeof x.answered === 'number' ? x.answered : x.n)) | 0); }, 0);
    if (!S.log.answered) return false;
    var copy = U.copy(S.log), rows = S.rows;
    S.rows = [];
    store().update('log', function (r) { r.sessions = (r.sessions || []).filter(function (x) { return x.id !== copy.id; }).concat([copy]); });
    if (rows.length) store().update('trials', function (r) { r.rows = (r.rows || []).concat(rows); });
    return true;
  }
  /** Close the current set (also from a custom view's done(result)) and show its results. extra.partial: the set
      ended early with fewer than half its trials answered, or after too many replacements (RV M11): it is logged as
      partial and never counts as a completed set (no personal best, no plateau input, no venue best). */
  function finishSet(extra) {
    var set = currentSet();
    if (!set || set.finished) return;
    set.finished = true;
    extra = extra || {};
    var partial = !!extra.partial, L = E().learner, keepBest = null;
    set.activeMs = Math.max(0, ES.core.clock.activeMs() - set.activeStart);
    var entry = null;
    if (set.sc && typeof E().flow.end === 'function') {
      if (partial && L && L.state) keepBest = JSON.stringify(L.state.best || {});
      try { entry = E().flow.end(set.sc, { early: !!extra.early }); } catch (e) { report('flow.end', e); }
      if (keepBest !== null) L.state.best = JSON.parse(keepBest);   // a partial set sets no personal best
    } else if (extra.ex && extra.n != null) entry = U.copy(extra);
    if (!entry) entry = fallbackEntry(set, extra);
    // RV11-code L5: n and correct count the scored trials only (set-aside and "not there" trials: entry.aside, entry.catch);
    // `answered` keeps every answered trial when it differs (the session's `answered` sums it)
    var scoredR = set.results.filter(function (r) { return !r.aside && !r.notThere; });
    if (set.results.length) { entry.n = scoredR.length; entry.correct = scoredR.filter(function (r) { return r.correct; }).length; }
    if (scoredR.length !== set.results.length) entry.answered = set.results.length; else delete entry.answered;
    entry.activeMs = set.activeMs;
    if (set.evStopped) entry.stopped = true;                      // 1.2 B7: the stop control ended this set's surprises
    if (partial) { entry.partial = true; entry.planned = set.planned || set.n; entry.pb = false; entry.pbs = []; }
    if (set.plan.kind && set.plan.kind !== 'normal') entry.kind = set.plan.kind;
    ['venue', 'week', 'stop'].forEach(function (k) { if (set.plan[k] != null) entry[k] = set.plan[k]; });
    set.entry = entry;
    set.partial = partial;
    set.reached = !!(entry.dose && entry.dose.reached && set.doseBefore === false);   // B1: shown once, on this set's screen
    if (extra.reason) set.endReason = extra.reason;      // 'sounds' or 'voided': Results says why the set ended
    ES.ui.inSet = false;
    var learns = !set.demo && !noLearn(set);
    if (learns) saveLearner();
    if (behind) syncLearner();                                    // RV121b code I-3: the next set starts from what the other tab brought
    // set:done first: the game raises 'pb' from its handler; the log then records it (the plateau check reads pb).
    ES.hooks.emit('set:done', { set: entry, index: set.index, session: S.id, results: set.results.slice(), demo: !!set.demo, partial: partial });
    set.pb = !partial && (set.pb || !!entry.pb);
    entry.pb = set.pb;
    S.log.sets.push(entry);
    writeLog();
    persist();
    if (ES.core.playtest.enabled()) {
      var lr = set.results[set.results.length - 1];
      ES.core.playtest.setDone({ ex: set.exId, n: entry.n, correct: entry.correct, activeMs: set.activeMs, level: lr ? lr.level : null, demo: !!set.demo, partial: partial,
        ev: entry.ev && typeof entry.ev === 'object' ? { n: entry.ev.n, rung: entry.ev.rung, name: entry.ev.name, rate: entry.ev.rate, tags: entry.ev.tags } : undefined, stopped: entry.stopped || undefined });
    }
    if (entry.pb && !partial) ES.hooks.emit('pb', { exId: set.exId, pbs: entry.pbs || [], title: 'New personal best', text: pbText(set.exId, entry.pbs) });
    // plan B4: at most one plateau card a session (the engine's check says so too; the session never asks again)
    if (learns && !partial && !S.plateauShown && E().plateau && typeof E().plateau.check === 'function') {
      try {
        var logNow = store().peek('log'), pl = E().plateau.check(set.exId, { log: logNow, headphones: !!settings().headphones, mix: E().mix ? E().mix.of(settings()) : undefined });
        if (pl) {
          set.plateau = pl; S.plateauShown = true;
          // RV H1: the breaker is applied, not only announced (breadth, forced focus, anchors or a rest), then saved.
          if (typeof E().plateau.apply === 'function') E().plateau.apply(set.exId, pl, { log: logNow });
          saveLearner();
          ES.hooks.emit('plateau', { exId: set.exId, reason: pl.reason, breaker: pl.breaker, text: pl.breaker && pl.breaker.text });
        }
      } catch (e) { report('plateau', e); }
    }
    ES.core.router.go('results', { set: set.index }, { replace: true });
  }
  /** End the running set early (Pause → End set, or too many replacements). Fewer than half of its trials answered,
      or opts.partial: logged as partial. No trial answered: the set is dropped. */
  function endSetEarly(opts) {
    opts = opts || {};
    var set = currentSet();
    if (!set) return;
    if (set.sc) set.sc.pending = null;
    if (!set.results.length) { skipSet(set, opts.reason || 'ended'); return; }
    var partial = !!opts.partial || set.results.length < set.n / 2;
    set.planned = set.n;
    set.n = set.results.length;
    finishSet({ partial: partial, early: true, reason: opts.reason });
  }
  /** A set with no answered trial (ended before the first answer, or its sounds could not be prepared) is passed
      over: nothing is logged, its screen says why, and the session goes on with the next set (RV P7, P16). */
  function skipSet(set, reason) {
    set.finished = true;
    set.skipped = reason;
    set.activeMs = 0;
    ES.ui.inSet = false;
    persist();
    ES.hooks.emit('set:skipped', { index: set.index, exId: set.exId, reason: reason, session: S.id });
    ES.core.router.go('results', { set: set.index }, { replace: true });
  }
  function next() { if (!S) return; if (S.setIndex + 1 < S.sets.length) beginSet(S.setIndex + 1); else finish(); }
  function finish() {
    if (!S) return;
    ES.ui.inSet = false;
    ES.core.clock.resume('away');
    if (!S.done) {
      S.done = true;
      var logged = writeLog();
      ES.core.clock.stop();
      clearStored(S.id);
      // empty: nothing was answered, so nothing was logged (listeners that count sessions skip it)
      ES.hooks.emit('session:done', { session: U.copy(S.log), demo: !!S.demo, kind: S.kind, empty: !logged });
    }
    var d = S.doneRoute;
    if (d && d.name && ES.core.router.has(d.name)) ES.core.router.go(d.name, d.params || {}, { replace: true });
    else ES.core.router.go('results', { done: true }, { replace: true });
  }
  /** Leave the session. opts.discard (Delete everything, a wipe in another tab): drop it without writing anything. */
  function abandon(opts) {
    if (!S || S.done) { if (opts && opts.discard) S = null; clearStored(); return; }
    ES.ui.inSet = false;
    if (opts && opts.discard) { S.done = true; S = null; ES.core.clock.stop(); clearStored(); return; }
    if (S.log.sets.length) finish(); else { S.done = true; ES.core.clock.stop(); clearStored(); }
  }

  // ---- the session survives a reload (RV M11): its plan and the player's place are stored between trials
  // (js/ui/session-store.js keeps the shared record and this tab's own copy).
  function persist() { if (S && !S.done) SS.save(S); }
  /** 1.2 B7 (R19 §6.4 rule 3): the stop control between trials ends surprises for the rest of the session (kept across a
      reload in the session record); later sets start their flow with surprises off. */
  function pauseEvents() {
    if (!S) return;
    var set = currentSet(), sc = set && set.sc, V = E().events;
    if (sc && sc.set && sc.set.ev) {                 // the rest of this set: no more events (the engine's stop(sc) when it has one)
      if (V && typeof V.stop === 'function') { try { V.stop(sc); } catch (e) { report('events.stop', e); } }
      else { sc.set.ev.at = {}; sc.set.ev.stopped = true; }
    }
    // a trial drawn during the wait may already hold a surprise: another one comes in its place (K20)
    calmAhead(set);
    if (set) set.evStopped = true;
    if (!S.evOff) { S.evOff = true; persist(); }
  }
  function eventsOff() { return !!(S && S.evOff); }
  /** 1.2 C3: a tension tap after an event trial (1–3): the engine records it for its ladder (events.tense) and the
      value goes into that trial's stored row (features.set, column 'tense') and its result. → the value or null. */
  function tense(trial, v) {
    var set = currentSet(), V = E().events, F = E().features, out = null;
    if (!set || !trial) return null;
    if (V && typeof V.tense === 'function' && set.sc) { try { out = V.tense(set.sc, trial, v); } catch (e) { report('events.tense', e); } }
    if (out == null) return null;
    if (trial._row && F && typeof F.set === 'function') { try { F.set(trial._row, 'tense', out); } catch (e) { report('features.set', e); } }
    var rec = set.results[set.results.length - 1];
    if (rec) rec.tense = out;
    persist();
    ES.hooks.emit('surprise:tense', { ex: set.exId, v: out });
    return out;
  }
  function clearStored(id) { SS.clear(id); }
  /** Rebuild a stored session after a reload (offered as "Resume session" on Home). */
  function restore() {
    if (S && !S.done) return false;
    var r = SS.load();
    if (!r) return false;
    S = SS.rebuild(r);
    return true;
  }
  /** Continue the session: its results screen when the current set is finished, else the set (a new flow context
      for the trials still to play). Call from a tap. */
  function resume() {
    if (!active()) return false;
    if (S.restored) { S.restored = false; ES.core.clock.start(); }     // active time counts again from here
    var set = currentSet();
    if (!set) { finish(); return true; }
    if (set.finished) { ES.core.router.go('results', { set: set.index }); return true; }
    if (set.activeSoFar) { set.activeStart = ES.core.clock.activeMs() - set.activeSoFar; set.activeSoFar = 0; }
    if (needsTutorial(set.exId) && !set.results.length) { ES.ui.inSet = false; ES.core.router.go('tutorial', { exId: set.exId, set: set.index }); return true; }
    openFlow(set);
    ES.ui.inSet = true;
    ES.core.router.go('play', { set: set.index });
    return true;
  }

  ES.hooks.on('pb', function () { var set = currentSet(); if (set && active()) set.pb = true; });
  ES.hooks.on('store:changed', function (ev) {
    if (ev && ev.source === 'wipe') {                   // Delete everything, here or in another tab (RV M5)
      var cur = ES.core.router.current(), was = !!S;
      abandon({ discard: true });
      var L = E().learner;
      if (L && typeof L.reset === 'function') { try { L.reset(); } catch (e) { report('learner reset', e); } }
      if (was && cur && ['play', 'results', 'tutorial'].indexOf(cur.name) >= 0) ES.core.router.go('home', {}, { reset: true });
      return;
    }
    if (ev && ev.source !== 'local' && (ev.key === 'learner' || ev.key === '*')) { if (ES.ui.inSet) behind = true; else syncLearner(); }
  });
  ES.hooks.on('app:ready', function () { syncLearner(); restore(); });

  ES.ui.session = { supports: { plan: true, make: true, pin: true, learn: true, resume: true, flow: true, mode: true }, active: active, state: state, start: start, pauseEvents: pauseEvents, eventsOff: eventsOff, tense: tense,
    beginSet: beginSet, afterTutorial: afterTutorial, currentSet: currentSet, exInfo: exInfo, makeTrial: makeTrial, drawAhead: drawAhead, usePresent: usePresent, scorer: scorer,
    plainScorer: plainScorer, record: record, skipTrial: skip, skip: skip13, skipped: skipped, replaceTrial: replaceTrial, levelText: levelText, finishSet: finishSet,
    endSetEarly: endSetEarly, next: next, finish: finish, failKind: failKind, abandon: abandon, resume: resume, restore: restore, persist: persist,
    runnable: runnable, engineReady: engineReady, needsTutorial: needsTutorial, realAvailable: realAvailable, syncLearner: syncLearner,
    noLearn: noLearn, NAMES: NAMES, MAX_REPLACE: MAX_REPLACE };
})(window.ES, window);
