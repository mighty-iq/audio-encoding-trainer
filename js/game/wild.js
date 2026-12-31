/* ES.game.wild — Wild Night (1.2; PLAN-v1.2 E1; R20 §5.1–§5.4: extreme variation as a weekly challenge, not the
   default; CONTRACTS-v1.2 §2.3). Pure; loads in Node.
   - The week's night comes from the engine (ES.engine.wild.plan(weekKey, learner)): the same stops in the same order
     with the same trial seeds, place switches (p = 1/2) and slots for changes and surprises for every player that week;
     each player hears the change kinds and surprise kinds they have met, at their own difficulty eased to about 80 %
     predicted correct; surprises only for players who switched them on (the others get the same night without them).
     Its sets are learn:false: the night never moves a dial, a stage or the level.
   - It opens once a first exercise's first week is over (variety costs novices most: R9 §3.4, R20 §5.2).
   - The first complete run of a week is its card; later runs are practice and keep the card as it was. The card and
     its text show ✓/✕ per trial, the surprises weathered, the night's code (the same for everyone that week), the
     nickname only if the player typed one, no device facts, and the Chimera link.
   Record: the store's `wild` record (store v3, shell): weeks[week] = {at, n (trials answered), v, ver (the night's
   code), stops: {k: {ex, label, marks, right, n, events, c, tn, at}}, done, practice: [{k, marks, at}]}; two tabs keep
   the fuller run. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var VERSION = 'g1', LINK = 'https://discord.gg/chmr';

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function store() { return ES.core && ES.core.store; }
  function weekKey(ms) { return ES.game.weekly.weekKey(ms); }
  function validWeek(wk) { return ES.game.weekly.validWeek(wk); }
  function weekLabel(wk) { return ES.game.weekly.weekLabel(wk); }
  function rec() {
    try { var r = store() && store().peek ? store().peek('wild') : null; if (r && typeof r === 'object') return r; } catch (e) { /* none */ }
    return { weeks: {} };
  }
  function update(fn) {
    var s = store();
    if (!s || typeof s.update !== 'function') { fn(rec()); return false; }
    try { return s.update('wild', function (r) { if (!r.weeks || typeof r.weeks !== 'object') r.weeks = {}; fn(r); }); } catch (e) { return false; }
  }
  function entry(r, wk) { var w = (r && r.weeks) || {}; return w[wk] && typeof w[wk] === 'object' ? w[wk] : null; }

  /** Is the night open for this player? {ok, why, until} — once a first exercise's first week is over (marks.anyWeekOver). Test builds
      (ES.TEST_BUILD) open it from the first launch, as they open surprises, so a tester reaches it at once (FRESH-12 M9). */
  function open(r, now) {
    var MK = ES.game.marks;
    if (!E().wild || typeof E().wild.plan !== 'function') return { ok: false, why: 'engine' };
    if (ES.TEST_BUILD) return { ok: true, test: true };
    var w = MK.anyWeekOver(r || K().rec(), num(now) ? now : K().now());
    return w.over ? { ok: true } : { ok: false, why: 'first week', until: w.until };
  }
  /** The engine's plan for the week (memoised per week and learner state is not possible: it reads what the player
      met), or null when the engine cannot make it. */
  function enginePlan(wk) {
    var W = E().wild, lr = K().learner();
    if (!W || !lr) return null;
    try { return W.plan(wk, lr, { headphones: K().headphones() }); } catch (e) { return null; }
  }
  /** The night's code: what must match for two players to have played the same night (the engine's version, the week,
      the stops, trial counts, trial seeds and change slots; never anything of a player's own). */
  function code(ep) {
    if (!ep || !ep.sets) return '';
    var sig = JSON.stringify([ep.week, ep.version, ep.sets.map(function (s) { return [s.exId, s.n, s.flow && s.flow.seed, Object.keys((s.flow && s.flow.wild && s.flow.wild.slots) || {}).sort()]; })]);
    var h = ES.core && ES.core.hash ? (ES.core.hash(sig) >>> 0).toString(36).slice(-4) : String(sig.length);
    return (ep.version || 'n') + '-' + String(ep.week || '').replace('-', '') + '-' + h + '-' + VERSION;
  }
  /** The week's stops: [{k, ex, n, label, events: bool, kinds: [change kinds]}] and the code. */
  function route(wk) {
    wk = validWeek(wk) ? wk : weekKey();
    var ep = enginePlan(wk);
    if (!ep) return { week: wk, stops: [], code: '', ok: false };
    return { week: wk, code: code(ep), ok: ep.sets.length > 0, kinds: ep.kinds, stops: ep.sets.map(function (s, k) {
      var w = (s.flow && s.flow.wild) || {};
      return { k: k, ex: s.exId, n: s.n, label: s.label, exName: ES.game.venues ? ES.game.venues.exName(s.exId) : s.exId, events: !!w.events, kinds: (w.kinds || []).slice() };
    }) };
  }
  /** The session plan: the stops not played yet this week (all of them for a practice run once the card exists). */
  function plan(wk, opts) {
    opts = opts || {};
    wk = validWeek(wk) ? wk : weekKey();
    var ep = enginePlan(wk), en = entry(opts.rec || rec(), wk), done = !!(en && en.done);
    if (!ep) return null;
    var cd = code(ep), all = ep.sets.length;
    var sets = ep.sets.map(function (s, k) {
      return { exId: s.exId, trials: s.n, kind: 'wild', week: wk, stop: k, stops: all, code: cd, title: 'Wild Night · ' + s.label, label: s.label, learn: false, flow: s.flow };
    }).filter(function (s) { return done || opts.all || !(en && en.stops && en.stops[s.stop] && typeof en.stops[s.stop].marks === 'string'); });
    var p = { kind: 'wild', title: 'Wild Night', week: wk, practice: done, learn: false, code: cd, sets: sets, done: { name: 'wild', params: { week: wk, after: true } } };
    return K().withPacks ? K().withPacks(p) : p;
  }
  /** How many weeks have a card (their first complete night). */
  function cards(r) { var w = (r || rec()).weeks || {}; return Object.keys(w).filter(function (k) { return w[k] && w[k].done; }).length; }
  function marksOf(results) { return (results || []).map(function (x) { return x && x.correct ? '1' : '0'; }).join(''); }
  /** Store one finished stop (the store's `wild` record). o = {week, stop, ex, label, code, results, events, c, tn, now,
      partial}. Returns {practice, complete}. A partial stop is kept for the night (its trials were played) but a stop
      needs every trial answered to finish the card. */
  function recordStop(o) {
    var out = { practice: false, complete: false, first: false };
    if (!o || !validWeek(o.week) || typeof o.stop !== 'number') return out;
    var marks = marksOf(o.results), now = num(o.now) ? o.now : K().now(), n = 0;
    update(function (r) {
      var en = r.weeks[o.week] = r.weeks[o.week] && typeof r.weeks[o.week] === 'object' ? r.weeks[o.week] : { at: now, n: 0, v: 1, ver: o.code || '', stops: {}, practice: [] };
      en.stops = en.stops || {}; en.practice = Array.isArray(en.practice) ? en.practice : [];
      if (en.done) { en.practice = en.practice.concat([{ k: o.stop, marks: marks, at: now }]).slice(-40); out.practice = true; return; }
      en.stops[o.stop] = { ex: o.ex, label: o.label || '', marks: marks, right: marks.split('').filter(function (c) { return c === '1'; }).length, n: marks.length,
        events: o.events | 0, c: num(o.c) ? o.c : 0, tn: o.tn | 0, at: now, partial: o.partial ? 1 : undefined };
      Object.keys(en.stops).forEach(function (k) { n += en.stops[k] && en.stops[k].n | 0; });
      en.n = n; en.at = en.at || now;
      var stops = (o.stops | 0) || 3, all = true;
      for (var k = 0; k < stops; k++) if (!(en.stops[k] && typeof en.stops[k].marks === 'string' && !en.stops[k].partial)) all = false;
      if (all) { en.done = now; out.complete = true; out.first = true; }
    });
    return out;
  }
  /** The week's result: {week, label, code, stops: [{k, ex, label, marks, right, n, events}], right, n, events, c, tn,
      complete, at, practice}. Stops come from the route; a stop not played has marks null. */
  function result(wk, r) {
    wk = validWeek(wk) ? wk : weekKey();
    var en = entry(r || rec(), wk) || {}, st = en.stops || {}, rt = route(wk), right = 0, n = 0, ev = 0, c = 0, tn = 0;
    var base = rt.stops.length ? rt.stops : Object.keys(st).map(function (k) { return { k: +k, ex: st[k].ex, label: st[k].label, n: st[k].n }; });
    var stops = base.map(function (s) {
      var x = st[s.k] && typeof st[s.k].marks === 'string' ? st[s.k] : null;
      if (x) { right += x.right | 0; n += x.n | 0; ev += x.events | 0; c += num(x.c) ? x.c : 0; tn += x.tn | 0; }
      return { k: s.k, ex: s.ex, label: s.label || (x && x.label) || s.ex, exName: s.exName || s.ex, marks: x ? x.marks : null, right: x ? x.right | 0 : 0, n: x ? x.n | 0 : 0, planned: s.n,
        events: x ? x.events | 0 : 0, partial: !!(x && x.partial) };
    });
    return { week: wk, label: weekLabel(wk), code: en.ver || rt.code, stops: stops, right: right, n: n, events: ev, c: Math.round(c * 10) / 10, tn: tn,
      complete: !!en.done, at: en.at || 0, practice: en.practice || [], played: stops.some(function (s) { return s.marks; }) };
  }
  function glyphs(m) { return String(m || '').split('').map(function (c) { return c === '1' ? '✓' : '✕'; }).join(''); }
  /** Plain text for chats: spoiler-free marks per stop, the total, surprises weathered, the night's code, the
      nickname only if typed, and always the Chimera link. No device facts. */
  function shareText(res, opts) {
    opts = opts || {};
    var lines = ['Earshot · Wild Night · ' + res.week + (opts.nickname ? ' · ' + opts.nickname : '')];
    (res.stops || []).forEach(function (s) { lines.push(s.label + ' ' + (s.marks ? glyphs(s.marks) : '· not played')); });
    lines.push(res.right + '/' + res.n + (res.complete ? '' : ' so far') + (res.events ? ' · ' + ES.game.composure.weatheredText(res.events) : ''));
    if (res.code) lines.push('Night code ' + res.code + ' (the same stops and switches for everyone this week)');
    lines.push('Built by the Chimera community: ' + LINK);
    return lines.join('\n');
  }
  function weeks(r) { return Object.keys(((r || rec()).weeks) || {}).filter(validWeek).sort().reverse(); }

  ES.game.wild = { cards: cards, VERSION: VERSION, LINK: LINK, rec: rec, update: update, open: open, enginePlan: enginePlan, code: code, route: route, plan: plan, marksOf: marksOf,
    recordStop: recordStop, result: result, shareText: shareText, glyphs: glyphs, weeks: weeks, weekKey: weekKey, weekLabel: weekLabel, validWeek: validWeek };
})(typeof window !== 'undefined' ? window : globalThis);
