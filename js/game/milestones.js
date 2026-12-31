/* ES.game.milestones — the ladders of rungs, in real units, and the other milestones (pure; loads in Node).
   - Ladders (1.3 S3; RV13-contracts K14): a rung at every step the app plays: every level of a dial with levels, every
     1.5 dB of Crowd's loudness gap, 3 dB of the other noise dials, 5 dB of Echo's and Conversation's (so every rung of 1.2.1
     is still one). No rung lies beyond what this build plays (the engine's delivery limits) nor on a stress step (plan D9:
     tests of strain, not of hearing). Names and sentences come from words.js, so their numbers are the engine's; a few rungs
     have a name of their own (own: true), and those are worth an invitation (K19).
     A rung counts by one rule, in marks.js.
   - Milestones besides rungs: cast voices known, whole lines of venues open. They mark abilities, never time spent.
     Record: game.badges[id] = time (1.0's dial milestones stay there and are listed until a rung says the same).
   - Venue bests: a venue's earshot beyond its stored best (game.venues[id].best).
   - Levels over time (Progress): one point a session and dial; a best needs answers behind it (C-15). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};

  // [ex, dial, the ladder's step in dB (0: the dial's own levels), names for some rungs]; an exercise's main dial comes first
  var LADDERS = [
    ['crowd', 'tmr', 1.5, { 9: 'A voice in the mix', 6: 'Picking a voice out', 3: 'Tuning in', 0: 'Equal footing' }],
    ['crowd', 'talkers', 0, { 1: 'Two at once', 2: 'Three at once' }],
    ['crowd', 'similar', 0, { 1: 'Same-sex voices', 2: 'Close in pitch', 3: 'Near-twins' }],
    ['crowd', 'space', 0, {}],
    ['far', 'dist', 0, { 2: 'Arm’s length and more', 3: 'Across the table', 5: 'Across the room', 7: 'Across the hall', 9: 'Across the square' }],
    ['far', 'rt60', 0, {}],
    ['far', 'noise', 3, {}],
    ['strange', 'accent', 0, { 3: 'Accent ear' }],
    ['strange', 'fast', 0, { 4: 'Twice as fast', 7: 'Three times as fast' }],
    ['strange', 'whisper', 0, {}],
    ['strange', 'phone', 0, {}],
    ['strange', 'muffled', 0, {}],
    ['strange', 'vocoded', 0, {}],
    ['strange', 'uneven', 0, {}],
    ['repair', 'gap', 0, { 5: 'A whole word, repaired' }],
    ['repair', 'context', 0, {}],
    ['repair', 'gate', 0, {}],
    ['repair', 'fill', 0, { 3: 'Silent gaps' }],
    ['echo', 'snr', 5, {}],
    ['echo', 'details', 0, {}],
    ['echo', 'rate', 0, {}],
    ['echo', 'delay', 0, {}],
    ['seek', 'snr', 3, {}],
    ['seek', 'decoys', 0, {}],
    ['seek', 'size', 0, {}],
    ['seek', 'gap', 0, {}],
    ['voices', 'cast', 0, {}],
    ['voices', 'similar', 0, {}],
    ['voices', 'snr', 3, {}],
    ['voices', 'length', 0, { 2: 'A voice from one word' }],
    ['conversation', 'snr', 5, {}],
    ['conversation', 'talkers', 0, { 1: 'Three-way talk' }],
    ['conversation', 'overlap', 0, {}],
    ['conversation', 'similar', 0, {}]
  ];
  var CAST = [5, 10, 20];

  function K() { return ES.game.core; }
  function W() { return ES.game.words; }
  function idOf(ex, dial, at) { return ex + '.' + dial + '@' + at; }
  // What this build can deliver (1.0.1, plan C9: no milestone the player cannot reach here). reachOf: the hardest
  // level of a dial in some setting (engine delivery limits; null = the dial's own end), so "A voice from one word"
  // waits for single-word clips. castTop: how many cast voices a player can meet (engine: Voices meets new voices
  // only up to the cast dial's largest size, 6), so "You know 10 / 20 voices" wait for a bigger rotation.
  function reachOf(ex, id) { var L = ES.engine && ES.engine.limits; try { return L ? L.hardAny(ex, id) : null; } catch (e) { return null; } }
  function castTop() {
    var V = ES.engine && ES.engine.items && ES.engine.items.voices;
    try { var n = V && typeof V.maxMet === 'function' ? V.maxMet() : null; return typeof n === 'number' ? n : null; } catch (e) { return null; }
  }
  /** The "know N voices" counts this build can reach. */
  function castCounts() { var top = castTop(); return CAST.filter(function (n) { return top === null || n <= top; }); }

  /** The levels of a dial's ladder, easiest first (dial units). */
  function levelsOf(d, step, reach) {
    var easy = d.dir > 0 ? d.min : d.max, end = d.dir > 0 ? d.max : d.min, out = [];
    if (reach !== null && d.dir * (reach - end) < 0) end = reach;
    if (typeof d.stressFrom === 'number') end = Math.min(end, d.stressFrom - 1);        // plan D9: no rung on a stress step
    var st = d.kind === 'ord' ? 1 : step, at = d.kind === 'ord' ? easy + d.dir : d.dir * (Math.floor(d.dir * easy / st + 1e-9) + 1) * st;
    for (; d.dir * (at - end) <= 1e-9; at += d.dir * st) out.push(at === 0 ? 0 : at);           // never −0 in an id
    return out;
  }
  /** Every ladder: [{ex, dial, label, rungs: [{id, ex, dial, at, name, words, text, value, own}]}], easiest rung first. name:
      the rung's own name or its level in words; words: the level in words; value: the level in its unit. Built once for what
      this build plays (the texts read the engine's definitions, the reach its delivery limits). */
  var built = { key: '', list: [], byId: {}, byEx: {} };
  function ladders() {
    var reach = LADDERS.map(function (row) { return K().dialDef(row[0], row[1]) ? reachOf(row[0], row[1]) : 'x'; }), F = ES.ui && ES.ui.fmt, key = reach.join() + (F && F.level ? 'f' : '');
    if (built.key === key) return built.list;
    var list = [], byId = {}, byEx = {};
    LADDERS.forEach(function (row, i) {
      var d = K().dialDef(row[0], row[1]);
      if (!d) return;
      var lad = { ex: row[0], dial: row[1], label: d.label, rungs: levelsOf(d, row[2], reach[i]).map(function (at) {
        var w = W().rung(row[0], row[1], at), own = row[3][String(at)];
        return { id: idOf(row[0], row[1], at), ex: row[0], dial: row[1], at: at, name: own || w.name, words: w.name, text: w.text, value: K().levelText(row[0], d, at), own: !!own };
      }) };
      if (!lad.rungs.length) return;
      list.push(lad); (byEx[row[0]] = byEx[row[0]] || []).push(lad);
      lad.rungs.forEach(function (rg) { byId[rg.id] = rg; });
    });
    built = { key: key, list: list, byId: byId, byEx: byEx };
    return list;
  }
  /** An exercise's ladders, its main dial first. */
  function laddersOf(ex) { ladders(); return built.byEx[ex] || []; }
  /** A rung by its id, or null when this build has none of that id. */
  function rung(id) { ladders(); return built.byId[id] || null; }
  /** Every rung as one list. */
  function all() { return ladders().reduce(function (a, l) { return a.concat(l.rungs); }, []); }
  /** The next rung of every ladder with a reading, for the 1.2 Progress screen: [{id, ex, dial, name, value, now, text}]. */
  function nextUp(rec) {
    var out = [], MK = ES.game.marks, seen = {};
    ladders().forEach(function (l) {
      if (seen[l.ex]) return; seen[l.ex] = 1;
      MK.ladders(l.ex, rec).forEach(function (x) { if (x.next && x.now !== null) out.push({ id: x.next.id, ex: l.ex, dial: x.dial, name: x.next.name, value: x.next.value, now: x.nowText, text: x.next.text }); });
    });
    return out;
  }
  /** Milestones besides rungs that are reached now and not in the record yet: [{id, kind, name, text}]. opts.venues: the
      state of the venues (venues.state). */
  function check(rec, opts) {
    opts = opts || {};
    rec = rec || K().rec();
    var have = rec.badges || {}, out = [];
    if (ES.game.cast) {
      var known = ES.game.cast.counts(rec).known;
      castCounts().forEach(function (n) {
        var id = 'cast.known@' + n;
        if (!have[id] && known >= n) out.push({ id: id, kind: 'cast', name: 'You know ' + n + ' voices', text: 'You picked out each of ' + n + ' cast voices at least ' + ES.game.cast.KNOWN_AT + ' times in “Who is talking?”.' });
      });
    }
    if (ES.game.venues && opts.venues) {
      var st = opts.venues, D = ES.game.data;
      D.LINES.forEach(function (l) {
        var id = 'line.' + l.id;
        if (have[id] || l.venues.length < 2) return;
        if (l.venues.every(function (v) { return st.some(function (s) { return s.id === v && s.open; }); })) {
          out.push({ id: id, kind: 'line', name: 'Line complete: ' + l.name, text: 'Every venue on the ' + l.name + ' line is open.' });
        }
      });
      if (!have['venues.all'] && st.length && st.every(function (s) { return s.open; })) {
        out.push({ id: 'venues.all', kind: 'line', name: 'The whole night out', text: 'All twelve venues are within your earshot.' });
      }
    }
    return out;
  }
  /** Milestones reached, newest first: [{id, at, name, text, ex, dial}]. A dial milestone of 1.0 that no ladder of this build
      knows (Crowd below 0 dB, which is never played since 1.1) has no name and is left out. */
  function reachedList(rec) {
    rec = rec || K().rec();
    var b = rec.badges || {};
    return Object.keys(b).map(function (id) {
      var m = rung(id), cast = /^cast\.known@(\d+)$/.exec(id), line = /^line\.(\w+)$/.exec(id);
      var name = m ? m.name : cast ? 'You know ' + cast[1] + ' voices' : line ? 'Line complete: ' + ((ES.game.data.line(line[1]) || {}).name || line[1])
        : id === 'venues.all' ? 'The whole night out' : null;
      return name && typeof b[id] === 'number' ? { id: id, at: b[id], name: name, text: m ? m.text : '', ex: m ? m.ex : null, dial: m ? m.dial : null } : null;
    }).filter(Boolean).sort(function (x, y) { return y.at - x.at; });
  }

  // ---- bests of venues
  /** Is venue earshot e better than the stored best by a step (p.pbDb dB, default 1, or one whole level)? 1.1 (C3)
      passes the personal-best margins (marks.P: 2 dB). */
  function venueBetter(v, e, best, p) {
    if (!e || (e.status !== 'in' && e.status !== 'beyond') || e.x === null) return false;
    if (best === undefined || best === null) return true;
    var d = K().dialDef(v.head.ex, v.head.dial), db = p && p.pbDb ? p.pbDb : 1;
    return d.kind === 'ord' ? d.dir * (Math.floor(e.x + 1e-9) - Math.floor(best + 1e-9)) >= 1 : d.dir * (e.x - best) >= db - 1e-9;
  }

  // ---- levels over time (Progress): one point per session and dial, from the session's last set of the exercise.
  // Only entries that carry the engine's estimates count (flow entries with `sd`, or summaries with `dials`):
  // fallback entries hold a trial's level, not an estimate, and weekly runs sit at fixed levels.
  function endValues(e) {
    var out = {};
    if (!e || !e.end || typeof e.end !== 'object') return null;
    if (Array.isArray(e.end.dials)) { e.end.dials.forEach(function (x) { if (x && typeof x.m === 'number' && x.n > 0) out[x.id] = { y: x.m, s: x.s, n: x.n }; }); return out; }
    if (!e.sd) return null;
    Object.keys(e.end).forEach(function (k) { if (typeof e.end[k] === 'number' && isFinite(e.end[k])) out[k] = { y: e.end[k], s: typeof e.sd[k] === 'number' ? e.sd[k] : null }; });
    return out;
  }
  /** {ex: {ctxKey: {dial: [{t, y, s, n}]}}} from the log, oldest first. n: the answers that pushed that dial up to then, as the
      log knows them (a set's foci; an old set kept as a summary names one dial, and its answers count for that one). */
  function series(log) {
    var out = {}, seen = {}, ss = ((log && log.sessions) || []).filter(function (x) { return x && x.start && !x.demo; }).slice().sort(function (a, b) { return a.start - b.start; });
    ss.forEach(function (sess) {
      var lastBy = {};
      (sess.sets || []).forEach(function (e) {
        if (!e || !e.ex || e.learn === false || e.kind === 'weekly') return;
        var ck = e.ctxKey || e.ex, f = e.foci && typeof e.foci === 'object' ? e.foci : null;
        if (f) Object.keys(f).forEach(function (id) { seen[ck + '.' + id] = (seen[ck + '.' + id] || 0) + (f[id] || 0); });
        else if (e.focus) seen[ck + '.' + e.focus] = (seen[ck + '.' + e.focus] || 0) + (e.n || 0);
        if (endValues(e)) lastBy[e.ex + '|' + ck] = e;
      });
      Object.keys(lastBy).forEach(function (k) {
        var e = lastBy[k], ex = e.ex, ck = e.ctxKey || ex, vals = endValues(e), t = sess.end || sess.start;
        Object.keys(vals).forEach(function (dial) {
          if (!K().dialDef(ex, dial)) return;
          var a = ((out[ex] = out[ex] || {})[ck] = out[ex][ck] || {})[dial] = (out[ex][ck][dial] || []);
          a.push({ t: t, y: vals[dial].y, s: vals[dial].s, n: vals[dial].n !== undefined ? vals[dial].n : seen[ck + '.' + dial] || 0 });
        });
      });
    });
    return out;
  }
  /** The hardest level of a series with at least MARKS' startN answers behind it (dial units), or null while no point has them
      (C-15: an estimate from a few easy answers of the first evening stood as "best" until it was passed). */
  function bestOf(ex, dial, pts) {
    var d = K().dialDef(ex, dial), b = null, need = ES.game.marks.P.startN;
    (pts || []).forEach(function (p) { if (p.n >= need && (b === null || d.dir * (p.y - b) > 0)) b = p.y; });
    return b;
  }

  ES.game.milestones = { LADDERS: LADDERS, CAST: CAST, castCounts: castCounts, ladders: ladders, laddersOf: laddersOf, rung: rung, all: all, nextUp: nextUp, check: check, reachedList: reachedList,
    venueBetter: venueBetter, series: series, endValues: endValues, bestOf: bestOf };
})(typeof window !== 'undefined' ? window : globalThis);
