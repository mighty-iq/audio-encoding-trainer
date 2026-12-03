/* Earshot engine — Conversation (PLAN-v1.1 D7; CONTRACTS-v1.1 §10; brief docs/dev/briefs/m6-conv.md). Two or three
   people take turns at a party (original scripted exchanges: vocab.conversations, 4–5 one-sentence turns, the cast's
   Kokoro and the Piper LibriTTS voices; docs/dev/STIMULI.md, 1.1 M6). After the exchange the player answers a gist
   question about what was said and says who said the answer (closed set below the top step); at the typed top step two
   gist questions are typed. Bet: following a conversation, switching attention from talker to talker as turns change
   (a talker switch between turns cost about 10 points of words and 7–9 of comprehension: Lin & Carlile 2015,
   docs/research/R3 §5; whether practice lowers that cost is untested: R3 §14 item 10).
   Dials, registered here at load (js/engine/dials.js is not edited): snr (speech vs the party noise), talkers (2 | 3),
   overlap (turn timing: clear pauses → overlaps of up to 0.5 s), similar (mixed → same sex → same sex, similar pitch;
   the last only with two talkers: a delivery limit), and D9's live swell and pace once their kind has entered
   (stage.js). Every voice gets the always-on floor (A1); the noise is a fresh mix each trial (A1, items/data.js).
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
  function X() { return I.data; }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function logit(p) { return Math.log(p / (1 - p)); }
  function norm(t) { return C().norm(t); }

  /* ---- dials (D7). overlap: the gap from one turn's last word to the next turn's first word, drawn per turn change
     within [lo, hi] s (negative: the next talker starts before the last one has finished); the steps are ours. */
  var OVERLAP = [{ lo: 0.5, hi: 0.9 }, { lo: 0.25, hi: 0.5 }, { lo: 0.05, hi: 0.25 }, { lo: -0.15, hi: 0.1 }, { lo: -0.3, hi: 0 }, { lo: -0.5, hi: -0.15 }];
  var OVERLAP_PH = ['clear pauses between turns', 'short pauses between turns', 'quick replies', 'turns overlapping now and then', 'turns often overlapping',
    'turns overlapping by up to 0.5 s'];
  function ord(id, label, unit, values, levels, o) {
    var d = { id: id, label: label, unit: unit, kind: 'ord', min: 0, max: values.length - 1, step: 1, dir: 1, start: 0, slope: o.slope, comfort: 0, margin: 0,
      levels: levels, values: values, prior: o.prior, drift: 0.035 };
    if (o.live) d.live = o.live;
    if (o.stressFrom !== undefined) d.stressFrom = o.stressFrom;
    return d;
  }
  // slope priors (logit per unit) are assumptions to be learned: sentences in babble ≈ 6 %/dB (R4's conversion: 0.25/dB)
  var DIALS = [
    { id: 'snr', label: 'Speech vs the party', unit: 'dB', kind: 'cont', min: -10, max: 25, step: 0.5, dir: -1, start: 15, comfort: 15, slope: 0.25,
      prior: { m: 2, s: 5 }, drift: 0.08, margin: 0 },
    ord('talkers', 'Voices talking', 'voices', [2, 3], ['2 voices', '3 voices'], { slope: 0.6, prior: { m: 1.5, s: 1 } }),
    ord('overlap', 'Turn-taking', '', OVERLAP, ['clear pauses', 'short pauses', 'quick replies', 'some overlap', 'frequent overlap', 'overlaps up to 0.5 s'],
      { slope: 0.3, prior: { m: 3.5, s: 1.5 } }),
    ord('similar', 'Voice similarity', '', [0, 1, 2], ['mixed voices', 'same-sex voices', 'same sex, similar pitch'], { slope: 0.5, prior: { m: 2, s: 1 } })
  ];
  // D9 live voices as in Echo (R13 §7.7: change during encoding costs most, so pace stops at ±35 %)
  var LIVE = [
    ord('swell', 'Loudness moves', 'dB', [0, 3, 6, 9, 12, 15], ['none', '3 dB', '6 dB', '9 dB', '12 dB', '15 dB'], { slope: 0.25, prior: { m: 3.5, s: 2 }, live: 'swell' }),
    ord('pace', 'Uneven pace', '%', [0, 0.2, 0.35], ['none', '±20 %', '±35 %'], { slope: 0.2, prior: { m: 3.5, s: 2 }, live: 'pace', stressFrom: 3 })
  ];
  // guessing floor per slot: 1/4 for the gist question, 1/k for who said it (B9: 1/(1 + other voices))
  var META = { gamma: 0.33, slots: 2, primary: 'snr', setTrials: 10, secPerTrial: 20,
    gammaOf: function (dl) { var k = Math.round(+((dl && dl.talkers) || 0)) >= 1 ? 3 : 2; return Math.round((0.25 + 1 / k) / 2 * 1000) / 1000; } };
  // with three talkers the content has mixed and same-sex classes only: "similar pitch" is a two-talker step
  var LIMITS = { 'conversation.similar': { at: function (dl) { return Math.round(+((dl && dl.talkers) || 0)) >= 1 ? 1 : null; }, any: function () { return null; } } };

  function dialDef(id) { var a = (E.dials && E.dials[EX]) || DIALS.concat(LIVE); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  // the dial in running text ("speech 6 dB over the party", "turns overlapping by up to 0.5 s")
  function phrase(id, v) {
    var d = dialDef(id);
    if (!d || v === undefined || v === null || typeof v !== 'number') return '';
    var li = d.kind === 'ord' ? clamp(Math.round(v), d.min, d.max) : null, m = Math.abs(Math.round(v * 2) / 2);
    if (d.live) return li === 0 ? (d.live === 'swell' ? 'a steady loudness' : 'a steady pace') : (d.live === 'swell' ? 'loudness moving by ' : 'a pace uneven by ') + d.levels[li];
    if (id === 'snr') return m === 0 ? 'speech as loud as the party' : 'speech ' + m + ' dB ' + (v > 0 ? 'over' : 'under') + ' the party';
    if (id === 'overlap') return OVERLAP_PH[li];
    if (id === 'talkers') return d.levels[li] + ' talking';
    if (id === 'similar') return 'voices: ' + d.levels[li];
    return '';
  }
  function wrapPhrase() {
    var orig = E.dialPhrase;
    if (typeof orig !== 'function' || orig.__conv) return;
    var w = function (ex, id, v) { if (ex === EX) { var p = phrase(id, v); if (p) return p; } return orig.apply(this, arguments); };
    w.__conv = true;
    E.dialPhrase = w;
  }
  // margins as dials.js computes them ("the other dials sit this far below your edge"; four typical dials)
  function margins() {
    var md = E.model || { target: 0.72, fc: 0.92, lapse: 0.04 }, fT = (md.target - META.gamma) / (1 - META.gamma - md.lapse);
    var zStar = logit(Math.min(0.99, fT / Math.pow(md.fc, DIALS.length - 1)));
    DIALS.concat(LIVE).forEach(function (d) { d.margin = Math.round(Math.max(0, logit(md.fc) - zStar) / d.slope * 10) / 10; });
  }
  var registered = false;
  /** Adds the exercise's dials, model constants, live dials and delivery limit to the engine's tables (idempotent). */
  function register() {
    if (registered) return true;
    if (!E.dials || !E.dialMeta) return false;
    margins();
    if (!E.dials[EX]) E.dials[EX] = DIALS.slice();
    if (!E.dialMeta[EX]) E.dialMeta[EX] = META;
    if (E.liveDials && !E.liveDials[EX]) E.liveDials[EX] = LIVE;
    // the learner has already installed the live dials (learner.js at load): add ours the same way
    if (typeof E.installLive === 'function' && E.live && typeof E.live.installed === 'function' && E.live.installed()) E.installLive();
    if (E.limits && E.limits.LIMITS) Object.keys(LIMITS).forEach(function (k) { if (!E.limits.LIMITS[k]) E.limits.LIMITS[k] = LIMITS[k]; });
    wrapPhrase();
    registered = true;
    return true;
  }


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
    if (lr && lr.state.cond && !setting.listen) {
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

  /* ---- the trial ---- */
  function makeRaw(rng, setting, ctx) {
    var k = content();
    if (!k.list.length) throw new Error('conversation: no exchanges in this build');
    var dials = JSON.parse(JSON.stringify(setting.dials || {})), relaxed = [], limited = null, breadth = C().breadthOf(setting, ctx), memo = C().memo(ctx);
    var dS = dialDef('snr'), snr = num(dials.snr) !== null ? clamp(dials.snr, dS.min, dS.max) : dS.start;
    var tk = clamp(Math.round(+dials.talkers || 0), 0, 1), sim = clamp(Math.round(+dials.similar || 0), 0, 2), ov = clamp(Math.round(+dials.overlap || 0), 0, OVERLAP.length - 1);
    var cf = classFor(k, tk, sim, relaxed);
    if (cf.similar < sim) limited = { similar: sim };
    dials.snr = snr; dials.talkers = cf.talkers; dials.similar = cf.similar; dials.overlap = ov;
    var pick = choose(rng, k, cf.cls, setting, ctx, memo), e = pick.e, q = pick.q, sk = pick.skip || 0;
    if (!ctx.tutorial) memo.convUsed = (memo.convUsed || []).filter(function (id) { return id !== e.id; }).concat([e.id]).slice(-40);
    var played = e.turns.slice(sk), sp = speakers(e, sk), vOf = function (role) { return sp.indexOf(role); }, said = {};
    played.forEach(function (t) { t.words.forEach(function (w) { said[w] = 1; }); });
    // turn-taking: each turn starts a gap (or an overlap) after the last word of the turn before
    var hp = !!ctx.headphones, tr = rng.fork('timing'), o = OVERLAP[ov], parts = [], gaps = [], at = 0.5, prev = null, end = 0, az = null;
    if (hp) { var spr = 25 + Math.round(tr.next() * 20), mid = Math.round(tr.next() * 16 - 8); az = C().shuffle(tr, e.talkers === 3 ? [-spr, mid, spr] : [-spr, spr]); }
    played.forEach(function (t) {
      if (prev) {
        at = Math.max(prev.at + prev.t.on + 0.3, prev.at + prev.t.off + o.lo + (o.hi - o.lo) * tr.next() - t.on);
        gaps.push(r3(at + t.on - (prev.at + prev.t.off)));
      }
      var p = { clip: t.clip, at: r3(at), db: 0, role: 'target' };
      if (hp) p.az = az[t.role];
      parts.push(p);
      prev = { at: r3(at), t: t };
      end = Math.max(end, at + t.dur);
    });
    // now and then a room once variety is wide (as Crowd), never in a tutorial
    var rr = rng.fork('room'), room = null;
    if (!ctx.tutorial && breadth >= 0.6 && rr.next() < 0.25) {
      room = X().room(rr, [0.4, 0.5, 0.6, 0.7][Math.floor(rr.next() * 4)], 1.5);
      parts.forEach(function (p) { p.room = true; });
    }
    // the party: a fresh mix every trial (A1: live babble, a synthetic noise, a party or café recording at a lower share)
    var mix = X().noiseMix(rng, { db: -snr, avoid: e.voices, talkers: X().bedTalkers(rng.fork('bed-talkers'), breadth), rec: ['party', 'cafe'],
      recP: ctx.tutorial ? 0 : 0.45, ctx: ctx, secs: end + 1, room: !!room });
    // D9 + A1: every talker moves alike (a dip or a lean sits on the asked word in its turn)
    var L = C().liveFor(EX, setting, ctx, dials), qi = q.turn - sk;
    ['swell', 'pace'].forEach(function (kd) { if (typeof dials[kd] === 'number') dials[kd] = L.levels[kd] || 0; });
    if (L.limited) limited = Object.assign(limited || {}, L.limited);
    var liveInfo = C().applyLive(parts, L, rng, { keys: function (p, i) { return i === qi ? [q.word] : null; } });
    var audio = { out: { db: -20 }, dur: Math.round((end + 0.6) * 100) / 100, spatial: hp ? 'hrtf' : 'mono', parts: parts, beds: mix.beds, room: room };
    var lead = C().leadIn(audio, rng, ctx);
    // questions: the gist question and who said its answer; at the typed top step two gist questions
    var d = ctx.tutorial ? k.all : k.dist[e.cls], typed = !!(setting.answer && setting.answer.mode === 'type'), qs = [q], slots = [gistSlot(rng.fork('gist'), k, d, q, said, !!ctx.tutorial)];
    if (typed) {
      var rest = asked(e, sk).filter(function (x) { return x !== q; }), q2 = rest.length ? rest[C().ri(rng.fork('q2'), rest.length)] : null;
      if (q2) { qs.push(q2); slots.push(gistSlot(rng.fork('gist2'), k, d, q2, said, !!ctx.tutorial)); }
    } else slots.push(whoSlot(e.talkers, vOf(q.role), q));
    var scoredAt = slots.map(function (s) { var x = qs.filter(function (y) { return y.id === s.q; })[0] || q; return [[x.turn - sk, [x.word]]]; });
    var text = played.map(function (t) { return VOICE[vOf(t.role)] + ': ' + t.text; }).join(' ');
    // the field: the talkers numbered in the order they speak (where they stand with headphones; otherwise drawn
    // together, all from one place), the party around them
    var vs = [];
    sp.forEach(function (role, i) { vs.push({ id: 'conv-v' + (i + 1), role: 'target', az: hp ? az[role] : (i - (e.talkers - 1) / 2) * 32, dist: 1.3, label: String(i + 1) }); });
    [[-118, 2.7], [64, 2.5], [152, 2.9], [-52, 3.1], [110, 3.0]].forEach(function (pp, i) { vs.push({ id: 'conv-b' + i, role: 'other', az: pp[0], dist: pp[1], label: '' }); });
    var alone = { out: audio.out, dur: audio.dur, spatial: audio.spatial, parts: JSON.parse(JSON.stringify(parts)), beds: [], room: room };
    return {
      id: 'conversation-' + C().seedOf(rng).toString(36), ex: EX, seed: setting.seed || null,
      setting: { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup, live: C().liveSetting(L), answer: setting.answer || undefined },
      audio: audio,
      question: { prompt: typed ? (slots.length > 1 ? 'Listen, then type both answers.' : 'Listen, then type the answer.') : 'Listen to the whole conversation.', slots: slots },
      // after a miss the shell replays the same mix with the words on screen (A5)
      feedback: { text: text, replays: [C().withWords(audio), { label: 'The voices alone', audio: alone }] },
      picture: { voices: vs, maxDist: 3.2, labels: false, title: 'A conversation of ' + e.talkers + ' voices at a party, numbered in the order they speak' +
        (hp ? '' : ', all from the same place') + '; the questions come after it' },
      meta: { items: [e.id].concat(qs.map(function (x) { return x.id; })), voices: [e.voices[q.role]].concat(sp.filter(function (r) { return r !== q.role; }).map(function (r) { return e.voices[r]; })),
        roles: e.voices.slice(), family: null, probe: false, ctxKey: EX, cond: cf.cls, offsetDb: 0, text: text, exchange: e.id, question: q.id,
        questions: qs.map(function (x) { return x.id; }), topic: e.topic, talkers: e.talkers, skip: sk, speakers: sp, answerRole: q.role, answerVoice: vOf(q.role) + 1,
        answerTurn: q.turn, turns: parts.map(function (p, i) { var t = played[i]; return { role: t.role, v: vOf(t.role), clip: t.clip, at: p.at, from: r3(p.at + t.on), to: r3(p.at + t.off) }; }),
        gaps: gaps, overlap: { lo: o.lo, hi: o.hi }, spatial: hp, az: az, relaxed: relaxed, limited: limited, f0gap: e.f0gap, levelRank: 1, leadIn: lead,
        scoredAt: scoredAt, live: liveInfo, stress: L.stress, bed: X().bedLog(mix.beds), masker: mix.info, maskers: [], maskerWords: [],
        yardstick: C().yardstick(setting, ctx), roomInfo: room, cursor: pick.cursor || null }
    };
  }
  // The pack phase a call runs in (as js/engine/packs.js does for the other generators): ctx.packs when named; a
  // tutorial takes the app learner's. The turns come from the conversation pack in any phase (it has no first-day
  // material), so a first-day player who picks Conversation waits for that pack (ES.audio.assets).
  function stageFor(ctx) {
    if (ctx.packs === 'first' || ctx.packs === 'all') return ctx.packs === 'first' ? 'first' : null;
    if (ctx.tutorial && E.packs && typeof E.packs.phase === 'function') return E.packs.phase(E.learner);
    return undefined;
  }
  function make(rng, setting, ctx) {
    register();
    setting = setting || {}; ctx = ctx || {};
    var c = C(), run = function () { return c.using ? c.using({ ex: EX, setting: setting, ctx: ctx }, function () { return makeRaw(rng, setting, ctx); }) : makeRaw(rng, setting, ctx); };
    var st = stageFor(ctx);
    return st === undefined || typeof X().using !== 'function' ? run() : X().using(st, run);
  }
  function exposure(rng, setting, ctx) { var t = make(rng, setting, ctx); return [{ text: t.meta.text, audio: t.audio }]; }
  // what a rise in variety adds (for the plateau breaker's words): rooms and the 4–8-talker babble from 0.6
  function variety(b0, b1) { return b0 < 0.6 && b1 >= 0.6 ? ['an echoing room in some conversations', 'more or fewer people talking in the background'] : []; }
  function ready() { register(); return content().list.length > 0; }

  var G = { make: make, exposure: exposure, variety: variety, ready: ready, content: content, phrase: phrase, register: register, classFor: classFor,
    passOrder: passOrder, speakers: speakers, versions: versions, whoDist: whoDist, fitRoles: fitRoles, DIALS: DIALS, LIVE: LIVE, META: META, LIMITS: LIMITS, OVERLAP: OVERLAP, CLASSES: CLASSES, VOICE: VOICE };
  // packs.js wraps the generators it knows; this one sets its own phase and option context
  try { Object.defineProperty(G, '__packs', { value: true, enumerable: false }); } catch (e) { G.__packs = true; }
  I.conversation = G;
  register();
})(typeof window !== 'undefined' ? window : globalThis);
