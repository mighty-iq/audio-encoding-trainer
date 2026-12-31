/* Earshot engine — shared helpers for the item generators: seeded choice (only rng.next() is used), text
   normalisation, homophones, and the option builder.
   Option design (so that responders who use only the option list stay at chance):
   - every option comes from the pool of possible answers (a foil is never a word that cannot be an answer);
   - similarity structure is symmetric: with no masker words the options are two neighbour pairs (T, nT) and
     (R, nR); with one masker (T, nT) and (M, nM); with two maskers T, M1, M2 and one random R; with three, all
     spoken words. So "pick the most typical / most different option" has no edge;
   - positions are shuffled; homophones of the answer are never options.
   Foil labels are relative to the answer: 'masker' (spoken by another voice in this trial), 'neighbour'
   (phonetic neighbour of the answer), 'context' (fits the sentence's meaning, or said in the message for another
   question), 'number' (another number of the closed set: numbers are not sound-alikes, so a number foil is never
   'neighbour'), 'random' (none of these). Voices uses 'similar' for a voice close in pitch (items/voices.js). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.engine = ES.engine || {};
  ES.engine.items = ES.engine.items || {};

  function ri(rng, n) { return Math.floor(rng.next() * n); }
  function pick(rng, a) { return a.length ? a[ri(rng, a.length)] : undefined; }
  function shuffle(rng, a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = ri(rng, i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function sample(rng, a, k) { return shuffle(rng, a).slice(0, Math.max(0, k)); }
  function chance(rng, p) { return rng.next() < p; }
  function weighted(rng, items, w) {
    var t = 0, i; for (i = 0; i < w.length; i++) t += Math.max(0, w[i]);
    if (t <= 0) return pick(rng, items);
    var r = rng.next() * t;
    for (i = 0; i < items.length; i++) { r -= Math.max(0, w[i]); if (r < 0) return items[i]; }
    return items[items.length - 1];
  }
  function norm(t) { return String(t === undefined || t === null ? '' : t).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function slug(t) { return norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function uniq(a) { var s = {}, o = []; a.forEach(function (x) { var k = norm(x); if (!s[k]) { s[k] = 1; o.push(x); } }); return o; }

  var HOMO = [['two', 'to', 'too'], ['four', 'for', 'fore'], ['eight', 'ate'], ['one', 'won'], ['night', 'knight'],
    ['sail', 'sale'], ['tail', 'tale'], ['mail', 'male'], ['pear', 'pair', 'pare'], ['bear', 'bare'], ['sea', 'see'],
    ['tea', 'tee'], ['knows', 'nose'], ['flour', 'flower'], ['hole', 'whole'], ['road', 'rode'], ['week', 'weak'],
    ['right', 'write'], ['son', 'sun'], ['steel', 'steal'], ['peace', 'piece'], ['plain', 'plane'], ['so', 'sew'],
    ['new', 'knew'], ['red', 'read'], ['hear', 'here'], ['meet', 'meat'], ['cent', 'scent', 'sent'], ['bee', 'be'],
    ['seen', 'scene'], ['berry', 'bury'], ['rain', 'reign'], ['sight', 'site', 'cite'], ['whine', 'wine'], ['hair', 'hare']];
  var homoIndex = {};
  HOMO.forEach(function (g) { g.forEach(function (w) { homoIndex[w] = g; }); });
  var NUMW = {};
  ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen ' +
    'eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred').split(' ').forEach(function (w) { NUMW[w] = 1; });
  // a number word or numeral, also several ("twenty-four", "twenty one")
  function isNum(w) { var t = norm(w).split(' ').filter(Boolean); return t.length > 0 && t.every(function (k) { return !!NUMW[k] || /^[0-9]+$/.test(k); }); }
  function homophones(a, b) {
    a = norm(a); b = norm(b);
    if (a === b) return true;
    var g = homoIndex[a];
    return !!(g && g.indexOf(b) >= 0);
  }

  /* Build one answer slot.
     o = { answer, spoken:[masker words], pool:[possible answers], draw:fn(rng)→word from this slot's answer
           distribution, neighbours:fn(w)→[w], context:[words fitting the sentence], avoid:[words never to show], n:4, label,
           type:'number' (a number slot; also inferred when the answer and every foil are numbers) }
     Returns { label, options, answer, foils:{option:type} }. */
  function slot(rng, o) {
    var n = o.n || curN() || 4, T = o.answer, used = {}, out = [T], src = {};
    var inPool = o.pool ? normSet(o.pool) : null;
    // R14 (CONTRACTS-v1.1 §7) cue-matched foils: o.cue = the answers that items sharing this slot's cue (same voice, every
    // other word the same) have had in the player's reachable pool; they are the first foils after the other voices'
    // words, so a player who remembers every earlier trial cannot tell the answer from the options
    var cueW = o.cue ? uniq(o.cue).filter(function (w) { return norm(w) !== norm(T); }) : [], inCue = {};
    cueW.forEach(function (w) { inCue[norm(w)] = 1; });
    // fix round 4 (RV11b-stimuli S11b-04): past a crossed set's four, the six-option step's first extra options are
    // the set's own extras (vocab.sixExtra: two more rhymes of the family, or a Repair frame's candidates that did not
    // ship, which fit the sentence) rather than another family's pair, so the six do not split into a group of four
    // and an odd pair. They are never answers for this cue, so the guess floor stays 1 in 4 (answers.fitOf).
    // B-12 (RV11b-stimuli S11b-04), kept as designed: a long-term player who learns which words are ever an answer can
    // drop the two extras and reaches 1/4 at this step, the same as R14's memory floor and inside its target (1/4 +
    // 0.05); the rhyme-majority responder stays at 1/6. Making the extras answers elsewhere would need more rendered
    // takes per frame; the plan's guess floor already counts the step as four (planFloor, SIX_FIT).
    var x6 = cueW.length && n > 1 + cueW.length ? sixExtraOf(T) : [], inX = {};
    x6.forEach(function (w) { inX[norm(w)] = 1; });
    // A2 (PLAN-v1.1; Clopper 2006, R11 §4): a word's sound-alike partners come from real confusions first — this
    // player's own (answer heard as that word), then phoneme neighbours (data/phon.js), then the vocabulary's
    // neighbours; only words that can be answers here (the pool)
    var NB = {};
    function nbList(w) {
      var k = norm(w);
      if (NB[k]) return NB[k];
      var seen = {}, list = [];
      function put(x, s) { var y = norm(x); if (!y || y === k || seen[y] || (inPool && !inPool[y] && !inX[y])) return; seen[y] = 1; list.push({ x: x, s: s }); }
      confOf(w).forEach(function (x) { put(x, 0); });
      phonOf(w).forEach(function (x) { put(x, 1); });
      ((o.neighbours ? o.neighbours(w) : []) || []).forEach(function (x) { put(x, 2); });
      return (NB[k] = list);
    }
    var nbT = nbList(T).map(function (e) { return e.x; });
    var nbTset = {}; nbT.forEach(function (w) { nbTset[norm(w)] = 1; });
    var avoid = {}; (o.avoid || []).forEach(function (w) { avoid[norm(w)] = 1; });
    used[norm(T)] = 1;
    function ok(w) {
      var k = norm(w);
      if (!k || used[k] || avoid[k]) return false;
      if (inPool && !inPool[k] && !inCue[k] && !inX[k]) return false;
      for (var i = 0; i < out.length; i++) if (homophones(out[i], w)) return false;
      return true;
    }
    function add(w, how) { if (w !== undefined && out.length < n && ok(w)) { out.push(w); used[norm(w)] = 1; if (how) src[norm(w)] = how; return true; } return false; }
    // neighbours closest in length first (a pair of options never gives away its member by length), then in a
    // random order weighted by how often each is an answer for this slot (o.freq), so a neighbour foil is not
    // systematically a rarer answer than the target
    // (same length first, as before; among those the player's confusions, then phoneme neighbours, then the rest)
    function nbOf(w) {
      var a = nbList(w).filter(function (e) { return ok(e.x); }), L = norm(w).length;
      var keyed = a.map(function (e) { return { x: e.x, s: e.s, d: Math.min(2, Math.abs(norm(e.x).length - L)), k: o.freq ? Math.pow(rng.next(), 1 / Math.max(0.01, o.freq[norm(e.x)] || 0.01)) : rng.next() }; });
      keyed.sort(function (p, q) { return (p.d ? 1 : 0) - (q.d ? 1 : 0) || p.s - q.s || p.d - q.d || q.k - p.k; });
      return keyed.map(function (e) { return e.x; });
    }
    function howOf(w, partnerOf) {
      var e = nbList(partnerOf).filter(function (x) { return norm(x.x) === norm(w); })[0];
      return e ? ['error', 'phoneme', 'neighbour'][e.s] : 'pool';
    }
    function randomOne(f) {
      // foils follow the answer distribution of this slot (item-sampled), so no option is more often "an answer";
      // f: an extra condition (the length class below), dropped when nothing meets it
      var g = function (w) { return w !== undefined && ok(w) && !nbTset[norm(w)] && (!f || f(w)); };
      if (o.draw) for (var d = 0; d < 30; d++) { var dw = o.draw(rng); if (g(dw)) return dw; }
      var P = o.pool || [];
      for (var t = 0; t < 30 && P.length; t++) { var w = P[ri(rng, P.length)]; if (g(w)) return w; }
      var cand = shuffle(rng, P.filter(g));
      return cand.length || !f ? cand[0] : randomOne();
    }
    // a sound-alike of w with exactly its length (pairs then say nothing by length); undefined when none
    function twin(w) { var L = norm(w).length; return nbOf(w).filter(function (x) { return norm(x).length === L; })[0]; }
    function nbOfAny(w) { var k = norm(w); return out.some(function (x) { return nbList(x).some(function (y) { return norm(y.x) === k; }); }); }
    (o.prefer || []).forEach(function (w) { add(w); });
    var spoken = uniq((o.spoken || []).filter(function (w) { return norm(w) !== norm(T); }));
    var ctx = uniq(o.context || []);
    // Pairs or none: two same-length sound-alike pairs (T, T') and (A, A'), A a masker's or a context word, or drawn
    // among words that have such a twin; when either twin is missing (small pools) the options are unpaired, so the
    // answer is never the one option with a sound-alike beside it and pairs never differ by length (reviews ST-02,
    // option length). Unpaired fillers come from the answer's class (with or without a twin in the pool).
    function snapshot() { var u2 = {}; Object.keys(used).forEach(function (k) { u2[k] = used[k]; }); return { o: out.slice(), u: u2 }; }
    function restore(sn) { out.length = 0; sn.o.forEach(function (w) { out.push(w); }); Object.keys(used).forEach(function (k) { delete used[k]; }); Object.keys(sn.u).forEach(function (k) { used[k] = sn.u[k]; }); }
    function pairUp(A, how) {
      var sn = snapshot(), tT = twin(T);
      if (tT === undefined || !add(tT, howOf(tT, T))) { restore(sn); return false; }
      var a = A !== undefined ? A : randomOne(function (w) { return twin(w) !== undefined; });
      if (a === undefined || !add(a, how || 'pool')) { restore(sn); return false; }
      var tA = twin(a);
      if (tA === undefined || !add(tA, howOf(tA, a))) { restore(sn); return false; }
      return true;
    }
    // a further pair (B, B') for six options: a pool word with a same-length partner, and that partner
    function pairMore() {
      var sn = snapshot(), b = randomOne(function (w) { return twin(w) !== undefined && !nbOfAny(w); });
      if (b === undefined || !add(b, 'pool')) { restore(sn); return false; }
      var tB = twin(b);
      if (tB === undefined || !add(tB, howOf(tB, b))) { restore(sn); return false; }
      return true;
    }
    var tClass = twin(T) !== undefined, unpaired = false;
    var loose = function (w) { return (twin(w) !== undefined) === tClass && !nbOfAny(w); };
    var addM = function (w) { return add(w, 'masker'); };
    if (cueW.length) {
      // R14: the other voices' words first (B9), then the cue's other answers, then (six options, or a cue set smaller than
      // n) pool words: a further same-length pair that is no option's sound-alike, else single pool words
      spoken.slice(0, n - 1).forEach(addM);
      shuffle(rng, cueW).forEach(function (w) { add(w, 'cue'); });
      unpaired = true;
      shuffle(rng, x6).forEach(function (w) { add(w, 'extra'); });
      while (out.length + 2 <= n && pairMore()) { /* a pair at a time */ }
    } else if (spoken.length >= n - 1) {
      spoken.slice(0, n - 1).forEach(addM);
    } else if (spoken.length >= 2) {
      spoken.forEach(addM); while (out.length < n) { if (!add(randomOne(function (w) { return !nbOfAny(w); }), 'pool')) break; }
    } else if (spoken.length === 1) {
      if (!pairUp(spoken[0], 'masker')) { addM(spoken[0]); unpaired = true; }
    } else if (ctx.length) {
      var Cw = shuffle(rng, ctx.filter(ok))[0];
      if (Cw === undefined || !pairUp(Cw, 'context')) { if (Cw !== undefined) add(Cw, 'context'); unpaired = true; }
    } else if (!pairUp()) unpaired = true;
    // six options: a third pair when the first two are pairs (every option keeps exactly one sound-alike partner)
    if (!cueW.length && !unpaired && out.length + 2 <= n && spoken.length < 2 && !pairMore()) unpaired = out.length < n;
    if (unpaired) while (out.length < n) { if (!add(randomOne(cueW.length ? function (w) { return !nbOfAny(w); } : loose), 'pool')) break; }
    var guard = 0;
    while (out.length < n && guard++ < 50) {
      var fw = unpaired ? randomOne(function (w) { return !nbOfAny(w); }) : randomOne();
      if (!add(fw, 'pool')) { var any = shuffle(rng, (o.pool || []).filter(ok))[0]; if (!add(any, 'pool')) break; }
    }
    var spokenSet = {}; spoken.forEach(function (w) { spokenSet[norm(w)] = 1; });
    var ctxSet = {}; ctx.forEach(function (w) { ctxSet[norm(w)] = 1; });
    var foils = {}, numSlot = o.type === 'number' || (!o.type && isNum(T) && out.length > 1 && out.slice(1).every(isNum));
    out.slice(1).forEach(function (w) {
      var k = norm(w);
      foils[w] = spokenSet[k] ? 'masker' : numSlot ? (ctxSet[k] ? 'context' : 'number') : nbTset[k] ? 'neighbour' : ctxSet[k] ? 'context' : 'random';
    });
    var srcOut = {};
    out.slice(1).forEach(function (w) { srcOut[w] = src[norm(w)] || 'pool'; });
    var res = { label: o.label || '', options: shuffle(rng, out), answer: T, foils: foils, src: srcOut };
    // the slot's reachable answer pool, by reference and never logged (non-enumerable): R15's typed scorer calls a
    // second pool word on a typed line a hedge (requests 2026-12-04, fix3-engine)
    try { Object.defineProperty(res, 'pool', { value: o.pool || null, enumerable: false, configurable: true, writable: true }); } catch (e) { /* frozen */ }
    return res;
  }
  /* The generation in progress (packs.js sets it around every generator call): the set's answer format decides the
     option count (6 at the hardest closed step of Crowd, Far, Strange and Repair; A2), and the player's learner gives
     their own confusions. */
  var CUR = null;
  function using(cur, fn) { var prev = CUR; CUR = cur; try { return fn(); } finally { CUR = prev; } }
  /** 1.3 (flow.example): the stream the item in progress is drawn from. ctx.itemSeed names the voice and the words by
      themselves, whatever the dials are, so one sentence can be heard at two settings; every other call keeps its rng. */
  function itemRng(rng) { var s = CUR && CUR.ctx && CUR.ctx.itemSeed; return s ? ES.core.rng(String(s)) : rng; }
  var SIX = { crowd: 1, far: 1, strange: 1, repair: 1 };
  function curN() { var a = CUR && CUR.setting && CUR.setting.answer; return a && a.n && SIX[CUR.ex] ? a.n : null; }
  function confOf(w) { var lr = CUR && CUR.ctx && CUR.ctx.learner; return lr && lr.state && ES.engine.answers ? ES.engine.answers.confusions(lr, w) : []; }
  function phonOf(w) { var P = ES.data && ES.data.phon; return P && P.nb ? (P.nb[norm(w)] || []) : []; }
  // the six-option step's extras of a crossed set's word (vocab.sixExtra, fix round 4; none in older data)
  function sixExtraOf(w) { var V = ES.data && ES.data.vocab, m = V && V.sixExtra; return (m && m[norm(w)]) || []; }

  // Normalised membership set of a (cached) pool array, memoised on the array itself.
  function normSet(a) {
    if (a.__ns && a.__nsLen === a.length) return a.__ns;
    var m = {}; for (var i = 0; i < a.length; i++) m[norm(a[i])] = 1;
    try { Object.defineProperty(a, '__ns', { value: m, configurable: true, writable: true }); Object.defineProperty(a, '__nsLen', { value: a.length, configurable: true, writable: true }); } catch (e) { /* frozen */ }
    return m;
  }
  // A part list for words spoken one after another by one voice (gap in s between words).
  function sequence(clips, meta, t0, gap, extra) {
    var parts = [], t = t0;
    clips.forEach(function (c) {
      var p = { clip: c, at: Math.round(t * 1000) / 1000 };
      for (var k in extra) p[k] = extra[k];
      parts.push(p);
      t += ((meta(c) && meta(c).dur) || 0.5) + gap;
    });
    return { parts: parts, end: t - gap };
  }
  // Answer support and sampler for one slot from eligible items: getAns(item) → the slot's answer in that item.
  function answerDist(items, getAns) {
    var list = [], seen = {}, support = [], freq = {};
    items.forEach(function (it) { var a = getAns(it); if (a === undefined || a === null) return; list.push(a); var k = norm(a); freq[k] = (freq[k] || 0) + 1; if (!seen[k]) { seen[k] = 1; support.push(a); } });
    return { support: support, freq: freq, draw: function (rng) { return list.length ? list[ri(rng, list.length)] : undefined; } };
  }
  // Per-set memory for callers that pass the planner's set object as ctx.set (the shell): the controller keeps its
  // counters there and generators remember recent voices and the last room. Non-enumerable, so never logged.
  function memo(ctx) {
    var s = ctx && ctx.set;
    if (!s || typeof s !== 'object') return (ctx && (ctx.__es = ctx.__es || {})) || {};
    if (s.__flow) return s;
    if (!s.__es) { try { Object.defineProperty(s, '__es', { value: {}, enumerable: false, writable: true, configurable: true }); } catch (e) { return {}; } }
    return s.__es;
  }
  function remember(ctx, voice, room) {
    var m = memo(ctx);
    if (voice) { m.recentVoices = [voice].concat((m.recentVoices || []).filter(function (v) { return v !== voice; })).slice(0, 3); }
    if (room) m.lastRoom = room;
  }
  function recentOf(ctx) { return (ctx && ctx.recentVoices) || memo(ctx).recentVoices || []; }
  function breadthOf(setting, ctx) {
    if (setting && typeof setting.breadth === 'number') return setting.breadth;
    return ctx && typeof ctx.breadth === 'number' ? ctx.breadth : 0.3;
  }
  function seedOf(rng) { return Math.floor(rng.next() * 4294967296); }
  // 1.0.1 (plan A5, Davis 2005): every keyword trial's first replay is the trial's own sound (the same object) with
  // its words (feedback.text) on screen; the shell plays it after every miss. Other replays follow it.
  var WITH_WORDS = 'Again, with the words';
  function withWords(audio) { return { label: WITH_WORDS, audio: audio, showText: true }; }
  /** The first replay of trial t whose label matches re (null when none). */
  function replayOf(t, re) {
    var rs = (t && t.feedback && t.feedback.replays) || [];
    for (var i = 0; i < rs.length; i++) if (rs[i] && re.test(String(rs[i].label || ''))) return rs[i];
    return null;
  }

  // ---- 1.1: talkers asked for by the controller (listen-only blocks, B2 talker blocking; requests 2026-12-03 15:31)
  /** The first of `lists` (a voice list, or several from narrow to wide) narrowed to ctx.voices that keeps a voice;
      when none does, the first list as it is, with 'voices' in `relaxed`. */
  function narrow(lists, ctx, relaxed) {
    var L = lists.length && Array.isArray(lists[0]) ? lists : [lists];
    var want = ctx && Array.isArray(ctx.voices) && ctx.voices.length ? ctx.voices : null;
    if (!want) return L[0];
    for (var i = 0; i < L.length; i++) {
      var got = (L[i] || []).filter(function (v) { return want.indexOf(v) >= 0; });
      if (got.length) return got;
    }
    if (relaxed && relaxed.indexOf('voices') < 0) relaxed.push('voices');
    return L[0];
  }

  /* ---- 1.1 live voices and the always-on floor (PLAN-v1.1 A1, D9; R13 §7; CONTRACTS-v1.1 §4 part.live, §6).
     liveFor(ex, setting, ctx, dials) → { off, floor, swell: {range, shape|null} | null, pace: {m} | null, stress,
       levels: {swell, pace} (delivered level indices), limited: {kind: asked level} | null }:
     - off on yardstick sets (setting.yardstick or ctx.yardstick) and when setting.live === false: nothing moves;
     - floor = setting.live.floor when given (null = none), else the always-on floor {db 1.5, m 0.1};
     - swell and pace levels come from the dials (the exercise's live dials, level indices; absent = 0), else from
       setting.live.swell.range / setting.live.pace.m (values, nearest step); capped by the exercise's ladder and its
       delivery limits (Echo while fast); the shape is setting.live.swell.shape when it names one (then every voice
       has it), else each voice draws its own (applyLive). */
  function nearest(values, want) { var bi = 0; values.forEach(function (v, i) { if (Math.abs(v - want) < Math.abs(values[bi] - want)) bi = i; }); return bi; }
  function liveFor(ex, setting, ctx, dials) {
    var E = ES.engine, Lv = E.live, st = setting || {}, sl = st.live, dl = dials || st.dials || {};
    var out = { off: false, floor: null, swell: null, pace: null, stress: false, levels: {}, limited: null };
    if (!Lv || st.yardstick === true || (ctx && ctx.yardstick === true) || sl === false) { out.off = true; return out; }
    out.floor = sl && sl.floor === null ? null : sl && sl.floor ? { db: +sl.floor.db, m: +sl.floor.m } : { db: Lv.FLOOR.db, m: Lv.FLOOR.m };
    ['swell', 'pace'].forEach(function (kind) {
      var d = Lv.def(ex, kind), lvl = 0;
      if (!d) return;
      if (typeof dl[kind] === 'number' && isFinite(dl[kind])) lvl = Math.round(dl[kind]);
      else if (sl && sl[kind]) { var want = +(kind === 'swell' ? sl[kind].range : sl[kind].m); if (isFinite(want)) lvl = nearest(d.values, want); }
      var asked = lvl, h = E.limits.hardAt(ex, kind, dl);
      lvl = Math.max(0, Math.min(lvl, d.max, h === null ? d.max : h));
      if (lvl !== asked && asked > 0) (out.limited = out.limited || {})[kind] = asked;
      out.levels[kind] = lvl;
      if (!lvl) return;
      if (kind === 'swell') out.swell = { range: d.values[lvl], shape: sl && sl.swell && Lv.SHAPES.indexOf(sl.swell.shape) >= 0 ? sl.swell.shape : null };
      else { out.pace = { m: d.values[lvl] }; if (d.values[lvl] >= Lv.STRESS_M - 1e-9) out.stress = true; }
    });
    return out;
  }
  /* Puts part.live on the voices of a mix: targets and other voices get the floor and the trial's swell and pace, each
     voice drawing its own shape from the same distribution (when only one voice moves, that is a cue of its own:
     McAuley 2020, R13 §4); a dip or a lean sits on one of that voice's keywords (opts.keys(part, i) → word indices of
     its clip; the renderer picks a word when none), cues before the mix get the floor only, and opts.direct moves the
     direct sound only in a room (Far: a talker turning away or stepping back, R13 §7.3). Draws come from a fork of
     the trial's stream. Returns meta.live ({floor, swell, pace, parts: [{i, role, shape?, at?}]}) or null. */
  function applyLive(parts, L, rng, opts) {
    opts = opts || {};
    if (!L || L.off || (!L.floor && !L.swell && !L.pace)) return null;
    var Lv = ES.engine.live, r = rng.fork('live'), info = { floor: L.floor, swell: L.swell ? { range: L.swell.range, shape: L.swell.shape || 'drawn' } : null,
      pace: L.pace ? { m: L.pace.m } : null, parts: [] };
    parts.forEach(function (p, i) {
      var role = p.role || 'target', voice = role === 'target' || role === 'masker' || role === 'decoy';
      if (!voice && role !== 'cue') return;
      var lv = {}, pi = { i: i, role: role };
      if (L.floor) lv.floor = { db: L.floor.db, m: L.floor.m };
      if (voice && L.pace) lv.pace = { m: L.pace.m };
      if (voice && L.swell) {
        var shape = L.swell.shape || Lv.SHAPES[Math.min(Lv.SHAPES.length - 1, Math.floor(r.next() * Lv.SHAPES.length))];
        lv.swell = { range: L.swell.range, shape: shape };
        if (shape === 'dip' || shape === 'lean') { var at = keyTime(p.clip, opts.keys ? opts.keys(p, i) : null, r); if (at !== null) lv.swell.at = at; }
        if (opts.direct && p.room) lv.swell.direct = true;
        pi.shape = shape; if (lv.swell.at !== undefined) pi.at = lv.swell.at;
      }
      if (Object.keys(lv).length) { p.live = lv; info.parts.push(pi); }
    });
    return info;
  }
  // the middle of one of the clip's words `keys` (s, the clip's own time), or null without word times
  function keyTime(id, keys, r) {
    var c = ES.engine.items.data.clip(id), wt = c && c.wt;
    if (!wt || !wt.length || !keys || !keys.length) return null;
    var w = wt[keys[Math.min(keys.length - 1, Math.floor(r.next() * keys.length))]];
    return w ? Math.round((+w[0] + +w[1]) / 2 * 1000) / 1000 : null;
  }
  /* A1 "lead-ins vary" (PLAN-v1.1 A1): the sound before the first voice lasts up to 0.3 s longer, drawn per trial from
     a fork of the trial's stream (no other draw moves), so the moment the voices start is never the same twice; every
     part moves together and the trial grows by as much. Tutorials keep their timing. Returns the lead-in (s). */
  function leadIn(audio, rng, ctx) {
    if (!audio || (ctx && ctx.tutorial)) return 0;
    var L = Math.round(rng.fork('lead-in').next() * 0.3 * 100) / 100;
    if (!L) return 0;
    (audio.parts || []).forEach(function (p) { p.at = Math.round(((+p.at || 0) + L) * 1000) / 1000; });
    if (typeof audio.dur === 'number') audio.dur = Math.round((audio.dur + L) * 100) / 100;
    return L;
  }
  /** setting.live as delivered (CONTRACTS-v1.1 §6 shared shape): the floor, and swell and pace when they moved. */
  function liveSetting(L) {
    if (!L || L.off) return { floor: null };
    var o = { floor: L.floor };
    if (L.swell) o.swell = { range: L.swell.range, shape: L.swell.shape };
    if (L.pace) o.pace = { m: L.pace.m };
    return o;
  }
  /** true on a yardstick set (C2: fixed dials, no floor), else undefined (meta.yardstick). */
  function yardstick(setting, ctx) { return (setting && setting.yardstick === true) || (ctx && ctx.yardstick === true) || undefined; }
  /** A copy of part.live for a replay of the same voice outside the room (no direct-sound flag), or undefined. */
  function liveCopy(lv, floorOnly) {
    if (!lv) return undefined;
    var o = JSON.parse(JSON.stringify(lv));
    if (o.swell) delete o.swell.direct;
    if (floorOnly) { delete o.swell; delete o.pace; }
    return Object.keys(o).length ? o : undefined;
  }

  // ---- scored words (where each slot's answer is said), for meta.offsets after the render
  function clipWords(id) { var c = ES.engine.items.data.clip(id) || {}; return (c.words && c.words.length ? c.words : norm(c.text).split(' ')).map(norm).filter(Boolean); }
  /** Word indices of `phrase` (one or more tokens) in clip id; the match starting at `prefer` when there is one, else
      the first; [] when it is not said there. */
  function wordSpan(id, phrase, prefer) {
    var w = clipWords(id), t = norm(phrase).split(' ').filter(Boolean), hits = [], i, j;
    for (i = 0; t.length && i + t.length <= w.length; i++) {
      for (j = 0; j < t.length && w[i + j] === t[j]; j++);
      if (j === t.length) hits.push(i);
    }
    if (!hits.length) return [];
    var i0 = prefer !== undefined && hits.indexOf(prefer) >= 0 ? prefer : hits[0];
    return t.map(function (x, k) { return i0 + k; });
  }
  /* After the render (CONTRACTS-v1.1 §6): meta.offsets = per slot, the mean level offset (dB) the movement put on that
     slot's scored words (meta.scoredAt: per slot [[part index, [word indices]] …]; report.parts[i].words[k].offsetDb);
     meta.bed = the recorded bed as delivered; meta.live.parts[j].drawn = what the renderer drew for that voice (pace
     rate and phase, the swell as realised). The shell calls it once per trial render (not for replays), before the
     answer is scored. Returns the learner's trial features {levelRank, offsets, live}. */
  function annotate(spec, report) {
    if (!spec || !spec.meta || !report) return null;
    var m = spec.meta, rp = report.parts || [];
    m.offsets = (m.scoredAt || []).map(function (sa) {
      var vals = [];
      (sa || []).forEach(function (pw) {
        var p = rp[pw[0]];
        if (p && p.words) pw[1].forEach(function (k) { var w = p.words[k]; if (w && typeof w.offsetDb === 'number' && isFinite(w.offsetDb)) vals.push(w.offsetDb); });
      });
      return vals.length ? Math.round(vals.reduce(function (a, x) { return a + x; }, 0) / vals.length * 100) / 100 : null;
    });
    var rb = (report.beds || []).filter(function (b) { return b && b.kind === 'ambience' && b.id; })[0];
    if (rb) m.bed = { id: rb.id, offset: typeof rb.offset === 'number' ? rb.offset : null };
    if (m.live && m.live.parts) m.live.parts.forEach(function (lp) { var p = rp[lp.i]; if (p && p.live) lp.drawn = p.live; });
    // 1.2 (CONTRACTS-v1.2 §2.2, events.js): each scored slot tagged during / after / clear from the delivered events and
    // scene changes (meta.tags, meta.lags); the delivered lead and changes (scene.js)
    var tg = ES.engine.events ? ES.engine.events.tag(spec, report) : null;
    if (ES.engine.scene && ES.engine.scene.annotate) ES.engine.scene.annotate(spec, report);
    return { levelRank: m.levelRank === undefined ? null : m.levelRank, offsets: m.offsets, live: (spec.setting && spec.setting.live) || null, tags: tg ? tg.tags : null };
  }

  /* ---- A3 fresh items (PLAN-v1.1 A3; fix-2, the lead's list (A)) ----
     Per player and exercise, when each item (a sentence, a message, a call-sign phrase: its text) was last heard,
     counted in that exercise's trials: learner state `items` = {ex: {n, k: {hash of the text: n when last heard}, at}}
     (store-merge: n and every key by the larger count). A generator prefers items never heard, then the least recently
     heard quarter: an item comes back only after three quarters of the candidates have been heard since (the spacing
     window), and the generator keeps its own balance among the items preferred. flow records every answered trial
     (fast answers set aside included; not "not there" trials, whose sentence was left out) and every listen-only item.
     Repeats by week 4 were 77–99 % of Far, Strange, Repair and Echo trials (docs/research/v1.1/R0 C2). */
  var FRESH = { cap: 900, keep: 0.25, ex: { far: 1, strange: 1, repair: 1, echo: 1, crowd: 1 } }, HASH = {}, HASH_N = 0;
  function itemHash(text) {
    var t = String(text), h = HASH[t];
    if (h) return h;
    if (++HASH_N > 6000) { HASH = {}; HASH_N = 1; }
    return (HASH[t] = (ES.core.hash(t) >>> 0).toString(36));
  }
  /** The item a spec plays: meta.itemKey, else its text (normalised); null when it names none. */
  function itemKeyOf(spec) { var m = (spec && spec.meta) || {}; return m.itemKey != null ? String(m.itemKey) : m.text ? norm(m.text) : null; }
  function itemRec(lr, ex, make) {
    var st = lr && lr.state; if (!st) return null;
    if (!st.items || typeof st.items !== 'object') { if (!make) return null; st.items = {}; }
    if (!st.items[ex] && make) st.items[ex] = { n: 0, k: {}, at: 0 };
    return st.items[ex] || null;
  }
  /* ---- 1.3 P8: when an item that memory could answer counts again (CONTRACTS-v1.1 R14 (c) as amended by CONTRACTS-v1.3 K22) ----
     For Conversation's talks and Strange voices' recorded sentences the record also keeps the training day of the last
     hearing, d {hash: days since 1970 of the local date}, and how many hearings counted, c {hash: n}. An item counts on its
     first hearing and again WAIT.days after the last one (28: an assumption, R25; the trial row's `ret` lets pooled files
     check it), then after twice that, doubling with every return; a hearing that does not count starts the wait again.
     Conversation also needs WAIT.share of its talks heard since (conversation-pick.js). Hearings of before 1.3 have no
     day: it is read from their place in the count and the exercise's day tally, and they count as one hearing. */
  var WAIT = { days: 28, share: 2 / 3, ex: { conversation: 1, strange: 1 } };
  function dayNum(key) { var x = new Date(key); return isFinite(x.getTime()) ? Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5) : null; }
  function today(lr, now) { var D = ES.engine.dose, t = typeof now === 'number' ? now : lr.clock(); return dayNum(D && D.dayOf ? D.dayOf(lr, t) : t); }
  function dayOfK(lr, ex, r, k) {
    var rows = ((lr.state.days || {})[ex]) || [], u = ((ES.engine.dose || {}).UNIT || {})[ex] || 1, top = r.n || 0, d = null;
    for (var i = rows.length - 1; i >= 0; i--) { d = dayNum(rows[i][0]); top -= (rows[i][1] || 0) / u + (rows[i][2] || 0); if (k > top + 1e-9) return d; }
    return d !== null ? d : dayNum(r.at || lr.clock());
  }
  /** What the record says of an item (a list of its hashes): {k: place of the last hearing, d: its day, c: hearings that
      counted}, or null when it was never heard. */
  function itemSeen(lr, ex, hashes) {
    var r = lr ? itemRec(lr, ex, false) : null, o = null;
    if (!r || !r.k) return null;
    hashes.forEach(function (h) {
      var k = r.k[h]; if (typeof k !== 'number') return;
      var d = r.d && typeof r.d[h] === 'number' ? r.d[h] : dayOfK(lr, ex, r, k), c = r.c && typeof r.c[h] === 'number' ? r.c[h] : r.d && typeof r.d[h] === 'number' ? 0 : 1;
      o = o || { k: 0, d: -Infinity, c: 0 };
      o.k = Math.max(o.k, k); o.d = Math.max(o.d, d); o.c = Math.max(o.c, c);
    });
    return o;
  }
  /** The day (number) from which a heard item may count again. */
  function dueDay(seen) { return seen.d + WAIT.days * Math.pow(2, Math.min(12, Math.max(1, seen.c) - 1)); }
  /** Record that the player heard `key` in exercise ex (the oldest entries go beyond FRESH.cap). how.dated: an item memory
      could answer (WAIT): keep its day; how.counted: this hearing's answer could move a threshold. */
  function noteItem(lr, ex, key, t, how) {
    if (!key || !FRESH.ex[ex] || !lr || !lr.state) return;
    var r = itemRec(lr, ex, true);
    var was = r.k[itemHash(key)] !== undefined;
    r.n = (r.n || 0) + 1; r.k[itemHash(key)] = r.n; r.at = t || (typeof lr.clock === 'function' ? lr.clock() : Date.now());
    if (how && how.dated && WAIT.ex[ex]) {
      var hk = itemHash(key); r.d = r.d || {}; r.c = r.c || {};
      if (was && r.d[hk] === undefined && r.c[hk] === undefined) r.c[hk] = 1;                       // heard before 1.3
      r.d[hk] = today(lr, t); if (how.counted) r.c[hk] = (r.c[hk] || 0) + 1;
    }
    var ks = Object.keys(r.k);
    if (ks.length > FRESH.cap) { ks.sort(function (a, b) { return r.k[a] - r.k[b]; }); ks.slice(0, ks.length - FRESH.cap).forEach(function (h) { delete r.k[h]; if (r.d) delete r.d[h]; if (r.c) delete r.c[h]; }); }
  }
  /** The items to prefer now: those never heard, else the least recently heard quarter (at least one); the list as
      given without a player's record. keyOf(item) → its text. */
  function freshItems(items, keyOf, ctx, ex) {
    var lr = ctx && ctx.learner && ctx.learner.state ? ctx.learner : null, r = lr && FRESH.ex[ex] && !ctx.tutorial ? itemRec(lr, ex, false) : null;
    if (!r || !items || items.length < 2) return items;
    var last = items.map(function (it) { var v = r.k[itemHash(norm(keyOf(it)))]; return typeof v === 'number' ? v : -1; });
    var never = items.filter(function (it, i) { return last[i] < 0; });
    if (never.length) return never;
    var idx = items.map(function (it, i) { return i; }).sort(function (a, b) { return last[a] - last[b]; });
    return idx.slice(0, Math.max(1, Math.ceil(FRESH.keep * items.length))).map(function (i) { return items[i]; });
  }
  /** 1.3 P8 (CONTRACTS-v1.3 2.3, K43): how many items of an exercise count today (their answers may move a threshold),
      in the packs its next set would play with. Infinity for an exercise without the memory rule: only Conversation's talks
      are too few to come fresh for ever. opts: {learner, packs: 'first' | 'all' | 'present'}. */
  function freshCount(ex, now, opts) {
    var P = ES.engine.items.convPick;
    return ex === 'conversation' && P && P.freshCount ? P.freshCount(now, opts || {}) : Infinity;
  }
  /** The first moment (ms) from which at least opts.n items count again (default 5: the shortest set of talks), `now` when
      they do already, null when that cannot be told. */
  function freshFrom(ex, now, opts) {
    var P = ES.engine.items.convPick;
    return ex === 'conversation' && P && P.freshFrom ? P.freshFrom(now, opts || {}) : now;
  }
  ES.engine.items.fresh = freshCount;
  ES.engine.items.freshFrom = freshFrom;
  ES.engine.items.common = { ri: ri, pick: pick, shuffle: shuffle, sample: sample, chance: chance, weighted: weighted,
    norm: norm, slug: slug, uniq: uniq, homophones: homophones, HOMO: HOMO, isNum: isNum, slot: slot, using: using, itemRng: itemRng, current: function () { return CUR; }, answerDist: answerDist, memo: memo, remember: remember,
    recentOf: recentOf, breadthOf: breadthOf, sequence: sequence, seedOf: seedOf, withWords: withWords, replayOf: replayOf, WITH_WORDS: WITH_WORDS,
    narrow: narrow, liveFor: liveFor, applyLive: applyLive, liveCopy: liveCopy, liveSetting: liveSetting, yardstick: yardstick, leadIn: leadIn, clipWords: clipWords, wordSpan: wordSpan, annotate: annotate,
    FRESH: FRESH, WAIT: WAIT, itemSeen: itemSeen, dueDay: dueDay, dayNum: dayNum, today: today, itemHash: itemHash, itemKeyOf: itemKeyOf, noteItem: noteItem, freshItems: freshItems };
  ES.engine.items.annotate = annotate;
})(typeof window !== 'undefined' ? window : globalThis);
