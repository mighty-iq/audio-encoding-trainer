/* ES.lab.probes (part 3, Earshot 1.1; CONTRACTS-v1.1 §10, PLAN-v1.1 E1–E5). Shapes as in probes.js.
   - E1 Open sentences ('open', proc open-1): a sentence of one of the held-out LibriVox readers (pack probe-open),
     never heard before by this player (E5), read into the talk of four held-out actors (two of the reader's sex, two
     of the other); every talker's level is drawn anew each trial (±6 dB), so the reader's level rank among the voices
     roves from the first trial (R10 §1: below 0 dB a fixed rank lets "follow the quieter voice" work); the player
     types what the reader said and each keyword counts (js/lab/typed.js). Adaptive on the SNR re the whole crowd.
   - E4 Space ('space', proc space-1, headphones): Matrix sentences, the same voice three times at once; the target
     is the one that starts with the name on screen (a call sign); the two others come from straight ahead with it
     or from ±90° (generic head model). Two interleaved tracks; the result is the difference, co-located minus
     separated, in dB: difference scores barely move on retest (Cameron & Dillon 2011, R10 §3).
   - E2 Two voices, weekly form (proc twovoices-2): one held-out reader per run and that week's six sentences, never
     heard before, as the options (plus the other two voices' sentences). It switches on by itself once
     vocab.twovoicesWeekly holds ≥ 48 sentences; until then Two voices keeps its 1.0 form (twovoices-1).
   - E5/E3 parameters of every probe: practiceRuns (sentence probes count from the third run, digits from the second:
     Yund & Woods 2010, Smits 2013; Rooms, New voice and Space reuse the Matrix sentences whose task the Matrix
     practice runs teach, so one practice run each), drift (dB per check-in day a clear gain must exceed: unique
     sentence lists drift ≈ 0.1–0.2 dB a session, Yund & Woods 2010; matrix-type sets about 2 dB a year of repeated
     use, Schwarz et al. 2026 via R4 §2a), rtPerUnit (ms of response time per level unit, js/lab/ledger.js).
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var M = L.materials, PR = L.procedures, S = L.stats, K = L.probeKit;
  var PROBES = L.probes;
  var OUT = { db: -20 };

  // ---- 1.1 parameters of the 1.0 probes (forms, items and scoring unchanged)
  var P11 = {
    matrix: { practiceRuns: 2, drift: 0.05, rtPerUnit: 50 },
    digits: { practiceRuns: 1, drift: 0, rtPerUnit: 50 },
    twovoices: { practiceRuns: 2, drift: 0.1, rtPerUnit: 50 },
    rooms: { practiceRuns: 1, drift: 0.05, rtPerUnit: -50 * L.DB_PER_DOUBLING, levelOf: function (m) { return m / L.DB_PER_DOUBLING; } },
    newvoice: { practiceRuns: 1, drift: 0, rtPerUnit: 0 },
    story: { practiceRuns: 1, drift: 0, rtPerUnit: null },
    diary: { practiceRuns: 0, drift: 0, rtPerUnit: null }
  };
  Object.keys(P11).forEach(function (id) { if (PROBES[id]) Object.keys(P11[id]).forEach(function (k) { PROBES[id][k] = P11[id][k]; }); });

  function sexOf(v) { return (M.voice(v) || {}).sex === 'm' ? 'm' : 'f'; }
  function r2(x) { return K.r2(x); }
  function headphones() { try { var p = ES.core.store.peek('profile'); return !!(p && p.settings && p.settings.headphones); } catch (e) { return false; } }
  L.headphonesOn = headphones;
  /** Pool items ordered for a run: never-heard first, readers interleaved (sexes alternating, seeded), then — only if
      the pool runs dry — the ones heard longest ago. Returns {list, reused}. */
  K.freshOrder = function (rng, pool, n, seen, last) {
    var q = {}, voices = K.shuffle(rng.fork('readers'), pool.voices), out = [], reused = 0;
    voices.forEach(function (v) { q[v] = K.shuffle(rng.fork('r:' + v), pool.byVoice[v].filter(function (it) { return !seen[it.id]; })); });
    var bySex = { f: voices.filter(function (v) { return sexOf(v) === 'f'; }), m: voices.filter(function (v) { return sexOf(v) === 'm'; }) };
    var turn = rng.fork('sex').next() < 0.5 ? 'f' : 'm', idx = { f: 0, m: 0 }, guard = 0;
    while (out.length < n && guard++ < 4 * pool.items.length + 8) {
      var list = bySex[turn], got = null;
      for (var j = 0; j < list.length && !got; j++) { var v = list[(idx[turn] + j) % list.length]; if (q[v].length) { got = q[v].shift(); idx[turn] = (idx[turn] + j + 1) % list.length; } }
      if (got) out.push(got);
      turn = turn === 'f' ? 'm' : 'f';
      if (!got && !bySex.f.concat(bySex.m).some(function (v) { return q[v].length; })) break;
    }
    if (out.length < n) {
      var old = pool.items.filter(function (it) { return seen[it.id] && out.indexOf(it) < 0; }).sort(function (a, b) { return ((last && last[a.id]) || 0) - ((last && last[b.id]) || 0); });
      while (out.length < n && old.length) { out.push(old.shift()); reused++; }
    }
    return { list: out, reused: reused };
  };

  // ---- E1 Open sentences
  PROBES.open = {
    id: 'open', name: 'Open sentences', distance: 'mid', reach: 'a step from training', minutes: 3, core: false, proc: 'open-1', n: 10,
    unit: 'dB', better: -1, sigmaW: 1.5, sigmaSource: 'working', sigmaX: 0.5, practice: { c0: 0.8, sd: 0.8, q: 0.35 }, ref: { m: 0, s: 4 },
    practiceRuns: 2, drift: 0.1, rtPerUnit: 50, crowd: 4, jitterDb: 6, lead: [0.6, 0.9],
    short: 'Sentences read by real people you never train with, among other voices. You type what you hear.',
    // C11-07: the value is the reader's level against the other voices together (better −1)
    measures: 'The reader’s level against the other voices when you still catch half the key words of a sentence. Lower (more negative) is better.',
    reads: { who: 'the reader', vs: 'the other voices together' },   // fix3-ui (FRESH-B M4)
    answerHow: 'Type what the reading voice said. Every key word you catch counts, small spelling slips are fine, and you can leave out what you missed.',
    grid: { lo: -20, hi: 20, step: 0.25, mu: 2, sd: 6, slopes: [0.04, 0.06, 0.09, 0.13], slopeW: [1, 2, 2, 1], lapses: [0.01, 0.04, 0.1], lapseW: [0.6, 0.3, 0.1], guess: 0 },
    available: function () {
      var X = M.idx();
      if (X.open.items.length < this.n || X.open.voices.length < 2) return { ok: false, why: 'The sentences for this check-in arrive with the held-out voices in a later build.' };
      if (X.crowd.bySex.f.length < 2 || X.crowd.bySex.m.length < 2) return { ok: false, why: 'The other voices for this check-in arrive in a later build.' };
      return { ok: true };
    },
    /** Sentences this player has not heard yet (E5). */
    left: function (seen) { seen = seen || {}; return M.idx().open.items.filter(function (it) { return !seen[it.id]; }).length; },
    make: function (form, rng, opts) {
      opts = opts || {};
      var def = this, X = M.idx(), run = K.base(def, form, rng, def.n), seen = Object.assign({}, opts.seen);
      var pick = K.freshOrder(rng.fork('order'), X.open, def.n + 4, seen, opts.lastHeard), queue = pick.list.slice(), cur = null;
      var T = PR.bayes({ grid: def.grid, n: def.n, start: def.grid.mu + 6, temper: 0.6, round: 0.5, min: -18, max: 18, targets: [0.7, 0.5], maxStep: 8 });
      run.items = []; run.reused = 0; run.scorer = 'lab';
      function build() {
        if (cur && cur.i === run.i && cur.redraws !== run.redraws) run.items.push(cur.t.meta.items[0]);   // a voided sentence was heard: never again
        if (cur && cur.i === run.i && cur.redraws === run.redraws) return cur.t;
        var it = queue.shift();
        if (!it) return null;
        if (seen[it.id]) run.reused++;
        var i = run.i, r = rng.fork(K.tag(run, 's')), snr = T.next(), sex = sexOf(it.voice), other = sex === 'm' ? 'f' : 'm';
        var talkers = K.shuffle(r, X.crowd.bySex[sex]).slice(0, 2).concat(K.shuffle(r, X.crowd.bySex[other]).slice(0, 2));
        var lead = def.lead[0] + r.next() * (def.lead[1] - def.lead[0]), tEnd = lead + it.dur + 0.35;
        var jit = talkers.map(function () { return (r.next() * 2 - 1) * def.jitterDb; });
        var P = 10 * Math.log10(jit.reduce(function (a, j) { return a + Math.pow(10, j / 10); }, 0));
        var levels = jit.map(function (j) { return r2(-snr + j - P); });   // each talker re the reader; their power sum is −snr
        var parts = [{ clip: it.id, at: r2(lead), db: 0, role: 'target' }], end = tEnd;
        talkers.forEach(function (v, ti) {
          var clips = K.shuffle(r, X.crowd.clips[v]), t = r2(r.next() * 0.3), k = 0;
          while (t < tEnd && k < 12) { var c = clips[k % clips.length]; parts.push({ clip: c, at: r2(t), db: levels[ti], role: 'masker' }); t += M.dur(c, 2.4) + 0.08 + r.next() * 0.17; end = Math.max(end, t); k++; }
        });
        var rank = 1 + levels.filter(function (l) { return l > 0; }).length;
        var t = { id: 'open-' + form + '-' + i + (run.redraws ? 'r' + run.redraws : ''), probe: 'open', i: i, seed: rng.seed + ':' + i + (run.redraws ? 'r' + run.redraws : ''), level: snr,
          audio: { out: OUT, spatial: 'mono', dur: r2(end + 0.2), parts: parts, beds: [], room: null },
          ui: { kind: 'typed', prompt: 'Type what the reading voice said.' }, answer: it.keys.map(function (k) { return it.words[k]; }),
          meta: { probe: true, items: [it.id], voices: [it.voice].concat(talkers), form: form, levelRank: rank, levels: levels, text: it.text, words: it.words, synthetic: false } };
        cur = { i: i, redraws: run.redraws, t: t };
        return t;
      }
      run.next = function () { return T.done() ? null : build(); };
      run.record = function (trial, resp) {
        var sc = L.typed.scoreKeys(resp && resp.text, trial.answer, { words: trial.meta.words }), k = sc.k, n = trial.answer.length, mask = 0;
        sc.items.forEach(function (x, j) { if (x.ok && j < 30) mask += Math.pow(2, j); });
        T.record(trial.level, k, n);
        run.scorer = sc.scorer;
        run.items.push(trial.meta.items[0]);
        run.log.push([trial.i, trial.level, k, n, X.open.voices.indexOf(trial.meta.voices[0])].concat(K.tail(resp, X.open.index[trial.meta.items[0]]), [trial.meta.levelRank, mask]));
        cur = null;
        run.i++;
        return { score: n ? k / n : 0, k: k, items: sc.items };
      };
      run.progress = function () { return { i: run.i, n: def.n }; };
      run.finish = function () {
        var e = T.estimate(), all = Object.assign({}, seen);
        run.items.forEach(function (id) { all[id] = 1; });
        return { est: { m: r2(e.m), s: r2(e.s) }, n: run.i, trials: run.log, edge: K.edge(e, def.better), items: run.items.slice(),
          extra: { slope: r2(e.slope), lapse: r2(e.lapse), pc: r2(S.mean(run.log.map(function (x) { return x[3] ? x[2] / x[3] : 0; }))), reused: run.reused,
            left: def.left(all), engineScorer: run.scorer === 'engine' ? 1 : 0 } };
      };
      return run;
    }
  };

  // ---- E4 Space (headphones)
  PROBES.space = {
    id: 'space', name: 'Space', distance: 'mid', reach: 'a step from training', minutes: 4.5, core: false, proc: 'space-1', n: 28, perCond: 14,
    unit: 'dB', better: 1, sigmaW: 2.5, sigmaSource: 'working', sigmaX: 0.8, practice: { c0: 0.1, sd: 0.6, q: 0.35 }, ref: { m: 6, s: 3 },
    practiceRuns: 1, drift: 0, rtPerUnit: null, needs: 'headphones', az: 90, jitterDb: 2, mu: { co: 4, sep: -6 },
    short: 'The same voice three times at once: all straight ahead, or two of them at your sides. Needs headphones.',
    measures: 'How much it helps when the two other voices come from your sides instead of straight ahead, in dB. Higher is better.',
    answerHow: 'Each sentence starts with the name on screen. Tap the other four words of that sentence: action, number, kind and object. Guess when unsure.',
    grid: { lo: -25, hi: 20, step: 0.25, sd: 8, slopes: [0.04, 0.06, 0.09, 0.13], slopeW: [1, 2, 2, 1], lapses: [0.01, 0.04, 0.1], lapseW: [0.6, 0.3, 0.1], guess: 0.1 },
    available: function () {
      var a = PROBES.matrix.available();
      if (!a.ok) return a;
      return headphones() ? { ok: true } : { ok: false, needs: 'headphones', why: 'This check-in needs headphones: run the headphone check above, or switch headphones on by hand.' };
    },
    make: function (form, rng, opts) {
      var def = this, X = M.idx(), voices = X.matrix.voices.slice(), run = K.base(def, form, rng, def.n), avoid = Object.assign({}, opts && opts.avoid), prev = null;
      var tracks = ['co', 'sep'].map(function (c) {
        return PR.bayes({ grid: Object.assign({}, def.grid, { mu: def.mu[c] }), n: def.perCond, start: def.mu[c] + 8, temper: 0.7, round: 0.5,
          min: c === 'co' ? -10 : -24, max: c === 'co' ? 18 : 14, targets: [0.7, 0.5], maxStep: 8 });
      });
      var seq = [];
      for (var k = 0; k < def.perCond; k++) seq = seq.concat(rng.fork('seq' + k).next() < 0.5 ? [0, 1] : [1, 0]);
      var vOrder = K.shuffle(rng.fork('voices'), voices), cols = K.matrixColumns().filter(function (c) { return c.id !== 'name'; });
      run.next = function () {
        if (run.i >= def.n) return null;
        var i = run.i, cond = seq[i], T = tracks[cond], r = rng.fork(K.tag(run, 's')), v = vOrder[i % vOrder.length], x = T.next();
        var tgt = K.matrixSentence(r, v, prev, { avoid: avoid, lead: 0.4 });
        var d1 = K.matrixSentence(r, v, null, { not: tgt.words.map(function (w) { return [w]; }), lead: 0.4 });
        var d2 = K.matrixSentence(r, v, null, { not: tgt.words.map(function (w, j) { return [w, d1.words[j]]; }), lead: 0.4 });
        prev = tgt.words;
        var jit = [0, 1].map(function () { return r2((r.next() * 2 - 1) * def.jitterDb); }), az = cond ? [-def.az, def.az] : [0, 0];
        var parts = tgt.parts.map(function (p) { p.az = 0; return p; });
        [d1, d2].forEach(function (d, j) { d.parts.forEach(function (p) { p.role = 'masker'; p.db = r2(p.db - x + jit[j]); p.az = az[j]; parts.push(p); }); });
        var lv = [-x + jit[0], -x + jit[1]], name = tgt.words[0], Name = String(name).charAt(0).toUpperCase() + String(name).slice(1);
        return { id: 'space-' + form + '-' + i + (run.redraws ? 'r' + run.redraws : ''), probe: 'space', i: i, seed: rng.seed + ':' + i + (run.redraws ? 'r' + run.redraws : ''), level: x, cond: cond ? 'sep' : 'co',
          audio: { out: OUT, spatial: 'hrtf', dur: r2(Math.max(tgt.dur, d1.dur, d2.dur) + 0.3), parts: parts, beds: [], room: null },
          ui: { kind: 'matrix', columns: cols, cue: Name, prompt: 'What did ' + Name + ' say?' }, answer: tgt.words.slice(1),
          meta: { probe: true, items: tgt.words, voices: [v], form: form, cond: cond ? 'sep' : 'co', levelRank: 1 + lv.filter(function (l) { return l > 0; }).length,
            others: [d1.words.slice(1), d2.words.slice(1)], synthetic: M.synthetic(v) } };
      };
      run.record = function (trial, resp) {
        var picks = (resp && resp.picks) || [], k = K.countWords(trial.answer, picks), intr = 0;
        picks.forEach(function (p, j) { if (p != null && trial.meta.others.some(function (o) { return M.norm(o[j]) === M.norm(p); })) intr++; });
        tracks[trial.cond === 'sep' ? 1 : 0].record(trial.level, k, trial.answer.length);
        run.log.push([trial.i, trial.level, k, trial.answer.length, trial.cond === 'sep' ? 1 : 0].concat(K.tail(resp, K.matrixCode(trial.meta.items)), [trial.meta.levelRank, intr]));
        run.i++;
        return { score: k / trial.answer.length, k: k, intrusions: intr };
      };
      run.progress = function () { return { i: run.i, n: def.n }; };
      run.finish = function () {
        var a = tracks[0].estimate(), b = tracks[1].estimate();
        var edge = b.atEdge === 'lo' || a.atEdge === 'hi' ? 'top' : a.atEdge || b.atEdge ? 'bottom' : null;
        return { est: { m: r2(a.m - b.m), s: r2(Math.sqrt(a.s * a.s + b.s * b.s)) }, n: run.i, trials: run.log, edge: edge,
          extra: { co: r2(a.m), sep: r2(b.m), coS: r2(a.s), sepS: r2(b.s), intrusions: run.log.reduce(function (s, x) { return s + (x[9] || 0); }, 0) } };
      };
      return run;
    }
  };

  // ---- E2 Two voices, weekly form (on once ≥ 48 weekly sentences exist: 60 ship in pack probe-weekly since 1.1 M6)
  var TV = PROBES.twovoices, make1 = TV.make;
  TV.weeklyMin = 48; TV.weeklySet = 6;
  TV.weeklyReady = function () {
    var W = M.idx().weekly;
    return W.items.length >= TV.weeklyMin && (W.bySex.f.length >= 3 || W.bySex.m.length >= 3);
  };
  TV.procNow = function () { return TV.weeklyReady() ? 'twovoices-2' : 'twovoices-1'; };
  TV.make = function (form, rng, opts) { return TV.procNow() === 'twovoices-2' ? makeWeekly(this, form, rng, opts || {}) : make1.call(this, form, rng, opts); };
  /** A label for each sentence of a set: its longest keyword that no other sentence of the set has. */
  function labels(list) {
    var count = {};
    list.forEach(function (it) { it.keys.forEach(function (k) { var w = it.words[k]; count[w] = (count[w] || 0) + 1; }); });
    return list.map(function (it) {
      var ks = it.keys.map(function (k) { return it.words[k]; }).filter(function (w) { return count[w] === 1; }).sort(function (a, b) { return b.length - a.length; });
      return ks[0] || it.words.slice(0, 3).join(' ');
    });
  }
  function makeWeekly(def, form, rng, opts) {
    var X = M.idx(), W = X.weekly, seen = Object.assign({}, opts.seen), run = K.base(def, form, rng, def.n), SET = TV.weeklySet;
    run.proc = 'twovoices-2'; run.items = [];
    var unseen = function (v) { return W.byVoice[v].filter(function (it) { return !seen[it.id]; }); };
    var ok = W.voices.filter(function (v) { return W.bySex[sexOf(v)].length >= 3; });
    var fresh = ok.filter(function (v) { return unseen(v).length >= SET; });
    var cands = K.shuffle(rng.fork('target'), fresh.length ? fresh : ok).sort(function (a, b) { return unseen(b).length - unseen(a).length; });
    var target = cands[0], sex = sexOf(target);
    var set = K.shuffle(rng.fork('set'), unseen(target)).slice(0, SET);
    W.byVoice[target].forEach(function (it) { if (set.length < SET && set.indexOf(it) < 0) set.push(it); });   // only if the pool ran dry
    var maskV = K.shuffle(rng.fork('maskers'), W.bySex[sex].filter(function (v) { return v !== target; })).slice(0, 2);
    var mset = maskV.map(function (v, j) {   // three sentences per masker voice, already-heard ones first
      var l = K.shuffle(rng.fork('m' + j), W.byVoice[v]);
      return l.filter(function (it) { return seen[it.id]; }).concat(l.filter(function (it) { return !seen[it.id]; })).slice(0, 3);
    });
    var lab = labels(set.concat(mset[0], mset[1] || [])), labOf = {};
    set.concat(mset[0], mset[1] || []).forEach(function (it, j) { labOf[it.id] = lab[j]; });
    var order = [];
    for (var k = 0; k < Math.ceil(def.n / SET); k++) order = order.concat(K.shuffle(rng.fork('round' + k), set));
    var grid = Object.assign({}, def.grid, { guess: 1 / (SET + 2) });
    var T = PR.bayes({ grid: grid, n: def.n, start: 8, temper: 1, round: 1, min: -24, max: 18, targets: [0.75, 0.5], comfortBelow: 0.5 });
    var pv = set[Math.floor(rng.fork('preview').next() * set.length)];
    run.preview = { text: 'This is the voice to follow.', said: pv.text, audio: { out: OUT, spatial: 'mono', parts: [{ clip: pv.id, at: 0.2, db: 0, role: 'target' }], beds: [], room: null } };
    set.concat(mset[0], mset[1] || []).forEach(function (it) { if (run.items.indexOf(it.id) < 0) run.items.push(it.id); });
    run.next = function () {
      if (T.done()) return null;
      var i = run.i, r = rng.fork(K.tag(run, 't')), tmr = T.next(), a = order[i % order.length];
      var ms = maskV.map(function (v, j) { return K.pick(r, mset[j]); }), parts = [{ clip: a.id, at: 0.5, db: 0, role: 'target' }], end = 0;
      ms.forEach(function (it) { parts.push({ clip: it.id, at: r2(0.35 + r.next() * 0.3), db: r2(-tmr), role: 'masker' }); });
      parts.forEach(function (p) { end = Math.max(end, p.at + M.dur(p.clip, 2.5)); });
      var options = set.map(function (it) { return labOf[it.id]; }).concat(ms.map(function (it) { return labOf[it.id]; })).filter(function (o, j, l) { return l.indexOf(o) === j; }).sort();
      return { id: 'twovoices-' + form + '-' + i, probe: 'twovoices', i: i, seed: rng.seed + ':' + i, level: tmr,
        audio: { out: OUT, spatial: 'mono', dur: r2(end + 0.3), parts: parts, beds: [], room: null },
        ui: { kind: 'choice', options: options, prompt: 'What did your voice say?' }, answer: labOf[a.id],
        meta: { probe: true, items: [labOf[a.id]].concat(ms.map(function (it) { return labOf[it.id]; })), voices: [target].concat(maskV), form: form, weekly: true, ids: [a.id].concat(ms.map(function (it) { return it.id; })) } };
    };
    run.record = function (trial, resp) {
      var pick = resp && resp.pick != null ? String(resp.pick) : null, good = pick === trial.answer ? 1 : 0;
      var intr = !good && pick !== null && trial.meta.items.slice(1).indexOf(pick) >= 0 ? 1 : 0;
      T.record(trial.level, good, 1);
      run.log.push([trial.i, trial.level, good, 1, intr].concat(K.tail(resp, W.index[trial.meta.ids[0]])));
      run.i++;
      return { score: good, intrusion: intr };
    };
    run.progress = function () { return { i: run.i, n: def.n }; };
    run.finish = function () {
      var e = T.estimate();
      return { est: { m: r2(e.m), s: r2(e.s) }, n: run.i, trials: run.log, edge: K.edge(e, def.better), items: run.items.slice(),
        extra: { slope: r2(e.slope), intrusions: run.log.filter(function (x) { return x[4]; }).length, wrong: run.log.filter(function (x) { return !x[2]; }).length } };
    };
    return run;
  }

  L.probeOrder = ['matrix', 'digits', 'twovoices', 'open', 'rooms', 'newvoice', 'story', 'space', 'diary'];
  /** The procedure id a new run of the probe uses now (Two voices switches when its weekly sentences exist). */
  L.procOf = function (id) { var p = PROBES[id]; return p ? (typeof p.procNow === 'function' ? p.procNow() : p.proc) : null; };
})(typeof window !== 'undefined' ? window : globalThis);
