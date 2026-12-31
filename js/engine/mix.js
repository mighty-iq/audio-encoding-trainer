/* Earshot engine — the player's mix (1.3: plan X1, X2; CONTRACTS-v1.3 §2.1 with K25, K29, K30, K39): what comes often,
   what comes, what stays out. Three states an exercise, because three are what a plan can make felt: a weight alone is
   not (tripling one moved an exercise from 16 to 29 % of training days), so More is a place in the plan (planner.js).
   Stored as profile.settings.mix = {v: 1, ex: {<exId>: 'more' | 'off'}, goal: '<goalId>' | 'own', at: <ms>}. An exercise
   that is on is not listed; no record means everything on. At most two are More, at least two stay on. That the
   question "What do you want most?" was asked is kept apart, in profile.cards['mix.asked'] (K39).
   Pure: every function takes a stored record (or null) and returns new values; nothing is read or saved here.
   - clean(x) → a valid record or null. An exercise this version does not know stays in the record (a newer version may
     know it) and counts for nothing: not in the limits, the goal, the key or a plan.
   - of(settings) → the cleaned record, or the empty one. state(mix, ex) → 'off' | 'on' | 'more'.
   - set(mix, ex, state, now) → {mix, refused, holding}. refused 'more': two others are More already (holding names them);
     refused 'on': it is one of the last two that are on (holding names both). A refusal leaves the mix as it was.
   - goal(mix, goalId, now) → the mix with the goal's exercises on More, everything else that was More back on On, Off
     left Off; an exercise the goal wants is turned on.
   - on(mix, avail), more(mix, avail) → the exercises that are on (More ones too), or only the More ones, in avail's
     order; an empty list when none of them can run here (the plan is then empty and says so: K29).
   - key(mix) → '' for the empty mix, else a short stable text ('more:conversation,crowd;off:seek') for the log and the
     draw's seed. NOUN[ex] → [one, many]: what one trial of an exercise is called on every screen (K25). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var MAX_MORE = 2, MIN_ON = 2;
  var GOALS = [
    { id: 'loud', name: 'Loud places', more: ['crowd', 'conversation'] },
    { id: 'far', name: 'Far away', more: ['far'] },
    { id: 'accents', name: 'Accents', more: ['strange'] },
    { id: 'names', name: 'Names and details', more: ['echo', 'conversation'] },
    { id: 'all', name: 'Everything', more: [] }
  ];
  var NOUN = { crowd: ['call', 'calls'], far: ['sentence', 'sentences'], strange: ['sentence', 'sentences'], repair: ['sentence', 'sentences'],
    echo: ['message', 'messages'], conversation: ['talk', 'talks'], voices: ['voice', 'voices'], seek: ['board', 'boards'] };
  var STATES = ['off', 'on', 'more'], ID = /^[a-z][a-z0-9_-]{0,23}$/i;

  function known() { return E.exercises || []; }
  function plain(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function time(t) { return typeof t === 'number' && isFinite(t) && t >= 0 ? t : 0; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function empty() { return { v: 1, ex: {}, goal: 'all', at: 0 }; }

  /** The goal whose switches a mix equals (K30): the same More set; "Everything" only with nothing More and nothing Off. */
  function goalOf(ex) {
    var more = known().filter(function (id) { return ex[id] === 'more'; }), off = known().some(function (id) { return ex[id] === 'off'; });
    if (!more.length) return off ? 'own' : 'all';
    var g = GOALS.filter(function (x) { return x.more.length === more.length && x.more.every(function (id) { return more.indexOf(id) >= 0; }); })[0];
    return g ? g.id : 'own';
  }
  function record(ex, at) { return { v: 1, ex: ex, goal: goalOf(ex), at: time(at) }; }

  function clean(x) {
    if (!plain(x) || !plain(x.ex)) return null;
    var ex = {}, ids = known(), more = 0, on = 0;
    Object.keys(x.ex).forEach(function (id) { if (ids.indexOf(id) < 0 && ID.test(id) && (x.ex[id] === 'more' || x.ex[id] === 'off')) ex[id] = x.ex[id]; });
    // past a limit (a damaged record) the first ones in the app's order count
    ids.forEach(function (id) {
      var s = own(x.ex, id) ? x.ex[id] : 'on';
      if (s === 'more' && more < MAX_MORE) { ex[id] = 'more'; more++; } else if (s === 'off') ex[id] = 'off';
      if (ex[id] !== 'off') on++;
    });
    ids.forEach(function (id) { if (on < MIN_ON && ex[id] === 'off') { delete ex[id]; on++; } });
    return record(ex, x.at);
  }
  function of(settings) { return clean(settings && settings.mix) || empty(); }
  function stateIn(m, exId) { return m && own(m.ex, exId) ? m.ex[exId] : 'on'; }          // of a cleaned record
  function state(mix, exId) { return stateIn(clean(mix), exId); }

  function set(mix, exId, to, now) {
    var m = clean(mix) || empty(), ids = known(), was = stateIn(m, exId);
    function no(why, holding) { return { mix: m, refused: why, holding: holding || [] }; }
    if (ids.indexOf(exId) < 0 || STATES.indexOf(to) < 0 || to === was) return no(null);
    var more = ids.filter(function (id) { return stateIn(m, id) === 'more'; }), on = ids.filter(function (id) { return stateIn(m, id) !== 'off'; });
    if (to === 'more' && more.length >= MAX_MORE) return no('more', more);
    if (to === 'off' && on.length <= MIN_ON) return no('on', on);
    var ex = Object.assign({}, m.ex);
    if (to === 'on') delete ex[exId]; else ex[exId] = to;
    return { mix: record(ex, now === undefined ? Date.now() : now), refused: null, holding: [] };
  }
  function goal(mix, goalId, now) {
    var m = clean(mix) || empty(), g = GOALS.filter(function (x) { return x.id === goalId; })[0];
    if (!g) return m;
    var ex = Object.assign({}, m.ex);
    known().forEach(function (id) { if (g.more.indexOf(id) >= 0) ex[id] = 'more'; else if (ex[id] === 'more') delete ex[id]; });
    return record(ex, now === undefined ? Date.now() : now);
  }

  function on(mix, avail) { var m = clean(mix); return (avail || known()).filter(function (id) { return stateIn(m, id) !== 'off'; }); }
  function more(mix, avail) { var m = clean(mix), ids = known(); return (avail || ids).filter(function (id) { return ids.indexOf(id) >= 0 && stateIn(m, id) === 'more'; }); }
  function key(mix) {
    var m = clean(mix), names = function (s) { return known().filter(function (id) { return stateIn(m, id) === s; }).sort().join(','); };
    var a = names('more'), b = names('off');
    return (a ? 'more:' + a : '') + (a && b ? ';' : '') + (b ? 'off:' + b : '');
  }

  E.mix = { MAX_MORE: MAX_MORE, MIN_ON: MIN_ON, GOALS: GOALS, NOUN: NOUN, clean: clean, of: of, state: state, set: set, goal: goal, on: on, more: more, key: key };
})(typeof window !== 'undefined' ? window : globalThis);
