/* Earshot engine — extreme variation (1.2; PLAN-v1.2 E1, E2; CONTRACTS-v1.2 §2.3; R20 §5). Neither mode is the
   default (random schedules help in the lab, not reliably in applied settings, and constant change removes what makes
   listening work after the first second: R20 §5.2).
   - E1 Wild Night (weekly; built by the game from wild.plan): the night's scenario is seeded by the week, so everyone
     plays the same stops in the same order with the same trial seeds, the same place switches (p = 1/2) and the same
     slots for changes and surprises; each player hears only the change kinds they have met (scene.js record) and, only
     with surprises on, the surprise kinds they have met (events.js record, at most their own rung); the difficulty is
     each player's own, eased to about 80 % predicted correct (the controller's target in mode 'wild'); the sets are
     learn:false, so the night never moves a dial, a stage or the level. wild.plan(weekKey, learner, opts) →
     {week, seed, version, target, sets: [{exId, n, label, flow: <flow.start options>}], kinds: {changes, events}}.
   - E2 Storm (opt-in mode 'storm', planned like Edge): for an exercise whose measuring week is over and that is past
     its first variety stage (its stage record beyond 'blocked'), every change kind and template of the exercise mixed
     at random and a place switch rate of 1/2 or 1 drawn per set of ≥ 20 trials (scene.js); its trials train but never
     move the default record (no threshold, stage gate or level: learner.update counts their exposure; E.evidence
     false). Elsewhere a Storm set plays as Edge. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var P = {
    VERSION: 'n1',
    // R20 §5.3: 3–5 minutes; change kinds the player has met; p ≈ 1/2; eased to p ≈ 0.8; never moves training
    TARGET: 0.8, SWITCH_P: 0.5, CHANGE_P: 0.5, EVENT_RATE: 0.4,
    // E2 Storm opens per exercise once its measuring week is over (the game's marks.P.measureDays)
    MEASURE_DAYS: 7,
    // the stops (seeded order), each with its trials: about 4 minutes at dials.js secPerTrial
    STOPS: [['crowd', 12], ['far', 8], ['conversation', 2], ['echo', 4]], N_STOPS: 3,
    LABEL: { crowd: 'Many voices', far: 'Far and echoey', conversation: 'A conversation at the party', echo: 'A message in the noise' }
  };
  function num(x) { return typeof x === 'number' && isFinite(x); }

  function plan(weekKey, learner, opts) {
    opts = opts || {};
    var lr = E.lrOf(learner), wk = String(weekKey || ''), seed = 'wild:' + wk + ':' + P.VERSION, rng = ES.core.rng(seed);
    var stops = rng.shuffle(P.STOPS.slice()).slice(0, P.N_STOPS);
    var S = E.events ? E.events.settings(opts) : { mode: 'off', kinds: {} }, st = lr.state;
    var sets = stops.map(function (sp, k) {
      var ex = sp[0], n = sp[1], ss = seed + ':' + k + ':' + ex, r = ES.core.rng(ss + ':scenario');
      // change kinds this player has met in this exercise (any context of it), the night's own slots for them
      var met = {};
      Object.keys(st.scn || {}).forEach(function (ck) { if (ck.split('@')[0] === ex) Object.keys((st.scn[ck] || {}).k || {}).forEach(function (kd) { met[kd] = 1; }); });
      var kinds = ((E.scene && E.scene.P.KINDS[ex]) || []).concat((E.scene && E.scene.P.TEMPLATES[ex]) || []).filter(function (kd) { return met[kd] && !(kd === 'walk' && !opts.headphones); });
      var slots = {};
      for (var i = 2; i < n; i++) if (r.next() < P.CHANGE_P) slots[i] = r.next();   // the same slots for everyone; the kind from what the player met
      // surprises: only for a player who opted in, kinds met, at most their own rung, never a held-out or Lab-only kind
      var ev = null, evRec = E.events ? E.events.rec(lr, ex, false) : null, fam = E.events ? E.events.familyOf(ex) : null;
      if (E.events && fam && S.mode !== 'off' && S.unlocked[fam] && evRec) {
        var evKinds = Object.keys(evRec.k || {}).filter(function (kd) { return S.kinds[kd] !== false && !(E.heldout && E.heldout.kindHeld(lr.state.seed, kd)); });
        if (evKinds.length) {
          var at = {};
          for (var j = 2; j < n; j++) if (r.next() < P.EVENT_RATE) at[j] = 1;
          ev = { rung: Math.min(evRec.r, S.mode === 'soft' ? E.events.P.SOFT_MAX : evRec.r), kinds: evKinds, at: at, mode: S.mode, myCall: S.myCall };
        }
      }
      var wild = { week: wk, target: P.TARGET, switchP: P.SWITCH_P, kinds: kinds, slots: slots, events: ev };
      return { exId: ex, n: n, label: P.LABEL[ex] || ex, flow: { mode: 'wild', learn: false, trials: n, seed: ss, wild: wild } };
    }).filter(function (s) { var g = E.items[s.exId]; try { return !!g && (!g.ready || g.ready()); } catch (e) { return false; } });
    return { week: wk, seed: seed, version: P.VERSION, target: P.TARGET, sets: sets,
      kinds: { changes: sets.reduce(function (a, s) { return a.concat(s.flow.wild.kinds.filter(function (k) { return a.indexOf(k) < 0; })); }, []),
        events: sets.reduce(function (a, s) { return a.concat(s.flow.wild.events ? s.flow.wild.events.kinds.filter(function (k) { return a.indexOf(k) < 0; }) : []); }, []) } };
  }
  /** The night's per-trial change plan for scene.js (index → {ch|tpl: {kind, stage: 'random'}}). */
  function changePlan(wild) {
    var out = {}, kinds = (wild && wild.kinds) || [];
    if (!kinds.length) return out;
    Object.keys(wild.slots || {}).forEach(function (i) {
      var u = wild.slots[i], kd = kinds[Math.min(kinds.length - 1, Math.floor(u * kinds.length))], f = kd === 'retro' || kd === 'pre' ? 'tpl' : 'ch';
      (out[i] = out[i] || {})[f] = { kind: kd, stage: 'random' };
    });
    return out;
  }
  /** Is a Storm set real Storm for this exercise: its measuring week is over (RV12-play M3; DECISIONS 2026-12-17 18:39
      UTC: as Wild Night waits for a first exercise's week, each exercise opens on its own) and it is past its first
      variety stage? Before that a Storm set plays as Edge, so a newcomer who makes Storm the standing mode still moves
      their levels in the exercises they are measuring. */
  function stormy(lr, ex, ck) {
    var rec = lr.state.stage && lr.state.stage[(E.stage ? E.stage.recKey(ck, 'focus') : ck + '|focus')];
    return !!rec && rec.s !== 'blocked' && weekOver(lr, ex);
  }
  /** The exercise's measuring week is over: P.MEASURE_DAYS (the game's marks.P.measureDays) since its first training
      day (dose.js day tallies; a day with scored practice); a 1.0 player's history counts as over (migrate.js v1days). */
  function weekOver(lr, ex) {
    var st = lr.state, D = E.dose;
    if (((st.v1days || {})[ex] || 0) > 0) return true;
    var days = D ? D.trainingDays(lr, ex, 1) : [];
    if (!days.length) return false;
    var first = D.dayMs(days[0]), today = D.dayMs(D.dayOf(lr));
    return !!first && !!today && (today - first) / 86400000 >= P.MEASURE_DAYS - 0.5;   // (half a day: a DST change)
  }

  E.wild = { P: P, plan: plan, changePlan: changePlan, stormy: stormy, weekOver: weekOver };
})(typeof window !== 'undefined' ? window : globalThis);
