/* ES.game.record — the game layer listens to the shell's hooks (CONTRACTS §2, §11) and keeps the `game` record.
   trial:done → cast notes and the week's variety tally in memory (nothing is written during a set). set:done (between
   sets, before the shell logs the set) → one store write: the exercise's first week and dial starts (plan C3), personal
   bests on the careful value (C3: they replace the engine's on the set's entry, which the shell then logs and shows), venue
   earshots, bests and openings, the weekly stop, the daily minute, a yardstick set, voices met and known, surprise firsts
   (C7), then the window of the exercise's recent answers (window.js) and what it shows: new rungs, venue masteries and the
   level (1.3 S3, marks.js: one pass, no week), milestones (cast, lines), the season. What the set held goes on its entry
   (1.3 S1, held.js), what is new is kept for the screen after the set (news.js), and a high point raises the `milestone` hook
   for the Chimera invitation (K19). Nothing here says a player improved: that is the Lab's to say.
   The levels of the set count as heard while it is settled (core.useHeard): the shell writes its trial log after this hook.
   1.2: surprise sets feed composure (C4: events weathered, words through surprises, composure marks), a pressure run is
   recorded in the store's `pressure` record (C5: a counted pass becomes a composure mark) and a Wild Night stop in the
   store's `wild` record (E1).
   Pure except for the hooks; settle(payload) is callable directly (tests, other runners). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var NEWS = {}, MAX_LINES = 6, HIST = 80, ASKED = {};

  function G() { return ES.game; }
  function K() { return ES.game.core; }
  function sessionPlan(index) {
    var S = ES.ui && ES.ui.session && typeof ES.ui.session.state === 'function' ? ES.ui.session.state() : null;
    var set = S && S.sets && S.sets[index];
    return { sid: S ? S.id : 'x', plan: set ? set.plan || {} : {} };
  }
  function fixedKind(k) { return k === 'weekly' || k === 'daily' || k === 'yardstick' || k === 'wild'; }
  function dateWords(t) {
    try { return new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return new Date(t).toISOString().slice(0, 10); }
  }

  /** Apply one finished set to the game record. payload = set:done's {set: entry, index, session, results, demo};
      opts.plan = the planner's set (weekly stop, venue, daily, yardstick) when not running inside the shell. Returns
      the news. Changes entry.pb / entry.pbs in place (C3). */
  function settle(payload, opts) {
    opts = opts || {};
    var entry = payload && payload.set, news = { lines: [], opened: [], milestones: [], marks: [], returns: [], weekly: null, daily: null, yard: null,
      venueBest: [], level: null, pbs: [], firsts: [], sure: null, comp: null, pressure: null, wild: null, held: null };
    if (!entry || payload.demo || entry.ex === 'demo') {
      if (G().cast) G().cast._reset(); if (G().recap) G().recap._reset(); if (G().composure) G().composure._reset();
      return news;
    }
    var ex = entry.ex, now = opts.now || K().now(), ck = entry.ctxKey || K().ctxKey(ex), plan = opts.plan || sessionPlan(payload.index).plan || {};
    var kind = plan.kind || entry.kind, learns = !entry.partial && entry.learn !== false && !fixedKind(kind);
    var M = G().milestones, V = G().venues, MK = G().marks, day = K().sitDay(now, entry);       // B-15: the sitting day
    var CP = G().composure, cRows = CP ? CP.takePending(payload.index) : [], cSrc = kind === 'wild' ? 'wild' : kind === 'pressure' ? 'pressure' : 'train', cOut = null;
    entry.pb = false; entry.pbs = [];
    K().useHeard(ex, payload.results);
    try { K().update(function (r) {
      var lv0 = MK.level(r, now).level;
      // C3, K7: the exercise's first week; personal bests, venue bests and surprise firsts wait for its end
      if (learns) MK.noteSet(r, ex, ck, now);
      var week = MK.firstWeek(r, ex, now).on;
      // C3 personal bests on the careful value; the shell reads entry.pb/pbs after this hook
      if (learns) {
        var pbs = MK.bests(r, entry, ex, ck, now);
        entry.pbs = pbs; entry.pb = pbs.length > 0; news.pbs = pbs;
      }
      // venue earshots: history, and bests held to the rule of personal bests (after the first week, a whole step
      // beyond the best so far: 3 dB or one level). One set moves every venue of its exercise at once, so a venue best is
      // said only beside a personal best of the set, or after a set played at that venue; otherwise the stored best
      // follows silently (sim: venue bests on their own added 5–7 % of a non-learner's sessions)
      V.list().forEach(function (v) {
        if (v.head.ex !== ex) return;
        var e = V.earshot(v), sv = r.venues[v.id] = r.venues[v.id] || {};
        if (!e || (e.status !== 'in' && e.status !== 'beyond')) return;
        sv.h = (sv.h || []).concat([[now, e.x]]).slice(-HIST);
        if (!learns || week || !M.venueBetter(v, e, sv.best, { pbDb: MK.P.venueDb })) { if (sv.best === undefined || sv.best === null) { sv.best = e.x; sv.bestAt = now; } return; }
        var first = sv.best === undefined || sv.best === null, say = entry.pb || (kind === 'venue' && plan.venue === v.id);
        if (!first && say) news.venueBest.push({ id: v.id, text: 'New best at the ' + V.venueName(v) + ': ' + e.text + ' (was ' + K().levelText(v.head.ex, v.head.dial, sv.best) + ')' });
        sv.best = e.x; sv.bestAt = now;
      });
      // openings (never undone)
      V.state({ rec: r }).forEach(function (s) {
        if (!s.open) return;
        var sv = r.venues[s.id] = r.venues[s.id] || {};
        if (!sv.open && (s.newly || !s.venue.opens)) {
          sv.open = now;
          if (s.newly) news.opened.push({ id: s.id, name: s.name, text: s.name + ' is open: ' + V.describe(s.venue.head) + '. Your earshot there: ' + s.earshot.text + '.' });
        }
      });
      // fixed-item sets: the weekly stop, the daily minute (C8), a yardstick (C2)
      if (kind === 'weekly') {
        var wk = plan.week, k = plan.stop;
        if (G().weekly.validWeek(wk) && typeof k === 'number') {
          var marks = G().weekly.marksOf(payload.results), w = G().weekly.recordStop(r, wk, k, marks, now);
          news.weekly = { week: wk, stop: k, marks: marks, practice: w.practice, complete: w.complete };
        }
      }
      if (kind === 'daily' && G().daily) news.daily = G().daily.onSet(r, plan, payload.results, now);
      if (kind === 'yardstick' && G().yardstick) {
        news.yard = G().yardstick.onSet(r, plan, payload.results, now);
        // yardstick runs are facts at a fixed setting: shown, never a mark (R16, second amendment)
      }
      // cast: met and known voices from this set's trials
      var before = G().cast.storedCounts(r), metNow = Object.keys(pendingMet);
      G().cast.flush(r);
      var c2 = G().cast.storedCounts(r);
      metNow.slice(0, 2).forEach(function (id) {
        var c = G().cast.card(id, r);
        if (c) news.lines.push({ kind: 'cast', text: 'New voice: ' + c.name + ' (' + lowerFirst(c.blurb.replace(/\.$/, '')) + ').' });
      });
      // "known" = picked out by ear often enough (cast.js KNOWN_AT), not merely met (exB 2026-11-27 00:14)
      if (c2.known > before.known) news.lines.push({ kind: 'cast', text: 'You can now pick out ' + c2.known + ' cast voice' + (c2.known === 1 ? '' : 's') + ' by ear.' });
      pendingMet = {};
      // S3 new rungs, venue masteries and Trace ceilings, read through the window of the exercise's recent answers (window.js),
      // so the level describes what the player shows now; C7 the week's variety and surprise firsts
      var found = [];
      if (learns && G().window) { G().window.onSet(r, ex, pendingRows[ex] || [], now); MK.noteFirst(r, ex, now); }
      pendingRows = {};
      K().useWindow(learns ? obj(obj(obj(r.west)[ex]).d) : null);
      try {
        if (G().recap) {
          var rc = G().recap.onSet(r, { ex: ex, ck: ck, learns: learns, measuring: week, now: now, sid: sessionPlan(payload.index).sid, results: payload.results || [], venue: kind === 'venue' ? plan.venue || null : null });
          news.firsts = rc.firsts || [];
          found = rc.marks || [];
        }
      } finally { K().useWindow(null); }
      if (learns) found = MK.check(r, ex, ck, now, null, { results: payload.results || [] }).concat(found);
      news.marks = found;
      // milestones that are not marks (cast voices known, whole lines of venues open)
      M.check(r, { venues: V.state({ rec: r }) }).forEach(function (m) { if (m.kind === 'dial') return; r.badges[m.id] = now; news.milestones.push(m); });
      if (learns) MK.noteMeter(r, ex, now);                              // the bar never goes back without a rung (RV11-play P17)
      var lv1 = MK.level(r, now);
      if (lv1.level !== lv0) news.level = { from: lv0, to: lv1.level, band: lv1.band };
      // C4 seasons and C5 the weekly plan follow every learning set
      if (G().season && learns) { var sn = G().season.onSet(r, { ex: ex, now: now, marks: news.marks }); if (sn && sn.line) news.lines.push(sn.line); }
      // 1.2 C4: a set with surprises (training, a pressure run, a Wild Night stop): events weathered, words through
      // surprises, composure marks against the player's own baseline; a block of surprise sessions finished (C6)
      if (CP && cRows.length) {
        cOut = CP.onSet(r, { now: now, day: day, src: cSrc, rows: cRows });
        var bl = blockState();
        if (bl && bl.due && cOut.set && (r.comp.blockSaid | 0) !== bl.k + 1) { r.comp.blockSaid = bl.k + 1; cOut.block = bl; }
      }
    }); } finally { K().useHeard(null); }
    // 1.3 S1: what the set held, on its entry before the shell logs it
    if (G().held) { try { news.held = G().held.note(ex, payload.results, entry, ES.core.store && ES.core.store.peek ? ES.core.store.peek('log') : null); } catch (e) { news.held = null; } }
    if (cOut && cOut.set) news.comp = compNews(cOut, cSrc);
    // 1.2 C5: a pressure run's verdict (the store's `pressure` record); a counted pass is a composure mark
    if (kind === 'pressure' && G().pressure) {
      news.pressure = G().pressure.onSet(entry, { now: now, id: sessionPlan(payload.index).sid + ':' + payload.index, partial: entry.partial });
    }
    // 1.2 E1: a Wild Night stop (the store's `wild` record; the first complete run is the week's card)
    if (kind === 'wild' && G().wild && typeof plan.stop === 'number') {
      var ws = cOut && cOut.set ? cOut.set : { events: 0, c: 0, n: 0 };
      var wr = G().wild.recordStop({ week: plan.week, stop: plan.stop, ex: ex, label: plan.label, code: plan.code, stops: plan.stops, results: payload.results, events: ws.events, c: ws.c, tn: ws.n,
        now: now, partial: !!entry.partial });
      news.wild = { week: plan.week, stop: plan.stop, stops: plan.stops, marks: G().wild.marksOf(payload.results), practice: wr.practice, complete: wr.complete, firstCard: !!wr.complete && G().wild.cards() === 1 };
    }
    news.returns = G().returns.afterSet(entry, { results: payload.results });
    // C2 "how sure were you?": at most one a session, in about one session in three, after a learning set of ≥ 8 trials
    var sid = sessionPlan(payload.index).sid;
    if (learns && !ASKED[sid] && (entry.n | 0) >= 8 && G().sure && G().sure.due(sid, now)) {
      ASKED[sid] = 1;
      news.sure = { ex: ex, n: entry.n, right: entry.correct | 0, prop: typeof entry.acc === 'number' ? entry.acc : (entry.correct | 0) / Math.max(1, entry.n) };
    }
    news.lines = news.lines.slice(0, MAX_LINES);
    return news;
  }

  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  /** C6: the engine's dose block of surprise sessions ({k, n, need, due}), or null. */
  function blockState() {
    var C = ES.engine && ES.engine.composure, L = K().learner();
    try { return C && L ? C.block(L) : null; } catch (e) { return null; }
  }
  /** The composure lines after a set with surprises (C4): words through surprises against the normal, surprises
      weathered (with a milestone), composure marks, a finished block of surprise sessions (C6). */
  function compNews(o, src) {
    var CP = G().composure, st = o.set, lines = [];
    if (st.n > 0) lines.push({ kind: 'through', text: CP.throughText(st.c, st.n, src === 'wild' ? 0 : st.rc, src === 'wild' ? 0 : st.m) });
    if (st.events > 0) {
      var w = o.weathered || { total: 0, milestone: null };
      lines.push({ kind: 'weathered', text: CP.weatheredText(st.events) + ' in this set; ' + w.total + ' in all.' + (w.milestone ? ' Milestone: ' + CP.weatheredText(w.milestone) + '.' : '') });
    }
    (o.marks || []).forEach(function (m) { lines.push({ kind: 'cmark', text: m.name + ': ' + m.text }); });
    // RV12-claims C12-10 (the block counts days with surprises), C12-19 (one Through run tests, the runs build the trend)
    if (o.block) lines.push({ kind: 'block', text: 'You finished a block of ' + o.block.need + ' days with surprises. A Lab check with surprises you never trained is due: it tests whether this carries over.', go: 'lab' });
    return { lines: lines, marks: o.marks || [], block: o.block || null, set: st };
  }
  // "Rings the bells on Sundays" → "rings the bells on Sundays": the blurb keeps its own capitals (RV-play P12).
  function lowerFirst(t) { t = String(t || ''); return /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  var pendingMet = {}, pendingRows = {};
  function onTrial(p) {
    if (!p || p.demo || !p.trial) return;
    var out = G().cast.noteTrial(p.trial, p.result);
    out.met.forEach(function (id) { pendingMet[id] = 1; });
    if (G().recap) G().recap.noteTrial(p.trial, p.result);
    // the window's evidence (R16, second amendment): the scored trial in compact form, kept in memory until the set ends
    var c = G().window ? G().window.compact(p.trial, p.result) : null;
    if (c) (pendingRows[c.ex] = pendingRows[c.ex] || []).push(c.row);
    if (G().composure) G().composure.noteTrial(p.trial, p.result, p.set);   // 1.2 C4: kept in memory until the set ends
  }
  function onSet(p) {
    var sp = sessionPlan(p && p.index), news = settle(p, { plan: sp.plan });
    NEWS[sp.sid + ':' + (p && p.index)] = news;
    // K19: a high point asks for the Chimera invitation, which the last screen of the session shows (at most one a day:
    // news.invite); a personal best comes through the shell's `pb`
    var hp = G().news ? G().news.high(news) : null;
    if (hp) ES.hooks.emit('milestone', hp);
    return news;
  }
  function newsFor(index, sid) {
    var S = ES.ui && ES.ui.session && ES.ui.session.state && ES.ui.session.state();
    return NEWS[(sid || (S && S.id) || 'x') + ':' + index] || null;
  }

  if (ES.hooks && typeof ES.hooks.on === 'function') {
    ES.hooks.on('trial:done', onTrial);
    ES.hooks.on('set:done', onSet);
    ES.hooks.on('cast:met', function (p) { if (p && p.voice && G().cast.noteMet(p.voice)) pendingMet[p.voice] = 1; });
  }

  ES.game.record = { settle: settle, onTrial: onTrial, onSet: onSet, newsFor: newsFor, _news: NEWS, _asked: ASKED, _lowerFirst: lowerFirst, dateWords: dateWords,
    _pendingRows: function () { return pendingRows; } };
})(typeof window !== 'undefined' ? window : globalThis);
