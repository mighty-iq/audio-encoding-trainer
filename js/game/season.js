/* ES.game.season — seasons of about six weeks as chapters (plan C4; Rodrigues 2022: a game layer's novelty fades after
   about four weeks and partly recovers by weeks 6–10, R8 §5.1) and "keep it" at a season's end (B8). Pure.
   - A season starts with the first scored set (season 1) or the first scored set after the last season ended, and
     lasts DAYS days of the calendar. The player picks one goal from three (practice and variety: days trained,
     exercises trained, firsts found); nothing resets or expires: the level, rungs, venues and the cast carry over
     untouched, a goal not met is simply part of the season's card.
   - At its end, a season card: rungs handled in the season, the Earshot level at its start and end, exercises with
     rungs, voices met, venues opened, sittings, daily minutes, the goal. Shareable; no name but the nickname.
   - B8 keep it: in the two placebo-controlled game studies we have notes for, the gains were gone one to two months
     after play stopped (Whitton 2017, about two months, R10 §4; Lelo de Larrea-Mancera 2022, not kept at one month,
     R1:116; review C11-02), so a finished season offers a lighter rhythm (P.keepPerWeek sittings a week, set in the
     weekly plan) and, after a season, a Lab re-check P.recheckFrom–P.recheckTo days after the last sitting.
   - Goals are practice and variety goals (ruling R16, second amendment; RV11-play P4, P8): train on P.goalDays different
     days, train P.goalExercises different exercises, or find P.goalFirsts firsts; none asks for growth, which only the
     Lab measures.
   Record: game.season = {i, start, at, goal, opts}; game.seasons[i] = the card; game.keep = {at, offered, recheck}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  var P = { days: 42, recheckFrom: 28, recheckTo: 42, keepPerWeek: 2, goalDays: 12, goalExercises: 4, goalFirsts: 3 };
  var LINK = 'https://discord.gg/chmr';

  function K() { return ES.game.core; }
  function MK() { return ES.game.marks; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  /** The rungs shown first at or after t: [{id, ex, kind, c}] (marks.tally: what the level counts). */
  function marksSince(r, t, ex) {
    return MK().tally(r).filter(function (x) { return x.c >= t && (!ex || x.ex === ex); }).map(function (x) { return { id: x.id, ex: x.ex, kind: x.kind, c: x.c }; });
  }
  function logOf(log) { if (log) return log; try { return (ES.core && ES.core.store && ES.core.store.peek('log')) || { sessions: [] }; } catch (e) { return { sessions: [] }; } }
  /** Practice in a season from the log: {days, exercises} — distinct days with a sitting (a complete training set,
      rhythm.sitting) and distinct exercises with a complete learning set, between from and to. */
  function practice(from, to, log) {
    var days = {}, exs = {}, RH = ES.game.rhythm;
    (logOf(log).sessions || []).forEach(function (x) {
      if (!x || typeof x.start !== 'number' || x.start < from || x.start >= to || !(RH ? RH.sitting(x) : !x.demo)) return;
      days[MK().dayKey(x.start)] = 1;
      (x.sets || []).forEach(function (t) { if (t && typeof t.ex === 'string' && (t.n | 0) >= 1 && !t.partial && t.learn !== false && !FIXED[t.kind]) exs[t.ex] = 1; });
    });
    return { days: Object.keys(days).length, exercises: Object.keys(exs).length };
  }
  var FIXED = { weekly: 1, daily: 1, yardstick: 1 };
  /** Three goals for the season, all about practice and variety (ruling R16, second amendment: no goal asks for growth):
      days trained, exercises trained, firsts found (recap.js: a right answer harder than any before). */
  function goalOptions() {
    return [{ id: 'days', kind: 'days', n: P.goalDays, text: 'Train on ' + P.goalDays + ' different days this season' },
      { id: 'exercises', kind: 'exercises', n: P.goalExercises, text: 'Train ' + P.goalExercises + ' different exercises this season' },
      { id: 'firsts', kind: 'firsts', n: P.goalFirsts, text: 'Find ' + P.goalFirsts + ' firsts this season: right answers harder than any before' }];
  }
  /** Can a goal be reached with the player's mix (1.3 X6)? "Train 4 different exercises" needs four that are on. */
  function possible(g) { return !g || g.kind !== 'exercises' || MK().exercisesOn().length >= (g.n || 1); }
  /** The goals on offer: the three, without one that the mix rules out (a goal picked stays picked and says what it needs). */
  function offers(r, s) {
    var o = s && s.opts && s.opts.length && s.opts[0].kind === 'days' ? s.opts : goalOptions(), g = s && s.goal;
    return o.filter(function (x) { return possible(x) || (g && g.id === x.id); });
  }
  /** Progress of a goal: {done, have, need, text}. */
  function goalProgress(r, s, now, log) {
    var g = s && s.goal;
    if (!g) return null;
    var have = 0, end = s.start + P.days * DAY;
    if (g.kind === 'days' || g.kind === 'exercises') { var pr = practice(s.start, end, log); have = g.kind === 'days' ? pr.days : pr.exercises; }
    else if (g.kind === 'firsts') have = (Array.isArray(obj(r).flog) ? r.flog : []).filter(function (t) { return t >= s.start && t < end; }).length;
    else if (g.kind === 'venue') { var vo = obj(obj(r).venues)[g.venue]; have = vo && vo.open >= s.start && vo.open < end ? 1 : 0; }   // goals of earlier builds
    else have = marksSince(r, s.start, g.ex).filter(function (m) { return m.c < end; }).length;
    var need = g.n || 1;
    var o = { done: have >= need, have: Math.min(have, need), need: need, text: g.text };
    if (!o.done && !possible(g)) o.note = 'Your mix has ' + MK().exercisesOn().length + ' exercises on, and this goal needs ' + need + '. Turn one on, or pick another goal.';
    return o;
  }
  /** The current season with its state: {i, start, end, daysLeft, goal, opts, progress, ended} or null (none yet). */
  function current(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var s = obj(r).season;
    if (!s || typeof s.start !== 'number') return null;
    var end = s.start + P.days * DAY;
    return { i: s.i, start: s.start, end: end, ended: now >= end, daysLeft: Math.max(0, Math.ceil((end - now) / DAY)), goal: s.goal || null,
      opts: offers(r, s), progress: goalProgress(r, s, now) };
  }
  /** After a scored set (inside a store update): start season 1 or the next season. Returns {line} or null. */
  function onSet(r, o) {
    var now = o.now, s = r.season;
    if (s && typeof s.start === 'number' && now >= s.start + P.days * DAY) { close(r, now); s = r.season; }
    if (!s || typeof s.start !== 'number') {
      var i = 1 + Math.max(0, Object.keys(obj(r.seasons)).map(Number).filter(isFinite).reduce(function (a, b) { return Math.max(a, b); }, 0));
      r.season = { i: i, start: now, at: now, goal: null, opts: goalOptions(), level0: MK().levelAt(r, now) };
      return { line: { kind: 'season', text: 'Season ' + i + ' starts: about six weeks. Pick a goal for it on the Seasons page when you like.' } };
    }
    var pg = goalProgress(r, s, now);
    if (pg && pg.done && !s.goalDone) { s.goalDone = now; s.at = now; return { line: { kind: 'season', text: 'Season goal reached: ' + s.goal.text + '.' } }; }
    return null;
  }
  /** Pick a goal (inside a store update). */
  function pick(r, id, now) {
    var s = r.season;
    if (!s) return false;
    var opts = offers(r, s), g = opts.filter(function (x) { return x.id === id; })[0];
    if (!g) return false;
    s.goal = g; s.opts = opts; s.at = now; delete s.goalDone;
    return true;
  }
  /** Close an ended season (inside a store update): its card goes to game.seasons, keep-it is offered. Returns the card. */
  function close(r, now) {
    var s = r.season;
    if (!s || typeof s.start !== 'number' || now < s.start + P.days * DAY) return null;
    var c = card(r, s, now);
    r.seasons = r.seasons || {};
    r.seasons[s.i] = c;
    r.season = null;
    r.keep = { at: now, offered: true, season: s.i };
    return c;
  }
  /** The card of season s (data only; share.js draws it). */
  function card(r, s, now) {
    var end = s.start + P.days * DAY, ms = marksSince(r, s.start).filter(function (m) { return m.c < end; }), l0 = MK().levelAt(r, s.start);
    var fams = {}; ms.forEach(function (m) { if (m.ex) fams[m.ex] = (fams[m.ex] || 0) + 1; });
    var voices = 0; Object.keys(obj(r.cast)).forEach(function (v) { var c = r.cast[v]; if (c && c.met >= s.start && c.met < end) voices++; });
    var venues = Object.keys(obj(r.venues)).filter(function (id) { var v = r.venues[id]; return v && v.open >= s.start && v.open < end; });
    var dailies = Object.keys(obj(r.daily)).filter(function (d) { var t = Date.parse(d + 'T12:00:00Z'); return t >= s.start - DAY && t < end && r.daily[d] && r.daily[d].marks; }).length;
    var sittings = 0, RH = ES.game.rhythm;
    // a sitting holds at least one complete set (FRESH-B-11 M6; rhythm.sitting)
    try { var lg = ES.core.store.peek('log'); (lg && lg.sessions || []).forEach(function (x) { if (x && x.start >= s.start && x.start < end && (RH ? RH.sitting(x) : !x.demo && (x.answered || (x.sets || []).length))) sittings++; }); } catch (e) { sittings = null; }
    var pg = goalProgress(r, s, now);
    return { i: s.i, start: s.start, end: end, at: now, marks: ms.length, families: fams, level0: l0, level1: l0 + ms.length,
      voices: voices, venues: venues, dailies: dailies, sittings: sittings, goal: s.goal ? { text: s.goal.text, have: pg.have, need: pg.need, done: pg.done } : null };
  }
  function pl(n, one) { return n + ' ' + (n === 1 ? one : one + 's'); }   // RV11b-C10
  /** Text of a season card for chats: the nickname only, and the Chimera link. */
  function shareText(c, opts) {
    opts = opts || {};
    if (!c) return '';
    var fam = Object.keys(c.families).map(function (ex) { return exName(ex) + ' ' + c.families[ex]; }).join(', ');
    return ['Earshot · Season ' + c.i + (opts.nickname ? ' · ' + opts.nickname : ''),
      pl(c.marks, 'rung') + ' handled · Earshot level ' + c.level0 + ' → ' + c.level1,
      fam ? 'Rungs by exercise: ' + fam : null,
      (c.voices ? pl(c.voices, 'new voice') + ' · ' : '') + (c.venues.length ? pl(c.venues.length, 'venue') + ' opened · ' : '') + (c.sittings !== null ? pl(c.sittings, 'sitting') : ''),
      c.goal ? 'Goal: ' + c.goal.text + ' (' + c.goal.have + ' of ' + c.goal.need + ')' : null,
      'Built by the Chimera community: ' + LINK].filter(Boolean).join('\n');
  }
  /** B8: the Lab re-check after a finished season, 4–6 weeks after the last sitting: {due, late, weeks, last} or null. */
  function recheck(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    if (!obj(r).keep || !Object.keys(obj(r.seasons)).length) return null;
    var last = 0; Object.keys(obj(r.start)).forEach(function (ex) { last = Math.max(last, r.start[ex] && r.start[ex].last || 0); });
    if (!last) return null;
    var days = (now - last) / DAY;
    if (days < P.recheckFrom) return null;
    var lab = obj(r.keep).recheckDone || 0;
    if (lab > last) return null;
    return { due: true, late: days > P.recheckTo, weeks: Math.floor(days / 7), last: last };
  }

  var WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  /** "two sittings a week", from P.keepPerWeek (every number in a text matches the code). */
  function keepWords() { var n = P.keepPerWeek; return (WORDS[n] || String(n)) + ' sitting' + (n === 1 ? '' : 's') + ' a week'; }

  /* ---- 1.2: the season's event pool (R19 §8.5: a seasonal refresh of the event pool; novelty decays, R8 §5.1, and
     dishabituation wears off, R19 §2.2). Each season features POOL.kinds surprise kinds and POOL.places kinds of place
     (the categories of the recorded scenes), drawn from the player's seed and the season's number: never a Lab-only
     kind, a kind or a scene held out for this player (D3: ES.engine.heldout), or a kind the player switched off, and as
     far as the pool allows none featured the season before. The engine weighs a featured kind POOL.weight times
     (events.pickKind reads weight()), so featured surprises come more often; every other kind stays possible. Places
     are drawn too (weight('bed:<category>')), but the engine does not weigh beds by them yet, so no text names them. */
  var POOL = { kinds: 3, places: 2, weight: 2.5, skipPlaces: { hum: 1, babble: 1 } };
  var PLACE_NAMES = { cafe: 'cafés', station: 'stations', hall: 'halls', street: 'streets', party: 'parties', bar: 'bars', music: 'music', club: 'clubs', restaurant: 'restaurants' };
  function E() { return ES.engine || {}; }
  function playerSeed() { var L = K().learner(); return L && L.state && L.state.seed ? String(L.state.seed) : null; }
  function trainKinds(seed) {
    var V = E().events, H = E().heldout, sw = {};
    try { sw = (V && V.settings ? V.settings().kinds : {}) || {}; } catch (e) { sw = {}; }
    var all = V && V.P ? V.P.KINDS.filter(function (k) { return (V.P.HELD || []).indexOf(k) < 0; }) : ['siren', 'horn', 'alarm', 'impact', 'cheer', 'laugh', 'shout', 'callout', 'jump'];
    return all.filter(function (k) { return sw[k] !== false && !(H && seed && H.kindHeld(seed, k)); });
  }
  // the kinds of place: categories of the recorded training scenes, never one held out for this player, nor a recording
  // of a pack the single offline file leaves out (1.2 parity rule, DECISIONS 2026-12-11 01:06 UTC: a season's places
  // are the same in both builds; game core everyBuild)
  function placeCats(seed) {
    var H = E().heldout, man = ES.data && ES.data.manifest && ES.data.manifest.clips, held = {}, cats = {}, every = K().everyBuild;
    try { if (H && seed) H.forSeed(seed).beds.forEach(function (id) { held[id] = 1; }); } catch (e) { held = {}; }
    Object.keys(man || {}).forEach(function (id) {
      var c = man[id];
      if (c && c.kind === 'bed' && c.set === 'train' && c.bed && !POOL.skipPlaces[c.bed] && !held[id] && (!every || every(c.pack))) cats[c.bed] = 1;
    });
    return Object.keys(cats).sort();
  }
  function draw(list, n, seed, i, avoid) {
    var r = ES.core.rng(String(seed) + ':season-pool:' + i), pool = r.shuffle(list.slice()), fresh = pool.filter(function (k) { return avoid.indexOf(k) < 0; });
    return fresh.concat(pool.filter(function (k) { return fresh.indexOf(k) < 0; })).slice(0, n);
  }
  /** The pool of season i (default: the current one): {i, featured: [kinds], places: [categories], text} or null. */
  function pool(r, now, i) {
    var s = current(r, now), seed = playerSeed();
    i = typeof i === 'number' ? i : s && !s.ended ? s.i : null;
    if (!i || !seed) return null;
    var kinds = trainKinds(seed), cats = placeCats(seed), prevK = [], prevP = [];
    if (i > 1) { var pv = pool(r, now, i - 1); if (pv) { prevK = pv.featured; prevP = pv.places; } }
    var f = draw(kinds, POOL.kinds, seed, i, prevK), pl = draw(cats, POOL.places, seed + ':p', i, prevP);
    var KN = ES.game.composure ? ES.game.composure.KIND_NAMES : {}, nm = function (k) { return (KN[k] || [k, k + 's'])[1]; };
    // the text names the featured kinds only: the engine weighs kinds (events.pickKind reads weight()), not places yet
    return { i: i, featured: f, places: pl, placeNames: pl.map(function (c) { return PLACE_NAMES[c] || c; }),
      // RV12-claims C12-21: the weight works among the kinds of the player's current step
      text: 'This season’s surprises: ' + listWords(f.map(nm)) + ', once your surprises include them, come more often than the others.' };
  }
  function listWords(a) { return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  /** The weight the engine gives a surprise kind ('siren') or a kind of place ('bed:station') this season: POOL.weight
      when featured, else 1 (the engine reads it softly; a season not started weighs everything 1). */
  var wCache = { key: '', p: null };
  function weight(x) {
    var r = K().rec(), s = r && r.season, key = (s && s.i) + ':' + playerSeed();
    if (wCache.key !== key) { wCache.key = key; try { wCache.p = pool(r, K().now()); } catch (e) { wCache.p = null; } }
    var p = wCache.p;
    if (!p || typeof x !== 'string') return 1;
    if (x.indexOf('bed:') === 0) return p.places.indexOf(x.slice(4)) >= 0 ? POOL.weight : 1;
    return p.featured.indexOf(x) >= 0 ? POOL.weight : 1;
  }

  ES.game.season = { P: P, POOL: POOL, LINK: LINK, keepWords: keepWords, current: current, onSet: onSet, pick: pick, close: close, card: card, goalOptions: goalOptions, possible: possible, goalProgress: goalProgress,
    shareText: shareText, recheck: recheck, marksSince: marksSince, practice: practice, pool: pool, weight: weight };
})(typeof window !== 'undefined' ? window : globalThis);
