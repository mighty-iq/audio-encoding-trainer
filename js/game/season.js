/* ES.game.season — seasons of about six weeks as chapters (plan C4; Rodrigues 2022: a game layer's novelty fades after
   about four weeks and partly recovers by weeks 6–10, R8 §5.1) and "keep it" at a season's end (B8). Pure.
   - A season starts with the first scored set (season 1) or the first scored set after the last season ended, and
     lasts DAYS days of the calendar. The player picks one goal from three (a family to grow, the next venue to open,
     marks in several families), made from their own record; nothing resets or expires: levels, marks, venues and the
     cast carry over untouched, a goal not met is simply part of the season's card.
   - At its end, a season card: marks confirmed in the season, the Earshot level at its start and end, families with
     new marks, voices met, venues opened, sittings, daily minutes, the goal. Shareable; no name but the nickname.
   - B8 keep it: in the two placebo-controlled game studies we have notes for, the gains were gone one to two months
     after play stopped (Whitton 2017, about two months, R10 §4; Lelo de Larrea-Mancera 2022, not kept at one month,
     R1:116; review C11-02), so a finished season offers a lighter rhythm (P.keepPerWeek sittings a week, set in the
     weekly plan) and, after a season, a Lab re-check P.recheckFrom–P.recheckTo days after the last sitting.
   - Goals (review C11-11; the plan names none): "grow" picks the exercise with the most scored trials in the last
     P.recentDays days (the most recent one when none), "bring up" the one with the fewest marks; both ask for
     P.goalMarks half steps of growth. Only growth counts (ruling R16 amended): achievements and the start are not
     season marks.
   Record: game.season = {i, start, at, goal, opts}; game.seasons[i] = the card; game.keep = {at, offered, recheck}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  var P = { days: 42, recheckFrom: 28, recheckTo: 42, keepPerWeek: 2, goalMarks: 2, goalFamilies: 3, recentDays: 14 };
  var LINK = 'https://discord.gg/chmr';

  function K() { return ES.game.core; }
  function MK() { return ES.game.marks; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  function marksSince(r, t, ex) {
    var ms = obj(obj(r).marks), out = [];
    Object.keys(ms).forEach(function (id) {
      var m = ms[id];
      if (!m || typeof m.c !== 'number' || m.c < t || !MK().counted(m)) return;   // R16: only growth counts
      var e = m.ex || (m.venue && ES.game.data && ES.game.data.venue(m.venue) ? ES.game.data.venue(m.venue).head.ex : null);
      if (!ex || e === ex) out.push({ id: id, ex: e, kind: m.kind });
    });
    return out;
  }
  function logOf(log) { if (log) return log; try { return (ES.core && ES.core.store && ES.core.store.peek('log')) || { sessions: [] }; } catch (e) { return { sessions: [] }; } }
  /** Scored trials per exercise in learning sets of the last P.recentDays days: {ex: n}. */
  function trainedRecently(now, log) {
    var out = {}, from = now - P.recentDays * DAY;
    (logOf(log).sessions || []).forEach(function (s) {
      if (!s || s.demo || typeof s.start !== 'number' || s.start < from || s.start > now) return;
      (s.sets || []).forEach(function (t) {
        if (!t || typeof t.ex !== 'string' || t.learn === false || t.kind === 'weekly' || t.kind === 'daily' || t.kind === 'yardstick') return;
        if ((t.n | 0) > 0) out[t.ex] = (out[t.ex] || 0) + (t.n | 0);
      });
    });
    return out;
  }
  /** Three goals from the player's record: grow the exercise trained most in the last P.recentDays days, open the next
      venue (or bring up the exercise with the fewest marks), marks in several exercises. */
  function goalOptions(r, now, log) {
    var st = obj(obj(r).start), fams = Object.keys(st).filter(function (ex) { return st[ex] && st[ex].at; });
    var lv = MK().level(r, now), by = lv.byFamily, tr = trainedRecently(now, log);
    var most = fams.slice().sort(function (a, b) { return (tr[b] || 0) - (tr[a] || 0) || (st[b].last || 0) - (st[a].last || 0); })[0] || 'crowd';
    // never the same exercise twice (RV11-play P8): "bring up" takes another exercise the player has started
    var fewest = fams.slice().sort(function (a, b) { return (by[a] || 0) - (by[b] || 0); }).filter(function (ex) { return ex !== most; })[0] || null;
    var HS = ES.game.growth ? ES.game.growth.halfWords(P.goalMarks) : P.goalMarks / 2 + ' steps';
    var out = [{ id: 'grow:' + most, kind: 'grow', ex: most, n: P.goalMarks, text: 'Grow your ' + exName(most) + ' ear: ' + HS + ' of growth this season' }];
    var nx = ES.game.venues ? ES.game.venues.next({ rec: r }) : null;
    if (nx && nx.id && obj(r.venues)[nx.id] && obj(r.venues)[nx.id].open) nx = null;
    if (nx && nx.id) out.push({ id: 'venue:' + nx.id, kind: 'venue', venue: nx.id, n: 1, text: 'Open the ' + nx.name.toLowerCase() + ': ' + nx.text.replace(/^Opens when /, 'it opens when ') });
    else if (fewest) out.push({ id: 'grow:' + fewest, kind: 'grow', ex: fewest, n: P.goalMarks, text: 'Bring up ' + exName(fewest) + ': ' + HS + ' of growth this season' });
    else out.push({ id: 'wide2', kind: 'wide', n: 2, text: 'Branch out: growth in 2 different exercises' });
    out.push({ id: 'wide', kind: 'wide', n: P.goalFamilies, text: 'Widen your ear: growth in ' + P.goalFamilies + ' different exercises' });
    return out;
  }
  /** The goals on offer now: the stored ones once a goal is picked, else built from the record as it is today (the
      season's first set often has one exercise only; RV11-play P8). */
  function offers(r, s, now) { return s && s.goal ? (s.opts || []) : goalOptions(r, now); }
  /** Progress of a goal: {done, have, need, text}. */
  function goalProgress(r, s, now) {
    var g = s && s.goal;
    if (!g) return null;
    var have = 0, end = s.start + P.days * DAY, inSeason = function (m) { var x = obj(r.marks)[m.id]; return x && x.c < end; };
    if (g.kind === 'grow') have = marksSince(r, s.start, g.ex).filter(inSeason).length;
    else if (g.kind === 'wide') { var f = {}; marksSince(r, s.start).filter(inSeason).forEach(function (m) { if (m.ex) f[m.ex] = 1; }); have = Object.keys(f).length; }
    else if (g.kind === 'venue') { var vo = obj(obj(r).venues)[g.venue]; have = vo && vo.open >= s.start && vo.open < end ? 1 : 0; }
    var need = g.n || 1;
    return { done: have >= need, have: Math.min(have, need), need: need, text: g.text };
  }
  /** The current season with its state: {i, start, end, daysLeft, goal, opts, progress, ended} or null (none yet). */
  function current(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var s = obj(r).season;
    if (!s || typeof s.start !== 'number') return null;
    var end = s.start + P.days * DAY;
    return { i: s.i, start: s.start, end: end, ended: now >= end, daysLeft: Math.max(0, Math.ceil((end - now) / DAY)), goal: s.goal || null,
      opts: offers(r, s, now), progress: goalProgress(r, s, now) };
  }
  /** After a scored set (inside a store update): start season 1 or the next season. Returns {line} or null. */
  function onSet(r, o) {
    var now = o.now, s = r.season;
    if (s && typeof s.start === 'number' && now >= s.start + P.days * DAY) { close(r, now); s = r.season; }
    if (!s || typeof s.start !== 'number') {
      var i = 1 + Math.max(0, Object.keys(obj(r.seasons)).map(Number).filter(isFinite).reduce(function (a, b) { return Math.max(a, b); }, 0));
      r.season = { i: i, start: now, at: now, goal: null, opts: goalOptions(r, now), level0: MK().level(r, now).level };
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
    var opts = s.goal ? goalOptions(r, now) : offers(r, s, now), g = opts.concat(s.opts || []).filter(function (x) { return x.id === id; })[0];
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
    var end = s.start + P.days * DAY, ms = marksSince(r, s.start).filter(function (m) { var x = obj(r.marks)[m.id]; return x && x.c < end; });
    var fams = {}; ms.forEach(function (m) { if (m.ex) fams[m.ex] = (fams[m.ex] || 0) + 1; });
    var voices = 0; Object.keys(obj(r.cast)).forEach(function (v) { var c = r.cast[v]; if (c && c.met >= s.start && c.met < end) voices++; });
    var venues = Object.keys(obj(r.venues)).filter(function (id) { var v = r.venues[id]; return v && v.open >= s.start && v.open < end; });
    var dailies = Object.keys(obj(r.daily)).filter(function (d) { var t = Date.parse(d + 'T12:00:00Z'); return t >= s.start - DAY && t < end && r.daily[d] && r.daily[d].marks; }).length;
    var sittings = 0, RH = ES.game.rhythm;
    // a sitting holds at least one complete set (FRESH-B-11 M6; rhythm.sitting)
    try { var lg = ES.core.store.peek('log'); (lg && lg.sessions || []).forEach(function (x) { if (x && x.start >= s.start && x.start < end && (RH ? RH.sitting(x) : !x.demo && (x.answered || (x.sets || []).length))) sittings++; }); } catch (e) { sittings = null; }
    var pg = goalProgress(r, s, now);
    return { i: s.i, start: s.start, end: end, at: now, marks: ms.length, families: fams, level0: s.level0 || 0, level1: ms.length + (s.level0 || 0),
      voices: voices, venues: venues, dailies: dailies, sittings: sittings, goal: s.goal ? { text: s.goal.text, have: pg.have, need: pg.need, done: pg.done } : null };
  }
  /** Text of a season card for chats: the nickname only, and the Chimera link. */
  function shareText(c, opts) {
    opts = opts || {};
    if (!c) return '';
    var fam = Object.keys(c.families).map(function (ex) { return exName(ex) + ' ' + c.families[ex]; }).join(', ');
    return ['Earshot · Season ' + c.i + (opts.nickname ? ' · ' + opts.nickname : ''),
      c.marks + ' marks confirmed · Earshot level ' + c.level0 + ' → ' + c.level1,
      fam ? 'Marks by exercise: ' + fam : null,
      (c.voices ? c.voices + ' new voices · ' : '') + (c.venues.length ? c.venues.length + ' venues opened · ' : '') + (c.sittings !== null ? c.sittings + ' sittings' : ''),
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

  ES.game.season = { P: P, LINK: LINK, keepWords: keepWords, current: current, onSet: onSet, pick: pick, close: close, card: card, goalOptions: goalOptions, goalProgress: goalProgress,
    shareText: shareText, recheck: recheck, marksSince: marksSince, trainedRecently: trainedRecently };
})(typeof window !== 'undefined' ? window : globalThis);
