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
   Options (the house rule of items/common.js; Repair's review ST-02): every option is the answer of some question of
   the same talker class (the answers a player held in that class hears), drawn as often as it is asked; sound-alike
   pairs only among those answers (the authored foils and data/phon.js); a 'context' foil is a word said in what was
   played that does not answer this question (a binding error); words of the question, homophones and other forms of
   the answer are never options. */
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
  var MIN_TURNS = 3, K = null;
  function content() {
    var D = ES.data || {}, V = D.vocab || {}, man = (D.manifest && D.manifest.clips) || {}, vd = D.voices || {}, P = D.phon || null;
    if (K && K.man === man && K.V === V && K.P === P) return K;
    var k = { man: man, V: V, P: P, byClass: {}, list: [], byId: {}, nb: {}, dist: {}, fit: {}, all: null };
    (V.conversations || []).forEach(function (cv) {
      if (!cv || !cv.id || !Array.isArray(cv.turns) || !cv.turns.length || !Array.isArray(cv.questions)) return;
      var turns = [], ok = true, vby = {};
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
        return t && t.role === +q.role && w >= 0 && q.q ? { id: String(q.id), q: String(q.q), answer: String(q.answer), role: t.role, turn: t.i, word: w, foils: (q.foils || []).slice() } : null;
      }).filter(Boolean);
      if (!qs.length) return;
      var cls = String(cv.pair || (n === 3 ? 'mixed3' : 'mixed')), voices = [];
      for (var r = 0; r < n; r++) voices.push(vby[r]);
      var e = { id: String(cv.id), cls: cls, talkers: n, topic: String(cv.topic || ''), f0gap: num(cv.f0gap), voices: voices, turns: turns, qs: qs,
        dur: turns.reduce(function (a, t) { return a + t.dur; }, 0) };
      e.vers = VERSIONS.map(function (v) { return versionOf(e, v); }).filter(Boolean);
      // each question with the versions that still play its turn (the whole exchange always does)
      qs.forEach(function (q) { q.vs = e.vers.filter(function (v) { return q.turn >= v.s && q.turn < turns.length - v.c; }); q.vx = q.vs.map(function () { return 1 / q.vs.length; }); });
      k.list.push(e); k.byId[e.id] = e; (k.byClass[cls] = k.byClass[cls] || []).push(e);
    });
    // authored sound-alikes, both ways (slot() adds data/phon.js neighbours and keeps only words of the pool)
    k.list.forEach(function (e) {
      e.qs.forEach(function (q) {
        var a = norm(q.answer);
        q.foils.forEach(function (f) { var b = norm(f); if (!b || b === a) return; (k.nb[a] = k.nb[a] || {})[b] = 1; (k.nb[b] = k.nb[b] || {})[a] = 1; });
      });
    });
    Object.keys(k.byClass).forEach(function (cls) {
      var list = k.byClass[cls];
      k.fit[cls] = solve(list, list.reduce(function (a, e) { return Math.max(a, e.talkers); }, 2));
      k.dist[cls] = classDist(list);
    });
    k.all = classDist(k.list);
    K = k;
    return K;
  }
  /** A version of exchange e (turns s … n − 1 − c) with what a listener can tell from it: the voices in the order they
      speak, the last speaker, the talkers with the most speech (time from first to last word) and the most turns; null
      when it is too short or a talker never speaks. */
  function versionOf(e, v) {
    var played = e.turns.slice(v.s, e.turns.length - v.c), order = [], time = {}, cnt = {};
    if (played.length < MIN_TURNS) return null;
    played.forEach(function (t) {
      if (order.indexOf(t.role) < 0) order.push(t.role);
      time[t.role] = (time[t.role] || 0) + Math.max(0, t.off - t.on); cnt[t.role] = (cnt[t.role] || 0) + 1;
    });
    if (order.length !== e.talkers) return null;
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
  /* The answers of a class and how often each is asked (every exchange of a class as often, every question of an
     exchange as often). Options come from this pool and follow this distribution: a player held in one class hears only
     its answers, so a foil from another class would be an option never seen as right (ST-02), and drawing the foils as
     often as their words are asked keeps a frequency responder at chance. */
  function classDist(list) {
    var p = {}, pool = [], cum = [], acc = 0;
    list.forEach(function (e) {
      e.qs.forEach(function (q) { var a = norm(q.answer); if (p[a] === undefined) { p[a] = 0; pool.push(q.answer); } p[a] += 1 / (list.length * e.qs.length); });
    });
    pool.forEach(function (a) { acc += p[norm(a)]; cum.push(acc); });
    return { pool: pool, freq: p, draw: function (r) { var u = r.next() * acc; for (var i = 0; i < cum.length; i++) if (u < cum[i]) return pool[i]; return pool[pool.length - 1]; } };
  }
  // a sound-alike partner of the same length in pool d (slot() pairs only same-length words)
  function hasTwin(k, d, w) {
    var a = norm(w), P = k.P && k.P.nb ? k.P.nb[a] || [] : [];
    return Object.keys(k.nb[a] || {}).concat(P).some(function (x) { var b = norm(x); return b !== a && b.length === a.length && d.freq[b] !== undefined; });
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
    // least-heard-first inside a set (a yardstick's trials share no set and carry no count, so they draw at random)
    if (lr && lr.state.cond && !setting.listen && !setting.yardstick && !ctx.yardstick) {
      var seedKey = String(ctx.playerSeed || lr.state.seed || 'p'), n = ((lr.state.cond[EX + ':' + cls]) || {}).n || 0, L = list.length;
      for (var j = 0; j < 2 * L; j++) {
        var pos = n + j, p = Math.floor(pos / L), id = passOrder(seedKey, cls, list, p)[pos % L];
        if (used.indexOf(id) >= 0) continue;              // already played (or failed) in this set
        var it = itemAt(k.byId[id], seedKey, p);
        it.cursor = { pass: p, pos: pos };
        return it;
      }
    }
    var fresh = list.filter(function (x) { return used.indexOf(x.id) < 0; }), e = C().pick(rng, fresh.length ? fresh : list), q = C().pick(rng.fork('q'), e.qs);
    var v = versionAt(q, rng.fork('version').next());
    return { e: e, q: q, s: v.s, c: v.c, key: v.key };
  }
  // Tutorials: the shortest two-talker exchanges of a woman and a man, heard from the start, the voice the step asks for
  // (Voice 1 = role 0). The example (force.example) prefers a question whose answer and another said word both have a
  // sound-alike, so it shows every kind of option; practice steps take other exchanges, and the last four tutorial
  // exchanges are left out while others remain (Try again brings a new conversation). Options from every class (k.all).
  var TUT = [];
  function chooseTutorial(rng, k, force) {
    var two = (k.byClass.mixed || []).length ? k.byClass.mixed : k.list.filter(function (e) { return e.talkers === 2; });
    var list = (two.length ? two : k.list).slice().sort(function (a, b) { return a.dur - b.dur || (a.id < b.id ? -1 : 1); }).slice(0, 12), all = [];
    list.forEach(function (e) { e.qs.forEach(function (q) { if (typeof force.role !== 'number' || q.role === force.role) all.push({ e: e, q: q, s: 0, c: 0, key: 'full' }); }); });
    if (!all.length) list.forEach(function (e) { e.qs.forEach(function (q) { all.push({ e: e, q: q, s: 0, c: 0, key: 'full' }); }); });
    var twin = function (c) { return hasTwin(k, k.all, c.q.answer); };
    var paired = function (c) { return twin(c) && c.e.turns.some(function (t) { return t.words.some(function (w) { return w !== norm(c.q.answer) && k.all.freq[w] !== undefined && hasTwin(k, k.all, w); }); }); };
    var not = function (f) { return function (c) { return !f(c); }; };
    var order = force.example ? [all.filter(paired), all.filter(twin), all] : [all.filter(twin).filter(not(paired)), all.filter(not(paired)), all];
    var fresh = order.map(function (a) { return a.filter(function (c) { return TUT.indexOf(c.e.id) < 0; }); }).filter(function (a) { return a.length; })[0];
    var c = C().pick(rng, fresh || order.filter(function (a) { return a.length; })[0]);
    TUT = [c.e.id].concat(TUT.filter(function (id) { return id !== c.e.id; })).slice(0, 4);
    return c;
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
  // phonemes from data/phon.js (letters when a word has none) and their normalised edit distance
  function phones(w) { var P = ES.data && ES.data.phon && ES.data.phon.pron, p = P && P[norm(w)]; return p ? String(p).split(' ') : norm(w).split(''); }
  function pdist(x, y) {
    var a = phones(x), b = phones(y), d = [], i, j;
    for (i = 0; i <= a.length; i++) d.push([i]);
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length] / Math.max(1, a.length, b.length);
  }
  var NEAR_WORD = 0.75;
  function gistSlot(rng, k, d, q, said, pairs) {
    var a = norm(q.answer), P = ES.data && ES.data.phon || {}, avoid = norm(q.q).split(' '), nbA = (P.nb && P.nb[a] || []).map(norm).concat(Object.keys(k.nb[a] || {}));
    [P.hom, P.homo, P.forms].forEach(function (m) { if (m && m[a]) avoid = avoid.concat(m[a]); });
    // said in what was played and an answer of the pool, but not the answer to this question: a binding foil, drawn as
    // often as it is asked (the right answer is too: a uniform pick made the context foil the rarer answer on average).
    // Said words that nearly sound like the answer are no context foils: next to the answer they made it the phonetic
    // centre of the options (the scripts put close words in one exchange). The other said words stay out of the
    // options. pairs (tutorials): a said word with a sound-alike of its own when there is one.
    var allSaid = d.pool.filter(function (w) { var b = norm(w); return said[b] && b !== a && avoid.indexOf(b) < 0; });
    var ctxW = allSaid.filter(function (w) { return nbA.indexOf(norm(w)) < 0 && pdist(w, a) > NEAR_WORD; });
    if (pairs && hasTwin(k, d, q.answer)) { var tw = allSaid.filter(function (w) { return hasTwin(k, d, w); }); if (tw.length) ctxW = tw; }
    var cw = ctxW.length ? C().weighted(rng.fork('context'), ctxW, ctxW.map(function (w) { return d.freq[norm(w)] || 0; })) : null;
    var o = { label: q.q, answer: q.answer, pool: d.pool, freq: d.freq, draw: d.draw, n: 4, context: cw ? [cw] : [],
      avoid: avoid.concat(allSaid.filter(function (w) { return w !== cw; })), neighbours: function (w) { return Object.keys(k.nb[norm(w)] || {}); } };
    // pairs or none: when the second pair's partner also sounds like the answer, the answer would sit between two
    // sound-alikes (the phonetic centre), so the options are drawn again (rare: about 3 in 1,000)
    var s = null;
    for (var t = 0; t < 4; t++) {
      if (t === 2) { o.context = []; o.avoid = o.avoid.concat(cw ? [cw] : []); }      // then without the context word,
      if (t === 3) o.avoid = o.avoid.concat(nbA);                                     // then with no sound-alike at all
      s = C().slot(t ? rng.fork('again' + t) : rng, o);
      if (Object.keys(s.foils).filter(function (f) { return s.foils[f] === 'neighbour'; }).length < 2) break;
    }
    s.ask = 'gist'; s.q = q.id;
    return s;
  }
  function whoSlot(n, voice, q) {
    var opts = VOICE.slice(0, n), foils = {};
    opts.forEach(function (o, i) { if (i !== voice) foils[o] = 'talker'; });
    return { label: 'Who said it?', options: opts, answer: opts[voice], foils: foils, src: {}, ask: 'who', q: q.id };
  }

  I.convPick = { content: content, speakers: speakers, asked: asked, balance: balance, solve: solve, classDist: classDist, hasTwin: hasTwin,
    passOrder: passOrder, itemAt: itemAt, versionAt: versionAt, choose: choose, classFor: classFor, gistSlot: gistSlot, whoSlot: whoSlot,
    CLASSES: CLASSES, VOICE: VOICE, VERSIONS: VERSIONS, MIN_TURNS: MIN_TURNS, FEATS: FEATS };
})(typeof window !== 'undefined' ? window : globalThis);
