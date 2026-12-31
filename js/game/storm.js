/* ES.game.storm — the Storm mode's entry (1.2; PLAN-v1.2 E2; R20 §5.3: an opt-in mode for players whose levels have
   held; CONTRACTS-v1.2 §2.3). Pure; loads in Node.
   - Storm is a progression mode (profile.settings.mode 'storm', planned like Edge by the engine): in an exercise past
     its first variety stage every change kind and template is mixed at random and the place switches at a rate of
     1/2 or 1, drawn for each set of at least 20 trials; elsewhere a Storm set plays as Edge. Storm trials train but
     never move a threshold, a stage or the level (engine: wild.js, scene.js; meta.storm).
   - When it is the right mode, in one line (the app says plainly when each mode is right): STORM.when.
   - The page lists which exercises Storm changes for this player now, switches the mode on (remembering the mode it
     replaced) and back. Nothing else changes: switching back restores the earlier mode. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var STORM = {
    when: 'Right when the normal sets feel settled and you want everything at once.',
    // fixT12 (FRESH-12b L17): short plain sentences, and one on surprises
    what: 'Everything at once, mixed at random. The crowd swells and more voices join. In Crowd, you may learn whose words to report only after the sound. In Crowd, Far, Strange voices and Repair, the place switches between one voice and the next: every other time or every time, drawn for each set. Surprises come as in your other sets, if you switched them on. Each exercise joins after its first week of training and its first stage of variety; until then it plays as Edge.',
    keeps: 'Storm trains your ear but never moves your levels or your rungs.'
  };
  var ORDER = ['crowd', 'conversation', 'far', 'echo', 'strange', 'repair'];

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function store() { return ES.core && ES.core.store; }
  function settings() { try { return ((store() && store().peek('profile')) || {}).settings || {}; } catch (e) { return {}; } }
  /** Exercises Storm can change: those with change kinds, templates or place switches in the engine (scene.js). */
  function exercises() {
    var S = E().scene && E().scene.P, has = {};
    if (S) [S.KINDS, S.TEMPLATES, S.SWX].forEach(function (m) { Object.keys(m || {}).forEach(function (ex) { has[ex] = 1; }); });
    return ORDER.filter(function (ex) { return has[ex] && E().items && E().items[ex]; });
  }
  /** Test builds (ES.TEST_BUILD) open Storm in every exercise from the first launch (FRESH-12 M9), as they open
      surprises: the engine's check is answered here, in test builds only, so the page and the sets agree. */
  function testOpen() { return !!ES.TEST_BUILD; }
  if (testOpen() && E().wild && typeof E().wild.stormy === 'function' && !E().wild.stormy.testOpen) {
    var open = function () { return true; };
    open.testOpen = true;
    E().wild.stormy = open;
  }
  /** [{ex, name, ready, why}]: ready = the engine's wild.stormy (the exercise's first week is over and it is past its
      first variety stage); why, when not: 'week' (still in its first week of training) or 'stage' (first stage). */
  function ready() {
    var lr = K().learner(), W = E().wild, hp = K().headphones();
    return exercises().map(function (ex) {
      var ok = false, why = null;
      try {
        var L = E().lrOf ? E().lrOf(lr) : lr;
        ok = !!(W && lr && W.stormy(L, ex, lr.ctxKey ? lr.ctxKey(ex, hp) : ex));
        if (!ok && W && typeof W.weekOver === 'function') why = W.weekOver(L, ex) ? 'stage' : 'week';
      } catch (e) { ok = false; }
      return { ex: ex, name: ES.game.venues ? ES.game.venues.exName(ex) : ex, ready: ok, why: why };
    });
  }
  function isOn() { return settings().mode === 'storm'; }
  /** Switch Storm on (remembering the mode it replaces) or back to that mode (Edge when none). Returns the new mode. */
  function set(on) {
    var s = store();
    if (!s || typeof s.update !== 'function') return null;
    var cur = settings().mode || 'edge', mode = on ? 'storm' : previous();
    if (on && cur !== 'storm') K().update(function (g) { g.storm = { prev: cur, at: K().now() }; });
    s.update('profile', function (p) { p.settings = p.settings || {}; p.settings.mode = mode; });
    return mode;
  }
  /** The mode Storm replaced (to name the way back). */
  function previous() { var p = (K().rec().storm || {}).prev; return p && p !== 'storm' ? p : 'edge'; }

  ES.game.storm = { STORM: STORM, exercises: exercises, ready: ready, isOn: isOn, set: set, previous: previous, testOpen: testOpen };
})(typeof window !== 'undefined' ? window : globalThis);
