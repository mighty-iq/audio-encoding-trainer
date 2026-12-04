/* ES.game.weekly — the Weekly Night Out (pure; loads in Node with the engine and data). One seeded challenge per
   ISO week (the player's own calendar week, "2026-W48"), identical for everyone on the same build: four stops
   (Crowd, Far, Strange voices, Repair) in a seeded order, each at a seeded venue, six trials per stop on a fixed
   easy → hard ramp of the stop's dial. Every trial comes from the engine's generators with an rng derived from
   the week and a fixed context (a fresh prior learner, fixed variety, a fixed voice order, no headphones), so no
   part of the player's record can change it (tests/unit/game-weekly.test.mjs). No leaderboards: the card shows
   your own night, spoiler-free (✓/✕ per trial, the furthest level per stop), and always carries the Chimera link.
   The first complete run of a week is that week's card; later runs are practice and keep the card as it was.
   Weekly trials never teach the learner (fix round 1, M8): the plan's sets carry `learn:false`, every trial carries
   setting.noUpdate and meta.learn = false, so neither a first run nor a replay of the same 24 items moves a level.
   A stop the build cannot make (an accent stop without accented voices: RV-claims C12) is never drawn.
   Record: game.weekly[week] = {v, ver, at, stops:{k:{marks, at}}, done, practice}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  // w2 (1.1): Crowd's stops end at 0 dB for any number of voices (plan A1, lead ruling R4), so the bar's ramp changed
  // and every week's route is new (the seed carries the version). w3 (1.1 M5): with the level difference stopping at
  // 0 dB, a Crowd ramp of the level alone stayed flat (simulated players 80–84 % right on every rung of the café,
  // tests/unit/game-ramps.mjs), so Crowd's later rungs add closer and more voices: a rung is a level of the stop's
  // dial, or an object of dials laid over the venue's pins.
  var VERSION = 'w3', LINK = 'https://discord.gg/chmr', ORDER = ['crowd', 'far', 'strange', 'repair'];
  // Candidate stops per exercise: [venue, ramp (dial units: dB, or level indices; or {dial: value})]; Strange names its
  // family dial. Ramps span what simulated learners reach in their first week (first rungs) to their sixth week (last
  // rungs), from tests/unit/game-ramps.mjs; see docs/dev/progress/game.md. Crowd never plays below 0 dB (engine
  // delivery limits; 1.1 plan A1 and ruling R4, for any number of other voices).
  var STOPS = {
    crowd: [['cafe', [9, 6, 3, { tmr: 3, similar: 1 }, { tmr: 0, similar: 2 }, { tmr: 0, similar: 3 }]],
      ['restaurant', [9, 6, 3, { tmr: 3, similar: 2 }, { tmr: 0, similar: 2 }, { tmr: 0, similar: 3 }]],
      ['bar', [9, 6, 3, { tmr: 3, talkers: 2 }, { tmr: 0, talkers: 2, similar: 2 }, { tmr: 0, talkers: 2, similar: 3 }]]],
    far: [['lecture', [1, 3, 4, 5, 6, 7]], ['park', [0, 2, 3, 4, 5, 6]], ['station', [0, 1, 2, 3, 4, 5]]],
    strange: [['cafe', [0, 1, 3, 4, 5, 6], 'accent'], ['station', [0, 2, 3, 4, 5, 6], 'fast'], ['phone', [0, 1, 2, 3, 4, 5], 'phone'],
      ['party', [0, 1, 2, 3, 4, 5], 'muffled'], ['lecture', [0, 1, 2, 3, 4, 5], 'whisper'], ['concert', [0, 1, 2, 3, 4, 5], 'vocoded']],
    repair: [['cafe', [0, 1, 2, 3, 4, 5]], ['bar', [0, 1, 2, 3, 4, 5]]]
  };
  var cache = {};

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function weekKey(ms) {
    var U = ES.core && ES.core.util;
    if (U && U.weekKey) return U.weekKey(ms);
    var d = new Date(ms == null ? Date.now() : ms), t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() - (t.getDay() + 6) % 7 + 3);
    var f = new Date(t.getFullYear(), 0, 4);
    return t.getFullYear() + '-W' + ('0' + (1 + Math.round(((t - f) / 864e5 - 3 + (f.getDay() + 6) % 7) / 7))).slice(-2);
  }
  function validWeek(wk) { return typeof wk === 'string' && /^\d{4}-W\d{2}$/.test(wk); }
  function weekLabel(wk) { var m = /^(\d{4})-W(\d{2})$/.exec(wk || ''); return m ? 'Week ' + (+m[2]) + ', ' + m[1] : String(wk); }
  function dataVersion() { var m = ES.data && ES.data.manifest; return m && m.version ? String(m.version) : 'none'; }
  /** What must match for two players to have played the same night: app version, weekly rules, data build. */
  function identity() { return 'v' + (ES.VERSION || '0') + ' · ' + VERSION + ' · ' + dataVersion(); }
  function seedOf(wk) { return 'weekly:' + wk + ':' + VERSION; }

  // ---- rungs: a level of the stop's dial, or {dial: value} laid over the venue's pins (Crowd under R4)
  function rungDials(st, lvl) {
    var dials = {};
    Object.keys(st.pins || {}).forEach(function (id) { dials[id] = st.pins[id]; });
    if (lvl && typeof lvl === 'object') Object.keys(lvl).forEach(function (id) { dials[id] = lvl[id]; });
    else dials[st.dial] = lvl;
    return dials;
  }
  function rungLevel(st, lvl) { return lvl && typeof lvl === 'object' ? (lvl[st.dial] !== undefined ? lvl[st.dial] : (st.pins || {})[st.dial]) : lvl; }
  /** A rung in short words: the stop dial's level, then any other dial the rung sets ("0 dB · near-twin voice"). */
  function rungText(st, lvl) {
    var t = K().levelText(st.ex, st.dial, rungLevel(st, lvl));
    if (lvl && typeof lvl === 'object') Object.keys(lvl).forEach(function (id) { if (id !== st.dial) t += ' · ' + K().levelText(st.ex, id, lvl[id]); });
    return t;
  }
  function rungPlain(st, lvl) {
    var d = rungDials(st, lvl), out = ES.game.venues.plainLevel(st.ex, st.dial, rungLevel(st, lvl), d);
    if (lvl && typeof lvl === 'object') Object.keys(lvl).forEach(function (id) { if (id !== st.dial) out += ', ' + ES.game.venues.plainLevel(st.ex, id, lvl[id], d); });
    return out;
  }
  /** Is rung b harder than rung a on some dial and easier on none (ramps climb, tests/unit/game-weekly.test.mjs)? */
  function rungHarder(st, a, b) {
    var da = rungDials(st, a), db = rungDials(st, b), more = false, less = false;
    Object.keys(db).concat(Object.keys(da)).forEach(function (id) {
      var d = K().dialDef(st.ex, id); if (!d) return;
      var x = da[id] === undefined ? (d.dir > 0 ? d.min : d.max) : da[id], y = db[id] === undefined ? (d.dir > 0 ? d.min : d.max) : db[id];
      if (d.dir * (y - x) > 1e-9) more = true; if (d.dir * (y - x) < -1e-9) less = true;
    });
    return more && !less;
  }

  /** The week's route: four stops {k, ex, venue, dial, family, pins, ramp, name, exName}. */
  function route(wk) {
    wk = validWeek(wk) ? wk : weekKey();
    var r = ES.core.rng(seedOf(wk)), order = r.shuffle(ORDER), D = ES.game.data;
    var stops = order.map(function (ex, k) {
      var opts = STOPS[ex].filter(function (o) { return ES.game.venues.condAvailable({ ex: ex, dial: o[2] || null }); });
      var pick = opts[r.int(0, opts.length - 1)], v = D.venue(pick[0]);
      var cond = v.head.ex === ex && (!pick[2] || v.head.dial === pick[2]) ? v.head
        : v.also.filter(function (c) { return c.ex === ex && (!pick[2] || c.dial === pick[2]); })[0];
      var d = K().dialDef(ex, cond.dial), pins = {};
      Object.keys(cond.pin || {}).forEach(function (id) { if (id !== 'space') pins[id] = cond.pin[id]; });   // no headphones: identical for all
      return { k: k, ex: ex, venue: v.id, name: v.name, dial: cond.dial, family: d && d.family ? d.family : null, pins: pins,
        ramp: pick[1].slice(), exName: ES.game.venues.exName(ex), label: d ? d.label : cond.dial };
    });
    return { week: wk, seed: seedOf(wk), version: VERSION, identity: identity(), stops: stops };
  }
  /** The six TrialSpecs of stop k (cached per week and data build). Throws when the data cannot make them. */
  function trials(wk, k) {
    var key = wk + '|' + k + '|' + dataVersion();
    if (cache[key]) return cache[key];
    var st = route(wk).stops[k], gen = E().items && E().items[st.ex];
    if (!st || !gen || typeof gen.make !== 'function') throw new Error('weekly: no generator for ' + (st && st.ex));
    var lr0 = E().learner && typeof E().learner.create === 'function' ? E().learner.create() : null;
    var ctx = { breadth: 0.5, headphones: false, recentVoices: [], playerSeed: 'weekly:' + wk, learner: lr0, lastRoom: null,
      family: st.family, avoidVoices: null, tutorial: false };
    // the same packs on every device (D1; RV11-code H1): identical for everyone whatever a device has loaded
    var out = K().fixedScope(st.ex, function () { return st.ramp.map(function (lvl, i) {
      var dials = rungDials(st, lvl);
      var setting = { dials: dials, focus: st.dial, anchor: false, warmup: false, noUpdate: true, seed: seedOf(wk) + ':' + k + ':' + i };
      var t = gen.make(ES.core.rng(seedOf(wk) + ':' + k + ':' + i), setting, ctx);
      t.setting = t.setting || {};
      t.setting.noUpdate = true;                     // generators copy only dials/focus/anchor/warmup
      t.setting.learn = false;                       // the engine's learner skips learn:false trials (M8)
      var v = t.meta && t.meta.voices && t.meta.voices[0];
      if (v) { ctx.recentVoices = [v].concat(ctx.recentVoices).slice(0, 3); }
      if (t.meta && t.meta.room) ctx.lastRoom = t.meta.room;
      t.seed = setting.seed;
      t.meta = t.meta || {};
      t.meta.weekly = { week: wk, stop: k, rung: i };
      t.meta.learn = false;
      t.meta.levelText = 'Stop ' + (k + 1) + ' of 4 · ' + rungText(st, lvl);
      return t;
    }); });
    cache[key] = out;
    return out;
  }
  /** Can this build make the week's trials? {ok, reason}. */
  function available(wk) {
    wk = validWeek(wk) ? wk : weekKey();
    try { for (var k = 0; k < ORDER.length; k++) trials(wk, k); return { ok: true }; }
    catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
  }

  // ---- results
  function entry(rec, wk) { var w = (rec && rec.weekly) || {}; return w[wk] || null; }
  /** Stop marks so far: {week, stops:[{k, venue, name, ex, marks:'110100'|null, right, n, furthest}], right, n, complete, at}. */
  function result(wk, rec) {
    rec = rec || K().rec();
    var rt = route(wk), en = entry(rec, wk) || {}, st = en.stops || {}, right = 0, n = 0;
    var stops = rt.stops.map(function (s) {
      var m = st[s.k] && typeof st[s.k].marks === 'string' ? st[s.k].marks : null, r = 0, far = -1;
      if (m) for (var i = 0; i < m.length; i++) if (m[i] === '1') { r++; far = i; }
      if (m) { right += r; n += m.length; }
      return { k: s.k, ex: s.ex, venue: s.venue, name: s.name, exName: s.exName, dial: s.dial, marks: m, right: r, n: m ? m.length : 0,
        furthest: far >= 0 ? rungText(s, s.ramp[far]) : null, rung: far,
        hardest: far >= 0 ? rungPlain(s, s.ramp[far]) : null };
    });
    return { week: wk, label: weekLabel(wk), identity: en.ver || identity(), stops: stops, right: right, n: n,
      complete: stops.every(function (s) { return s.marks; }), at: en.at || 0, practice: en.practice || [] };
  }
  /** Store one finished stop (inside store.update). marks = '1'/'0' per trial. The first complete run stays the card. */
  function recordStop(r, wk, k, marks, at) {
    r.weekly = r.weekly || {};
    var en = r.weekly[wk] = r.weekly[wk] || { v: 1, ver: identity(), stops: {}, done: 0, practice: [] };
    en.stops = en.stops || {};
    if (en.done) {                                     // already have this week's card: keep it, log the practice run
      en.practice = (en.practice || []).concat([{ k: k, marks: marks, at: at }]).slice(-40);
      return { practice: true, complete: false };
    }
    en.stops[k] = { marks: marks, at: at };
    en.at = en.at || at;
    var complete = ORDER.every(function (x, i) { return en.stops[i] && typeof en.stops[i].marks === 'string'; });
    if (complete) en.done = at;
    return { practice: false, complete: complete };
  }
  function marksOf(results) { return (results || []).map(function (x) { return x && x.correct ? '1' : '0'; }).join(''); }
  /** The session plan for the week's stops still to play (or all four for a practice run). */
  function plan(wk, opts) {
    opts = opts || {};
    wk = validWeek(wk) ? wk : weekKey();
    var rt = route(wk), res = result(wk, opts.rec), en = entry(opts.rec || K().rec(), wk), done = en && en.done;
    var todo = rt.stops.filter(function (s) { return done || opts.all || !res.stops[s.k].marks; });
    var sets = todo.map(function (s) {
      return { exId: s.ex, trials: s.ramp.length, kind: 'weekly', week: wk, stop: s.k, venue: s.venue, interlude: null, learn: false,
        title: 'Weekly · ' + s.name + ' · ' + s.exName, make: function (i) { return copy(trials(wk, s.k)[i]); } };
    });
    // its packs as the planner names them, plus the exact packs of its trials (D1; review RV11-code H1)
    return K().withPacks({ kind: 'weekly', title: 'Weekly Night Out', week: wk, practice: !!done, learn: false, sets: sets, done: { name: 'weekly', params: { week: wk, after: true } } });
  }
  function copy(t) { return JSON.parse(JSON.stringify(t)); }

  // ---- sharing (text); the image card is drawn by share.js from the same result
  function glyphs(marks) { return String(marks || '').split('').map(function (c) { return c === '1' ? '✓' : '✕'; }).join(''); }
  /** Plain text for chats: spoiler-free marks per stop, the total, the build, and always the Chimera link. */
  function shareText(res, opts) {
    opts = opts || {};
    var lines = ['Earshot · Weekly Night Out · ' + res.week + (opts.nickname ? ' · ' + opts.nickname : '')];
    (res.stops || []).forEach(function (s) {
      if (!s.marks) { lines.push(s.name + ' · not played'); return; }
      lines.push(s.name + ' ' + glyphs(s.marks) + (s.furthest ? '  (to ' + s.furthest + ')' : ''));
    });
    lines.push(res.right + '/' + (res.n || 24) + (res.complete ? '' : ' so far') + ' · ' + (res.identity || identity()));
    var c = code(res);
    if (c) lines.push('Crew card: paste ' + c + ' in Earshot › Daily minute');
    lines.push('Built by the Chimera community: ' + LINK);
    return lines.join('\n');
  }
  /** A code friends can paste for the crew card (1.1 C6): "ESW-2026W49-<marks per stop, dots for a stop not played>-<build>". */
  function code(res) {
    if (!res || !res.stops || !res.stops.some(function (s) { return s.marks; })) return '';
    var D = ES.game.daily, id = D ? D.idHash(res.identity) : '0000';
    return 'ESW-' + res.week.replace('-', '') + '-' + res.stops.map(function (s) { return s.marks || '......'; }).join('') + '-' + id;
  }

  ES.game.weekly = { VERSION: VERSION, LINK: LINK, STOPS: STOPS, weekKey: weekKey, weekLabel: weekLabel, validWeek: validWeek, identity: identity,
    route: route, trials: trials, available: available, result: result, recordStop: recordStop, marksOf: marksOf, plan: plan, shareText: shareText, code: code,
    rungDials: rungDials, rungLevel: rungLevel, rungText: rungText, rungPlain: rungPlain, rungHarder: rungHarder,
    glyphs: glyphs, _clear: function () { cache = {}; } };
})(typeof window !== 'undefined' ? window : globalThis);
