/* Earshot engine — Conversation's material and choices (PLAN-v1.1 D7; split from js/engine/items/conversation.js,
   which holds the dials, the registration and the trial): the exchanges by talker class, the balance of who says the
   answer, least-heard-first choice (A3) and the answer slots. Loads before conversation.js and is read by it at call
   time only (ES.engine.items.convPick).
   Items (A3): per player and talker class the exchanges come least-heard-first, a full cycle through the class before
   any returns (the cycle index is the learner's per-condition count, state.cond); a returning exchange mostly asks
   another of its questions.
   Who said it: the voices are numbered in the order they speak in what the player hears ("Voice 1" speaks first). The
   scripts give one voice more of the asked words, so every voice is made the answer equally often: with two talkers a
   share of trials, solved per class, is overheard from the second turn (the other talker then speaks first), which
   keeps every answer word of the class right equally often; with three talkers (one turn's shift cannot remap them
   enough) each question is scaled by its talker's factor. "Always pick Voice 1" stays at chance.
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
  var SKIP_MAX = 0.6, K = null;
  function content() {
    var D = ES.data || {}, V = D.vocab || {}, man = (D.manifest && D.manifest.clips) || {}, vd = D.voices || {}, P = D.phon || null;
    if (K && K.man === man && K.V === V && K.P === P) return K;
    var k = { man: man, V: V, P: P, byClass: {}, list: [], byId: {}, nb: {}, skip: {}, roles: {}, dist: {}, all: null };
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
      // overheard from the second turn only when every talker still speaks and a question is still asked
      e.skippable = speakers(e, 1).length === n && asked(e, 1).length > 0;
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
      var n = {};
      k.byClass[cls].forEach(function (e) { e.qs.forEach(function (q) { var a = norm(q.answer); n[a] = (n[a] || 0) + 1; }); });
      k.byClass[cls].forEach(function (e) { e.qs.forEach(function (q) { q.dup = n[norm(q.answer)]; }); });
    });
    // two talkers: the share overheard from the second turn balances the voices; three: role factors on the questions
    // (moving three voices round by one turn does not change who opens enough)
    Object.keys(k.byClass).forEach(function (cls) {
      var list = k.byClass[cls], three = list.some(function (e) { return e.talkers === 3; });
      k.skip[cls] = three ? 0 : skipRate(list);
      k.roles[cls] = three ? fitRoles(list) : null;
      k.dist[cls] = classDist(list, k.skip[cls], k.roles[cls]);
    });
    k.all = classDist(k.list, 0, null);
    K = k;
    return K;
  }
  /** Roles in the order they speak from turn `skip` on (Voice 1 = the first of them). */
  function speakers(e, skip) { var out = []; e.turns.slice(skip).forEach(function (t) { if (out.indexOf(t.role) < 0) out.push(t.role); }); return out; }
  function asked(e, skip) { return skip ? e.qs.filter(function (q) { return q.turn >= skip; }) : e.qs; }
  function skipOf(k, e) { return e.skippable ? k.skip[e.cls] || 0 : 0; }
  function versionsOf(k, e) { return versions(e, skipOf(k, e), k.roles[e.cls]); }
  /** The two versions of an exchange at share s: {skip, share, qs, w}. The full version asks its first-turn questions
      more often (an overheard version cannot ask them), so each question keeps its share of the exchange overall; f
      (three talkers) scales each question by its talker's factor. */
  function versions(e, s, f) {
    var se = e.skippable ? s : 0, Q = e.qs, Q1 = asked(e, 1);
    var norm1 = function (w) { var z = w.reduce(function (a, x) { return a + x; }, 0); return w.map(function (x) { return z ? x / z : 1 / w.length; }); };
    // each question's share of the exchange: its talker's factor, divided by how many questions of the class share its
    // answer (every answer word of a class is then right equally often)
    var g = function (q) { return (f ? f[q.role] || 1 : 1) / (q.dup || 1); }, t = norm1(Q.map(g)), w1 = se ? norm1(Q1.map(g)) : null;
    var w0 = Q.map(function (q, i) { var j = Q1.indexOf(q); return Math.max(0, t[i] - (se && j >= 0 ? se * w1[j] : 0)) / (1 - se); });
    var out = [{ skip: 0, share: 1 - se, qs: Q, w: norm1(w0) }];
    if (se) out.push({ skip: 1, share: se, qs: Q1, w: w1 });
    return out;
  }
  /** Role factors (iterative proportional fitting) that make every voice the answer equally often, heard from the start. */
  function fitRoles(list) {
    var f = [1, 1, 1];
    for (var it = 0; it < 400; it++) {
      var m = whoDist(list, 0, f), moved = 0;
      f = f.map(function (x, j) { if (!m[j]) return x; var nx = x / m.length / m[j]; moved = Math.max(moved, Math.abs(nx - x)); return nx; });
      if (moved < 1e-10) break;
    }
    return f;
  }
  // P(Voice j is the answer) in a class when a share s of its trials is overheard from the second turn
  function whoDist(list, s, f) {
    var R = list.reduce(function (a, e) { return Math.max(a, e.talkers); }, 2), m = [];
    for (var j = 0; j < R; j++) m.push(0);
    list.forEach(function (e) {
      versions(e, s, f).forEach(function (v) { var sp = speakers(e, v.skip); v.qs.forEach(function (q, i) { m[sp.indexOf(q.role)] += v.share * v.w[i] / list.length; }); });
    });
    return m;
  }
  /** The share (0 … SKIP_MAX, in steps of 0.01) that brings each voice closest to an equal share of the answers. */
  function skipRate(list) {
    var best = 0, dev = Infinity;
    for (var i = 0; i <= SKIP_MAX * 100 + 1e-9; i++) {
      var m = whoDist(list, i / 100), d = Math.max.apply(null, m.map(function (x) { return Math.abs(x - 1 / m.length); }));
      if (d < dev - 1e-9) { dev = d; best = i / 100; }
    }
    return best;
  }
  /* The answers of a class and how often each is asked. Options come from this pool and follow this distribution: a
     player held in one class hears only its answers, so a foil from another class would be an option never seen as
     right (ST-02); and with every answer word of a two-talker class right equally often, the other question's answer,
     the context foil, is no rarer an answer than the right one (a frequency responder stays at chance). */
  function classDist(list, s, f) {
    var p = {}, pool = [], cum = [], acc = 0;
    list.forEach(function (e) {
      versions(e, s, f).forEach(function (v) {
        v.qs.forEach(function (q, i) { var a = norm(q.answer); if (p[a] === undefined) { p[a] = 0; pool.push(q.answer); } p[a] += v.share * v.w[i] / list.length; });
      });
    });
    pool.forEach(function (a) { acc += p[norm(a)]; cum.push(acc); });
    return { pool: pool, freq: p, draw: function (r) { var u = r.next() * acc; for (var i = 0; i < cum.length; i++) if (u < cum[i]) return pool[i]; return pool[pool.length - 1]; } };
  }
  // a sound-alike partner of the same length in pool d (slot() pairs only same-length words)
  function hasTwin(k, d, w) {
    var a = norm(w), P = k.P && k.P.nb ? k.P.nb[a] || [] : [];
    return Object.keys(k.nb[a] || {}).concat(P).some(function (x) { var b = norm(x); return b !== a && b.length === a.length && d.freq[b] !== undefined; });
  }

  /* ---- which exchange and question (A3 least-heard-first) ---- */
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
  /** On the exchange's p-th return: overheard from the second turn or not (a low-discrepancy draw at the class share),
      then a low-discrepancy draw by that version's question weights, so a return mostly asks another question. */
  function versionAt(k, e, seedKey, p) {
    var vs = versionsOf(k, e), s = vs.length > 1 ? vs[1].share : 0, u0 = unit(seedKey + ':' + e.id);
    var at = function (pp) { var u = u0 + pp * GOLD; u -= Math.floor(u); return u < s ? 1 : 0; };
    var sk = at(p), c = 0, v = vs[sk] || vs[0], acc = 0;
    for (var pp = 0; pp < p; pp++) if (at(pp) === sk) c++;
    var u = unit(seedKey + ':q:' + e.id + ':' + sk) + c * GOLD; u -= Math.floor(u);
    for (var i = 0; i < v.qs.length; i++) { acc += v.w[i]; if (u < acc) return { e: e, skip: v.skip, q: v.qs[i] }; }
    return { e: e, skip: v.skip, q: v.qs[v.qs.length - 1] };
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
        var v = versionAt(k, k.byId[id], seedKey, p);
        v.cursor = { pass: p, pos: pos };
        return v;
      }
    }
    var fresh = list.filter(function (x) { return used.indexOf(x.id) < 0; }), e = C().pick(rng, fresh.length ? fresh : list);
    var vs = versionsOf(k, e), v = vs.length > 1 && rng.next() < vs[1].share ? vs[1] : vs[0];
    return { e: e, skip: v.skip, q: C().weighted(rng, v.qs, v.w) };
  }
  // Tutorials: the shortest two-talker exchanges of a woman and a man, heard from the start, the voice the step asks for
  // (Voice 1 = role 0). The example (force.example) prefers a question whose answer and another said word both have a
  // sound-alike, so it shows every kind of option; practice steps take other exchanges, and the last four tutorial
  // exchanges are left out while others remain (Try again brings a new conversation). Options from every class (k.all).
  var TUT = [];
  function chooseTutorial(rng, k, force) {
    var two = (k.byClass.mixed || []).length ? k.byClass.mixed : k.list.filter(function (e) { return e.talkers === 2; });
    var list = (two.length ? two : k.list).slice().sort(function (a, b) { return a.dur - b.dur || (a.id < b.id ? -1 : 1); }).slice(0, 12), all = [];
    list.forEach(function (e) { e.qs.forEach(function (q) { if (typeof force.role !== 'number' || q.role === force.role) all.push({ e: e, q: q, skip: 0 }); }); });
    if (!all.length) list.forEach(function (e) { e.qs.forEach(function (q) { all.push({ e: e, q: q, skip: 0 }); }); });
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

  I.convPick = { content: content, speakers: speakers, asked: asked, versions: versions, versionsOf: versionsOf, whoDist: whoDist, fitRoles: fitRoles,
    skipRate: skipRate, classDist: classDist, hasTwin: hasTwin, passOrder: passOrder, versionAt: versionAt, choose: choose, classFor: classFor,
    gistSlot: gistSlot, whoSlot: whoSlot, CLASSES: CLASSES, VOICE: VOICE };
})(typeof window !== 'undefined' ? window : globalThis);
