/* Earshot engine — Conversation's material and choices (PLAN-v1.1 D7; split from js/engine/items/conversation.js,
   which holds the dials, the registration and the trial): the exchanges by talker class, which part of an exchange is
   heard, least-heard-first choice (A3) and the answer slots. Loads before conversation.js and is read by it at call
   time only (ES.engine.items.convPick).
   Items (A3, ruling R13): per player and talker class the exchanges come least-heard-first, a full cycle through the
   class before any returns (the cycle index is the learner's per-condition count, state.cond). An exchange's questions
   come in a fixed rotation per player, so a return asks another question while one is left; the same question comes
   back with another part of the exchange heard where it can (a low-discrepancy draw over the question's rounds).
   What is heard (a version): the whole exchange, or joined at its second turn, or left before its last turn (both,
   where three or more turns and every talker remain), as at a party. Who said it: the voices are numbered in the
   order they speak in what was heard ("Voice 1" speaks first). The scripts give some talkers more of the asked words
   and more speech, so each question's versions are solved per class (maximum entropy from a prior that favours the
   whole exchange) so that the first speaker, each later voice, the last speaker, the talker with the most speech and
   the talker with the most turns each say the answer in 1/k of the trials (k talkers; R13: "whoever talked longest"
   answers in about 1/k). The question itself is never reweighted: every question of an exchange is asked equally
   often, so the answers' frequencies stay as the scripts give them.
   Options (ruling R17; reviews S11-01, FRESH-A H1): every question carries at least three written wrong options that
   answer it plausibly (the same kind of thing, fitting its wording; tools/audio/content_conversation.py checks them at
   build time), so the question and its options alone do not give the answer away. Shown first are those said in what
   was played ('context': a word-catcher still has to know which said word answers), then the others ('neighbour' when
   it sounds like the answer, as the build marked it in q.alike, else 'random'); words of the question, homophones and
   other forms of the answer are never options. The slot keeps all of them as its pool (non-enumerable; R15's typed
   scorer calls a second one on a typed line a hedge).
   Who said it (R17): the build lets a question's answer be said in a statement by its own talker only, so the voice
   that said the word is the voice that stated the fact.
   Tutorial (FRESH-A M1): exchanges whose questions carry `tutorial: true` are played only in the tutorial and never
   as scored trials (k.tut); the scored classes hold the others.
   Practice (R17 amended): questions that blind readers answered from the question and options alone carry
   `practice: true` and are never asked (e.qs holds the others, e.practice these); an exchange left with no other
   question is never scored (k.practice, by class in k.practiceByClass) and plays only in listen-only blocks, where it
   comes first because hearing it spends none of the player's first hearings. Returns and the R13 solve run on the
   scored questions only.
   Memory (R14 c): heard() says whether this player has heard an exchange before (the learner's `items` record, where
   flow notes each answered trial under meta.itemKey and each listen-only item under its words), so the generator can
   mark its trials meta.memoryPossible. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var I = E.items = E.items || {};
  var EX = 'conversation';
  function C() { return I.common; }
  function norm(t) { return C().norm(t); }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }

  /* ---- content: exchanges whose every turn clip is a recognised train clip, by talker class ---- */
  var CLASSES = { 2: ['mixed', 'same', 'similar'], 3: ['mixed3', 'same3'] };
  // the parts of an exchange a player may hear: s turns missed at the start, c at the end (prior: the whole exchange
  // half the time); a version needs at least MIN_TURNS turns and every talker
  var VERSIONS = [{ key: 'full', s: 0, c: 0, prior: 0.5 }, { key: 'skip', s: 1, c: 0, prior: 0.25 }, { key: 'cut', s: 0, c: 1, prior: 0.25 },
    { key: 'both', s: 1, c: 1, prior: 0.15 }];
  var MIN_TURNS = 3, K = null, KP = {};
  /* 1.2 parity rule (DECISIONS 2026-12-11 01:06 UTC; B-06): content(ok) with a pack test (items/data.js packTest: a
     fixed set's fromPacks scope, else the packs loaded now) holds only the exchanges none of whose turns sits in a pack
     the test refuses, as a content of its own: its classes, its R13 solve and its pass orders are exactly those of a
     build without those packs (the single offline file, whose vocab.js the build cuts the same way), so a fixed set
     such as a Conversation yardstick plays the same trials in both builds. Filtering at the choice instead would keep
     the full pool's solved versions and orders. content() without a test, and a test that refuses none of the turns'
     packs, give the full content (normal sets on the web: the gate loads every Conversation pack before the set);
     ready(), the shell and the tools read that. A test that would leave no exchange also gives the full content (the
     audio engine then waits for the pack, as before). */
  function content(ok) {
    var D = ES.data || {}, V = D.vocab || {}, man = (D.manifest && D.manifest.clips) || {}, vd = D.voices || {}, P = D.phon || null;
    if (!(K && K.man === man && K.V === V && K.P === P)) { K = build(V, man, vd, P, null); KP = {}; }
    if (typeof ok !== 'function') return K;
    var off = K.packs.filter(function (p) { return !ok(p); });
    if (!off.length) return K;
    var key = off.join(',');
    if (!KP[key]) { var f = build(V, man, vd, P, off); KP[key] = f.list.length ? f : K; }
    return KP[key];
  }
  /** The content over vocab V without the exchanges that have a turn in a pack of `off` (null: every exchange); k.packs
      lists the packs of every turn clip the vocabulary names. */
  function build(V, man, vd, P, off) {
    var k = { man: man, V: V, P: P, byClass: {}, list: [], byId: {}, tut: [], practice: [], practiceByClass: {}, fit: {}, packs: [], off: off ? off.slice() : null };
    var packs = {}, refused = {};
    (off || []).forEach(function (p) { refused[p] = 1; });
    (V.conversations || []).forEach(function (cv) {
      if (!cv || !cv.id || !Array.isArray(cv.turns) || !cv.turns.length || !Array.isArray(cv.questions)) return;
      var turns = [], ok = true, vby = {};
      cv.turns.forEach(function (t) { var c = man[t && t.clip]; if (c && c.pack) packs[c.pack] = 1; });
      if (off && cv.turns.some(function (t) { var c = man[t && t.clip]; return !!(c && c.pack && refused[c.pack]); })) return;
      cv.turns.forEach(function (t, i) {
        var c = man[t && t.clip], vo = c && vd[c.voice];
        if (!c || c.kind !== 'turn' || c.set !== 'train' || (c.asr && c.asr.ok === false) || !vo || vo.set !== 'train') { ok = false; return; }
        var role = +t.role || 0, wt = Array.isArray(c.wt) && c.wt.length ? c.wt : null, dur = +c.dur || 2;
        if (vby[role] && vby[role] !== c.voice) ok = false;          // a talker keeps one voice through an exchange
        vby[role] = c.voice;
        turns.push({ i: i, role: role, clip: t.clip, voice: c.voice, text: String(t.text || c.text || ''), dur: dur, wt: wt,
          words: ((t.words && t.words.length ? t.words : c.words) || []).map(norm), on: wt ? +wt[0][0] : 0.1, off: wt ? +wt[wt.length - 1][1] : dur });
      });
      if (!ok) return;
      var n = Object.keys(vby).length;
      if (n < 2 || n > 3 || Object.keys(vby).some(function (r) { return +r >= n; })) return;
      var qs = cv.questions.map(function (q) {
        var t = q && turns[+q.turn], w = t ? t.words.indexOf(norm(q.answer)) : -1;
        if (!(t && t.role === +q.role && w >= 0 && q.q)) return null;
        var x = { id: String(q.id), q: String(q.q), answer: String(q.answer), role: t.role, turn: t.i, word: w,
          alike: (q.alike || []).map(norm), tutorial: q.tutorial === true, practice: q.practice === true };
        x.wrong = wrongOf(x, q.foils || [], P);
        // R17: at least three written wrong options, or the question is not asked
        return x.wrong.length >= 3 ? x : null;
      }).filter(Boolean);
      if (!qs.length) return;
      var cls = String(cv.pair || (n === 3 ? 'mixed3' : 'mixed')), voices = [];
      for (var r = 0; r < n; r++) voices.push(vby[r]);
      var e = { id: String(cv.id), cls: cls, talkers: n, topic: String(cv.topic || ''), f0gap: num(cv.f0gap), voices: voices, turns: turns, qs: qs,
        dur: turns.reduce(function (a, t) { return a + t.dur; }, 0), tutorial: qs.some(function (q) { return q.tutorial; }) };
      // the parts that leave every talker a statement (R17: a voice that only asked questions could be ruled out of
      // "Who said it?" by its intonation); older data without such a part keeps every part
      e.vers = VERSIONS.map(function (v) { return versionOf(e, v, true); }).filter(Boolean);
      if (!e.vers.some(function (v) { return v.key === 'full'; }) || qs.some(function (q) { return !e.vers.some(function (v) { return q.turn >= v.s && q.turn < turns.length - v.c; }); }))
        e.vers = VERSIONS.map(function (v) { return versionOf(e, v); }).filter(Boolean);
      // each question with the versions that still play its turn (the whole exchange always does)
      qs.forEach(function (q) { q.vs = e.vers.filter(function (v) { return q.turn >= v.s && q.turn < turns.length - v.c; }); q.vx = q.vs.map(function () { return 1 / q.vs.length; }); });
      k.byId[e.id] = e;
      // tutorial exchanges are heard only in the tutorial, never as scored trials (FRESH-A M1)
      if (e.tutorial) { k.tut.push(e); return; }
      // practice questions (R17 amended) are never asked; an exchange with nothing else plays only listen-only
      e.practice = qs.filter(function (q) { return q.practice; });
      e.qs = qs.filter(function (q) { return !q.practice; });
      if (!e.qs.length) { e.practiceOnly = true; k.practice.push(e); (k.practiceByClass[cls] = k.practiceByClass[cls] || []).push(e); return; }
      k.list.push(e); (k.byClass[cls] = k.byClass[cls] || []).push(e);
    });
    Object.keys(k.byClass).forEach(function (cls) {
      var list = k.byClass[cls];
      k.fit[cls] = solve(list, list.reduce(function (a, e) { return Math.max(a, e.talkers); }, 2));
    });
    k.packs = Object.keys(packs).sort();
    return k;
  }
  /** A question's written wrong options that may be shown: never the answer, a word of the question, or a homophone or
      other form of the answer (data/phon.js and the house homophone list); duplicates once. */
  function wrongOf(q, foils, P) {
    var a = norm(q.answer), avoid = {}, out = [], seen = {};
    norm(q.q).split(' ').forEach(function (w) { avoid[w] = 1; });
    [P && P.hom, P && P.homo, P && P.forms].forEach(function (m) { ((m && m[a]) || []).forEach(function (w) { avoid[norm(w)] = 1; }); });
    foils.forEach(function (f) {
      var b = norm(f);
      if (!b || b === a || avoid[b] || seen[b] || b.indexOf(' ') >= 0 || C().homophones(a, b)) return;
      seen[b] = 1; out.push(String(f));
    });
    return out;
  }
  /** A version of exchange e (turns s … n − 1 − c) with what a listener can tell from it: the voices in the order they
      speak, the last speaker, the talkers with the most speech (time from first to last word) and the most turns; null
      when it is too short, a talker never speaks or (stating) a talker only asks questions in it. */
  function versionOf(e, v, stating) {
    var played = e.turns.slice(v.s, e.turns.length - v.c), order = [], time = {}, cnt = {}, stated = {};
    if (played.length < MIN_TURNS) return null;
    played.forEach(function (t) {
      if (order.indexOf(t.role) < 0) order.push(t.role);
      time[t.role] = (time[t.role] || 0) + Math.max(0, t.off - t.on); cnt[t.role] = (cnt[t.role] || 0) + 1;
      if (!/\?\s*$/.test(t.text)) stated[t.role] = 1;
    });
    if (order.length !== e.talkers || (stating && order.some(function (r) { return !stated[r]; }))) return null;
    var tMax = Math.max.apply(null, order.map(function (r) { return time[r]; })), cMax = Math.max.apply(null, order.map(function (r) { return cnt[r]; }));
    return { key: v.key, s: v.s, c: v.c, prior: v.prior, order: order, last: played[played.length - 1].role,
      longest: order.filter(function (r) { return time[r] > tMax - 1e-6; }), most: order.filter(function (r) { return cnt[r] === cMax; }) };
  }
  /** Roles in the order they speak in turns s … n − 1 − c (Voice 1 = the first of them). */
  function speakers(e, s, c) { var out = []; e.turns.slice(s || 0, e.turns.length - (c || 0)).forEach(function (t) { if (out.indexOf(t.role) < 0) out.push(t.role); }); return out; }
  function asked(e, s, c) { var hi = e.turns.length - (c || 0); return e.qs.filter(function (q) { return q.turn >= (s || 0) && q.turn < hi; }); }

  /* ---- who says the answer: the versions of each question, solved per class (R13) ----
     Features of a question heard in a version, each "this voice says the answer" for a listener's shortcut: Voice j
     (j < k; the last voice follows), the last speaker, the most speech, the most turns (ties share). Every question has
     the same weight within its exchange (the rotation) and every exchange of a class the same (the cycle). The
     distribution over versions is the one closest to the prior (minimum relative entropy) that sets every feature's
     average to 1/k: x(v | q) ∝ prior(v) exp(λ·f(q, v)), λ by damped Newton steps on the dual. */
  function feats(q, v, k) {
    var f = [];
    for (var j = 0; j < k - 1; j++) f.push(v.order[j] === q.role ? 1 : 0);
    f.push(v.last === q.role ? 1 : 0);
    f.push(v.longest.indexOf(q.role) >= 0 ? 1 / v.longest.length : 0);
    f.push(v.most.indexOf(q.role) >= 0 ? 1 / v.most.length : 0);
    return f;
  }
  var FEATS = function (k) { var a = []; for (var j = 1; j < k; j++) a.push('voice' + j); return a.concat(['last', 'longest', 'most']); };
  function linSolve(A, b) {                         // Gaussian elimination with partial pivoting (small systems)
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); }), i, j, r;
    for (i = 0; i < n; i++) {
      var piv = i; for (r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
      var tmp = M[i]; M[i] = M[piv]; M[piv] = tmp;
      if (Math.abs(M[i][i]) < 1e-14) return null;
      for (r = i + 1; r < n; r++) { var m = M[r][i] / M[i][i]; for (j = i; j <= n; j++) M[r][j] -= m * M[i][j]; }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) { var s = M[i][n]; for (j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  }
  function solve(list, k) {
    var names = FEATS(k), nf = names.length, items = [], t = names.map(function () { return 1 / k; });
    list.forEach(function (e) {
      e.qs.forEach(function (q) {
        var z = q.vs.reduce(function (a, v) { return a + v.prior; }, 0);
        items.push({ q: q, w: 1 / (list.length * e.qs.length), o: q.vs.map(function (v) { return { f: feats(q, v, k), p: v.prior / z }; }) });
      });
    });
    function at(lam) {
      var D = 0, g = t.map(function (x) { return -x; }), H = names.map(function () { return names.map(function () { return 0; }); });
      items.forEach(function (it) {
        var ws = it.o.map(function (o) { var s = 0; for (var a = 0; a < nf; a++) s += lam[a] * o.f[a]; return o.p * Math.exp(s); });
        var Z = ws.reduce(function (a, x) { return a + x; }, 0), m = names.map(function () { return 0; }), a, b;
        D += it.w * Math.log(Z);
        it.o.forEach(function (o, i) { for (a = 0; a < nf; a++) m[a] += ws[i] / Z * o.f[a]; });
        for (a = 0; a < nf; a++) g[a] += it.w * m[a];
        it.o.forEach(function (o, i) { var pr = ws[i] / Z; for (a = 0; a < nf; a++) for (b = 0; b < nf; b++) H[a][b] += it.w * pr * (o.f[a] - m[a]) * (o.f[b] - m[b]); });
        it.x = ws.map(function (x) { return x / Z; });
      });
      for (var a2 = 0; a2 < nf; a2++) D -= lam[a2] * t[a2];
      return { D: D, g: g, H: H };
    }
    var lam = names.map(function () { return 0; }), st = at(lam), it2 = 0;
    for (; it2 < 200; it2++) {
      var gmax = Math.max.apply(null, st.g.map(Math.abs));
      if (gmax < 1e-9) break;
      // Levenberg damping: the features overlap (Voice 1 and the most turns coincide in some versions)
      var mu = 1e-6 + 1e-3 * gmax, A = st.H.map(function (r, i) { return r.map(function (x, j) { return x + (i === j ? mu : 0); }); });
      var step = linSolve(A, st.g.map(function (x) { return -x; }));
      if (!step) break;
      var h = 1, nxt = null;
      for (var ls = 0; ls < 30; ls++, h /= 2) {
        var cand = lam.map(function (x, i) { return Math.max(-12, Math.min(12, x + h * step[i])); }), sc = at(cand);
        if (sc.D < st.D - 1e-15) { nxt = { lam: cand, st: sc }; break; }
      }
      if (!nxt) break;
      lam = nxt.lam; st = nxt.st;
    }
    st = at(lam);                                   // leaves each item's x at the solution
    items.forEach(function (x) { x.q.vx = x.x.slice(); });
    var got = {};
    names.forEach(function (nm, i) { got[nm] = Math.round((st.g[i] + t[i]) * 10000) / 10000; });
    return { names: names, lam: lam, got: got, resid: Math.max.apply(null, st.g.map(Math.abs)), iters: it2 };
  }
  /** Per class, what each listener's shortcut gets as the solved versions are played (fractions of trials):
      {voice: [P(Voice j)], last, longest, most}. */
  function balance(list) {
    var R = list.reduce(function (a, e) { return Math.max(a, e.talkers); }, 2), out = { voice: [], last: 0, longest: 0, most: 0 }, j;
    for (j = 0; j < R; j++) out.voice.push(0);
    list.forEach(function (e) {
      e.qs.forEach(function (q) {
        var w = 1 / (list.length * e.qs.length);
        q.vs.forEach(function (v, i) {
          var x = w * q.vx[i];
          out.voice[v.order.indexOf(q.role)] += x;
          if (v.last === q.role) out.last += x;
          if (v.longest.indexOf(q.role) >= 0) out.longest += x / v.longest.length;
          if (v.most.indexOf(q.role) >= 0) out.most += x / v.most.length;
        });
      });
    });
    return out;
  }
  /* ---- R14 c: has this player heard the exchange before? ----
     flow notes every answered trial under meta.itemKey ('conv:' + the exchange's id) and every listen-only item under
     its words (the transcript of the part played) in the learner's `items` record (items/common.js, A3). */
  function itemKey(e) { return 'conv:' + e.id; }
  /** The words of turns s … n − 1 − c, each turn with its voice ("Voice 1: …"; Voice 1 speaks first in that part). */
  function transcript(e, s, c) {
    var sp = speakers(e, s, c);
    return e.turns.slice(s || 0, e.turns.length - (c || 0)).map(function (t) { return VOICE[sp.indexOf(t.role)] + ': ' + t.text; }).join(' ');
  }
  function hashes(e) { return e.hs || (e.hs = [C().itemHash(itemKey(e))].concat(e.vers.map(function (v) { return C().itemHash(norm(transcript(e, v.s, v.c))); }))); }
  function seenOf(ctx, e) { var lr = ctx && ctx.learner && ctx.learner.state ? ctx.learner : null; return lr ? C().itemSeen(lr, EX, hashes(e)) : null; }
  function heard(ctx, e) { return !!seenOf(ctx, e); }
  /* 1.3 P8: does a talk count today? {id: {ok, ret: days since it was last heard or null, k, c, due: the day it may count
     again, since: enough others heard since}} over the scored talks this build carries. An unheard one counts; a heard one
     when its wait is over (items/common.js WAIT) and WAIT.share of the talks were heard after it. */
  function memory(ctx, now) {
    var Cm = C(), list = content().list, lr = ctx && ctx.learner && ctx.learner.state ? ctx.learner : null, out = {}, ks = [];
    var need = Math.ceil(Cm.WAIT.share * list.length - 1e-9), day = lr ? Cm.today(lr, now) : 0;
    list.forEach(function (e) { var s = lr ? Cm.itemSeen(lr, EX, hashes(e)) : null; out[e.id] = s ? { k: s.k, c: s.c, ret: Math.max(0, day - s.d), due: Cm.dueDay(s) } : { ok: true, ret: null, c: 0, k: 0 }; if (s) ks.push(s.k); });
    ks.sort(function (a, b) { return b - a; });
    list.forEach(function (e) { var x = out[e.id]; if (x.ok) return; var after = 0; while (after < ks.length && ks[after] > x.k) after++; x.since = after >= need; x.ok = x.since && day >= x.due; });
    return out;
  }


  /** 1.3 P8: how many scored talks count today, in the packs a set would play with (opts.packs 'present': only talks whose
      every turn is in now; else every pack this build carries, because the shell loads them before the set). */
  function freshCount(now, opts) {
    var m = memory({ learner: E.lrOf(opts.learner) }, now);
    return playable(opts.packs).filter(function (e) { return m[e.id].ok; }).length;
  }
  function playable(packs) {
    var k = content(), ok = packs === 'present' && I.data && I.data.packTest ? I.data.packTest() : null;
    return !ok ? k.list : k.list.filter(function (e) { return e.turns.every(function (t) { return ok((k.man[t.clip] || {}).pack || ''); }); });
  }
  /** When at least opts.n (5) talks count: now, the start of a later day, or null when that hangs on talks still to be heard. */
  function freshFrom(now, opts) {
    var n = opts.n || 5, m = memory({ learner: E.lrOf(opts.learner) }, now), have = 0, later = [];
    playable(opts.packs).forEach(function (e) { var x = m[e.id]; if (x.ok) have++; else if (x.since) later.push(x.due); });
    if (have >= n) return now;
    later.sort(function (a, b) { return a - b; });
    if (have + later.length < n) return null;
    var d = new Date(later[n - have - 1] * 864e5);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
  }

  /* ---- which exchange, question and version (A3 least-heard-first; R13 item memory) ---- */
  var GOLD = 0.6180339887498949, ORD = {}, ORD_N = 0, NEAR = 6;
  function unit(s) { return (ES.core.hash(String(s)) % 1000003) / 1000003; }
  /** The class's exchange ids in pass p for this player: a fresh order each pass, whose first six never include one of
      the last six of the pass before (no exchange comes back within six trials of the class). */
  function passOrder(seedKey, cls, list, p) {
    var key = seedKey + '|' + cls + '|' + list.length, a = ORD[key];
    if (!a) { if (++ORD_N > 64) { ORD = {}; ORD_N = 1; } a = ORD[key] = []; }
    p = Math.min(p, 2000);
    while (a.length <= p) {
      var q = a.length, perm = C().shuffle(ES.core.rng('conv-order:' + key + ':' + q), list.map(function (e) { return e.id; }));
      if (q > 0) {
        var recent = a[q - 1].slice(-NEAR), head = perm.filter(function (id) { return recent.indexOf(id) < 0; }).slice(0, NEAR);
        perm = head.concat(perm.filter(function (id) { return head.indexOf(id) < 0; }));
      }
      a.push(perm);
    }
    return a[p];
  }
  /** The version of question q at u ∈ [0, 1) by its solved distribution. */
  function versionAt(q, u) { var acc = 0; for (var i = 0; i < q.vs.length; i++) { acc += q.vx[i]; if (u < acc) return q.vs[i]; } return q.vs[q.vs.length - 1]; }
  /** The exchange's p-th hearing for this player: its questions in a fixed rotation (a return asks another question
      while one is left; two returns in a row never ask the same), the version by a low-discrepancy draw over that
      question's own rounds (when it comes back, another part of the exchange is heard where its distribution allows). */
  function itemAt(e, seedKey, p) {
    var ord = C().shuffle(ES.core.rng('conv-q:' + seedKey + ':' + e.id), e.qs.map(function (q, i) { return i; }));
    var q = e.qs[ord[p % ord.length]], round = Math.floor(p / ord.length), u = unit(seedKey + ':v:' + e.id + ':' + q.id) + round * GOLD;
    var v = versionAt(q, u - Math.floor(u));
    return { e: e, q: q, s: v.s, c: v.c, key: v.key };
  }
  function choose(rng, k, cls, setting, ctx, memo) {
    var list = k.byClass[cls], used = memo.convUsed || [], lr = ctx.learner && ctx.learner.state ? ctx.learner : null;
    if (ctx.tutorial) return chooseTutorial(rng, k, ctx.force || {});
    // a listen-only block plays the class's practice-only exchanges (never scored, R17 amended) and replays exchanges
    // this player has heard before where it can (their questions are memory-possible already), so it does not spend
    // the ones still unheard (R14 c)
    if (setting.listen) {
      var open = list.filter(function (x) { return used.indexOf(x.id) < 0; }), old = lr ? open.filter(function (x) { return heard(ctx, x); }) : [];
      var spare = (k.practiceByClass[cls] || []).filter(function (x) { return used.indexOf(x.id) < 0; }).concat(old);
      if (spare.length) {
        var eo = C().pick(C().itemRng(rng), spare), qo = C().pick(rng.fork('q'), eo.qs.length ? eo.qs : eo.practice), vo = versionAt(qo, rng.fork('version').next());
        return { e: eo, q: qo, s: vo.s, c: vo.c, key: vo.key };
      }
    }
    // least-heard-first inside a set (a yardstick's trials share no set and carry no count, so they draw at random)
    if (lr && lr.state.cond && !setting.listen && !setting.yardstick && !ctx.yardstick) {
      // 1.3 P8: talks never heard first, then those that count again, the longest heard first; the rest only when nothing in the class counts
      var mem = memory(ctx), left = list.filter(function (e) { return used.indexOf(e.id) < 0 && mem[e.id] && mem[e.id].ok; }), unheard = left.filter(function (e) { return mem[e.id].ret === null; });
      var tier = unheard.length ? unheard : left.sort(function (a, b) { return mem[a.id].k - mem[b.id].k; }).slice(0, NEAR), only = {};
      tier.forEach(function (e) { only[e.id] = 1; });
      var seedKey = String(ctx.playerSeed || lr.state.seed || 'p'), n = ((lr.state.cond[EX + ':' + cls]) || {}).n || 0, L = list.length;
      for (var j = 0; j < 2 * L; j++) {
        var pos = n + j, p = Math.floor(pos / L), id = passOrder(seedKey, cls, list, p)[pos % L];
        if (used.indexOf(id) >= 0 || (tier.length && !only[id])) continue;              // already played (or failed) in this set
        var it = itemAt(k.byId[id], seedKey, Math.max(p, (mem[id] || {}).c || 0));        // a return asks another question
        it.cursor = { pass: p, pos: pos };
        return it;
      }
    }
    var fresh = list.filter(function (x) { return used.indexOf(x.id) < 0; }), e = C().pick(C().itemRng(rng), fresh.length ? fresh : list), q = C().pick(rng.fork('q'), e.qs);
    var v = versionAt(q, rng.fork('version').next());
    return { e: e, q: q, s: v.s, c: v.c, key: v.key };
  }
  // Tutorials: the tutorial-only exchanges (k.tut; before the content marks any, the shortest two-talker exchanges of a
  // woman and a man), heard whole, the voice the step asks for (Voice 1 = role 0). The example (force.example) takes a
  // question that can show every kind of option (said, sound-alike, neither); the last four tutorial exchanges are left
  // out while others remain (Try again brings a new conversation where there is one).
  var TUT = [];
  function kindsOf(e, q) {
    var said = {}; e.turns.forEach(function (t) { t.words.forEach(function (w) { said[w] = 1; }); });
    var k = { context: 0, neighbour: 0, random: 0 };
    q.wrong.forEach(function (w) { var b = norm(w); k[said[b] ? 'context' : q.alike.indexOf(b) >= 0 ? 'neighbour' : 'random']++; });
    return k;
  }
  function chooseTutorial(rng, k, force) {
    var list = k.tut;
    if (!list.length) {
      var two = (k.byClass.mixed || []).length ? k.byClass.mixed : k.list.filter(function (e) { return e.talkers === 2; });
      list = (two.length ? two : k.list).slice().sort(function (a, b) { return a.dur - b.dur || (a.id < b.id ? -1 : 1); }).slice(0, 12);
    }
    var all = [];
    list.forEach(function (e) { e.qs.forEach(function (q) { if (typeof force.role !== 'number' || q.role === force.role) all.push({ e: e, q: q, s: 0, c: 0, key: 'full' }); }); });
    if (!all.length) list.forEach(function (e) { e.qs.forEach(function (q) { all.push({ e: e, q: q, s: 0, c: 0, key: 'full' }); }); });
    var every = function (c) { var n = kindsOf(c.e, c.q); return n.context && n.neighbour && n.random; };
    var order = force.example ? [all.filter(every), all] : [all.filter(function (c) { return !every(c); }), all];
    var fresh = order.map(function (a) { return a.filter(function (c) { return TUT.indexOf(c.e.id) < 0; }); }).filter(function (a) { return a.length; })[0];
    var c = C().pick(rng, fresh || order.filter(function (a) { return a.length; })[0]);
    TUT = [c.e.id].concat(TUT.filter(function (id) { return id !== c.e.id; })).slice(0, 4);
    if (force.example) c.mix = true;
    return c;
  }
  /** R14 c: when no talk of the class the dials name counts for this player today, the nearest class that has one (the
      same number of talkers first, then the closest similarity, the easier side on a tie), so talks that count keep
      coming; unchanged without a player, for listen-only, yardstick and tutorial trials, and when none counts. */
  function steer(k, cf, setting, ctx, relaxed) {
    var lr = ctx.learner && ctx.learner.state ? ctx.learner : null;
    if (!lr || ctx.tutorial || setting.listen || setting.yardstick || ctx.yardstick) return cf;
    var mem = memory(ctx), open = function (cls) { return (k.byClass[cls] || []).some(function (e) { return mem[e.id] && mem[e.id].ok; }); };
    if (open(cf.cls)) return cf;
    var n0 = cf.talkers ? 3 : 2, cand = [];
    [n0, n0 === 2 ? 3 : 2].forEach(function (n, side) {
      CLASSES[n].forEach(function (cls, j) { cand.push({ cls: cls, talkers: n === 3 ? 1 : 0, similar: j, d: side * 10 + Math.abs(j - cf.similar) + (j > cf.similar ? 0.5 : 0) }); });
    });
    cand.sort(function (a, b) { return a.d - b.d; });
    for (var i = 0; i < cand.length; i++) if (cand[i].cls !== cf.cls && open(cand[i].cls)) { relaxed.push('talks that count in another class'); return cand[i]; }
    return cf;
  }
  function classFor(k, tk, sim, relaxed) {
    var n = tk >= 1 ? 3 : 2, list = CLASSES[n], j;
    for (j = Math.min(sim, list.length - 1); j >= 0; j--) if ((k.byClass[list[j]] || []).length) return { cls: list[j], talkers: tk >= 1 ? 1 : 0, similar: j };
    var other = CLASSES[n === 2 ? 3 : 2];
    for (j = Math.min(sim, other.length - 1); j >= 0; j--) if ((k.byClass[other[j]] || []).length) { relaxed.push('other talker count'); return { cls: other[j], talkers: n === 2 ? 1 : 0, similar: j }; }
    var any = k.list[0];
    relaxed.push('any class');
    return { cls: any.cls, talkers: any.talkers === 3 ? 1 : 0, similar: Math.max(0, CLASSES[any.talkers].indexOf(any.cls)) };
  }

  /* ---- answer slots ---- */
  var VOICE = ['Voice 1', 'Voice 2', 'Voice 3'];
  var NOPT = 4;
  /** The gist question's slot (R17): the answer and three of its written wrong options, those said in what was played
      first (said: {word: 1}); opts.mix (the tutorial's example) shows one of each kind where it can. */
  function gistSlot(rng, q, said, opts) {
    var kind = function (w) { var b = norm(w); return said[b] ? 'context' : q.alike.indexOf(b) >= 0 ? 'neighbour' : 'random'; };
    var groups = { context: [], neighbour: [], random: [] };
    q.wrong.forEach(function (w) { groups[kind(w)].push(w); });
    ['context', 'neighbour', 'random'].forEach(function (g) { groups[g] = C().shuffle(rng.fork('w-' + g), groups[g]); });
    var pick = [];
    if (opts && opts.mix) ['context', 'neighbour', 'random'].forEach(function (g) { if (groups[g].length) pick.push(groups[g].shift()); });
    groups.context.concat(C().shuffle(rng.fork('w-rest'), groups.neighbour.concat(groups.random))).forEach(function (w) { if (pick.length < NOPT - 1) pick.push(w); });
    var foils = {}, src = {};
    pick.forEach(function (w) { foils[w] = kind(w); src[w] = 'written'; });
    var res = { label: q.q, options: C().shuffle(rng, [q.answer].concat(pick)), answer: q.answer, foils: foils, src: src, ask: 'gist', q: q.id };
    // every written option is a candidate for this question: R15's typed scorer calls a second one on a line a hedge
    try { Object.defineProperty(res, 'pool', { value: [q.answer].concat(q.wrong), enumerable: false, configurable: true, writable: true }); } catch (e) { /* frozen */ }
    return res;
  }
  function whoSlot(n, voice, q) {
    var opts = VOICE.slice(0, n), foils = {};
    opts.forEach(function (o, i) { if (i !== voice) foils[o] = 'talker'; });
    return { label: 'Who said it?', options: opts, answer: opts[voice], foils: foils, src: {}, ask: 'who', q: q.id };
  }

  I.convPick = { content: content, speakers: speakers, asked: asked, balance: balance, solve: solve, wrongOf: wrongOf, kindsOf: kindsOf,
    passOrder: passOrder, itemAt: itemAt, versionAt: versionAt, choose: choose, classFor: classFor, steer: steer, gistSlot: gistSlot, whoSlot: whoSlot,
    heard: heard, memory: memory, seenOf: seenOf, freshCount: freshCount, freshFrom: freshFrom, playable: playable, itemKey: itemKey, transcript: transcript, CLASSES: CLASSES, VOICE: VOICE, VERSIONS: VERSIONS, MIN_TURNS: MIN_TURNS, FEATS: FEATS };
})(typeof window !== 'undefined' ? window : globalThis);
