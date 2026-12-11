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
    what: 'Everything at once: the place switches between trials (on half of them, or on every one, drawn for each set), the crowd swells, voices join, and in Crowd who to report may come after the sound, all mixed at random, in the exercises past their first stage of variety. The others play as Edge.',
    keeps: 'Storm trials train your ear but never move your levels or your rungs.'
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
  /** [{ex, name, ready}]: ready = past its first variety stage for this player (the engine's wild.stormy). */
  function ready() {
    var lr = K().learner(), W = E().wild, hp = K().headphones();
    return exercises().map(function (ex) {
      var ok = false;
      try { ok = !!(W && lr && W.stormy(E().lrOf ? E().lrOf(lr) : lr, ex, lr.ctxKey ? lr.ctxKey(ex, hp) : ex)); } catch (e) { ok = false; }
      return { ex: ex, name: ES.game.venues ? ES.game.venues.exName(ex) : ex, ready: ok };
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

  ES.game.storm = { STORM: STORM, exercises: exercises, ready: ready, isOn: isOn, set: set, previous: previous };
})(typeof window !== 'undefined' ? window : globalThis);
