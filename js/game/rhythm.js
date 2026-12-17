/* ES.game.rhythm — the weekly plan the player sets and the welcome-back gift (plan C5). Pure; loads in Node.
   - The plan: sittings a week (1–7), set by the player, editable any time; counted inside each calendar week, on any
     days. Shown as "this week: 2 of 4". Only cumulative counts are kept (sittings in all, weeks with the plan met in
     all); nothing anywhere counts days or weeks in a row, because the harm of streaks comes from a record that shows
     a break (Silverman & Barasch 2023; R8 §1.3).
   - Welcome back: after a calendar week below the plan (without a plan: a week with no sitting), the next visit offers a
     small real gift (Milkman 2021: a small
     bonus for returning after a missed plan raised gym visits by 27 %, R8 §8): a cast voice met early, with its own
     introduction; once every cast voice is met, a measured room heard with a voice the player knows (plan C5: "a new
     voice or room"; RV11-play P7). One gift per return; never a warning before a week runs out.
   - A sitting counts toward the plan when it holds a complete training set: not a set tried for a trial or two and
     left (FRESH-B-11 M6), not a fixed set alone (the daily minute, the weekly night out, a yardstick; RV11-play P18).
   - Keep it (B8, season.js): a finished season suggests KEEP sittings a week; the player chooses.
   Record: game.plan = {n, at}; game.gift = {week, voice, at, given}. Sittings come from the session log. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5, SUGGEST = 4;

  function K() { return ES.game.core; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function weekKey(t) { var U = ES.core && ES.core.util; return U && U.weekKey ? U.weekKey(t) : ES.game.weekly.weekKey(t); }
  function logRec(log) { if (log) return log; try { return ES.core.store.peek('log') || { sessions: [] }; } catch (e) { return { sessions: [] }; } }
  var FIXED = { weekly: 1, daily: 1, yardstick: 1 };
  /** A sitting: a logged session with at least one complete training set (answered trials, not ended early as
      partial, not a fixed set: the daily minute, the weekly night out or a yardstick count no sitting). The shell's week
      card counts sessions the same way (requests.md). */
  function sitting(s) {
    if (!s || s.demo || !s.start || FIXED[s.kind]) return false;
    return (s.sets || []).some(function (t) { return t && (t.n | 0) >= 1 && !t.partial && t.learn !== false && !FIXED[t.kind]; });
  }
  /** Sittings per calendar week: {week: n}. */
  function perWeek(log) {
    var out = {};
    (logRec(log).sessions || []).forEach(function (s) {
      if (!sitting(s)) return;
      var w = weekKey(s.start); out[w] = (out[w] || 0) + 1;
    });
    return out;
  }
  function planOf(r) { var p = obj(obj(r).plan); return typeof p.n === 'number' && p.n >= 1 && p.n <= 7 ? p : null; }
  /** {n, set, week, done, left, total, metWeeks}: the plan and this week's count, cumulative counts. */
  function status(r, now, log) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var p = planOf(r), pw = perWeek(log), wk = weekKey(now), n = p ? p.n : SUGGEST, done = pw[wk] || 0, total = 0, met = 0;
    Object.keys(pw).forEach(function (w) { total += pw[w]; if (p && w !== wk && pw[w] >= p.n && (!p.at || w >= weekKey(p.at))) met++; });
    if (p && done >= p.n) met++;
    return { n: n, set: !!p, week: wk, done: done, left: Math.max(0, n - done), total: total, metWeeks: met };
  }
  function setPlan(r, n, now) { n = Math.max(1, Math.min(7, Math.round(+n || SUGGEST))); r.plan = { n: n, at: now }; return n; }
  function prevWeek(now) { return weekKey(now - 7 * DAY); }
  /** Is a welcome-back gift due: the last calendar week was below the plan, the player trained before it, and no gift
      for this return yet? → {week, voice} or null. */
  function giftDue(r, now, log) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var p = planOf(r);
    var pw = perWeek(log), last = prevWeek(now), wk = weekKey(now);
    var before = Object.keys(pw).some(function (w) { return w < last; });
    // below the plan last week (a plan set during that week does not count yet); without a plan, a week with no sitting
    var missed = p ? (pw[last] || 0) < p.n && !(p.at && p.at > now - 7 * DAY) : !(pw[last] > 0);
    if (!before || !missed) return null;
    var g = obj(r.gift);
    if (g.week === wk || g.forWeek === last) return null;
    var v = nextVoice(r);
    if (v) return { week: wk, forWeek: last, voice: v };
    var rm = nextRoom(r);
    return rm ? { week: wk, forWeek: last, room: rm } : null;
  }
  /** A measured room's short name: "church hall", not "church hall (Aula Carolina, Aachen)" (RV11b-C4). */
  function roomName(c) { return String((c.room && c.room.name) || String(c.text || '').split(',')[0] || 'room').replace(/\s*\(.*\)\s*$/, '').trim(); }
  /** Measured responses the player has heard in Far, from the game's weekly variety record (its last ten weeks). */
  function heardIr(r) {
    var out = {}, v = obj(obj(r).variety);
    Object.keys(v).forEach(function (w) { (obj(v[w]).r || []).forEach(function (k) { if (/^ir:/.test(k)) String(k).slice(3).split('+').forEach(function (id) { out[id] = 1; }); }); });
    return out;
  }
  /** Once every cast voice is met (RV11-play P7): a measured room (the D3 rooms, kind 'rir') not given yet, heard with a
      sentence of a cast voice already met. fix4-ui (RV11b-C4): the 20 responses are 6 rooms at several distances, so a
      gift is a room, never one given before under another distance, and rooms the variety record has not seen in Far come
      first (heard: true says the record has). {id, name, rt60, dist, size, heard, clip, voice} or null. */
  function nextRoom(r) {
    var M = ES.data && ES.data.manifest && ES.data.manifest.clips;
    if (!M) return null;
    var given = obj(obj(r).gifts), heard = heardIr(r), gotName = {}, heardName = {}, first = {}, order = [];
    Object.keys(M).forEach(function (id) {
      var c = M[id];
      if (!c || c.kind !== 'rir' || !c.room || c.room.synthetic) return;     // gifts are measured rooms only (1.2: rooms2 is simulated)
      var nm = roomName(c);
      if (given[id]) gotName[nm] = 1;
      if (heard[id]) heardName[nm] = 1;
      if (!first[nm]) { first[nm] = { id: id, c: c }; order.push(nm); }
    });
    var cand = order.filter(function (nm) { return !gotName[nm]; });
    if (!cand.length) return null;
    var pick = cand.filter(function (nm) { return !heardName[nm]; })[0] || cand[0], f = first[pick];
    var room = { id: f.id, name: pick, rt60: f.c.rt60, dist: f.c.room.dist, size: f.c.room.size || 'medium', heard: !!heardName[pick] };
    var cast = ES.game.cast && typeof ES.game.cast.list === 'function' ? ES.game.cast.list() : [];
    for (var i = 0; i < cast.length; i++) { var cl = introClip(cast[i].id || cast[i].voice); if (cl) { room.clip = cl; room.voice = cast[i].name; break; } }
    return room.clip ? room : null;
  }
  /** The next cast voice not met yet (in the cast's own order), with an introduction clip when the build has one. */
  function nextVoice(r) {
    var C = ES.game.cast, L = K().learner(), met = {};
    if (L && L.state && L.state.cast) Object.keys(L.state.cast).forEach(function (v) { met[v] = 1; });
    Object.keys(obj(obj(r).cast)).forEach(function (v) { if (r.cast[v] && r.cast[v].met) met[v] = 1; });
    var list = C && typeof C.list === 'function' ? C.list() : [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i], id = c.id || c.voice;
      if (!id || met[id]) continue;
      return { id: id, name: c.name, blurb: c.blurb || '', clip: introClip(id) };
    }
    return null;
  }
  function introClip(voice) {
    var M = ES.data && ES.data.manifest && ES.data.manifest.clips;
    if (!M) return null;
    var best = null;
    Object.keys(M).forEach(function (id) {
      var c = M[id];
      if (!c || c.voice !== voice || c.set !== 'train' || (c.asr && c.asr.ok === false)) return;
      var rank = c.kind === 'intro' ? 0 : c.kind === 'sentence' ? 1 : 9;
      if (rank < 9 && (!best || rank < best.rank)) best = { id: id, rank: rank, text: c.text };
    });
    return best ? { id: best.id, text: best.text } : null;
  }
  /** Give the gift (inside a store update): the voice counts as met (the engine's learner.noteMet, the game's cast); a
      room is noted as given. */
  function give(r, gift, now) {
    if (gift && gift.room && gift.room.id) {
      r.gift = { week: gift.week, forWeek: gift.forWeek, room: gift.room.id, at: now, given: true };
      r.gifts = r.gifts || {};
      r.gifts[gift.room.id] = now;
      return true;
    }
    if (!gift || !gift.voice) return false;
    r.gift = { week: gift.week, forWeek: gift.forWeek, voice: gift.voice.id, at: now, given: true };
    r.cast = r.cast || {};
    var c = r.cast[gift.voice.id] = r.cast[gift.voice.id] || {};
    if (!c.met) c.met = now;
    c.gift = now;
    var L = K().learner();
    try { if (L && typeof L.noteMet === 'function') L.noteMet(gift.voice.id); } catch (e) { /* the cast record still has it */ }
    return true;
  }

  ES.game.rhythm = { SUGGEST: SUGGEST, sitting: sitting, nextRoom: nextRoom, perWeek: perWeek, status: status, setPlan: setPlan, giftDue: giftDue, nextVoice: nextVoice, introClip: introClip, give: give, weekKey: weekKey };
})(typeof window !== 'undefined' ? window : globalThis);
