/* ES.game.daily — the daily minute (plan C8), ghost races and the crew card (C6). Pure; loads in Node with the engine.
   - One seeded challenge per day, the seed being the UTC date ("daily:2026-12-03:d1"), identical for everyone on the
     same build: one exercise and venue drawn from the seed, a fixed easy → hard ramp of 7–8 trials (about a minute),
     every trial made by the engine's generators from the seed with a fixed context (a fresh prior learner, fixed
     variety, no headphones), so nothing in a player's record changes it. Trials never teach the learner (learn:false).
   - The first complete run of a day is that day's card; later runs are practice. No streak: nothing counts days in a
     row; the record keeps each day on its own (game.daily[day]).
   - Share text and image carry ✓/✕ per trial (no answers), the score, a code a friend can paste, and the Chimera link.
     Codes: "ESD-20261203-10110110-k3f9" (daily) and "ESW-2026W49-<24 marks>-k3f9" (weekly), the last part a hash of
     the build identity, so a code from another build is named as such.
   - Ghost race (C6, a new bet; Feltz 2012: a partner moderately better than you, R8 §4.1): your own best run of the
     same exercise, one step further (its first miss turned into a hit), or a friend's run of the same day pasted
     as a code, shown as it is. The race is shown only after the set, never during a stimulus.
   - Crew card (C6): friends' codes of the same day or week added together with yours: trials right together and the
     rungs at least one of you cleared. No ranking, no names but the nickname you typed. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var VERSION = 'd1', LINK = 'https://discord.gg/chmr', MAX_CODES = 12;
  // Options per exercise: [venue, ramp (dial units: dB, or level indices), Strange family]. Crowd never plays below
  // 0 dB (plan A1, ruling R4); ramps run from what a first session reaches to a strong player's edge.
  // Crowd: the level difference stops at 0 dB, so later rungs add closer and more voices (weekly.js w3).
  var OPTS = {
    crowd: [['cafe', [12, 9, 6, 3, { tmr: 3, similar: 1 }, { tmr: 0, similar: 1 }, { tmr: 0, similar: 2 }, { tmr: 0, similar: 3 }]],
      ['restaurant', [12, 9, 6, 3, { tmr: 3, similar: 2 }, { tmr: 0, similar: 2 }, { tmr: 3, similar: 3 }, { tmr: 0, similar: 3 }]],
      ['bar', [12, 9, 6, 3, { tmr: 3, talkers: 2 }, { tmr: 0, talkers: 2 }, { tmr: 0, talkers: 2, similar: 2 }, { tmr: 0, talkers: 2, similar: 3 }]]],
    far: [['lecture', [1, 2, 3, 4, 5, 6, 7]], ['park', [0, 1, 2, 3, 4, 5, 6]], ['station', [0, 1, 2, 3, 4, 5, 6]]],
    strange: [['phone', [0, 1, 2, 3, 4, 5, 6], 'phone'], ['station', [0, 1, 2, 3, 4, 5, 6], 'fast'], ['party', [0, 1, 2, 3, 4, 5, 6], 'muffled'],
      ['concert', [0, 1, 2, 3, 4, 5, 6], 'vocoded'], ['lecture', [0, 1, 2, 3, 4, 5, 6], 'whisper'], ['cafe', [0, 1, 2, 3, 4, 5, 6], 'accent']],
    repair: [['cafe', [0, 1, 1, 2, 3, 3, 4, 5]], ['bar', [0, 1, 1, 2, 3, 3, 4, 5]]]
  };
  var ORDER = ['crowd', 'far', 'strange', 'repair'];
  var cache = {};

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  /** The UTC date of a moment ("2026-12-03"): everyone's day changes at the same moment. */
  function dayKey(ms) { return new Date(ms == null ? Date.now() : ms).toISOString().slice(0, 10); }
  function validDay(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d); }
  function dataVersion() { var m = ES.data && ES.data.manifest; return m && m.version ? String(m.version) : 'none'; }
  function identity() { return 'v' + (ES.VERSION || '0') + ' · ' + VERSION + ' · ' + dataVersion(); }
  function idHash(idt) { var h = ES.core && ES.core.hash ? ES.core.hash(String(idt || identity())) : 0; return ('0000' + (h >>> 0).toString(36)).slice(-4); }
  function seedOf(day) { return 'daily:' + day + ':' + VERSION; }
  function dayLabel(day) {
    try { return new Date(day + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch (e) { return day; }
  }

  /** The day's challenge: {day, seed, ex, venue, name, dial, family, pins, ramp, exName, label, identity}. */
  function route(day) {
    day = validDay(day) ? day : dayKey();
    var r = ES.core.rng(seedOf(day)), V = ES.game.venues, D = ES.game.data;
    var exs = ORDER.filter(function (ex) { return E().items && E().items[ex]; });
    var ex = exs.length ? exs[r.int(0, exs.length - 1)] : 'crowd';
    var opts = OPTS[ex].filter(function (o) { return V.condAvailable({ ex: ex, dial: o[2] || null }); });
    var pick = opts[r.int(0, opts.length - 1)], v = D.venue(pick[0]);
    var cond = v.head.ex === ex && (!pick[2] || v.head.dial === pick[2]) ? v.head
      : v.also.filter(function (c) { return c.ex === ex && (!pick[2] || c.dial === pick[2]); })[0] || { ex: ex, pin: {}, dial: pick[2] || v.head.dial };
    var d = K().dialDef(ex, cond.dial), pins = {};
    Object.keys(cond.pin || {}).forEach(function (id) { if (id !== 'space') pins[id] = cond.pin[id]; });   // no headphones: identical for all
    return { day: day, seed: seedOf(day), ex: ex, venue: v.id, name: v.name, dial: cond.dial, family: d && d.family ? d.family : null, pins: pins,
      ramp: pick[1].slice(), exName: V.exName(ex), label: d ? d.label : cond.dial, identity: identity() };
  }
  /** The day's TrialSpecs (cached per day and data build). Throws when the build cannot make them. */
  function trials(day) {
    var key = day + '|' + dataVersion();
    if (cache[key]) return cache[key];
    var st = route(day), gen = E().items && E().items[st.ex];
    if (!gen || typeof gen.make !== 'function') throw new Error('daily: no generator for ' + st.ex);
    var lr0 = E().learner && typeof E().learner.create === 'function' ? E().learner.create() : null;
    var ctx = { breadth: 0.5, headphones: false, recentVoices: [], playerSeed: 'daily:' + day, learner: lr0, lastRoom: null, family: st.family, avoidVoices: null, tutorial: false };
    var W = ES.game.weekly;
    // the same packs on every device (D1; RV11-code H1): identical for everyone whatever a device has loaded
    var out = K().fixedScope(st.ex, function () { return st.ramp.map(function (lvl, i) {
      var dials = W.rungDials(st, lvl);
      var setting = { dials: dials, focus: st.dial, anchor: false, warmup: false, noUpdate: true, seed: st.seed + ':' + i };
      var t = gen.make(ES.core.rng(st.seed + ':' + i), setting, ctx);
      t.setting = t.setting || {};
      t.setting.noUpdate = true; t.setting.learn = false;
      var v = t.meta && t.meta.voices && t.meta.voices[0];
      if (v) ctx.recentVoices = [v].concat(ctx.recentVoices).slice(0, 3);
      if (t.meta && t.meta.room) ctx.lastRoom = t.meta.room;
      t.seed = setting.seed;
      t.meta = t.meta || {};
      t.meta.daily = { day: day, rung: i };
      t.meta.learn = false;
      t.meta.levelText = 'Daily minute · ' + (i + 1) + ' of ' + st.ramp.length + ' · ' + W.rungText(st, lvl);
      return t;
    }); });
    cache[key] = out;
    return out;
  }
  function available(day) { try { trials(validDay(day) ? day : dayKey()); return { ok: true }; } catch (e) { return { ok: false, reason: String(e && e.message || e) }; } }
  function copy(t) { return JSON.parse(JSON.stringify(t)); }
  /** The session plan for the day's minute. */
  function plan(day) {
    day = validDay(day) ? day : dayKey();
    var st = route(day);
    // its packs as the planner names them, plus the exact packs of its trials (D1; review RV11-code H1)
    return K().withPacks({ kind: 'daily', title: 'Daily minute', day: day, learn: false, done: { name: 'daily', params: { day: day, after: true } },
      sets: [{ exId: st.ex, trials: st.ramp.length, kind: 'daily', day: day, venue: st.venue, learn: false, interlude: null,
        title: 'Daily minute · ' + st.name + ' · ' + st.exName, make: function (i) { return copy(trials(day)[i]); } }] });
  }

  // ---- results
  function marksOf(results) { return (results || []).map(function (x) { return x && x.correct ? '1' : '0'; }).join(''); }
  function rightOf(m) { return String(m || '').split('').filter(function (c) { return c === '1'; }).length; }
  function glyphs(m) { return String(m || '').split('').map(function (c) { return c === '1' ? '✓' : '✕'; }).join(''); }
  /** {day, label, ex, exName, name, marks, right, n, practice, identity, played} for a day. */
  function result(day, r) {
    r = r || K().rec();
    day = validDay(day) ? day : dayKey();
    var st = route(day), en = obj(r.daily)[day] || null, m = en && typeof en.marks === 'string' ? en.marks : null;
    return { day: day, label: dayLabel(day), ex: st.ex, exName: st.exName, name: st.name, label2: st.label, marks: m, right: rightOf(m), n: st.ramp.length,
      played: !!m, at: en ? en.at : 0, practice: en && en.practice || [], identity: en && en.ver || identity(), furthest: furthest(st, m) };
  }
  function furthest(st, m) {
    var far = -1; for (var i = 0; m && i < m.length; i++) if (m[i] === '1') far = i;
    return far >= 0 ? ES.game.weekly.rungText(st, st.ramp[far]) : null;
  }
  /** Record a finished daily set (inside a store update): the first run of the day is its card. Returns news. */
  function onSet(r, plan0, results, now) {
    var day = plan0 && validDay(plan0.day) ? plan0.day : dayKey(now), m = marksOf(results);
    r.daily = r.daily || {};
    var en = r.daily[day], practice = !!(en && en.marks);
    if (practice) en.practice = (en.practice || []).concat([{ at: now, marks: m }]).slice(-20);
    else r.daily[day] = { ex: route(day).ex, marks: m, at: now, ver: identity(), practice: [] };
    // keep the last 400 days (a little over a year): older days drop out, nothing else is lost
    var days = Object.keys(r.daily).filter(validDay).sort();
    if (days.length > 400) days.slice(0, days.length - 400).forEach(function (d) { delete r.daily[d]; });
    var gh = ghost(r, day);
    return { day: day, marks: m, practice: practice, ghost: gh ? race(m, gh) : null };
  }

  // ---- C6 ghosts
  /** Your best earlier first run of the same exercise, one step further: {kind:'own', marks, from, day}, or null. */
  function ownGhost(r, day) {
    r = r || K().rec();
    var ex = route(day).ex, best = null;
    Object.keys(obj(r.daily)).forEach(function (d) {
      if (d === day || !validDay(d)) return;
      var en = r.daily[d];
      if (!en || en.ex !== ex || typeof en.marks !== 'string') return;
      if (!best || rightOf(en.marks) > rightOf(best.marks) || (rightOf(en.marks) === rightOf(best.marks) && d > best.day)) best = { day: d, marks: en.marks };
    });
    if (!best) return null;
    var g = best.marks, i = g.indexOf('0');
    if (i >= 0) g = g.slice(0, i) + '1' + g.slice(i + 1);
    var n = route(day).ramp.length;
    g = (g + new Array(n + 1).join('0')).slice(0, n);
    return { kind: 'own', marks: g, from: best.marks, day: best.day };
  }
  /** The ghost for a day: a friend's pasted code for that day (the newest), else your own. */
  function ghost(r, day) {
    r = r || K().rec();
    var codes = (obj(r.crew).codes || []).map(function (c) { return parseCode(c && c.code); }).filter(function (c) { return c && c.kind === 'daily' && c.day === day; });
    if (codes.length) { var c = codes[codes.length - 1]; return { kind: 'friend', marks: c.marks, nick: c.nick || '', other: c.id !== idHash() }; }
    return ownGhost(r, day);
  }
  /** The race after the set: {you, ghost, kind, text}. */
  function race(you, g) {
    if (!g || !you) return null;
    var a = rightOf(you), b = rightOf(g.marks);
    var who = g.kind === 'own' ? 'your ghost (your best run of this exercise, one step further)' : 'your friend’s run';
    var text = a > b ? 'You passed ' + who + ': ' + a + ' to ' + b + '.' : a === b ? 'Level with ' + who + ': ' + a + ' each.'
      : who.charAt(0).toUpperCase() + who.slice(1) + ' stays ahead, ' + b + ' to ' + a + '. Tomorrow is another run.';
    return { you: you, ghost: g.marks, kind: g.kind, a: a, b: b, text: text };
  }

  // ---- codes and the crew card
  function code(res) {
    if (!res || !res.marks) return '';
    return 'ESD-' + res.day.replace(/-/g, '') + '-' + res.marks + '-' + idHash(res.identity);
  }
  /** Parse a pasted code (untrusted text): {kind:'daily', day, marks, id} | {kind:'weekly', week, marks, id} | null. */
  function parseCode(s) {
    s = String(s || '').slice(0, 4000);
    var m = /ESD-(\d{4})(\d{2})(\d{2})-([01]{4,12})-([0-9a-z]{4})/i.exec(s);
    if (m) return { kind: 'daily', day: m[1] + '-' + m[2] + '-' + m[3], marks: m[4], id: m[5].toLowerCase() };
    var w = /ESW-(\d{4})W(\d{2})-([01.]{4,30})-([0-9a-z]{4})/i.exec(s);
    if (w) return { kind: 'weekly', week: w[1] + '-W' + w[2], marks: w[3], id: w[4].toLowerCase() };
    return null;
  }
  /** Add a friend's code (inside a store update). Returns {ok, why}. */
  function addCode(r, text, now) {
    var c = parseCode(text);
    if (!c) return { ok: false, why: 'That does not look like an Earshot code (it starts with ESD- or ESW-).' };
    r.crew = r.crew || { codes: [] };
    var raw = (c.kind === 'daily' ? 'ESD-' + c.day.replace(/-/g, '') : 'ESW-' + c.week.replace('-', '')) + '-' + c.marks + '-' + c.id;
    r.crew.codes = (r.crew.codes || []).filter(function (x) { return x && x.code !== raw; }).concat([{ code: raw, at: now }]).slice(-MAX_CODES);
    r.crew.at = now;
    return { ok: true, code: c, other: c.id !== idHash() };
  }
  /** The crew card for a day or a week: {kind, key, members, right, n, cleared, rungs, text}. Your own run counts. */
  function crew(r, kind, key) {
    r = r || K().rec();
    var runs = [];
    if (kind === 'daily') { var me = result(key, r); if (me.marks) runs.push(me.marks); }
    if (kind === 'weekly' && ES.game.weekly) { var wr = ES.game.weekly.result(key, r); if (wr.stops.some(function (s) { return s.marks; })) runs.push(wr.stops.map(function (s) { return s.marks || '......'; }).join('')); }
    (obj(r.crew).codes || []).forEach(function (x) {
      var c = parseCode(x && x.code);
      if (c && c.kind === kind && (kind === 'daily' ? c.day === key : c.week === key)) runs.push(c.marks);
    });
    if (!runs.length) return null;
    var len = Math.max.apply(null, runs.map(function (m) { return m.length; })), right = 0, n = 0, cleared = '';
    runs.forEach(function (m) { right += rightOf(m); n += m.replace(/\./g, '').length; });
    for (var i = 0; i < len; i++) cleared += runs.some(function (m) { return m[i] === '1'; }) ? '1' : '0';
    var label = kind === 'daily' ? 'Daily minute ' + key : 'Weekly Night Out ' + key;
    return { kind: kind, key: key, members: runs.length, right: right, n: n, cleared: cleared, rungs: rightOf(cleared), len: len,
      text: ['Earshot · Crew card · ' + label, runs.length + ' of us · ' + right + ' of ' + n + ' answers right together', 'Cleared by at least one of us: ' + glyphs(cleared) + ' (' + rightOf(cleared) + ' of ' + len + ')',
        'No ranking: just the crew’s night. Built by the Chimera community: ' + LINK].join('\n') };
  }
  /** Plain text for chats: spoiler-free marks, the score, the code, the build, and always the Chimera link. */
  function shareText(res, opts) {
    opts = opts || {};
    if (!res || !res.marks) return '';
    return ['Earshot · Daily minute · ' + res.day + (opts.nickname ? ' · ' + opts.nickname : ''),
      res.name + ' · ' + res.exName + ' ' + glyphs(res.marks) + '  ' + res.right + '/' + res.n + (res.furthest ? '  (to ' + res.furthest + ')' : ''),
      'Race me: paste ' + code(res) + ' in Earshot › Daily minute',
      'Built by the Chimera community: ' + LINK].join('\n');
  }
  /** Days played, cumulative (never in a row). */
  function count(r) { r = r || K().rec(); return Object.keys(obj(r.daily)).filter(function (d) { return validDay(d) && r.daily[d] && r.daily[d].marks; }).length; }

  ES.game.daily = { VERSION: VERSION, LINK: LINK, OPTS: OPTS, dayKey: dayKey, validDay: validDay, dayLabel: dayLabel, identity: identity, idHash: idHash,
    route: route, trials: trials, available: available, plan: plan, marksOf: marksOf, glyphs: glyphs, result: result, onSet: onSet,
    ownGhost: ownGhost, ghost: ghost, race: race, code: code, parseCode: parseCode, addCode: addCode, crew: crew, shareText: shareText, count: count,
    _clear: function () { cache = {}; } };
})(typeof window !== 'undefined' ? window : globalThis);
