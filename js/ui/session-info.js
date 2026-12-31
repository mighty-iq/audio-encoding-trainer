/* ES.ui.sessionInfo — stateless helpers for js/ui/session.js: what a session can run (exercise names and info,
   whether the engine, the audio engine and voice clips are installed, the Lab's context for the planner), and pure
   helpers for trials and set records (level text, fallback set record, plain plan copies). */
(function (ES, win) {
  'use strict';
  var NAMES = { crowd: 'Crowd', far: 'Far', strange: 'Strange voices', repair: 'Repair', echo: 'Echo', seek: 'Seek', voices: 'Voices', conversation: 'Conversation',
    missions: 'Missions' };
  function report(where, e) {
    if (win.console) console.error('[session ' + where + ']', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'session', msg: where + ': ' + String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }
  function E() { return ES.engine; }
  function flowOk() { var f = E().flow; return !!(f && typeof f.start === 'function' && typeof f.next === 'function' && typeof f.answer === 'function'); }
  function engineReady(exId) {
    var A = ES.audio, en = E();
    var gen = en.items && en.items[exId] && typeof en.items[exId].make === 'function';
    var loop = flowOk() || (en.controller && typeof en.controller.next === 'function' && typeof en.score === 'function');
    return !!(gen && loop && A && typeof A.render === 'function' && typeof A.play === 'function');
  }
  function runnable(exId) {
    var ex = ES.ex[exId];
    if (ex && ex.view === 'custom') return typeof ex.custom === 'function';
    return engineReady(exId);
  }
  /** Voice clips exist (the stimulus packs and their manifest). */
  function audioData() {
    var m = ES.data && ES.data.manifest;
    return !!(m && m.clips && Object.keys(m.clips).length && ES.packs && Object.keys(ES.packs).length);
  }
  /** A real session can start: a planner, the audio engine and voice clips are installed. */
  function realAvailable() {
    if (ES.CONFIG && ES.CONFIG.demo === true) return false;    // tests and previews can force the demo session
    return !!(E().planner && typeof E().planner.session === 'function' && ES.audio && typeof ES.audio.render === 'function' && audioData());
  }
  function exInfo(exId) {
    if (exId === 'demo') return ES.ui.demo.ex;
    var ex = ES.ex[exId] || {};
    return { id: exId, name: ex.name || NAMES[exId] || exId, short: ex.short || '', bet: ex.bet || '', betNew: !!ex.betNew,
      view: ex.view || 'keyword', feedback: ex.feedback || 'standard', tutorial: ex.tutorial || null, custom: ex.custom, tips: ex.tips || null,
      helpBody: ex.helpBody, openHelp: ex.openHelp, mod: ES.ex[exId] || null };
  }
  /** What the Lab tells the planner and the set runner ({weakest: probeId|null}). */
  function labInfo() {
    try {
      if (ES.lab && typeof ES.lab.context === 'function') return ES.lab.context();
      if (ES.lab && typeof ES.lab.forPlanner === 'function') return ES.lab.forPlanner();
    } catch (e) { report('lab', e); }
    return null;
  }
  // ---- pure helpers for trials and set records
  function focusLevel(trial) {
    var s = trial && trial.setting;
    return s && s.focus && s.dials && typeof s.dials[s.focus] === 'number' ? s.dials[s.focus] : null;
  }
  /** The level line in the trial bar ("Other voices · −3 dB"). Where the trial's other dials change what the value
      means, the engine's phrase for this trial says it, up to its first comma so the bar keeps room for the title
      (dialPhrase with the trial's dials; Crowd with one other voice: "The two voices 6 dB apart", plan A1; that
      either one may be the louder is said in Help and the tutorial). */
  function levelText(trial) {
    var s = trial && trial.setting;
    if (trial && trial.meta && trial.meta.levelText && !(trial.meta.demo)) return String(trial.meta.levelText);
    if (!s || !s.focus) return '';
    if (trial.meta && trial.meta.demo) return ES.ui.demo.levelText(s.dials.tmr);
    var v = s.dials ? s.dials[s.focus] : null, P = E().dialPhrase;
    if (v == null) return '';
    if (typeof P === 'function') {
      try {
        var own = P(trial.ex, s.focus, v, s.dials);
        if (own && own !== P(trial.ex, s.focus, v)) { own = own.split(',')[0]; return own.charAt(0).toUpperCase() + own.slice(1); }
      } catch (e) { report('dialPhrase', e); }
    }
    return ES.ui.w.dialText(trial.ex, s.focus, v).replace(': ', ' · ');
  }
  function pbText(exId, pbs) {
    return (pbs || []).map(function (p) { return ES.ui.w.dialText(exId, p.dial, p.m); }).filter(Boolean).join(' · ');
  }
  /** A set record from the shell's own tally (sets without an engine flow: demo, fixed trials, custom views). */
  function fallbackEntry(set, extra) {
    var counts = {};
    set.results.forEach(function (r) { if (r.focus) counts[r.focus] = (counts[r.focus] || 0) + 1; });
    var last = set.results[set.results.length - 1], end = {};
    if (last && last.focus && last.level != null) end[last.focus] = last.level;
    return { ex: set.exId, n: extra.n != null ? extra.n | 0 : set.results.length,
      correct: extra.correct != null ? extra.correct | 0 : set.results.filter(function (r) { return r.correct; }).length,
      focus: Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0] || '', end: end, pb: false };
  }
  /** The trial's compact row for the `trials` record: the engine's v2 row (plan B6: condition, stage, planned accuracy,
      clips, maskers and their words, noise mix, bed, level rank, pitch gap, answer mode, arm), else the 1.0 columns. */
  function rowOf(trial, exId, rec, result) {
    var F = E().features;
    if (F && typeof F.row === 'function' && !(trial.meta && trial.meta.demo)) { try { return F.row(trial, result, Date.now()); } catch (e) { report('row', e); } }
    return [Date.now(), trial.ex || exId, rec.focus, rec.level, rec.correct ? 1 : 0, ES.core.util.round(rec.prop, 3), rec.intrusions];
  }
  /** Today's amount for an exercise (plan B1: planner.today → {scored, heard, amount, reached, role, kind}); a stand-in
      that is never reached when the engine has no daily amounts (the 1.0 schedule). */
  function today(exId) {
    var P = E().planner;
    if (P && typeof P.today === 'function') { try { var t = P.today(exId); if (t) return t; } catch (e) { report('today', e); } }
    return { ex: exId, scored: 0, heard: 0, amount: null, reached: false, none: true };
  }
  /** What the planner is asked with, for Home's preview and for Start alike (contracts 1.3, K5): the one place that builds
      these options, so the plan Home shows is the plan Start plays. The learner is first brought in step with the store
      (another tab may have trained). o: {mode (one session in that mode), only: [exId] (Storm's own list), now}.
      Never an rng: the planner draws from the player's seed and the training day. */
  function planOptions(o) {
    o = o || {};
    var P = ES.core.store.peek, S = ES.ui.session, en = E();
    if (S && typeof S.syncLearner === 'function' && !ES.ui.inSet) S.syncLearner();
    var st = P('profile').settings || {}, mode = typeof o.mode === 'string' && o.mode ? o.mode : st.mode || 'edge', now = o.now || Date.now();
    var avail = (en.exercises || Object.keys(en.items || {})).filter(runnable), M = en.planner && en.planner.MINUTES;
    if (Array.isArray(o.only) && o.only.length) { var own = avail.filter(function (x) { return o.only.indexOf(x) >= 0; }); if (own.length) avail = own; }
    var out = { mode: mode, minutes: st.sessionMin || (M ? M.def : 20), now: now, log: P('log'), available: avail, lab: labInfo(), headphones: !!st.headphones,
      mix: en.mix ? en.mix.of(st) : null, skip: S && typeof S.skipped === 'function' ? S.skipped(now) : [] };
    // Free mode trains one exercise: the picked one (Settings, RV C06), else the first with the trial view
    if (mode === 'free') out.exId = st.free && st.free.exId && avail.indexOf(st.free.exId) >= 0 ? st.free.exId : avail.filter(function (x) { return exInfo(x).view !== 'custom'; })[0];
    return out;
  }
  function needsTutorial(exId) {
    var info = exInfo(exId), steps = info.tutorial && info.tutorial.steps;
    if (!steps || !steps.length) return false;
    return !(ES.core.store.peek('profile').tutorials || {})[exId];
  }
  // U4: what to do in each exercise, for a player who has been away from the app (the first line of its tutorial, in short)
  var RULES = {
    crowd: 'Several voices talk at once. One of them calls a name: follow that voice and answer with the words it says next.',
    far: 'Someone in a room says two phrases. The first lets you hear the room. Answer with what you heard in the second.',
    strange: 'Each phrase comes from an unusual voice. Answer with the words you heard. Then the voice plays again with its words on screen.',
    repair: 'One word is lost under a burst of noise. Listen to all of it, then answer with the word that was there.',
    echo: 'A voice gives you a message in a busy place, once. After a pause, questions ask for its details. Answer from memory.',
    seek: 'Move your dot along a path you cannot see. On the path the voice is clear; off it, the voice sinks into the noise.',
    voices: 'You hear a voice. Answer with who it was.',
    conversation: 'Two or three people talk at a party. Follow who says what. Then answer what was said and who said it.'
  };
  var AWAY_RULE = 14 * 86400000;                                  // plan U4: two weeks
  /** Is the rule of this exercise due? Only after AWAY_RULE without any session, for an exercise played before that break and
      not since (an exercise that merely did not come up for two weeks does not say it). S: the running session. */
  function ruleDue(exId, S) {
    if (!RULES[exId] || needsTutorial(exId)) return false;
    var id = S && S.id, t = S && S.start || Date.now(), since = null, has = function (s) { return (s.sets || []).some(function (x) { return x && x.ex === exId && (x.n | 0) > 0; }); };
    var ss = (ES.core.store.peek('log').sessions || []).filter(function (s) { return s && s.id !== id && !s.demo && s.start && s.start < t && s.answered !== 0; }).sort(function (a, b) { return a.start - b.start; });
    for (var i = ss.length - 1, next = t; i >= 0; next = ss[i].start, i--) if (next - Math.max(ss[i].start, ss[i].end || 0) >= AWAY_RULE) { since = next; break; }
    if (since === null || !ss.some(function (s) { return s.start < since && has(s); })) return false;
    if (ss.some(function (s) { return s.start >= since && has(s); })) return false;
    return !(S && (S.sets || []).some(function (x) { return x.exId === exId && (x.results.length || x.introShown) && x !== S.sets[S.setIndex]; }));
  }
  /** What one answer of an exercise is called on every screen (contracts 2.7: "call", "sentences"): noun(ex, n). */
  function noun(ex, n) { var N = E().mix && E().mix.NOUN, w = N && N[ex] || ['round', 'rounds']; return w[n === 1 ? 0 : 1]; }
  /** A planner set without its functions (make), as plain JSON for the stored session. */
  function planCopy(p) {
    var o = {};
    Object.keys(p || {}).forEach(function (k) { if (typeof p[k] !== 'function') o[k] = p[k]; });
    try { return JSON.parse(JSON.stringify(o)); } catch (e) { return { exId: p && p.exId }; }
  }
  /** Path mode's place in words (RV P4): {stage, pos, of, last, text: "Path · Café: one other voice · step 2 of 4"}
      from a trial's meta.decision.path ({i, of, stage}); null outside Path mode. */
  function pathPlace(exId, path) {
    var P = ES.engine && ES.engine.path;
    if (!path || !P || typeof P.steps !== 'function' || !P.STAGES || !P.STAGES[exId]) return null;
    var all = P.steps(exId) || [], cur = all[path.i];
    if (!cur) return null;
    var mine = all.filter(function (s) { return s.stage === cur.stage; }), pos = mine.indexOf(cur) + 1;
    var stage = P.STAGES[exId][cur.stage] ? P.STAGES[exId][cur.stage][1] : cur.label;
    return { stage: stage, pos: pos, of: mine.length, last: path.i >= all.length - 1, i: path.i, total: all.length,
      text: 'Path · ' + stage + ' · step ' + pos + ' of ' + mine.length };
  }
  /** M4 (CONTRACTS-v1.1 §8, plan A7): a fast tap the set's flow set aside reaches the trial view as result.aside
      {why, rt, threshold, say}; "That was fast — did you hear it?" is said at most once a session (S.fastSaid). */
  function m4Out(S, out) {
    if (!out || !out.result || !out.aside) return;
    var say = !!out.aside.say && !(S && S.fastSaid);
    if (say && S) S.fastSaid = true;
    out.result.aside = { why: out.aside.why || 'fast', rt: out.aside.rt, threshold: out.aside.threshold, say: say };
  }
  /** An answered trial as the set keeps it (dots, results, glyph row): aside (not scored), a "not there" trial, no guess. */
  function recOf(trial, result, focusLevel) {
    var rec = { correct: !!result.correct, prop: +result.prop || 0, intrusions: result.intrusions | 0, focus: trial.setting && trial.setting.focus || '', level: focusLevel(trial),
      slots: (trial.question && trial.question.slots && trial.question.slots.length) || 1 };
    // 1.3 (K15), for what the set held and its staircase: the trial's whole setting, whether it was an easy one on purpose
    // (a warm-up or an easy trial between hard ones), the dial pushed beside the first
    var st = trial.setting || {};
    if (st.dials && typeof st.dials === 'object') { rec.dials = {}; Object.keys(st.dials).forEach(function (k) { if (typeof st.dials[k] === 'number' && isFinite(st.dials[k])) rec.dials[k] = st.dials[k]; }); }
    if (st.warmup || st.anchor) rec.easy = true;
    if (typeof st.second === 'string' && st.second) rec.second = st.second;
    if (result.aside) rec.aside = true;
    if (result.isCatch) rec.notThere = true;
    if (result.again) rec.again = true;
    if (result.mode === 'type') rec.typed = true;
    if (trial.meta && trial.meta.memoryPossible === true) rec.memoryPossible = true;   // R14 (c): the game skips such results
    // 1.2: an event trial (its events), the coping action used (C1), notice (C2: 1 heard, 0 missed, −1 a tap when not called)
    if (trial.meta && trial.meta.ev && trial.meta.ev.list && trial.meta.ev.list.length) rec.ev = trial.meta.ev.list.length;
    // the engine's word counts {during, after, clear: [right, n]}: the Results card tallies them as composure does
    // (not for a trial whose sound was taken out from Pause: trialview dropEvents marks it _evDropped)
    if (rec.ev && !trial._evDropped && result.tags && typeof result.tags === 'object') rec.tags = { during: (result.tags.during || [0, 0]).slice(0, 2), after: (result.tags.after || [0, 0]).slice(0, 2) };
    if (result.act === 'again' || result.act === 'lean') rec.act = result.act;
    if (result.notice === 1 || result.notice === 0 || result.notice === -1) rec.notice = result.notice;
    return rec;
  }

  ES.ui.sessionInfo = { NAMES: NAMES, pathPlace: pathPlace, flowOk: flowOk, engineReady: engineReady, runnable: runnable, audioData: audioData,
    realAvailable: realAvailable, exInfo: exInfo, labInfo: labInfo, focusLevel: focusLevel, levelText: levelText, pbText: pbText,
    fallbackEntry: fallbackEntry, planCopy: planCopy, RULES: RULES, noun: noun, ruleDue: ruleDue, planOptions: planOptions, rowOf: rowOf, today: today, needsTutorial: needsTutorial, m4Out: m4Out, recOf: recOf };
})(window.ES, window);
