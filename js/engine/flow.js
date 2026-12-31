/* Earshot engine — set runner used by the exercise views and the simulations.
   const sc = ES.engine.flow.start('crowd', { mode, learner, seed, headphones, kind, hint, lab, overrides, trials,
     pin, focus, family, learn });
   let spec; while ((spec = ES.engine.flow.next(sc))) { …render, play, collect response…; ES.engine.flow.answer(sc, spec, response); }
   const setRecord = ES.engine.flow.end(sc);  // goes into log.sessions[].sets (CONTRACTS §7)
   - learn:false (Weekly Night Out, review M8): nothing in the learner changes, on any trial or replay; the record
     says learn:false and carries no personal best.
   - flow.skip(sc, {reason, bad}) (M6/M7): the pending trial is dropped unscored and replaced by a NEW trial at the
     same level (the same decision, a new item draw that avoids the clips marked bad); reason 'error' marks all its
     clips bad. Cap: 3 replacements per set, then the set ends early as partial ({ended:true}).
   - flow.end(sc, {early:true}) ("End set"): fewer than half the trials answered → partial. Partial sets carry
     partial:true, no personal best, and never count for plateau windows or the overnight check.
   - flow.snapshot(sc) → plain JSON for the stored session plan; flow.resume(snap, {learner}) rebuilds the context
     after a reload (the trial in flight is replaced by a new one, not charged to the player) (M11).
   - 1.3 (docs/dev/CONTRACTS-v1.3.md 2.3): opts.challenge 'hard' (the player's standing switch: planned sets and "Play a
     set" in Edge, Focus and Variety; ES.engine.challenge) and opts.aim {dial, at} (a set at exactly that step). The
     record gains `pushed` [[dial, trials], …] (the dials its edge trials pushed, most first; `push` keeps its meaning:
     difficulty or variety), `aim`, `challenge: 'hard'` when it was played hard and `eased: true` when the guard made it
     Normal. A trial whose plan pushed a second dial names it: setting.second.
   - flow.example(ex, {dials, seed, headphones}) → {audio, text, dials}: one sentence at a chosen setting, to compare two
     settings by ear; the same seed keeps the words where the exercise's material allows (compare `text`).
   Saves are the caller's job, between trials (never during a stimulus). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  // Exercise index (dB-equivalent; higher = better): mean gain over the prior, in logits, scaled by the primary
  // dB dial's slope when the exercise has one (so Crowd's index reads in dB of voice level), else by 0.25/dB.
  function index(lr, ex, ck) {
    var meta = E.dialMeta[ex] || {}, ref = meta.primary ? E.dialDef(ex, meta.primary).slope : 0.25;
    // live-voice dials (D9) stay out of the index, so it stays comparable before and after a kind enters
    var act = lr.active(ex, { ctxKey: ck, allFamilies: true, live: [] }), sum = 0, n = 0;
    act.forEach(function (d) {
      var p = lr.post(ex, d, ck);
      if (!p.n) return;
      sum += d.dir * d.slope * (p.m - d.prior.m); n++;
    });
    return n ? Math.round(sum / n / ref * 100) / 100 : 0;
  }

  /** 1.3 S4: the step an aimed set plays ({dial, at}), or null. A set that does not teach has none, and Seek has none (K8). */
  function aimOf(ex, opts) {
    var a = opts.aim, d = a && ex !== 'seek' && opts.learn !== false && !opts.wild ? E.dialDef(ex, a.dial) : null;
    return d && typeof a.at === 'number' && isFinite(a.at) ? { dial: d.id, at: a.at } : null;
  }
  /* 1.3 P1a: a set's warm-ups follow its length: none below 8 trials, one below 16, two from there (Seek's search opens the
     flow with two scenes, which two warm-ups made silent for ever: R22 §4). An aimed set has one. The set after days away
     keeps three where it has 16 trials or more, else one. Wild Night, venue sets, pressure runs and the morning check keep
     two (docs/dev/reviews/RV13-contracts.md K10). */
  var WARM = { per: 8, max: 2, fresh: 3, freshFrom: 16 };
  function special(sc, opts) {
    return !sc.learn || !!opts.wild || !!opts.pressure || sc.check || !!sc.set.pin || !!sc.set.focus || !!sc.set.family || ['venue', 'pressure', 'overnight'].indexOf(sc.kind) >= 0;
  }
  function warmups(sc, opts) {
    if (sc.kind === 'fresh') return sc.n >= WARM.freshFrom ? WARM.fresh : 1;
    if (sc.aim) return 1;
    return special(sc, opts) ? WARM.max : Math.min(WARM.max, Math.floor(sc.n / WARM.per));
  }
  // 1.3 P7: which sets the player's Challenge reaches (CONTRACTS-v1.3 2.3, K21): not the fixed ones, venues, pressure runs,
  // checks, aimed sets, Free, Storm and Path
  function challengeFor(sc, opts) {
    return opts.challenge === 'hard' && !sc.aim && ['edge', 'focus', 'variety'].indexOf(sc.mode) >= 0 && !(special(sc, opts) && !(sc.kind === 'overnight' && !sc.check));
  }

  function start(ex, opts) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), seed = opts.seed !== undefined ? opts.seed : 'set:' + ex + ':' + lr.state.n, aim = aimOf(ex, opts);
    var meta = E.dialMeta[ex] || {};
    var sc = { ex: ex, pin: opts.pin || null, focusDial: typeof opts.focus === 'string' ? opts.focus : null, mode: aim ? 'edge' : opts.mode || 'edge', lr: lr, rng: ES.core.rng(seed), seed: seed, i: 0,
      n: opts.trials || meta.setTrials || 20, headphones: !!opts.headphones, lab: opts.lab || null, overrides: opts.overrides || null,
      playerSeed: opts.playerSeed || (opts.learn === false ? lr.state.seed || 'p' : (lr.state.seed = lr.state.seed || ('p' + ES.core.hash(String(lr.clock()))))),
      met: opts.met, avoidVoices: opts.avoidVoices || null, breadth: opts.breadth, kind: opts.kind || 'normal',
      set: { __flow: true, i: 0, sinceAnchor: 0, anchorGap: 3 + (ES.core.hash(String(seed)) % 2), misses: 0, block: null, lastFamily: null,
        kind: opts.kind || 'normal', hint: opts.hint || null, pin: opts.pin || null, focus: typeof opts.focus === 'string' ? opts.focus : null,
        family: typeof opts.family === 'string' ? opts.family : null },
      synth: opts.synth || null, avgS: {}, avgN: {}, recentVoices: [], lastRoom: null, results: [], voices: {}, startIdx: index(lr, ex, lr.ctxKey(ex, !!opts.headphones)), pending: null,
      learn: opts.learn !== false, k: 0, replaced: 0, bad: {}, voided: [], dec: null, partial: false, ended: null };
    if (aim) sc.aim = sc.set.aim = aim;
    // 1.3 K2: a planned set of Conversation holds only talks that count (P8), so it is as long as they allow
    if (opts.role && sc.learn && E.items.fresh) { var cnt = E.items.fresh(ex, lr.clock(), { learner: lr, packs: opts.packs }); if (cnt >= 1 && cnt < sc.n) sc.n = cnt; }
    if (sc.kind === 'fresh') sc.fresh = { before: sc.startIdx, daysAway: opts.daysAway || null };
    // the training day the set counts on: the day its sitting started (a sitting across midnight is one day; a pause
    // over 45 minutes starts a new sitting: dose.js; RV11-science L8, RV11-code L4); opts.day (a day key) overrides
    if (E.dose && E.dose.dayOf) { sc.day = typeof opts.day === 'string' && opts.day ? opts.day : E.dose.dayOf(lr); if (sc.learn) E.dose.sit(lr, sc.day); }
    // D1: a new player's first day draws only from the 'first' packs (packs.js); opts.packs ('first' | 'all' | 'present':
    // only what is loaded, 1.3 C-13) overrides
    if (E.packs) { if (sc.learn) E.packs.stamp(lr); sc.packs = opts.packs === 'first' || opts.packs === 'all' || opts.packs === 'present' ? opts.packs : (E.packs.phase(lr) === 'first' ? 'first' : 'all'); }
    // an overnight check of a few trials (planner: check) measures; it is not a training block of the day's amount
    sc.check = opts.check === true || (sc.kind === 'overnight' && sc.n <= 8);
    sc.set.warm = warmups(sc, opts);
    // 1.3 P7: Hard, unless fewer than half of the last answers at the limit were right (then Normal, and the record says so)
    if (challengeFor(sc, opts)) {
      if (E.challenge.guard(lr, ex) === 'hard') { sc.challenge = 'hard'; sc.set.hard = true; sc.set.gap = E.challenge.HARD.gap.slice(); sc.set.anchorGap = E.controller.gapOf(sc.set, (ES.core.hash(String(seed)) % 2) / 2); }
      else sc.eased = true;
    }
    // 1.1: the set's schedule (B2 stages, D9 kinds, difficulty or variety), the day's amount (B1), the arm (B7)
    if (E.stage && E.SCHEDULE !== '1.0') {
      if (E.dose && sc.learn) { sc.assign = E.dose.assign(lr); if (opts.role === 'edge') E.dose.role(lr, ex, 'edge', sc.day); }
      E.stage.begin(sc);
      // 1.2 E1: a Wild Night set (learn:false) has the night's own changes and surprises (wild.js)
      if (opts.wild && !sc.learn) { if (E.events) E.events.begin(sc, opts); if (E.scene) E.scene.begin(sc, opts); }
      // 1.2 B5: the set's surprise plan (events.js: which trials carry an event, the rung, the rate; null when off)
      if (E.events) E.events.begin(sc, opts);
      // 1.2 A2–A4: the set's change kinds, templates and switches level (scene.js)
      if (E.scene) E.scene.begin(sc, opts);
      if (E.dose && sc.learn && opts.listen !== false && sc.mode !== 'free') sc.listenPlan = E.dose.listenPlan(ex, lr);
      if (sc.listenPlan) { sc.blocks = []; sc.listened = 0; sc.heardN = 0; }
    }
    // M4 (answers.js): the set's answer format, decided once — 4 or 6 options, a "Type it" round, the typed top step
    if (E.answers) {
      sc.answer = opts.answer && opts.answer.force ? { mode: opts.answer.mode === 'type' ? 'type' : 'tap', n: opts.answer.n || null, step: opts.answer.step || (opts.answer.mode === 'type' ? 'type' : 'tap'), why: opts.answer.why || 'forced' }
        : E.answers.setFormat(lr, ex, { headphones: sc.headphones, eligible: E.answers.eligible(sc) }, true);
      if (sc.answer && sc.answer.mode === 'type' && E.answers.typedOne && E.answers.typedOne(ex) && !(opts.answer && opts.answer.one === false)) sc.answer.one = true;   // B-01
      sc.catchN = 0; sc.aside = 0; sc.fastSaid = false;
    }
    return sc;
  }
  // The format a decision plans with (controller ctx.fmt): typed answers and six options carry their learned offset
  function fmtCtx(sc) {
    var a = sc.answer, A = E.answers;
    if (!a || !A) return null;
    // the format's offset and its guessing floor (answers.fmtPlan, planFloor: null = the exercise's own): typed B9's
    // floor where the tapped step has it (Crowd, Voices), else typedGamma; six options 1 in the options that fit (RV11b-C2)
    var f = A.fmtPlan(sc.lr, sc.ex, sc.lr.ctxKey(sc.ex, sc.headphones), a.mode === 'type' ? 'type' : a.n === 6 ? 'six' : null);
    if (f && f.share && !a.one) { f = Object.assign({}, f); delete f.share; }       // B-01: every question typed
    return f;
  }
  /* RV11b-science H2 (fix round 4): a typed or six-option set whose easiest plan has fallen below the floor + midMargin
     since it started (the learned offset or the estimates moved) plays the step below from this trial on; the set's
     start is answers.setFormat's check. A forced format (a caller's) is kept. */
  function fmtGuard(sc) {
    var a = sc.answer, A = E.answers;
    if (!A || !A.fallback || !a || a.why === 'forced' || sc.i < 1 || !(a.mode === 'type' || a.n === 6)) return;
    var b = { mode: a.mode, n: a.n, step: a.step, why: a.why };
    if (a.fell) b.fell = a.fell;
    if (a.one) b.one = true;
    if (A.fallback(sc.lr, sc.ex, sc.lr.ctxKey(sc.ex, sc.headphones), b, A.P.midMargin)) { b.mid = sc.i; sc.answer = b; }
  }
  // The model's p for the setting the generator delivered (spec.setting.dials), or null when it is the plan's own.
  function deliveredP(lr, ex, dec, spec) {
    var plan = dec && dec.dials, got = spec && spec.setting && spec.setting.dials, dl = {}, diff = false;
    if (!plan || !got || typeof lr.predict !== 'function') return null;
    Object.keys(plan).forEach(function (k) {
      var v = typeof got[k] === 'number' ? got[k] : plan[k];
      if (typeof v === 'number' && typeof plan[k] === 'number' && Math.abs(v - plan[k]) > 1e-9) diff = true;
      dl[k] = v;
    });
    if (!diff) return null;
    var ck = dec.ctxKey || (spec.meta && spec.meta.ctxKey), o = { ctxKey: ck, family: dec.family, focus: dec.focus };
    // the trial's answer format as the plan had it (fix round 4): typed or six options carry their offset and their
    // slots' floors (before, the delivered p of such a trial was a four-option tapped one's)
    var q = spec.question || {}, sl = (q.slots || []).filter(function (x) { return x && x.kind !== 'locate'; }), A = E.answers, an = spec.setting && spec.setting.answer;
    var fm = A && sl.length ? (q.mode === 'type' ? 'type' : an && an.n === 6 && q.mode !== 'type' ? 'six' : null) : null;
    if (fm) {
      o.fmtZ = A.fmtZ(lr, ck || lr.ctxKey(ex, false), fm);
      var fl = fm === 'type' ? lr.typedFloor : lr.slotFloor;
      if (typeof fl === 'function') o.gamma = sl.reduce(function (a, x) { return a + (fm === 'type' ? fl(ex, x) : fl(x)); }, 0) / sl.length;
    }
    var p = lr.predict(ex, dl, 0, o);
    // B-07 (fixP12, requests 2026-12-17 18:39 UTC): the controller's per-exercise calibration, identity where it is off
    if (typeof p === 'number' && E.controller && typeof E.controller.calibrate === 'function') p = E.controller.calibrate(lr, ex, p, dl, o.gamma);
    return typeof p === 'number' && isFinite(p) ? p : null;
  }
  function breadthFor(sc) {
    if (sc.breadth !== undefined) return sc.breadth;
    if (sc.mode === 'variety') return 1;
    if (sc.mode === 'path') { var ps = sc.lr.state.path[sc.ex]; var st = ps ? E.path.steps(sc.ex)[ps.i] : null; return st && st.mix ? 0.6 : 0.25; }
    var b = sc.lr.state.breadth[sc.ex];
    return b === undefined ? 0.2 : b;
  }
  // Every clip a spec plays (parts, beds, replays, the live scene).
  function clipsOf(spec) {
    var out = [];
    function walk(a) {
      if (!a) return;
      (a.parts || []).forEach(function (p) { if (p.clip) out.push(p.clip); });
      if (a.room && a.room.ir) [].concat(a.room.ir).forEach(function (id) { out.push(id); });
      (a.beds || []).forEach(function (b) { if (b.bed) out.push(b.bed); (b.clips || []).forEach(function (c) { out.push(c); }); });
      if (a.live) { [a.live.target].concat(a.live.decoys || []).forEach(function (d) { if (d && d.clip) out.push(d.clip); }); if (a.live.bed) walk({ beds: [a.live.bed] }); }
    }
    walk(spec.audio);
    ((spec.feedback && spec.feedback.replays) || []).forEach(function (r) { walk(r.audio); });
    if (spec.meta && spec.meta.preview) out.push(spec.meta.preview);
    return out;
  }
  /* RV11b-code H2b (fix round 4): an error while a trial is planned or made is the app's, never the player's connection
     or device. It is tagged for the shell (err.earshot = {kind, where, ex}; flow.errorKind(err)): kind 'material' when
     a generator says the build has nothing for it ("… in this build"), else 'code' (a fault in the app); where 'plan'
     (controller, Path) or 'make' (the generator). The set keeps the last one (sc.lastError), and flow.skip returns it
     when the set ends after its replacements. */
  var MATERIAL = /in this build/;
  function tagError(sc, e) {
    var err = e && typeof e === 'object' ? e : new Error(String(e));
    if (!err.earshot) err.earshot = { kind: MATERIAL.test(String(err.message || '')) ? 'material' : 'code', where: sc.stageNow || 'plan', ex: sc.ex };
    sc.lastError = { kind: err.earshot.kind, where: err.earshot.where, message: String(err.message || err).slice(0, 160), i: sc.i };
    return err;
  }
  function errorKind(err) { return err && err.earshot ? err.earshot.kind : null; }
  function next(sc) {
    try { return nextRaw(sc); } catch (e) { throw tagError(sc, e); } finally { sc.stageNow = null; }
  }
  function nextRaw(sc) {
    if (sc.pending) return sc.pending; // an aborted, unanswered trial is shown again
    if (sc.i >= sc.n || sc.ended) return null;
    var lr = sc.lr, ex = sc.ex, plat = lr.state.plat[ex] || {};
    // a replacement (k > 0) keeps the decision of this trial index: same level, new item
    var dec = sc.k > 0 && sc.dec && sc.dec.i === sc.i ? sc.dec.d : null;
    sc.stageNow = 'plan';
    if (!dec) {
      if (plat.anchorBoost > 0) sc.set.anchorGap = Math.min(sc.set.anchorGap, 2);
      fmtGuard(sc);
      // 1.2 A2–A4 (scene.js): the trial's change, template and place, decided before the plan (which pays for them)
      if (E.scene) E.scene.trial(sc);
      dec = E.controller.next(ex, { mode: sc.mode, rng: sc.rng.fork('c' + sc.i), learner: lr, headphones: sc.headphones, set: sc.set,
        breadth: sc.mode === 'variety' ? 1 : undefined, lab: sc.lab, overrides: sc.overrides, lastFocus: sc.lastFocus, forceFocus: plat.forceN > 0 ? plat.forceFocus : null, fmt: fmtCtx(sc) });
      sc.dec = { i: sc.i, d: dec };
    }
    var spec = null;
    sc.stageNow = 'make';
    for (var t = 0; t < 6; t++) {
      var tag = sc.i + (sc.k ? ':' + sc.k : '');
      var setting = { dials: JSON.parse(JSON.stringify(dec.dials || {})), focus: dec.focus, anchor: !!dec.anchor, warmup: !!dec.warmup, seed: sc.seed + ':' + tag, breadth: dec.breadth };
      if (!sc.learn) setting.learn = false;
      if (sc.answer) setting.answer = { mode: sc.answer.mode, n: sc.answer.n || null, step: sc.answer.step, why: sc.answer.why || null };
      extra11(sc, dec, setting);
      // the overnight check's first three trials leave that set's voices out: generators that pool voices read
      // ctx.avoidVoices, Strange voices and Voices skip ctx.recentVoices (planner.overnight's words)
      var night = sc.set.kind === 'overnight' && sc.i < 3 && sc.avoidVoices && sc.avoidVoices.length;
      var ctx = { breadth: dec.breadth !== undefined ? dec.breadth : breadthFor(sc), headphones: sc.headphones, set: sc.set, recentVoices: night ? (sc.recentVoices || []).concat(sc.avoidVoices) : sc.recentVoices,
        avoidVoices: night ? sc.avoidVoices : null,
        playerSeed: sc.playerSeed, lastRoom: sc.lastRoom, learner: lr, met: sc.met, family: dec.family, packs: sc.packs || 'all' };
      talkerBlock(sc, dec, ctx);
      var sx = E.scene ? E.scene.trial(sc) : null, mk = function () { return sc.synth ? sc.synth(ex, setting, ctx, sc) : E.items[ex].make(sc.rng.fork('m' + tag), setting, ctx); };
      if (sx) E.scene.ctxFor(sx, ctx);
      // A3: a place that holds keeps the last trial's background (items/data.js keepPlace)
      spec = sx && sx.keep && !sc.synth ? E.items.data.keepPlace(sx.keep, mk) : mk();
      // after a failed trial, its clips stay out of the set's later draws (when the build allows)
      if (!Object.keys(sc.bad).length || !clipsOf(spec).some(function (c) { return sc.bad[c]; })) break;
      sc.k++;
    }
    if (!sc.learn) spec.setting.learn = false;
    // 1.2 A1–A5 (scene.js): the masker lead, the template's line, the trial's change, the place it played
    var scx = E.scene && !sc.synth ? E.items.data.using(sc.packs === 'all' ? null : sc.packs, function () { return E.scene.apply(sc, spec, E.scene.trial(sc)); }) : null;
    // 1.2 E2: a Storm trial trains but never moves the default record (learner.update counts its exposure only)
    if (sc.set.scn && sc.set.scn.storm) spec.meta.storm = true;
    if (sc.set.scn && sc.set.scn.wild) spec.meta.wild = true;
    copy11(spec.setting, setting);
    answer11(sc, dec, spec);
    if (sc.set.talker && dec.family !== undefined) { var tk = dec.family || '_'; if (!sc.set.talker[tk] && spec.meta.voices && spec.meta.voices[0]) sc.set.talker[tk] = spec.meta.voices[0]; }
    // a condition met for the first time (new accent, room type, task) is a warm-up whatever its level (R2 §1.0)
    var c = lr.state.cond[ex + ':' + spec.meta.cond];
    if (!spec.setting.warmup && (!c || c.n < 3) && sc.mode !== 'free') { spec.setting.warmup = true; spec.setting.warmupReason = 'new condition'; }
    spec.meta.decision = { p: Math.round(dec.p * 1000) / 1000, target: dec.target, mode: dec.mode, path: dec.path || null, overnight: !!dec.overnight,
      floor: !!dec.floor, saturated: !!dec.saturated, coach: dec.coach || null };
    if (dec.sw) spec.meta.decision.sw = dec.sw;          // planned easier by this switch cost (B2); p is the model's
    if (dec.run) spec.meta.decision.run = dec.run;
    if (dec.primary) spec.meta.decision.primary = dec.primary;   // the dial that carried the staircase inside a held step
    if (dec.second) spec.meta.decision.second = dec.second;       // 1.3 P2: a second dial pushed past comfort
    if (dec.aim) spec.meta.decision.aim = true;                   // 1.3 S4: the player chose this step
    if (dec.capped) spec.meta.decision.capped = true;
    if (dec.ev) spec.meta.decision.ev = dec.ev;           // 1.2 B5: planned easier by the event's cost (events.js)
    // 1.2 A2–A4: planned easier by the scene's cost (a change, a retro-cue, a fresh place), kept only when it played
    if (dec.scn && scx && (scx.ch || (spec.question && spec.question.retro) || (scx.place && scx.place.sw))) spec.meta.decision.scn = dec.scn;
    // The generator reports what it delivered (relaxations; Crowd never below 0 dB with one other voice: 1.0.1,
    // plan A1 interim). When that differs from the plan, the planned accuracy is the model's p for what was played.
    var pd = deliveredP(lr, ex, dec, spec);
    if (pd !== null) { spec.meta.decision.planned = spec.meta.decision.p; spec.meta.decision.p = Math.round(pd * 1000) / 1000; }
    // 1.2 B3–B5: the trial's sudden events (events.js; never on a "not there" trial); a trial planned for an event that
    // could not be placed plays without one and loses its planned cost
    // (and none where the trial as delivered could not hold the floor with it: the generator may deliver a harder
    // setting than planned, or the easiest levels may not reach it; a surprise set is never a wall)
    // (M7 fix round, C12-09: where the set's rung does not hold the floor, events.plan places a lower rung's event, and
    // none only below rung 1; it sets decision.ev to the cost of the event it placed)
    if (E.events && E.events.planned(sc.set, sc.i)) {
      var dq = spec.meta.decision;
      if (!E.events.plan(sc, spec, { p: dq.p || 0, sw: dec.sw || 0, scn: dq.scn || 0, floor: sc.set.hard ? E.challenge.HARD.floor : E.model.floor })) delete dq.ev;
    }
    // B6: the accuracy the plan expects for this trial (switch cost and event cost included)
    spec.meta.planned = Math.round(Math.max(0, spec.meta.decision.p - (dec.sw || 0) - (spec.meta.decision.ev || 0) - (spec.meta.decision.scn || 0)) * 1000) / 1000;
    sc.pending = spec;
    return spec;
  }
  // 1.1 setting fields (CONTRACTS-v1.1 §6): cond, stage, live, dose, assign, rotate, review.
  function extra11(sc, dec, setting) {
    if (dec.cond) setting.cond = dec.cond;
    if (dec.stage) setting.stage = dec.stage;
    if (dec.review) setting.review = true;
    if (dec.second) setting.second = dec.second;
    if (sc.aim) setting.aim = { dial: sc.aim.dial, at: sc.aim.at };
    if (sc.set.rotate === false) setting.rotate = false;
    var lv = liveOf(sc.ex, dec.dials || {});
    if (lv) setting.live = lv;
    if (sc.assign) setting.assign = { schedule: sc.assign.schedule, amount: sc.assign.amount };
    if (E.dose && sc.learn && E.SCHEDULE !== '1.0') { var td = E.dose.today(sc.ex, { learner: sc.lr, day: sc.day }); setting.dose = { scored: td.scored, heard: td.heard, amount: td.amount }; }
  }
  // generators may rebuild the setting object: keep the 1.1 fields on the spec
  function copy11(dst, src) { if (dst && dst !== src) ['cond', 'stage', 'review', 'second', 'aim', 'rotate', 'live', 'assign', 'dose', 'answer'].forEach(function (k) { if (src[k] !== undefined && dst[k] === undefined) dst[k] = src[k]; }); }
  /* M4 question fields (CONTRACTS-v1.1 §8; answers.js): question.mode 'type' | 'tap' (typed sets: typeLayout 'one' =
     one line for the whole question, 'each' = one line per question: Echo, Conversation); question.notThere = the "Not there" key
     (Crowd and Far, on every trial once "not there" trials can come); question.again = "I didn't catch it" (Crowd and
     Far: the same mix with the voice 3 dB louder, played once; the trial is then a miss without a guess). A "not
     there" trial leaves the voice out (meta.catch). */
  var EACH = { echo: 1, conversation: 1 };
  function answer11(sc, dec, spec) {
    var A = E.answers, q = spec.question || (spec.question = {});
    if (!A) return;
    var locate = (q.slots || []).some(function (sl) { return sl.kind === 'locate'; });
    // RV11b-C2: the options that still fit the sentence (the guessing floor counts only these; answers.fitOf)
    if (A.fitOf) (q.slots || []).forEach(function (sl) { var f = A.fitOf(spec, sl); if (f !== null && f < (sl.options || []).length) sl.fit = f; });
    q.mode = sc.answer && sc.answer.mode === 'type' && !locate ? 'type' : 'tap';
    if (q.mode === 'type') q.typeLayout = EACH[sc.ex] ? 'each' : 'one';
    // B-01 (answers.typedOne): one question of the message typed, the others tapped (slot.mode); the answer box sends
    // {mode: 'type', typed: [line per question, '' for tapped ones], picks: [option per tapped question]}
    if (q.mode === 'type' && sc.answer.one && (q.slots || []).length > 1) {
      var ti = Math.floor(sc.rng.fork('typed-slot' + sc.i).next() * q.slots.length);
      q.mixed = true; q.typeLayout = 'each';
      q.slots.forEach(function (sl, i) { sl.mode = i === ti ? 'type' : 'tap'; });
    }
    if (A.P.catchEx[sc.ex] && A.eligible(sc) && A.firstWeekOver(sc.lr, sc.lr.clock())) q.notThere = true;
    if (A.P.catchEx[sc.ex]) q.again = { label: 'I didn’t catch it', audio: A.againAudio(spec), db: A.P.againDb };
    if (q.notThere && A.catchDue(sc, dec, sc.rng.fork('catch' + sc.i)) && A.makeCatch(spec)) sc.catchN = (sc.catchN || 0) + 1;
  }
  // D9: the live-voice movement of a trial, from its live dials (the always-on floor on every training trial).
  var FLOOR = { db: 1.5, m: 0.1 };
  function liveOf(ex, dials) {
    if (!E.stage || E.SCHEDULE === '1.0') return null;
    var out = { floor: { db: FLOOR.db, m: FLOOR.m } };
    E.stage.liveDials(ex).forEach(function (d) {
      var v = dials[d.id]; if (typeof v !== 'number' || v <= d.min) return;
      var val = d.values ? d.values[Math.round(v)] : v, id = E.stage.liveId(d);
      if (id === 'swell') out.swell = { range: val }; else if (id === 'pace') out.pace = { m: val }; else out[id] = { step: val };
    });
    return out;
  }
  // B2: new target voices in Strange voices come one per set at first — the first trial of each family in the set
  // draws a voice (avoiding the last sets' block voices), later trials ask for the same voice (ctx.voices).
  function talkerBlock(sc, dec, ctx) {
    var sch = sc.set.sched;
    if (!sch || sch.talker !== 'blocked' || dec.family === undefined) return;
    sc.set.talker = sc.set.talker || {};
    var k = dec.family || '_', v = sc.set.talker[k];
    if (v) { ctx.voices = [v]; return; }
    // rotate across sets and days: the last sets' block voices are left out when the pool allows (generators skip
    // ctx.recentVoices, and ctx.avoidVoices where they read it)
    var recent = ((sc.lr.state.tvoice || {})[sc.ex + '|' + k]) || [];
    if (recent.length) { ctx.avoidVoices = (ctx.avoidVoices || []).concat(recent); ctx.recentVoices = (ctx.recentVoices || []).concat(recent); }
  }
  // 1.3 P8: what the record keeps of a hearing that memory could use later (meta.memoryPossible is set for such items alone)
  function heardHow(spec) {
    var m = (spec && spec.meta) || {}, s = spec.setting || {};
    if (typeof m.memoryPossible !== 'boolean') return null;
    return { dated: true, counted: !s.listen && !m.memoryPossible };
  }
  function answer(sc, spec, response) {
    var lr = sc.lr, ex = sc.ex, res = E.score(spec, response), set = sc.set, A = E.answers;
    // a trial that was skipped or voided is never counted (a late answer after a skip changes nothing)
    if (spec && (sc.voided.indexOf(spec.id) >= 0 || (sc.pending && spec !== sc.pending && spec.id !== sc.pending.id))) return { result: res, update: null, path: null, done: sc.i >= sc.n, stale: true };
    spec.question = spec.question || {};
    spec.question.answered = res.mode;              // how it was answered (typed, or tapped: "Tap instead"), for the learner
    if (A && A.rtOf(response) !== null) res.rt = A.rtOf(response);       // for the trial row (features.row)
    var isCatch = !!(spec.meta && spec.meta.catch), extra = {};
    // R14 c: a trial this player may answer from memory trains and is logged, but is no evidence (no threshold, format
    // offset, response-time or Path update; plateau windows leave it out)
    var memo = !!(spec.meta && spec.meta.memoryPossible === true);
    // 1.2 B10: an event trial trains and is logged, but is no evidence either (events.js; learner.update skips it)
    var evT = !!(E.events && E.events.isEvent(spec)), noEv = memo || evT || !!(spec.meta && spec.meta.storm === true);
    if (sc.learn && E.dose && sc.day && E.dose.sit) E.dose.sit(lr, sc.day);
    // A3: the item was heard (a "not there" trial left its sentence out)
    if (sc.learn && !isCatch && E.items.common && E.items.common.noteItem) E.items.common.noteItem(lr, ex, E.items.common.itemKeyOf(spec), undefined, heardHow(spec));
    // A7: a tap faster than this player's own guessing threshold is set aside (not scored; the set goes on)
    if (A && sc.learn && res.mode === 'tap' && !res.again && !res.notThere && !isCatch) {
      var rt = A.rtOf(response), thr = rt === null ? null : A.threshold(lr, ex);
      if (rt !== null && res.correct && !noEv) A.noteRT(lr, ex, rt);
      if (rt !== null && rt < thr) {
        sc.aside = (sc.aside || 0) + 1; res.aside = true;
        var say = !sc.fastSaid; sc.fastSaid = true;
        if (E.items.beds) E.items.beds.note(lr, spec.audio, 1 + (res.correct ? 0 : 1));
        // 1.3: it was heard, so it counts for the day's amount: a day planned at exactly its 40 items would often end at 37 to 39 and
        // open no stage (measured by the planner's builder: 38 % of such days); accuracy and the learner still leave it out
        if (E.dose && E.SCHEDULE !== '1.0' && !sc.check) E.dose.note(lr, ex, 's', 1, sc.day);
        set.i++; sc.i++; sc.k = 0; sc.dec = null; sc.pending = null;
        sc.results.push({ prop: res.prop, correct: res.correct, aside: true, rt: rt, foils: [], anchor: !!spec.setting.anchor, warmup: !!spec.setting.warmup, focus: spec.setting.focus, p: spec.meta.decision.p, dials: spec.setting.dials });
        return { result: res, update: null, path: null, done: sc.i >= sc.n, aside: { why: 'fast', rt: rt, threshold: thr, say: say }, listen: sc.listenPlan ? listenDue(sc) : false };
      }
    }
    // the words an event touched, before the learner reads them (C-07; the shell tags from the render report, sims and a failed
    // render from the plan's times); a coping action changes the sound that was heard
    if (evT && !Array.isArray(spec.meta.tags)) E.events.tag(spec, null);
    if (evT && response && (response.act === 'again' || response.act === 'lean')) res.act = response.act;
    var upd = sc.learn ? lr.update(spec, res) : { updated: [], warmup: false, skipped: 'learn:false' }, pr = null;
    if (A && sc.learn) {
      if (isCatch) { A.noteCatch(lr, ex, !res.correct && !res.again); extra.catch = { correct: res.correct }; }
      else {
        if (!evT) A.noteErrors(lr, ex, spec, res);
        // the format's offset learns from trials answered in it (typed, or six options tapped)
        var a = spec.setting.answer, fm = res.again ? null : res.mode === 'type' && a && a.mode === 'type' ? 'type' : res.mode === 'tap' && a && a.n === 6 ? 'six' : null;
        if (fm && !spec.setting.warmup && !noEv) {
          var fck = spec.meta.ctxKey || lr.ctxKey(ex, sc.headphones), mq = spec.question && spec.question.mixed && res.mixed;
          // B-01: a mixed trial teaches the typed offset from its typed slot alone, against that slot's planned chance
          if (fm === 'type' && mq) {
            var tsi = -1; spec.question.slots.forEach(function (sl, i) { if (sl.mode === 'type') tsi = i; });
            var pt = tsi >= 0 && A.typedSlotP ? A.typedSlotP(lr, ex, fck, spec.setting.dials, spec.meta.decision.p) : null;
            if (pt !== null && res.slots[tsi]) A.learnFmt(lr, fck, 'type', pt, res.slots[tsi].correct ? 1 : 0);
          } else A.learnFmt(lr, fck, fm, spec.meta.decision.p, res.prop);
        }
      }
    }
    if (sc.mode === 'path' && sc.learn && !isCatch && !noEv && (!E.path.has || E.path.has(ex))) pr = E.path.record(ex, spec, res, lr);
    // 1.2: the event trial's tags (during / after / clear, right/total), coping action, notice and tension (events.js)
    if (evT) delete res.act;                                 // events.after says which action counted
    var evx = evT ? E.events.after(sc, spec, res, response) : null;
    if (!evT && E.events && sc.set.ev) E.events.note0(sc, spec, res);
    if (E.scene) E.scene.after(sc, spec, res);          // 1.2: the lead's gain, the retro offset, change and switch costs
    if (evT) { res.tags = E.events.counts(spec, res); if (evx) ['act', 'notice', 'tense'].forEach(function (k) { if (evx[k] !== undefined && evx[k] !== null) res[k] = evx[k]; }); }
    var st = spec.setting, plat = lr.state.plat[ex];
    if (sc.learn && plat && plat.forceN > 0) plat.forceN--;
    if (sc.learn && plat && plat.anchorBoost > 0) plat.anchorBoost--;
    set.i++; sc.i++; sc.k = 0; sc.dec = null;
    if (st.anchor) { set.sinceAnchor = 0; set.anchorGap = E.controller.gapOf(set, sc.rng.fork('g' + sc.i).next()); set.misses = 0; }
    else if (!st.warmup) set.sinceAnchor++;
    set.misses = res.prop < 0.5 ? set.misses + 1 : 0;
    // the held run's last outcomes (controller: a blocked set steps its held condition down after 4 misses in 6)
    if (set.run && !st.anchor && !st.warmup && !isCatch && !noEv) { var rr = set.run.res = set.run.res || []; rr.push(res.prop < 0.5 ? 0 : 1); if (rr.length > 6) rr.shift(); }
    if (spec.meta.family) set.lastFamily = spec.meta.family;
    var tv = spec.meta.voices && spec.meta.voices[0];
    if (tv) { sc.recentVoices.unshift(tv); if (sc.recentVoices.length > 3) sc.recentVoices.pop(); }
    (spec.meta.voices || []).forEach(function (v) { sc.voices[v] = 1; });
    if (spec.meta.room) sc.lastRoom = spec.meta.room;
    if (!st.anchor && !st.warmup) sc.lastFocus = st.focus;
    // running average of each dial's estimate over the set (a less noisy session value than the end point)
    var ck0 = lr.ctxKey(ex, sc.headphones);
    lr.active(ex, { ctxKey: ck0, allFamilies: true }).forEach(function (d) {
      var r = lr.state.dials[ck0 + '.' + d.id]; if (!r) return;
      sc.avgS[d.id] = (sc.avgS[d.id] || 0) + r.m; sc.avgN[d.id] = (sc.avgN[d.id] || 0) + 1;
    });
    sc.results.push({ prop: res.prop, correct: res.correct, anchor: !!st.anchor, warmup: !!st.warmup, focus: st.focus, p: spec.meta.decision.p,
      review: st.review || undefined, second: st.second, primary: spec.meta.decision.primary, intrusions: res.intrusions, overnight: spec.meta.decision.overnight, dials: st.dials, cond: st.cond ? st.cond.id : null,
      catch: isCatch || undefined, again: res.again || undefined, memory: memo || undefined, mode: res.mode, foils: (res.slots || []).map(function (x) { return x.correct ? null : x.foil; }) });
    if (evT) { var last = sc.results[sc.results.length - 1]; last.ev = true; last.id = spec.id; last.tags = res.tags; ['act', 'notice', 'tense'].forEach(function (k) { if (res[k] !== undefined) last[k] = res[k]; }); }
    sc.pending = null;
    // 1.1: the day's amount (B1), the stage machine's counts and switch costs (B2), levels passed (B3)
    if (sc.learn && E.dose && E.SCHEDULE !== '1.0' && !sc.check) E.dose.note(lr, ex, 's', 1, sc.day);
    // R7: the recorded stretches this trial played, once, again in the with-words replay after a miss, and again when
    // the player asked to hear it once more (items/beds.js keeps each player's least-heard stretches)
    if (sc.learn && E.items.beds) E.items.beds.note(lr, spec.audio, 1 + (res.correct ? 0 : 1) + (response && response.again ? 1 : 0));
    if (E.stage && !isCatch) E.stage.after(sc, spec, res);
    if (sc.listenPlan) { sc.blockSpecs = sc.blockSpecs || []; sc.blockSpecs.push(spec); }
    var ret = { result: res, update: upd, path: pr, done: sc.i >= sc.n, listen: sc.listenPlan ? listenDue(sc) : false };
    if (extra.catch) ret.catch = extra.catch;
    return ret;
  }
  /* B1 listen-only blocks (accent and talker work; any exercise while the plateau lever runs): after every k scored
     trials, and after the set's last trial, k new items of the same talkers and conditions, played with their words
     while the player rests. Nothing to answer; they never touch the learner; each counts toward today's amount
     (dose.js). The shell asks: const blk = flow.listen(sc) (null when none is due) → play blk.items (audio, text)
     → flow.heard(sc, blk, played). Items: {text, audio, voice, cond, seed}. */
  function listenDue(sc) {
    if (!sc.listenPlan || !sc.learn) return false;
    var k = sc.listenPlan.k, n = (sc.blockSpecs || []).length;
    return n >= k || (n > 0 && (sc.i >= sc.n || sc.ended));
  }
  function listen(sc) {
    if (!listenDue(sc)) return null;
    var specs = sc.blockSpecs.splice(0, sc.listenPlan.k), items = [], seen = {}, gen = E.items[sc.ex];
    specs.forEach(function (sp) { if (sp.meta && sp.meta.text) seen[String(sp.meta.text).toLowerCase()] = 1; });
    if (sc.synth) specs.forEach(function (sp) { items.push({ text: '', audio: sp.audio, voice: sp.meta && sp.meta.voices ? sp.meta.voices[0] : null, cond: sp.setting.cond || null, seed: null }); });
    else specs.forEach(function (sp, j) {
      var v = sp.meta && sp.meta.voices ? sp.meta.voices[0] : null, best = null;
      for (var a = 0; a < 8 && gen && !sc.synth; a++) {
        var tag = 'L' + sc.blocks.length + ':' + j + ':' + a, st = JSON.parse(JSON.stringify(sp.setting || {}));
        st.learn = false; st.listen = true; st.seed = sc.seed + ':' + tag; st.warmup = false; st.anchor = false;
        var ctx = { breadth: breadthFor(sc), headphones: sc.headphones, set: { __flow: true }, playerSeed: sc.playerSeed, learner: sc.lr, met: sc.met,
          family: sp.meta ? sp.meta.family : undefined, voices: v ? [v] : undefined, packs: sc.packs || 'all' };
        var it;
        try { it = gen.make(sc.rng.fork(tag), st, ctx); } catch (e) { it = null; }
        if (!it || !it.audio) continue;
        var txt = String((it.meta && it.meta.text) || (it.feedback && it.feedback.text) || '').toLowerCase(), sameV = !v || (it.meta.voices && it.meta.voices[0] === v);
        if (!best || (sameV && !seen[txt])) best = it;
        if (sameV && !seen[txt]) break;
      }
      if (!best) return;
      var t = String((best.meta && best.meta.text) || (best.feedback && best.feedback.text) || '');
      seen[t.toLowerCase()] = 1;
      items.push({ text: t.replace(/^[“"]|[”"]$/g, ''), audio: best.audio, voice: best.meta.voices ? best.meta.voices[0] : null, cond: sp.setting.cond || null, seed: best.seed || best.setting.seed, how: heardHow(best) });
    });
    var blk = { id: sc.seed + ':L' + sc.blocks.length, ex: sc.ex, items: items, n: items.length, label: 'Listen only', played: 0 };
    sc.blocks.push({ id: blk.id, n: blk.n, played: 0 });
    return blk;
  }
  /** Count the listen-only items the player heard (toward today's amount; only on days with scored practice). */
  function heard(sc, blk, played) {
    if (!sc || !sc.learn || !blk) return 0;
    var n = Math.max(0, Math.min(blk.n || 0, played === undefined ? blk.n || 0 : played | 0));
    var rec = (sc.blocks || []).filter(function (b) { return b.id === blk.id; })[0];
    if (rec) { n = Math.max(0, n - rec.played); rec.played += n; }
    if (n && E.dose) { E.dose.note(sc.lr, sc.ex, 'h', n, sc.day); if (sc.day && E.dose.sit) E.dose.sit(sc.lr, sc.day); }
    if (n && E.items.beds) (blk.items || []).slice(rec ? rec.played - n : 0, rec ? rec.played : n).forEach(function (it) { E.items.beds.note(sc.lr, it.audio, 1); });
    // A3: listen-only items were heard with their words
    if (n && E.items.common && E.items.common.noteItem) (blk.items || []).slice(rec ? rec.played - n : 0, rec ? rec.played : n).forEach(function (it) { if (it.text) E.items.common.noteItem(sc.lr, sc.ex, E.items.common.norm(it.text), undefined, it.how || null); });
    sc.heardN = (sc.heardN || 0) + n;
    return n;
  }
  // Drop the pending trial unscored and let next() draw a NEW one at the same level (review M6/M7).
  // opts.reason: 'error' (render or decode failure: its clips are avoided for the rest of the set), 'void' (heard
  // twice after pauses; never charged), 'skip'; opts.bad: clip ids to avoid (true = all of the pending trial's).
  // Returns {replaced:true, left} or, past 3 replacements in a set, {ended:true, partial:true} (next() → null).
  function skip(sc, opts) {
    opts = opts || {};
    var p = sc.pending, bad = opts.bad === true || (opts.bad === undefined && opts.reason === 'error') ? (p ? clipsOf(p) : []) : (opts.bad || []);
    bad.forEach(function (c) { sc.bad[c] = 1; });
    if (p && p.id && sc.voided.indexOf(p.id) < 0) { sc.voided.push(p.id); if (sc.voided.length > 50) sc.voided.shift(); }
    sc.pending = null; sc.k++;
    if (!opts.free) sc.replaced++;
    // a set ended by errors says which (RV11b-code H2b): the shell words a code error or missing material apart from sounds
    if (sc.replaced > 3) { sc.partial = true; sc.ended = 'replacements'; return { ended: true, partial: true, replaced: sc.replaced, error: sc.lastError || null }; }
    return { replaced: true, left: 3 - sc.replaced };
  }
  // The set record. opts.early: the player ended the set ("End set"); with fewer than half its trials answered it is
  // partial. Partial and learn:false sets set no personal best and leave the learner's bests alone.
  function end(sc, opts) {
    opts = opts || {};
    var lr = sc.lr, ex = sc.ex, ck = lr.ctxKey(ex, sc.headphones), R = sc.results, n = R.length;
    var partial = !!sc.partial || (!!opts.early && n < Math.ceil(sc.n / 2));
    var endV = {}, sd = {}, focus = {}, nOk = 0, sum = 0, anchors = 0, warm = 0;
    lr.active(ex, { ctxKey: ck, allFamilies: true }).forEach(function (d) {
      var p = lr.post(ex, d, ck); if (!p.n) return;
      endV[d.id] = Math.round(p.m * 100) / 100; sd[d.id] = Math.round(p.s * 100) / 100;
    });
    // set-aside fast answers and "not there" trials are not scored (M4): out of accuracy and the focus counts
    var scored = R.filter(function (r) { return !r.aside && !r.catch; });
    scored.forEach(function (r) { if (r.correct) nOk++; sum += r.prop; if (r.anchor) anchors++; if (r.warmup) warm++; if (!r.anchor && !r.warmup && !r.memory && !r.ev) focus[r.focus] = (focus[r.focus] || 0) + 1; });
    var mainFocus = Object.keys(focus).sort(function (a, b) { return focus[b] - focus[a]; })[0] || null;
    var idx = index(lr, ex, ck);
    // personal bests per dial, in real units: a focus-trained dial beyond its best by ≥ 0.1 logit
    var pbs = [];
    if (!partial && sc.learn) Object.keys(focus).forEach(function (id) {
      var d = E.dialDef(ex, id), p = lr.post(ex, d, ck); if (!d || !p.n) return;
      var a = d.dir * d.slope * p.m, key = ck + '.' + id, best = lr.state.best[key];
      if (best === undefined) { lr.state.best[key] = a; return; }
      if (a > best + 0.1) { lr.state.best[key] = a; pbs.push({ dial: id, m: Math.round(p.m * 100) / 100 }); }
    });
    var avg = {};
    Object.keys(sc.avgS).forEach(function (k) { avg[k] = Math.round(sc.avgS[k] / sc.avgN[k] * 100) / 100; });
    var out = { ex: ex, n: n, correct: nOk, acc: scored.length ? Math.round(sum / scored.length * 1000) / 1000 : 0, focus: mainFocus, foci: focus, end: endV, avg: avg, sd: sd, pb: pbs.length > 0, pbs: pbs,
      idx: idx, startIdx: sc.startIdx, mode: sc.mode, ctxKey: ck, anchors: anchors, warmups: warm, breadth: breadthFor(sc), voices: Object.keys(sc.voices) };
    if (sc.kind === 'overnight') {
      var on = R.filter(function (r) { return r.overnight; });
      out.overnight = { n: on.length, prop: on.length ? Math.round(on.reduce(function (a, r) { return a + r.prop; }, 0) / on.length * 100) / 100 : null,
        expected: sc.set.hint ? sc.set.hint.p : null, focus: sc.set.hint ? sc.set.hint.focus : null };
    }
    if (sc.fresh) out.fresh = { daysAway: sc.fresh.daysAway, before: sc.fresh.before, after: idx };
    if (sc.mode === 'path') { var ps = lr.state.path[ex]; out.path = ps ? { i: ps.i, best: ps.best } : null; }
    out.pushed = pushedOf(R);
    if (sc.aim) out.aim = { dial: sc.aim.dial, at: sc.aim.at };
    if (sc.challenge) out.challenge = sc.challenge;
    if (sc.eased) out.eased = true;
    if (partial) { out.partial = true; out.planned = sc.n; out.why = sc.ended === 'replacements' ? 'replacements' : 'ended early'; }
    if (sc.replaced) out.replaced = sc.replaced;
    if (!sc.learn) out.learn = false;
    end11(sc, out, R, idx, ck, partial);
    endM4(sc, out, R, scored);
    if (E.events) E.events.end(sc, out, partial);     // 1.2: the set's surprise summary (out.ev)
    return out;
  }
  /* 1.3 (CONTRACTS-v1.3 K1): the dials that the set's edge trials pushed, [[dial, trials], …], most first: the focus, the
     dial that carried the staircase inside a held step (decision.primary) and a second dial pushed past comfort (P2). Warm-ups,
     easy trials, reviews of mastered levels, set-aside and "not there" trials push nothing. */
  function pushedOf(R) {
    var n = {}, order = [];
    R.forEach(function (r) {
      if (r.warmup || r.anchor || r.review || r.aside || r.catch) return;
      [r.focus, r.primary, r.second].forEach(function (id, i, a) { if (!id || a.indexOf(id) !== i) return; if (!n[id]) { n[id] = 0; order.push(id); } n[id]++; });
    });
    return order.map(function (id, i) { return [id, n[id], i]; }).sort(function (a, b) { return b[1] - a[1] || a[2] - b[2]; }).map(function (x) { return x.slice(0, 2); });
  }
  // M4 record fields: the set's answer format, fast answers set aside, "not there" trials, typed answers, one tip
  function endM4(sc, out, R, scored) {
    if (!E.answers || !sc.answer) return;
    out.answer = { mode: sc.answer.mode, n: sc.answer.n || null, step: sc.answer.step, why: sc.answer.why || null };
    if (scored.length !== R.length) out.scored = scored.length;
    var memo = R.filter(function (r) { return r.memory && !r.aside && !r.catch; }).length;
    if (memo) out.memory = memo;                     // answered trials that memory could answer (R14 c): no evidence
    var aside = R.filter(function (r) { return r.aside; }).length, ct = R.filter(function (r) { return r.catch; });
    if (aside) out.aside = aside;
    if (ct.length) out.catch = { n: ct.length, fa: ct.filter(function (r) { return !r.correct && !r.again; }).length };
    var ty = R.filter(function (r) { return r.mode === 'type' && !r.catch && !r.aside; });
    if (ty.length) out.typed = { n: ty.length, correct: ty.filter(function (r) { return r.correct; }).length, prop: Math.round(ty.reduce(function (a, r) { return a + r.prop; }, 0) / ty.length * 1000) / 1000 };
    var again = R.filter(function (r) { return r.again; }).length;
    if (again) out.again = again;
    var tip = sc.learn ? E.answers.tipFor(R) : null;
    if (tip) out.tip = tip;
  }
  // 1.1 record fields (log v2): listen-only items heard, the main condition and stage, difficulty or variety, the
  // day's amount after this set (B1: "today's amount reached"), the arm (B7). The day's level feeds B2's readiness.
  function end11(sc, out, R, idx, ck, partial) {
    out.heard = sc.heardN || 0;
    if (sc.kind && sc.kind !== 'normal') out.kind = sc.kind;
    var cc = {}, top = null;
    R.forEach(function (r) { if (r.cond) { cc[r.cond] = (cc[r.cond] || 0) + 1; if (!top || cc[r.cond] > cc[top]) top = r.cond; } });
    if (top) { out.cond = top; out.conds = Object.keys(cc).length; }
    if (sc.set.sched) { out.stage = sc.set.sched.stage; out.push = sc.set.sched.push; if (sc.set.sched.rises.length) out.rises = sc.set.sched.rises.slice(); }
    if (sc.assign) out.assign = { schedule: sc.assign.schedule, amount: sc.assign.amount };
    if (!E.dose || E.SCHEDULE === '1.0' || !sc.learn) return;
    var pl = sc.lr.state.plat[sc.ex];
    if (sc.listenPlan && pl && pl.listenN > 0 && E.dose.kindOf(sc.ex) !== 'accent') pl.listenN--;   // the plateau lever's sets
    var td = E.dose.today(sc.ex, { learner: sc.lr, day: sc.day });
    out.dose = { scored: td.scored, heard: td.heard, amount: td.amount, reached: td.reached };
    if (sc.day) out.day = sc.day;                    // the training day the set counted on (RV11-code L4)
    if (!partial && R.length && E.stage) E.stage.noteLevel(sc.lr, ck, idx, sc.day);
    if (sc.set.talker) {
      var tv = sc.lr.state.tvoice = sc.lr.state.tvoice || {};
      Object.keys(sc.set.talker).forEach(function (k) { var key = sc.ex + '|' + k, a = tv[key] = (tv[key] || []).filter(function (v) { return v !== sc.set.talker[k]; }); a.push(sc.set.talker[k]); if (a.length > 3) a.shift(); });
    }
  }
  // Plain JSON copy of a flow context for the stored session (M11); resume() rebuilds it. The pending trial is not
  // kept: after a reload a new trial is drawn at the same level, not charged against the replacement cap.
  var KEEP = ['ex', 'pin', 'focusDial', 'mode', 'seed', 'i', 'n', 'headphones', 'lab', 'overrides', 'playerSeed', 'met', 'avoidVoices', 'breadth', 'kind',
    'set', 'avgS', 'avgN', 'recentVoices', 'lastRoom', 'lastFocus', 'results', 'voices', 'startIdx', 'fresh', 'learn', 'k', 'replaced', 'bad', 'voided',
    'dec', 'partial', 'ended', 'assign', 'listenPlan', 'blocks', 'heardN', 'check', 'packs', 'answer', 'catchN', 'aside', 'fastSaid', 'day', 'place', 'placeRun', 'aim', 'challenge', 'eased'];
  function snapshot(sc) {
    var o = { v: 1, pendingId: sc.pending ? sc.pending.id || null : null };
    KEEP.forEach(function (k) { if (sc[k] !== undefined) o[k] = sc[k]; });
    // the scored trials still owed a listen-only block (RV11-code L2): a slim copy of what listen() reads
    if (sc.blockSpecs && sc.blockSpecs.length) o.blockSpecs = sc.blockSpecs.map(function (sp) {
      return { id: sp.id, seed: sp.seed, setting: sp.setting, meta: { text: sp.meta && sp.meta.text, voices: sp.meta && sp.meta.voices, family: sp.meta && sp.meta.family } };
    });
    return JSON.parse(JSON.stringify(o));
  }
  function resume(snap, opts) {
    opts = opts || {};
    if (!snap || snap.v !== 1 || !snap.ex || !E.items[snap.ex]) return null;
    var o = JSON.parse(JSON.stringify(snap)), lr = E.lrOf(opts.learner), sc = { lr: lr, rng: ES.core.rng(o.seed), synth: opts.synth || null, pending: null };
    KEEP.forEach(function (k) { if (o[k] !== undefined) sc[k] = o[k]; });
    ['avgS', 'avgN', 'voices', 'bad'].forEach(function (k) { if (!sc[k] || typeof sc[k] !== 'object') sc[k] = {}; });
    ['recentVoices', 'results', 'voided'].forEach(function (k) { if (!Array.isArray(sc[k])) sc[k] = []; });
    if (!sc.set || typeof sc.set !== 'object') sc.set = { i: sc.i || 0, sinceAnchor: 0, anchorGap: 4, misses: 0 };
    sc.set.__flow = true;
    if (o.pendingId) { sc.voided.push(o.pendingId); sc.k = (sc.k || 0) + 1; }
    sc.learn = o.learn !== false; sc.replaced = sc.replaced || 0; sc.i = sc.i || 0;
    if (sc.listenPlan) { if (!Array.isArray(sc.blocks)) sc.blocks = []; sc.heardN = sc.heardN || 0; }
    if (Array.isArray(o.blockSpecs)) sc.blockSpecs = o.blockSpecs;
    return sc;
  }
  // Listen-only exposure examples of a condition just trained (between sets; never a repeat-aloud step).
  function exposure(ex, opts) {
    opts = opts || {};
    var gen = E.items[ex];
    if (!gen || !gen.exposure) return [];
    var lr = E.lrOf(opts.learner), rng = ES.core.rng(opts.seed || 'exp:' + ex + ':' + lr.state.n), ck = lr.ctxKey(ex, !!opts.headphones);
    var family = E.dialMeta[ex].families ? (opts.family || E.controller.chooseFamily(ex, { learner: lr, rng: rng, set: {} }, 'edge')) : null;
    var act = lr.active(ex, { ctxKey: ck, family: family }), zs = lr.zStar(ex, ck), dials = {};
    act.forEach(function (d) { dials[d.id] = E.controller.comfortOf(lr, ex, ck, d, zs); });
    return gen.exposure(rng, { dials: dials, focus: act[0] && act[0].id }, { learner: lr, headphones: !!opts.headphones, breadth: 0.5, family: family, playerSeed: opts.playerSeed,
      packs: E.packs && E.packs.phase(lr) === 'first' ? 'first' : 'all' });
  }

  /* 1.3 S5 "Hear the difference" (CONTRACTS-v1.3 K16): one sentence at the setting asked for, as a trial plays it but
     without a question: {audio, text, dials (as delivered)}. The seed names the voice and the words by themselves
     (ctx.itemSeed), so the same seed says the same words at any setting, except where the setting is the material: Repair's
     context, the accents' tiers, Conversation's number of voices and their likeness; compare `text`. Dials left out sit at
     this player's comfort. Conversation plays its listen-only exchanges or talks this player has heard, never a fresh one.
     Null for Echo, Voices and Seek, and where the build has nothing to play. Nothing here touches the learner. */
  var NO_EXAMPLE = { echo: 1, voices: 1, seek: 1 };
  function example(ex, opts) {
    opts = opts || {};
    var gen = E.items[ex], lr = E.lrOf(opts.learner), hp = !!opts.headphones, given = opts.dials || {}, seed = String(opts.seed === undefined ? 'example' : opts.seed);
    if (!gen || typeof gen.make !== 'function' || NO_EXAMPLE[ex]) return null;
    var ck = lr.ctxKey(ex, hp), meta = E.dialMeta[ex] || {}, family = meta.families ? lr.familyOf(ex, given) || null : null, zs = lr.zStar(ex, ck), dials = {};
    lr.active(ex, { ctxKey: ck, family: family }).forEach(function (d) { dials[d.id] = typeof given[d.id] === 'number' ? lr.snap(d, given[d.id]) : E.controller.comfortOf(lr, ex, ck, d, zs); });
    var focus = Object.keys(given).filter(function (k) { return dials[k] !== undefined; })[0] || Object.keys(dials)[0];
    var setting = { dials: E.deliver ? E.deliver(ex, dials) : dials, focus: focus, learn: false, listen: true, seed: seed, breadth: 0.2 };
    var ctx = { breadth: 0.2, headphones: hp, set: { __flow: true }, learner: lr, family: family, playerSeed: seed, itemSeed: 'example:' + ex + ':' + seed,
      packs: opts.packs || (E.packs && E.packs.phase(lr) === 'first' ? 'first' : 'all') };
    try {
      var t = gen.make(ES.core.rng('example:' + ex + ':' + seed + ':mix'), setting, ctx), P = E.items.convPick, e = t.meta.exchange && P ? P.content().byId[t.meta.exchange] : null;
      if (e && !e.practiceOnly && !P.heard(ctx, e)) return null;       // a talk this player has not heard stays for a set
      return { audio: t.audio, text: t.meta.text || (t.feedback && t.feedback.text) || '', dials: t.setting.dials, seed: seed };
    } catch (e) { return null; }
  }

  E.flow = { start: start, next: next, example: example, answer: answer, skip: skip, end: end, snapshot: snapshot, resume: resume, exposure: exposure, index: index, clipsOf: clipsOf,
    listen: listen, heard: heard, listenDue: listenDue, liveOf: liveOf, errorKind: errorKind, supports: { listen: true, cond: true, answers: true, errors: true, challenge: true, aim: true, example: true } };
})(typeof window !== 'undefined' ? window : globalThis);
