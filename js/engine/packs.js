/* Earshot engine — sound packs and the first day (PLAN-v1.1 D1; docs/dev/STIMULI.md 1.1 packs). On Pages the app
   loads the packs staged 'first' in data/packs.js (about 3.3 MB) before a new player's first session and the rest
   later. So a new player's first day draws voices, items, beds and rooms only from 'first' packs (Far, Crowd and
   Strange voices have their own material there; Seek and Voices play the starter call signs), and exercises whose
   own material is all in later packs (Repair, Echo) wait for the second day. From the second day every pack is in
   play, loaded before the set that reads it (below); ES.audio.assets still waits for a clip whose pack is missing
   (ES.core.loader.pack), as a last resort that the gate makes unnecessary.
   - phase(learner, now) → 'first' | null: 'first' for a player with no answered trial yet, or whose first answered
     trial was today (state.d0, stamped by flow.start for a new player); never for a 1.0 player (trials before d0).
   - packsNeeded(plan, opts) → pack names the plan's exercises read in this phase (plan: the planner's result, a list
     of exercise ids or one id; 'lab' asks for the Lab's packs), for the shell's loader; bedsNeeded(plan, opts) → the
     recorded beds it will most likely play first (to decode early).
   - Every generator call (make, exposure) runs in the phase its ctx names (ctx.packs: 'first' | 'all' | 'present'); a
     tutorial without one takes the app learner's phase. flow and the planner pass it.
   - 1.3 C-13 'present': a set that starts without internet plays with the packs that are in (flow.start {packs: 'present'});
     canPlay(ex) says whether an exercise can. Fixed sets never use it: they stay on the packs every build carries.
   RV11-code H1 (fix round 3): a set never waits for a pack between trials. The shell's gate (js/ui/packgate.js) loads,
   before the set, what packsNeeded names: the packs tagged with the exercise in data/packs.js plus TARGETS below (what
   an exercise's own material reads beyond its tags), and a fixed-item set's clipPacks (js/game: the exact packs of its
   trials). Incidental draws (babble, masker and bed clips, Far's room cue, Seek's crowd and preview) take only clips of
   packs already loaded (ES.core.loader.present; items/data.js, items/seek.js), so what they play is in by then.
   - clipsOf(spec) → every clip id a spec plays; packsOf(specs) → the pack names of those clips (sorted). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {}, I = E.items;
  function X() { return I.data; }
  function dayKey(t) { return new Date(t).toDateString(); }
  function lrOf(x) { return x && x.state ? x : (E.learner && E.learner.state ? E.learner : null); }

  function phase(learner, now) {
    var lr = lrOf(learner);
    if (!lr || !X().firstStaged()) return null;
    var st = lr.state, t = now || (typeof lr.clock === 'function' ? lr.clock() : Date.now());
    if (!st.n) return 'first';
    return st.d0 && st.d0 === dayKey(t) ? 'first' : null;
  }
  /** flow.start: a new player's first set stamps the day their training began. */
  function stamp(lr, now) {
    if (!lr || !lr.state || lr.state.n || lr.state.d0) return;
    lr.state.d0 = dayKey(now || lr.clock());
  }
  /** Whether an exercise can run on its own material (not the call-sign fallback) in the current pack phase. */
  function ownReady(ex) {
    var A = I.adapt;
    if (!A) return false;
    if (ex === 'far') return A.farItems().some(function (it) { return it.kind === 'sentence'; });
    if (ex === 'strange') return A.susItems().length > 0;
    if (ex === 'repair') return A.repairItems().length > 0;
    if (ex === 'echo') return A.echoItems().length > 0;
    return A.ready(ex);
  }
  /** The exercises of `list` that can run in this phase ('first', 'present': on their own material in those packs). */
  function runnable(list, ph) {
    if (ph !== 'first' && ph !== 'present') return list;
    return X().using(ph, function () { return list.filter(ownReady); });
  }
  /** 1.3 C-13: can this exercise play with the packs that are in now? (Conversation: an exchange whose every turn is in.) */
  function canPlay(ex) {
    if (ex !== 'conversation') return runnable([ex], 'present').length > 0;
    var ok = X().packTest(), man = X().idx().man, P = I.convPick;
    return !!P && P.content().list.some(function (e) { return e.turns.every(function (t) { return ok((man[t.clip] || {}).pack || ''); }); });
  }
  function exercisesOf(plan) {
    if (!plan) return [];
    if (typeof plan === 'string') return [plan];
    if (Array.isArray(plan)) return plan.map(function (x) { return typeof x === 'string' ? x : x && x.exId; }).filter(Boolean);
    return (plan.sets || []).map(function (s) { return s && s.exId; }).filter(Boolean);
  }
  /* What an exercise's own material reads beyond the exercises data/packs.js names for each pack (phase 'all'; on a
     first day the generators draw from 'first' packs only). Measured with the generators (tests/unit/engine-packs):
     - conversation: the party and café recordings under every exchange (beds; its own beds-a is staged 'first');
     - far, seek, conversation: the natural readers' sentences, the largest pool of real voices for their live babble
       and crowds (0.55 MB; the other babble exercises are tagged with it already). */
  var TARGETS = { conversation: ['beds', 'natural'], far: ['natural'], seek: ['natural'] };
  function packsNeeded(plan, opts) {
    opts = opts || {};
    var P = (ES.data && ES.data.packs) || {}, exs = exercisesOf(plan), want = {}, lab = exs.indexOf('lab') >= 0, extra = {};
    exs.forEach(function (ex) { want[ex] = 1; });
    var ph = opts.phase !== undefined ? opts.phase : phase(opts.learner, opts.now), own = {};
    // an exercise that no 'first' pack serves (Conversation, D7: its turns are all in a later pack) reads its own later
    // packs on a first day too: the planner keeps it out of day 1 (runnable), but the Exercises list can open it
    // (requests 2026-12-03 21:28 UTC, m6-conv)
    if (ph === 'first') exs.forEach(function (ex) {
      if (!Object.keys(P).some(function (n) { var p = P[n] || {}; return (p.stage || 'later') === 'first' && (p.exercises || []).indexOf(ex) >= 0; })) own[ex] = 1;
    });
    else exs.forEach(function (ex) { (TARGETS[ex] || []).forEach(function (n) { extra[n] = 1; }); });
    // 1.2: the event speech pack (callouts and shouts; stimuli12's pseudo-exercise 'events') only where a set can hold
    // events: the player opted in and the exercise's venue family is open (events.js level > 0)
    // (and the babble pack, the voices of a crowd burst where the trial has no babble bed: events.js burstClips)
    if (P.events && E.events && exs.some(function (ex) { try { return E.events.level(opts.learner || E.learner, ex) > 0; } catch (e) { return false; } })) { extra.events = 1; if (P.babble) extra.babble = 1; }
    return Object.keys(P).filter(function (name) {
      var p = P[name] || {}, st = p.stage || 'later', exs2 = p.exercises || [], uses = exs2.some(function (ex) { return want[ex]; });
      if (st === 'lab') return lab;
      if (extra[name]) return true;
      if (!uses) return false;
      // on a first day an exercise without a first pack reads only packs that are its own material (every exercise a
      // pack serves lacks a first pack), never a later pack it shares with others (1.2: the scene and music beds)
      return ph !== 'first' || st === 'first' || (exs2.length > 0 && exs2.every(function (ex) { return own[ex]; }));
    }).sort();
  }
  /** Every clip id a spec plays (H1): its parts, the measured room, beds (bed, clips, a crowd's seats), the live scene
      (the target's clip or playlist, decoys, the bed and its seats), the feedback replays and Seek's preview. A
      listen-only item ({audio, …}) walks the same way. */
  function clipsOf(spec) {
    var out = [], seen = {};
    function arr(x) { return Array.isArray(x) ? x : []; }
    function add(id) { if (typeof id === 'string' && id && !seen[id]) { seen[id] = 1; out.push(id); } }
    function bed(b) { if (!b || typeof b !== 'object') return; add(b.bed); arr(b.clips).forEach(add); arr(b.seats).forEach(function (s) { arr(s).forEach(add); }); }
    function voice(v) { if (!v || typeof v !== 'object') return; add(v.clip); arr(v.clips).forEach(add); }
    function walk(a) {
      if (!a || typeof a !== 'object') return;
      arr(a.parts).forEach(function (p) { if (p) add(p.clip); });
      if (a.room && a.room.ir) [].concat(a.room.ir).forEach(add);
      arr(a.beds).forEach(bed);
      if (a.live && typeof a.live === 'object') { voice(a.live.target); arr(a.live.decoys).forEach(voice); bed(a.live.bed); }
    }
    if (!spec || typeof spec !== 'object') return out;
    walk(spec.audio);
    arr(spec.feedback && spec.feedback.replays).forEach(function (r) { walk(r && r.audio); });
    if (spec.meta && spec.meta.preview) add(spec.meta.preview);
    return out;
  }
  /** The packs (sorted names) that hold the clips of a spec or a list of specs. */
  function packsOf(specs) {
    var M = (ES.data && ES.data.manifest && ES.data.manifest.clips) || {}, out = {};
    (Array.isArray(specs) ? specs : [specs]).forEach(function (s) { clipsOf(s).forEach(function (id) { var c = M[id]; if (c && c.pack) out[c.pack] = 1; }); });
    return Object.keys(out).sort();
  }
  /* The recorded beds a plan will most likely play first, for the shell to decode before the session starts (a bed's
     first decode delays a trial by 110–160 ms on a slow phone: requests 2026-12-03, m23-audio). The bed scheduler
     (items/beds.js) plays this player's least-heard stretches, so the beds with the fewest hearings over the last three
     weeks come first. opts: {learner, now, phase, limit (default 4)}. Returns clip ids (kind 'bed'). */
  // null: every kind; Conversation's party noise plays a party or café recording (items/conversation.js)
  var BED_USE = { far: null, echo: null, crowd: ['cafe', 'hum', 'party', 'street'], voices: ['cafe'], conversation: ['party', 'cafe'] };
  function bedsNeeded(plan, opts) {
    opts = opts || {};
    var exs = exercisesOf(plan).filter(function (ex) { return BED_USE.hasOwnProperty(ex); });
    if (!exs.length || !I.beds) return [];
    var lr = lrOf(opts.learner), t = opts.now || (lr && typeof lr.clock === 'function' ? lr.clock() : Date.now());
    var ph = opts.phase !== undefined ? opts.phase : phase(lr, t), all = exs.some(function (ex) { return BED_USE[ex] === null; }), kinds = {};
    exs.forEach(function (ex) { (BED_USE[ex] || []).forEach(function (k) { kinds[k] = 1; }); });
    return X().using(ph === 'first' ? 'first' : null, function () {
      var cand = I.beds.candidates(all ? null : Object.keys(kinds));
      cand.forEach(function (c) { c.load = I.beds.totals(lr, c.id, t).reduce(function (a, x) { return a + x; }, 0); });
      cand.sort(function (a, b) { return a.load - b.load || (a.id < b.id ? -1 : 1); });
      return cand.slice(0, opts.limit || 4).map(function (c) { return c.id; });
    });
  }
  // The phase a generator call runs in: ctx.packs when named; a tutorial without one takes the app learner's phase;
  // else the phase in force (a call from inside flow keeps flow's).
  function stageFor(ctx) {
    if (ctx && (ctx.packs === 'first' || ctx.packs === 'all' || ctx.packs === 'present')) return ctx.packs === 'all' ? null : ctx.packs;
    if (ctx && ctx.tutorial) return phase(E.learner);
    return undefined;
  }
  function wrap() {
    (E.exercises || []).forEach(function (ex) {
      var g = I[ex];
      if (!g || g.__packs) return;
      ['make', 'exposure'].forEach(function (fn) {
        var f = g[fn];
        if (typeof f !== 'function') return;
        g[fn] = function (rng, setting, ctx) {
          var st = stageFor(ctx), C = I.common;
          // a first-day call for an exercise with no material at all in the 'first' packs (a build or a subset of
          // voices without them) draws from every pack instead of failing; ES.audio.assets waits for a later pack
          // (requests 2026-12-03 20:29 UTC, m6-stimuli). The full build is ready in 'first' everywhere (fallbacks).
          if (st === 'first' && typeof g.ready === 'function' && !X().using('first', function () { return g.ready(); })) st = null;
          // the generation in progress, for the option builder (answer format, the player's confusions: A2)
          var run = function () { return C && C.using ? C.using({ ex: ex, setting: setting || {}, ctx: ctx || {} }, function () { return f.call(g, rng, setting, ctx); }) : f.call(g, rng, setting, ctx); };
          return st === undefined ? run() : X().using(st, run);
        };
      });
      try { Object.defineProperty(g, '__packs', { value: true, enumerable: false }); } catch (e) { g.__packs = true; }
    });
  }
  wrap();

  E.packs = { phase: phase, stamp: stamp, ownReady: ownReady, runnable: runnable, canPlay: canPlay, packsNeeded: packsNeeded, bedsNeeded: bedsNeeded, exercisesOf: exercisesOf, wrap: wrap,
    clipsOf: clipsOf, packsOf: packsOf, TARGETS: TARGETS };
  E.packsNeeded = packsNeeded;
  E.bedsNeeded = bedsNeeded;
})(typeof window !== 'undefined' ? window : globalThis);
