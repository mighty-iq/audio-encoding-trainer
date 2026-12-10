/* ES.game.recap — variety, firsts and encores (plan C7). Pure; loads in Node.
   - Weekly variety recap: the trials of each calendar week tallied as they are answered (voices heard, rooms, kinds of
     noise, named conditions) and recalled before the next block ("Last week: 5 rooms, 9 voices, 4 kinds of noise").
     Recalling past variety reversed satiation (Galak, Redden & Kruger 2009, R8 §5.2). Counts only, never a chain.
   - Surprise firsts: the first right answer at a level of a dial harder than every right answer before, at least one
     mark step beyond the dial's start, after the exercise's measuring week, at most one a session; informational,
     never a prize to chase, never random (Deci 1999, R8 §8.9). Earlier right answers come from the trial log, so a
     1.0 player's history counts.
   - Encore marks: a venue whose careful earshot reaches the top of its scale on two days is mastered (a mark); an
     encore of it opens (closer voices, a harsher room) with its own mastery mark; the venue keeps everything it had.
     Ruling R16 (second amendment): masteries and encores are rungs of the level, read through the window of the
     exercise's recent trials (record.js), so they describe what the player handles now.
   Record: game.variety[week] = {v, r, n, c, t}; game.firsts['ex.dial'] = dir·level; game.marks['v:…'|'e:…']. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  // Encores (C7): the venue's headline condition with these pins added; its dial stays the venue's.
  var ENCORE = {
    cafe: { pin: { similar: 1 }, label: 'a same-sex voice beside you' }, restaurant: { pin: { similar: 2 }, label: 'the next table close in pitch' },
    bar: { pin: { similar: 2 }, label: 'voices close in pitch' }, party: { pin: { similar: 2 }, label: 'voices close in pitch' },
    club: { pin: { similar: 3 }, label: 'near-twin voices' }, concert: { pin: { similar: 3 }, label: 'near-twin voices' },
    lecture: { pin: { rt60: 4, noise: 15 }, label: 'a bigger, noisier hall' }, park: { pin: { noise: 6 }, label: 'louder traffic' },
    station: { pin: { rt60: 6, noise: 9 }, label: 'a longer echo and a busier hall' }, stadium: { pin: { noise: 3 }, label: 'a roaring crowd' },
    cathedral: { pin: { rt60: 8 }, label: 'the longest echo' }
  };
  var tally = { wk: null, v: {}, r: {}, n: {}, c: {}, t: 0 }, firstsSaid = {};

  function K() { return ES.game.core; }
  function MK() { return ES.game.marks; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function weekKey(t) { var U = ES.core && ES.core.util; return U && U.weekKey ? U.weekKey(t) : ES.game.weekly.weekKey(t); }
  function clipVoice(id) { var M = ES.data && ES.data.manifest && ES.data.manifest.clips, c = M && M[id]; return c && c.voice ? c.voice : null; }
  function clipBed(id) { var M = ES.data && ES.data.manifest && ES.data.manifest.clips, c = M && M[id]; return c && c.bed ? c.bed : null; }

  // ---- variety (trial:done → memory; set:done → the record)
  function noteTrial(trial, result, at) {
    if (!trial || !trial.audio) return;
    var wk = weekKey(at || K().now());
    if (tally.wk && tally.wk !== wk) reset();
    tally.wk = wk; tally.t++;
    var a = trial.audio, m = trial.meta || {};
    (m.voices || []).forEach(function (v) { if (typeof v === 'string' && v.indexOf('syn.') !== 0) tally.v[v] = 1; });
    (a.parts || []).forEach(function (p) { var v = p && p.clip ? clipVoice(p.clip) : null; if (v && p.role !== 'cue') tally.v[v] = 1; });
    var rm = a.room;
    if (rm && typeof rm === 'object') {
      var key = rm.ir ? 'ir:' + [].concat(rm.ir).join('+') : 'room:' + (rm.size || '?') + ':' + (typeof rm.rt60 === 'number' ? Math.round(rm.rt60 * 10) / 10 : '?');
      tally.r[key] = 1;
    }
    (a.beds || []).forEach(function (b) {
      if (!b) return;
      var bed = b.bed || (b.clips && b.clips[0] ? clipBed(b.clips[0]) : null);
      tally.n[bed ? 'rec:' + bed : String(b.kind || 'noise')] = 1;
    });
    if (m.masker && typeof m.masker === 'object' && m.masker.kind) tally.n[String(m.masker.kind)] = 1;
    var cd = trial.setting && trial.setting.cond;
    if (cd && cd.label) tally.c[String(cd.label)] = 1;
  }
  function reset() { tally = { wk: null, v: {}, r: {}, n: {}, c: {}, t: 0 }; }
  function flush(r) {
    if (!tally.wk || !tally.t) return;
    r.variety = r.variety || {};
    var w = r.variety[tally.wk] = r.variety[tally.wk] || { v: [], r: [], n: [], c: [], t: 0 };
    ['v', 'r', 'n', 'c'].forEach(function (k) {
      var s = {}; (w[k] || []).forEach(function (x) { s[x] = 1; }); Object.keys(tally[k]).forEach(function (x) { s[x] = 1; });
      w[k] = Object.keys(s).slice(0, 200);
    });
    w.t = (w.t || 0) + tally.t;
    var keep = Object.keys(r.variety).sort().slice(-10), drop = Object.keys(r.variety).filter(function (k) { return keep.indexOf(k) < 0; });
    drop.forEach(function (k) { delete r.variety[k]; });
    var wk = tally.wk; reset(); tally.wk = wk;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  /** The recap of a calendar week: {week, voices, rooms, noise, conds, trials, text} or null without trials. */
  function recap(r, week) {
    r = r || K().rec();
    var w = obj(obj(r).variety)[week];
    if (!w || !w.t) return null;
    var o = { week: week, voices: (w.v || []).length, rooms: (w.r || []).length, noise: (w.n || []).length, conds: (w.c || []).length, trials: w.t };
    var parts = [];
    if (o.rooms) parts.push(plural(o.rooms, 'room'));
    if (o.voices) parts.push(plural(o.voices, 'voice'));
    if (o.noise) parts.push(plural(o.noise, 'kind of noise', 'kinds of noise'));
    if (o.conds) parts.push(plural(o.conds, 'named condition'));
    o.text = parts.join(', ');
    return o;
  }

  // ---- surprise firsts (from the set's results)
  function firstsFromLog(ex, dial) {
    var d = K().dialDef(ex, dial), best = null;
    if (!d) return null;
    try {
      var rows = (ES.core.store.peek('trials') || {}).rows || [];
      rows.forEach(function (x) { if (x[1] === ex && x[2] === dial && x[4] === 1 && typeof x[3] === 'number') { var u = d.dir * x[3]; if (best === null || u > best) best = u; } });
    } catch (e) { best = null; }
    return best;
  }
  function surprise(r, o, results) {
    r.firsts = r.firsts || {};
    var out = [], ex = o.ex, cand = null;
    (results || []).forEach(function (x) {
      if (!x || !x.correct || x.aside || x.memoryPossible === true || !x.focus || typeof x.level !== 'number') return;   // R14 c: memory could answer
      var d = K().dialDef(ex, x.focus), key = ex + '.' + x.focus;
      if (!d) return;
      if (typeof r.firsts[key] !== 'number') { var fl = firstsFromLog(ex, x.focus); r.firsts[key] = fl === null ? d.dir * x.level : fl; if (fl === null) return; }
      var u = d.dir * x.level;
      if (u <= r.firsts[key] + 1e-9) return;
      var prev = r.firsts[key];
      r.firsts[key] = u;
      var b = obj(r.base)[o.ck + '.' + x.focus];
      if (o.measuring || !b || u < d.dir * b.m + MK().step(d) - 1e-9) return;
      if (!cand || u - prev > cand.jump) cand = { ex: ex, dial: x.focus, level: x.level, jump: u - prev };
    });
    if (cand && !firstsSaid[o.sid]) {
      firstsSaid[o.sid] = 1;
      // the firsts log feeds the season goal "find N firsts" (season.js; R16 second amendment: practice and variety goals)
      r.flog = (Array.isArray(r.flog) ? r.flog : []).concat([typeof o.now === 'number' ? o.now : Date.now()]).slice(-200);
      var V = ES.game.venues, pl = V.plainLevel(cand.ex, cand.dial, cand.level) || K().levelText(cand.ex, cand.dial, cand.level);
      out.push({ ex: cand.ex, dial: cand.dial, level: cand.level, text: 'A first: right with ' + pl + ' (' + V.exName(cand.ex) + '), harder than any right answer before.' });
    }
    return out;
  }

  // ---- venue masteries and encores
  function encoreCond(id) {
    var V = ES.game.data.venue(id), e = ENCORE[id];
    if (!V || !e) return null;
    var pin = {}; Object.keys(V.head.pin || {}).forEach(function (k) { pin[k] = V.head.pin[k]; }); Object.keys(e.pin).forEach(function (k) { pin[k] = e.pin[k]; });
    return { ex: V.head.ex, pin: pin, dial: V.head.dial, label: 'Encore: ' + e.label, encore: true };
  }
  function mastered(cond, z) { var e = ES.game.venues.condEarshot(cond, typeof z === 'number' ? { z: z } : undefined); return !!e && e.status === 'beyond' && !e.capped; }
  /** Has a venue or encore mark of this line been passed today (RV11-play P3: one estimate must not confirm a whole
      line at once)? */
  function linePassedToday(r, line, today) {
    var ms = obj(r.marks);
    return Object.keys(ms).some(function (id) {
      var m = ms[id], V = m && (m.kind === 'venue' || m.kind === 'encore') ? ES.game.data.venue(m.venue) : null;
      return !!V && V.line === line && Array.isArray(m.p) && m.p.indexOf(today) >= 0;
    });
  }
  function venueMarks(r, o) {
    var out = [], today = typeof o.day === 'string' && o.day ? o.day : MK().dayKey(o.now), Vs = ES.game.venues;   // 1.2 B-15: the sitting day
    r.marks = r.marks || {};
    ES.game.data.VENUES.forEach(function (v) {
      if (v.head.ex !== o.ex || !obj(obj(r.venues)[v.id]).open) return;
      [['v:' + v.id, 'venue', v.head], ['e:' + v.id, 'encore', encoreCond(v.id)]].forEach(function (x) {
        var id = x[0], cond = x[2];
        if (!cond || (x[1] === 'encore' && !(r.marks['v:' + v.id] && r.marks['v:' + v.id].c))) return;
        var m = r.marks[id], pp = o.p || MK().P, ok = !(m && m.c) && mastered(cond, pp.zw);
        if ((m && m.c) || (!m && !ok)) return;
        // a pass after a set played at this venue, or else one pass a day per line of venues (RV11-play P3)
        if (ok && o.venue !== v.id && linePassedToday(r, v.line, today)) return;
        var e = Vs.condEarshot(cond), d = K().dialDef(cond.ex, cond.dial), n = 0;
        // a rung of the level (R16, second amendment), read through the window like the dial rungs (e.n: the window's
        // trials of the head dial); new trials counted on the learner's own record of the dial; held in the measuring
        // week (C3)
        MK().contexts(cond.ex).forEach(function (ck) { var x0 = d ? K().est(cond.ex, d, ck, true) : null; if (x0 && !x0.prior) n += x0.n || 0; });
        if (!m) m = r.marks[id] = { kind: x[1], venue: v.id, ex: v.head.ex, p: [], n: 0, at: o.now };
        if (MK().passAs(m, ok, n, today, o.now, !!o.measuring, pp, e.n || 0)) out.push(MK().describe(id, m));
      });
    });
    return out;
  }
  function describeMark(id, m) {
    var V = ES.game.data.venue(m.venue), name = V ? V.name : m.venue, e = ENCORE[m.venue];
    if (m.kind === 'encore') return { id: id, kind: 'encore', ex: m.ex, at: m.c || 0, name: name + ' · encore', text: 'Encore mastered at the ' + name.toLowerCase() + ', with ' + (e ? e.label : 'a harder twist') + '.' };
    return { id: id, kind: 'venue', ex: m.ex, at: m.c || 0, name: name + ' · mastered', text: 'The ' + name.toLowerCase() + ' at the top of its scale on two days.' + (e ? ' Its encore opens: ' + e.label + '.' : '') };
  }

  /** After a set (inside a store update): flush the variety tally; firsts and venue marks for learning sets. */
  function onSet(r, o) {
    flush(r);
    var out = { firsts: [], marks: [] };
    if (!o.learns) return out;
    out.firsts = surprise(r, o, o.results || (ES.ui && ES.ui.session && ES.ui.session.currentSet && ES.ui.session.currentSet() ? ES.ui.session.currentSet().results : []));
    out.marks = venueMarks(r, o);
    return out;
  }

  ES.game.recap = { ENCORE: ENCORE, noteTrial: noteTrial, flush: flush, recap: recap, surprise: surprise, encoreCond: encoreCond, venueMarks: venueMarks,
    describeMark: describeMark, onSet: onSet, _reset: reset, _tally: function () { return tally; }, _firstsSaid: firstsSaid };
})(typeof window !== 'undefined' ? window : globalThis);
