/* ES.game.held, ES.game.shown, ES.game.contrast — what a finished set shows (plan S1), what an exercise has shown so far (S2)
   and the two settings of "Hear the difference" (S5). Values and texts only; loads in Node. CONTRACTS-v1.3 §2.4, K15, K16, K42.
   - held(ex, results, entry) → {dial, level, text, kind, line, steps, last, second, secondText, n, right} or null.
     dial: the one the set pushed most (entry.pushed; where that one stood still and another moved, the one that moved, and
     the first is named as second). steps: the set's answers in order, {i, level, text, r: 'right'|'part'|'miss', easy}; right
     means the whole answer was right (K42). kind:
       'held'  the hardest step with at least HELD.n answers of which HELD.share were right (warm-ups and easy ones left out);
       'found' no step has that: level and text say where the set ended;
       'wide'  the set brought more variety in place of more difficulty (entry.push 'variety'): level as in the two above;
       'aim'   an aimed set: level is the setting aimed at; after: how far the rung is now, as a sentence.
     A step is a rung's step of the ladder (milestones.js); an answer between two steps counts for the easier one.
     Null for a set with fixed settings (weekly, daily, yardstick, Wild Night, a pressure run) and for one without a level.
   - shown(ex): "at least 8 m away": the hardest rung shown on the exercise's main dial, or on the first dial that has one.
   - contrast(ex): {dial, first: {dials, text}, now: {dials, text}, seed}: one sentence at the first firm reading and at the newest rung
     shown. Only when that rung lies beyond the range of the first reading (FAR.z standard deviations), so a player who did
     not move is not told that they did; null for Echo, Voices and Seek (K16). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var HELD = { n: 3, share: 2 / 3 };                                         // plan S1
  // FAR.z: the range of the first reading (R22 §7: 95 %, both sides); tries: sentences looked at for a pair (assumption). OFFER: exercises whose example can be played (K16).
  var FAR = { z: 1.96, tries: 6 }, OFFER = { crowd: 1, far: 1, strange: 1, repair: 1, conversation: 1 };
  var FIXED = { weekly: 1, daily: 1, yardstick: 1, wild: 1, pressure: 1 };

  function K() { return ES.game.core; }
  function W() { return ES.game.words; }
  function MK() { return ES.game.marks; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function defOf(ex, dial) { return ex === 'seek' && dial === 'ceil' ? { id: 'ceil', dir: -1, kind: 'cont', unit: 'dB' } : K().dialDef(ex, dial); }
  function counts(x) { return !!x && !x.aside && !x.notThere; }
  /** The level of an answer on a dial: its setting, else its own focus. */
  function levelOn(x, dial) { var v = obj(x.dials)[dial]; return num(v) ? v : x.focus === dial && num(x.level) ? x.level : null; }
  /** The steps of a dial, easiest first: its ladder's rungs (Seek's Trace: its ceilings). */
  function rungsOf(ex, dial) {
    if (ex === 'seek' && dial === 'ceil') return MK().TRACE.slice();
    var l = ES.game.milestones.laddersOf(ex).filter(function (x) { return x.dial === dial; })[0];
    return l ? l.rungs.map(function (r) { return r.at; }) : [];
  }
  /** The step an answer at level x counts for: the hardest one at or below it; easier than every step: the level itself. */
  function stepOf(d, rungs, x) {
    var s = x;
    rungs.forEach(function (at) { if (d.dir * (x - at) >= -1e-9) s = at; });
    return s;
  }
  function moved(list, dial) { var a = null, m = false; list.forEach(function (x) { var v = levelOn(x, dial); if (v === null) return; if (a === null) a = v; else if (Math.abs(v - a) > 1e-9) m = true; }); return m; }
  /** The set's dials, the one pushed most first. */
  function pushedOf(list, entry) {
    if (entry && Array.isArray(entry.pushed) && entry.pushed.length) return entry.pushed.map(function (p) { return Array.isArray(p) ? p[0] : p; }).filter(Boolean);
    var n = {};
    list.forEach(function (x) { if (x.focus) n[x.focus] = (n[x.focus] || 0) + 1; });
    var ids = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; });
    return ids.length ? ids : entry && entry.focus ? [entry.focus] : [];
  }

  function held(ex, results, entry) {
    entry = entry || {};
    if (FIXED[entry.kind] || ex === 'demo') return null;
    var all = (Array.isArray(results) ? results : []).map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return counts(o.x); });
    var hard = all.filter(function (o) { return !o.x.easy; }).map(function (o) { return o.x; }), aim = entry.aim && entry.aim.dial ? entry.aim : null;
    if (!all.length) return null;
    var ids = pushedOf(hard.length ? hard : all.map(function (o) { return o.x; }), entry), dial = aim ? aim.dial : ids[0], second = entry.second || null;
    if (!dial) return null;
    if (!aim && !moved(hard, dial)) {                                       // it stood still: the staircase is the dial that moved
      var other = ids.slice(1).filter(function (id) { return moved(hard, id); })[0];
      if (other) { second = dial; dial = other; }
    }
    if (second === dial) second = null;
    if (!second) hard.forEach(function (x) { if (!second && x.second && x.second !== dial) second = x.second; });
    var d = defOf(ex, dial);
    if (!d) return null;
    var steps = [], by = {}, rungs = rungsOf(ex, dial), ends = null, right = 0;
    all.forEach(function (o) {
      var v = levelOn(o.x, dial);
      if (v === null) return;
      var r = o.x.correct ? 'right' : o.x.prop > 0 ? 'part' : 'miss', easy = !!o.x.easy;
      steps.push({ i: o.i, level: v, text: valueText(ex, d, v), r: r, easy: easy });
      if (easy) return;
      ends = { level: v, dials: o.x.dials || null };
      if (r === 'right') right++;
      if (!MK().counts(o.x) || o.x.ev) return;                               // an answer from memory or through a surprise shows nothing
      var s = stepOf(d, rungs, v), b = by[s] = by[s] || { at: s, n: 0, k: 0, dials: o.x.dials || null };
      b.n++; if (r === 'right') b.k++;
    });
    if (!steps.length) return null;
    var best = null;
    Object.keys(by).forEach(function (k) { var b = by[k]; if (b.n >= HELD.n && b.k / b.n >= HELD.share - 1e-9 && (!best || d.dir * (b.at - best.at) > 0)) best = b; });
    var at = aim ? aim.at : best ? best.at : ends ? ends.level : steps[steps.length - 1].level, dials = best ? best.dials : ends ? ends.dials : null;
    var o = { dial: dial, level: at, text: levelText(ex, dial, at, dials), kind: aim ? 'aim' : entry.push === 'variety' ? 'wide' : best ? 'held' : 'found',
      steps: steps, last: null, second: second, secondText: '', n: steps.filter(function (s) { return !s.easy; }).length, right: right };
    if (second) { var sv = null; hard.forEach(function (x) { var v = levelOn(x, second); if (v !== null) sv = v; }); if (sv !== null) o.secondText = W().plain(ex, second, sv, dials); }
    var last = obj(entry.held);
    if (last.d === dial && num(last.l)) o.last = { level: last.l, text: levelText(ex, dial, last.l, dials) };
    o.line = lineOf(o, !!best);
    if (aim) { var to = MK().toRung(ex, dial, at); o.after = to ? to.text : ''; }                   // how far the rung is now (S4)
    return o;
  }
  function valueText(ex, d, v) { return d.id === 'ceil' && ex === 'seek' ? K().fmtDb(v) : K().levelText(ex, d, v); }
  function levelText(ex, dial, v, dials) { return W().level(ex, dial, v, dials); }
  function lineOf(o, isHeld) {
    var t = o.text + (o.secondText ? ', ' + withOf(o.secondText) : '');
    if (o.kind === 'aim') return 'Aimed at: ' + t + '. ' + o.right + ' of ' + o.n + ' right.';
    if (o.kind === 'wide') return 'More variety in this set. ' + (isHeld ? 'Held: ' : 'It ended here: ') + t + '.';
    return (isHeld ? 'Held in this set: ' : 'Where this set ended: ') + t + '.';
  }
  function withOf(t) { return /^(with|over|against|from) /.test(t) ? t : 'with ' + t; }

  /** After a set (record.js): what it held goes on its log entry as {d: dial, x: level, k: kind, l: the level of the last set
      of this exercise on the same dial}, so the next set can say "last time". log: the store's log, without this set yet. */
  function note(ex, results, entry, log) {
    var o = held(ex, results, entry), last = null;
    if (!o) return null;
    ((log && log.sessions) || []).forEach(function (s) {
      ((s && s.sets) || []).forEach(function (t) { if (t && t !== entry && t.ex === ex && !t.partial && t.held && t.held.d === o.dial && num(t.held.x)) last = t.held.x; });
    });
    entry.held = { d: o.dial, x: o.level, k: o.kind };
    if (last !== null) entry.held.l = last;
    return o;
  }

  /** What an exercise has shown so far as one line, or null. */
  function shown(ex) {
    var L = MK().ladders(ex), t = ex === 'seek' ? topTrace() : null, out = t === null ? null : W().atLeast('seek', 'ceil', t);
    for (var i = 0; i < L.length && !out; i++) {
      var top = null;
      L[i].rungs.forEach(function (r) { if (r.shown) top = r; });
      if (top) out = W().atLeast(ex, L[i].dial, top.at);
    }
    return out;
  }
  function topTrace() { var b = null; MK().tally(K().rec()).forEach(function (x) { if (x.kind === 'trace' && (b === null || x.at < b)) b = x.at; }); return b; }

  /** The settings of "Hear the difference" for an exercise, or null when it has nothing to say. seed: with it,
      E.flow.example(ex, {dials, seed, headphones}) says the same words at both. */
  function contrast(ex, o) {
    if (!OFFER[ex]) return null;
    var r = (o && o.rec) || K().rec(), F = obj(r.first), list = [];
    MK().ladders(ex, r).forEach(function (l) {
      var d = K().dialDef(ex, l.dial), top = null, f = null;
      l.rungs.forEach(function (rg) { if (rg.shown) top = rg; });
      if (!top || !l.playable) return;
      MK().contexts(ex).forEach(function (ck) { var x = F[ck + '.' + l.dial]; if (x && num(x.m) && num(x.s) && (!f || x.at < f.at)) f = x; });
      if (!f || d.dir * (top.at - f.m) <= ((o && o.z) || FAR.z) * f.s) return;
      list.push({ far: d.slope * d.dir * (top.at - f.m), dial: l.dial, first: clamp(d, f.m), now: top.at });       // far: in logits, to compare dials
    });
    list.sort(function (a, b) { return b.far - a.far; });
    for (var i = 0; i < list.length; i++) {
      var c = list[i], seed = pairSeed(ex, c);
      if (seed) return { dial: c.dial, first: side(ex, c.dial, c.first), now: side(ex, c.dial, c.now), seed: seed };
    }
    return null;
  }
  function one(dial, at) { var x = {}; x[dial] = at; return x; }
  function side(ex, dial, at) { return { dials: one(dial, at), text: W().level(ex, dial, at, ex === 'crowd' ? { talkers: 0 } : null) }; }
  /** A seed whose sentence is the same at both settings (some settings choose the words: an accent's voice, Repair's
      context), or null. Without the engine's examples (an older engine) the first one. */
  function pairSeed(ex, c) {
    var F = ES.engine && ES.engine.flow, base = 'contrast:' + ex + '.' + c.dial + '@' + c.now + ':';
    if (!F || typeof F.example !== 'function') return base + 0;
    for (var i = 0; i < FAR.tries; i++) {
      var play = function (at) { return F.example(ex, { dials: one(c.dial, at), seed: base + i, headphones: K().headphones(), learner: K().learner() }); };
      try { var a = play(c.first), b = play(c.now); if (a && b && a.audio && b.audio && a.text && a.text === b.text) return base + i; } catch (e) { return null; }
    }
    return null;
  }
  /** The first reading as a level the app plays: a dial's own level or half a dB, toward easy, inside its range. */
  function clamp(d, m) {
    var v = d.kind === 'ord' ? (d.dir > 0 ? Math.floor(m + 1e-9) : Math.ceil(m - 1e-9)) : d.dir * Math.floor(d.dir * m * 2 + 1e-9) / 2;
    return Math.max(d.min, Math.min(d.max, v)) + 0;
  }

  held.P = HELD; held.note = note;
  contrast.P = FAR; contrast.OFFER = OFFER;
  ES.game.held = held;
  ES.game.shown = shown;
  ES.game.contrast = contrast;
})(typeof window !== 'undefined' ? window : globalThis);
