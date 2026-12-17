/* ES.lab.probes (part 4, Earshot 1.2; CONTRACTS-v1.2 §2.6; PLAN-v1.2 F1, F3, F4). Shapes as in probes.js. Every design
   number sits in ES.lab.P12 with its source; numbers marked "ours" are working assumptions the pooled data can correct.
   - F1 Through ('through', proc through-1): the voice to follow says a matrix sentence that starts with the name on
     screen (as in Space); a second voice of the other sex says another one at the same time (every slot a different
     word, so a lost thread shows as intrusions). On half the trials, in balanced pairs, a short sudden sound of a kind
     this player never trains (bark, bell, chirp; the player's own held-out kind when it renders without recordings and,
     for Soft players, is a Soft kind), +3 dB re the voice, ends 50–250 ms before the number or the kind word (never in
     the first 0.5 s of the voice), so no scored word is under it (fixL12, DECISIONS 2026-12-17). Two Bayesian tracks
     on the voice's level against the other voice, both scored on the same word positions: from the word the sound
     came before to the end (R18 §6.1: matched words, never the same trial's earlier words). Result: the surprise track
     minus the quiet track in dB (the recovery cost; lower is better) with its interval. Its event rate (50 %) is none
     of training's (25, 40 or 60 %), and nothing on screen says which trials hold a sound (R18 §6.4: expectation must
     not pass for skill). Needs Surprises on: never an event for a player who did not opt in (contract §0).
   - F3 New places ('newplace', proc newplace-1): 16 matrix sentences at one fixed level in a place this player's seed
     holds out of training (ES.engine.heldout.forSeed: a recorded scene; then a measured room with a second scene; then
     an other-language crowd when the build has one). Each place serves once, so a later check meets the next one
     (alternate held-out conditions). Result: how many points the player gains from the first to the last sentence
     (logistic in trial index: ES.engine.adapt.rate; Kattner et al. 2017 via R20 §6.2).
   - F4 Story through surprises ('storyev', proc storyev-1): a Story passage in the restaurant bed with three or four
     events of the kinds the player trains with (switched on, not held out; Soft kinds only for Soft players; +3 dB re
     the voice; for Soft players each sound keeps 1.5 s from every word an answer names, from word times estimated from
     the passage's text, and a slot where none fits is left out: C12-01), then the five questions and the effort
     rating: a far check that surprise training does no harm to taking in a passage (R18 §6.2: the continuous-lecture
     design moves little, so it is a no-harm check, not the gain meter). Story and its event version never repeat a
     passage. F4 diary item 'sudden' (everyone; kept out of the five-item weekly average so 1.1 trends do not move).
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var M = L.materials, PR = L.procedures, S = L.stats, K = L.probeKit;
  var PROBES = L.probes;
  var OUT = { db: -20 };

  /* ---- design numbers ---- */
  var P12 = L.P12 = {
    through: {
      // Level in dB re the voice to follow (DECISIONS 2026-12-17 17:37 UTC: event levels against the target voice; Soft
      // at most +3 dB over it). One level for every player, Soft's cap, so the check is the same in both modes and pooled
      // files can compare them. R18 §1.1: Liang et al. 2025 (JASA 158:4048) used 250-ms sounds at +5 dB RMS re the
      // syllables. PAPER: Liang, Brown, Noyce & Shinn-Cunningham 2025, supplementary material (absolute accuracies with
      // and without interrupters) would set the expected cost behind the tracks' common prior.
      db: 3,
      // s between the sound's end and the anchored word (fixL12, DECISIONS 2026-12-17): the scored words are ones the
      // sound does not overlap, R18 §6.1's recovery words (capture and re-locking, not masking), and Soft's "never over
      // the words that count" holds here too. The 1.2 freeze started the sound 100–300 ms before the word (Liang: 125 ms).
      gap: [0.05, 0.25],
      anchors: [2, 3],          // the number or the kind word (index in the sentence; ≥ 0.5 s into the voice)
      dur: 0.3,                 // s asked of the renderer for every kind; the delivered end is read from the report
      minDur: 0.15,             // s: shortest sound when an early anchor leaves less room before the word
      maskedShare: 0.5,         // a scored word the event covers by more than this share is left out (masking, not recovery)
      labKinds: ['bark', 'bell', 'chirp'],     // Lab only for everyone (contract §2.2); 0.3-s tokens, kept for Soft players too
      ownKinds: ['horn', 'alarm', 'impact'],   // the player's own held-out kind, when it is one of these (renders without
                                               // recordings) and, for Soft players, a Soft kind (never alarm)
      // L6 (RV12-science): the tracks' posterior SDs overstate a run's real error because they spread over slopes the
      // listener does not have; the reported SD is the posterior SD × sdScale, the run-to-run SD over simulated listeners
      // with word slopes 4–15 %/dB (900 runs: error SD 2.14 dB against a posterior 2.99 dB; steep listeners 0.55, shallow
      // ones 0.9 of it). The trend (stats.trend) refines it from the player's own runs.
      sdScale: 0.72,
      // FRESH-12 H2: a run whose quiet track (no sound) has at most chanceMax of its scored words right, over at least
      // chanceMin words, measured nothing (ten words a column: guessing gets about one in ten; a guessing run of 14
      // quiet trials passes 0.25 about once in a hundred); it is set aside, never a best-end baseline
      chanceMax: 0.25, chanceMin: 12,
      az: [45, 180],            // degrees away from the voice (R18 §8.4); mono render: panned on speakers
      otherLead: [-0.05, 0.05], // s, the other voice's start against the voice to follow (ours)
      perCond: 14,              // trials per track (Space's design; R18 §6.4: about 28 trials, 4.5 min)
      // both tracks share one prior, so the prior alone never makes a cost (ours: two voices of different sex, closed set)
      grid: { lo: -30, hi: 15, step: 0.25, mu: -9, sd: 8, slopes: [0.04, 0.06, 0.09, 0.13], slopeW: [1, 2, 2, 1], lapses: [0.01, 0.04, 0.1], lapseW: [0.6, 0.3, 0.1], guess: 0.1 }
    },
    newplace: {
      n: 16,                    // R20 §6.2: the first 16 trials in a never-heard condition
      // the fixed level: the player's latest Matrix result (steady noise) plus an offset per kind of place, aiming at
      // about 60–75 % at the first sentence (ours: recorded scenes mask less than steady noise; a room's echo more)
      base: -6, offset: { scene: 0, room: 4, lang: 1 }, min: -12, max: 12, roomNear: 3   // m: the room's response closest to this
    },
    storyev: {
      db: 3, jumpDb: 6, jumpDur: 3,   // Soft-level (R18 §8.7 rung 2: 0 to +6 dB); a scene jump +6 dB for 3 s
      first: 5, every: 9, jitter: 2, endGap: 4, max: 4,   // s: the first event ≥ 5 s into the passage, then about every 9 s (R18 §6.2: ~10 s)
      kinds: ['siren', 'horn', 'alarm', 'impact', 'jump'],  // trained kinds that render without recordings
      // Soft (DECISIONS 2026-12-17 17:37 UTC, C12-01; the lead's follow-up to fixL12): a sound never covers a scored word
      // of the passage. Story clips carry no word times, so they are estimated from the text (L.textTimes); on 35-s
      // passages made of the manifest's timed Kokoro clips the worst word of a passage is off by 1.24–1.31 s in 95 % of
      // passages (median word 0.20 s), so each sound keeps softMargin s from every scored word; it moves at most softWin
      // s from its slot, keeps softGap s from the sound before, lasts softDur s (cut there: ev.hard), or is left out
      softMargin: 1.5, softWin: 3, softGap: 2.5,
      softDur: { siren: 2, horn: 0.4, impact: 0.5 },
      // the text-time estimate (fitted on those clips): a word's share is its letters + word; a comma adds comma, a
      // sentence end sent; silence of edge s at each end of the clip
      times: { word: 1, comma: 1, sent: 5, edge: 0.1 }
    }
  };
  var KINDS12 = ['bark', 'bell', 'chirp', 'horn', 'alarm', 'impact', 'siren', 'jump', 'cheer', 'laugh', 'shout', 'callout'];
  L.KINDS12 = KINDS12;

  function r2(x) { return K.r2(x); }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function E() { return ES.engine || {}; }

  /* ---- what the 1.2 probes read from the player's record (store-backed; safe without a store or an engine) ---- */
  /** The surprise settings: {mode: 'off'|'soft'|'full', on, kinds: {kind: false when switched off}}. */
  L.surprise = function () {
    var s = null;
    try { if (E().events && typeof E().events.settings === 'function') s = E().events.settings(); } catch (e) { s = null; }
    if (!s) {
      try { var p = ES.core && ES.core.store && ES.core.store.peek('profile'); s = p && p.settings && p.settings.surprise; } catch (e) { s = null; }
    }
    var mode = s && (s.mode === 'soft' || s.mode === 'full') ? s.mode : 'off', kinds = {};
    if (s && s.kinds && typeof s.kinds === 'object') Object.keys(s.kinds).forEach(function (k) { if (s.kinds[k] === false) kinds[k] = false; });
    return { mode: mode, on: mode !== 'off', kinds: kinds };
  };
  /** The app's learner (synced from the store), or null. */
  L.learner = function () {
    try { var En = E(); return En.lrOf ? En.lrOf() : En.learner && En.learner.state ? En.learner : null; } catch (e) { return null; }
  };
  /** The seed training holds conditions out with (D3: flow uses the learner's seed), or null before any training. */
  L.heldSeed = function () { var lr = L.learner(); return lr && lr.state && lr.state.seed ? String(lr.state.seed) : null; };
  /** The surprise dose block (C6; engine composure.block): {k, n, need, due, days}. */
  L.block = function () {
    try { var C = E().composure, lr = L.learner(); return C && lr ? C.block(lr) : null; } catch (e) { return null; }
  };

  /* ---- tagging a probe trial's scored words from its render report (pure) ----
     words: [{t0, t1}] per scored position (null where unknown); ev: {at, end}. Returns per position 'before' (ends by
     the onset), 'masked' (the event covers more than maskedShare of it), else 'scored'. */
  L.tagWords = function (words, ev, share) {
    share = share == null ? P12.through.maskedShare : share;
    return (words || []).map(function (w) {
      if (!w || !num(w.t0) || !num(w.t1) || !ev || !num(ev.at)) return 'scored';
      if (w.t1 <= ev.at + 1e-6) return 'before';
      var end = num(ev.end) ? ev.end : ev.at, over = Math.max(0, Math.min(w.t1, end) - Math.max(w.t0, ev.at)), len = Math.max(1e-3, w.t1 - w.t0);
      return over / len > share ? 'masked' : 'scored';
    });
  };
  /** Word spans of a sentence's parts (one word clip per part) from a render report, else from the plan. */
  function wordSpans(trial, partIdx) {
    var rp = trial.report && trial.report.parts, parts = trial.audio.parts;
    return partIdx.map(function (pi) {
      var w = rp && rp[pi] && rp[pi].words && rp[pi].words[0];
      if (w && num(w.t0) && num(w.t1)) return { t0: +w.t0, t1: +w.t1 };
      var p = parts[pi];
      return p ? { t0: +p.at, t1: +p.at + M.dur(p.clip, 0.45) } : null;
    });
  }
  function deliveredEvent(trial) {
    var ev = trial.audio.events && trial.audio.events[0], re = trial.report && trial.report.events, d = re && re.filter(function (x) { return x && x.id === (ev && ev.id); })[0];
    if (!ev) return null;
    return { at: d && num(d.at) ? +d.at : ev.at, end: d && num(d.end) ? +d.end : ev.at + (ev.dur || 0), db: d && num(d.db) ? +d.db : ev.db, delivered: !!d };
  }
  /** A kinds sequence of length n: shuffled cycles, never the same kind twice in a row (R18 §8.5). */
  function kindSeq(rng, kinds, n) {
    var out = [], guard = 0;
    while (out.length < n && guard++ < 100) {
      var cyc = K.shuffle(rng.fork('cyc' + guard), kinds);
      if (out.length && cyc.length > 1 && cyc[0] === out[out.length - 1]) cyc.push(cyc.shift());
      out = out.concat(cyc);
    }
    return out.slice(0, n);
  }
  function azOf(r, P) { var a = P.az[0] + r.next() * (P.az[1] - P.az[0]); return Math.round(r.next() < 0.5 ? -a : a); }
  /** Event parameters for trained kinds used as short tokens in the Lab (audio fills what is left from the seed); dur:
      the sound's length (s), so that it ends before the anchored word. */
  function shortP(kind, r, dur) {
    var d = num(dur) ? dur : P12.through.dur;
    if (kind === 'horn') return { taps: 1, tap: r2(Math.min(d, 0.2 + 0.1 * r.next())), blast: 0 };
    if (kind === 'alarm') return { dur: d };
    if (kind === 'impact') return { type: 'door' };
    return { dur: d };
  }

  /* ---- F1 Through ---- */
  PROBES.through = {
    id: 'through', name: 'Through', distance: 'mid', reach: 'a step from training', minutes: 4.5, core: false, proc: 'through-1', n: 28, perCond: P12.through.perCond,
    // sigmaW: the run-to-run SD of simulated listeners (word slopes 4–15 %/dB: 2.14 dB; L6, P12.through.sdScale)
    unit: 'dB', better: -1, sigmaW: 2.1, sigmaSource: 'working', sigmaX: 0.8, practice: { c0: 0.1, sd: 0.6, q: 0.35 }, ref: null, baselineN: 2,
    practiceRuns: 1, drift: 0, rtPerUnit: null, needs: 'surprises', events: true,
    short: 'Follow one voice while another talks, as short sudden sounds you never train with cut in. Needs Surprises on.',
    measures: 'How much louder the voice must be to keep up through a sudden sound than without one, in dB: your recovery cost. Lower is better.',
    reads: null,
    answerHow: 'Each sentence starts with the name on screen. Tap the other four words of that sentence: action, number, kind and object. Some sentences have a sudden sound, some do not; keep following the voice either way. Guess when unsure.',
    grid: P12.through.grid,
    available: function () {
      var a = PROBES.matrix.available();
      if (!a.ok) return a;
      if (M.idx().matrix.voices.length < 2) return { ok: false, why: 'This check-in needs two of the check-in voices; they arrive in a later build.' };
      if (!L.surprise().on) return { ok: false, needs: 'surprises', why: 'This check-in plays short sudden sounds, so it opens once you switch Surprises on (Settings › Surprises).' };
      if (L.eventsStopped()) return { ok: false, needs: 'surprises', why: 'You stopped surprises in this session, so this check-in, which plays them, waits for your next session.' };
      return { ok: true };
    },
    /** What make() reads from the record (the runner merges it into the options). */
    context: function () {
      var s = L.surprise(), seed = L.heldSeed(), b = L.block();
      return { heldKinds: L.throughKinds(seed, s.kinds, s.mode), mode: s.mode, block: b ? { k: b.k, n: b.n, need: b.need, due: !!b.due } : null };
    },
    make: function (form, rng, opts) {
      opts = opts || {};
      var def = this, P = P12.through, X = M.idx(), voices = X.matrix.voices.slice(), run = K.base(def, form, rng, def.n), avoid = Object.assign({}, opts.avoid);
      if (voices.length < 2) throw new Error('Through needs two matrix voices');
      var soft = opts.mode === 'soft' ? L.softKinds() : null;
      var kinds = (opts.heldKinds && opts.heldKinds.length ? opts.heldKinds : P.labKinds).filter(function (k) { return KINDS12.indexOf(k) >= 0 && (!soft || P.labKinds.indexOf(k) >= 0 || soft.indexOf(k) >= 0); });
      var tracks = { none: null, ev: null };
      Object.keys(tracks).forEach(function (c) {
        tracks[c] = PR.bayes({ grid: def.grid, n: def.perCond, start: def.grid.mu + 8, temper: 0.7, round: 0.5, min: -28, max: 12, targets: [0.7, 0.5], maxStep: 8 });
      });
      // balanced pairs: one trial of each kind per pair, order drawn; both trials of a pair share the voice and the
      // anchored word (matched positions)
      var seq = [], anchorOf = [], i;
      for (i = 0; i < def.perCond; i++) {
        seq = seq.concat(rng.fork('seq' + i).next() < 0.5 ? ['ev', 'none'] : ['none', 'ev']);
        anchorOf.push(P.anchors[Math.floor(rng.fork('anchor' + i).next() * P.anchors.length)]);
      }
      var vOrder = K.shuffle(rng.fork('voices'), voices), ks = kindSeq(rng.fork('kinds'), kinds, def.perCond), cols = K.matrixColumns().filter(function (c) { return c.id !== 'name'; });
      var prev = {}, evCount = 0, kindAt = {};
      run.kinds = kinds.slice();
      run.next = function () {
        if (run.i >= def.n) return null;
        var i = run.i, cond = seq[i], pair = i >> 1, T = tracks[cond], r = rng.fork(K.tag(run, 's')), x = T.next();
        var v = vOrder[pair % vOrder.length], vs = (M.voice(v) || {}).sex;
        var others = voices.filter(function (o) { return o !== v && (M.voice(o) || {}).sex !== vs; });
        var o = (others.length ? others : voices.filter(function (q) { return q !== v; }))[0];
        var tgt = K.matrixSentence(r, v, prev[v], { avoid: avoid, lead: 0.4 });
        var lead2 = 0.4 + P.otherLead[0] + r.next() * (P.otherLead[1] - P.otherLead[0]);
        var oth = K.matrixSentence(r, o, null, { not: tgt.words.map(function (w) { return [w]; }), lead: r2(lead2) });
        prev[v] = tgt.words;
        var parts = tgt.parts.map(function (p) { return p; });
        oth.parts.forEach(function (p) { p.role = 'masker'; p.db = r2(p.db - x); parts.push(p); });
        var j = anchorOf[pair], audio = { out: OUT, spatial: 'mono', dur: r2(Math.max(tgt.dur, oth.dur) + 0.4), parts: parts, beds: [], room: null }, kind = null;
        if (cond === 'ev') {
          if (kindAt[i] === undefined) kindAt[i] = ks[evCount++ % ks.length];
          kind = kindAt[i];
          // the sound ends gap s before the anchored word; never in the first 0.5 s of the voice (lead 0.4 s), where an
          // early anchor shortens the sound (to minDur at least) before it would touch the word
          var gap = P.gap[0] + r.next() * (P.gap[1] - P.gap[0]), w0 = tgt.parts[j].at, at = r2(Math.max(0.9, w0 - P.dur - gap));
          var dur = r2(Math.max(P.minDur, Math.min(P.dur, w0 - P.gap[0] - at))), rel = r2(w0 - at);
          var ev = { id: 'e0', kind: kind, at: at, dur: dur, db: P.db, az: azOf(r.fork('az'), P), seed: 'through:' + rng.seed + ':' + i + (run.redraws ? 'r' + run.redraws : ''),
            anchor: { part: j, word: 0, rel: -rel }, p: shortP(kind, r.fork('p'), dur) };
          audio.events = [ev];
          audio.react = false;   // a measurement: the voice keeps its level through the sound
        }
        var name = tgt.words[0], Name = String(name).charAt(0).toUpperCase() + String(name).slice(1);
        var tag = run.redraws ? 'r' + run.redraws : '';
        return { id: 'through-' + form + '-' + i + tag, probe: 'through', i: i, seed: rng.seed + ':' + i + tag, level: x, cond: cond,
          audio: audio, ui: { kind: 'matrix', columns: cols, cue: Name, prompt: 'What did ' + Name + ' say?' }, answer: tgt.words.slice(1),
          meta: { probe: true, items: tgt.words, voices: [v, o], form: form, cond: cond, anchor: j, kind: kind, others: [oth.words.slice(1)], synthetic: M.synthetic(v) } };
      };
      var before = { ev: [0, 0], none: [0, 0] }, scored = { ev: [0, 0], none: [0, 0] }, masked = 0, lags = [], intrTotal = 0, delivered = 0;
      run.record = function (trial, resp) {
        var picks = (resp && resp.picks) || [], ans = trial.answer, j = trial.meta.anchor, from = j - 1, other = trial.meta.others[0] || [];
        var isEv = trial.cond === 'ev', ev = isEv ? deliveredEvent(trial) : null, tags = null, k = 0, n = 0, bk = 0, bn = 0, intr = 0, mk = 0, lag = null;
        if (ev) {
          tags = L.tagWords(wordSpans(trial, [1, 2, 3, 4]), ev);
          var sp = wordSpans(trial, [j])[0];
          if (sp) lag = Math.round(1000 * (ev.end - sp.t0));   // ms the sound outlasts the start of the anchored word
          if (ev.delivered) delivered++;
        }
        ans.forEach(function (w, a) {
          var p = picks[a], right = p != null && M.norm(p) === M.norm(w);
          if (p != null && !right && other[a] != null && M.norm(other[a]) === M.norm(p)) intr++;
          // words before the anchored one: the word right before it is where the sound plays (left out of both tracks'
          // before-tallies alike); earlier words are the ones said before the sound
          if (a < from) { if (a < from - 1) { bn++; if (right) bk++; } return; }
          if (tags && tags[a] === 'masked') { mk++; return; }
          n++; if (right) k++;
        });
        if (n) { tracks[trial.cond].record(trial.level, k, n); scored[trial.cond][0] += k; scored[trial.cond][1] += n; }
        before[isEv ? 'ev' : 'none'][0] += bk; before[isEv ? 'ev' : 'none'][1] += bn;
        masked += mk; intrTotal += intr; if (lag !== null) lags.push(lag);
        run.log.push([trial.i, trial.level, k, n, isEv ? 1 : 0].concat(K.tail(resp, K.matrixCode(trial.meta.items)),
          [j, isEv ? KINDS12.indexOf(trial.meta.kind) : null, lag, mk, bk, bn, intr]));
        run.i++;
        return { score: n ? k / n : 0, k: k, n: n, intrusions: intr };
      };
      run.progress = function () { return { i: run.i, n: def.n }; };
      run.finish = function () {
        var a = tracks.none.estimate(), b = tracks.ev.estimate(), P = P12.through, q = scored.none;
        var edge = b.atEdge === 'lo' || a.atEdge === 'hi' ? 'top' : a.atEdge || b.atEdge ? 'bottom' : null;
        var pr = function (x) { return x[1] ? r2(x[0] / x[1]) : null; };
        lags.sort(function (p, q) { return p - q; });
        // FRESH-12 H2: no sound and still about guessing: nothing was measured (the runner sets the run aside)
        var chance = q[1] >= P.chanceMin && q[0] / q[1] <= P.chanceMax;
        var est = chance ? { m: null, s: null } : { m: r2(b.m - a.m), s: r2(P.sdScale * Math.sqrt(a.s * a.s + b.s * b.s)) };
        return { est: est, n: run.i, trials: run.log, edge: chance ? null : edge, unmeasured: chance ? { why: 'chance', k: q[0], n: q[1] } : null,
          extra: { ev: r2(b.m), none: r2(a.m), evS: r2(b.s), noneS: r2(a.s), evSlope: r3(b.slope), noneSlope: r3(a.slope), beforeEv: pr(before.ev), beforeNone: pr(before.none), masked: masked,
            intrusions: intrTotal, lagMed: lags.length ? lags[lags.length >> 1] : null, delivered: delivered, db: P12.through.db, rate: 0.5,
            kinds: run.kinds.slice(), mode: opts.mode || null, block: opts.block || null, quiet: pr(scored.none), quietN: scored.none[1], unmeasured: chance ? 'chance' : null } };
      };
      return run;
    }
  };
  /** The kinds Soft allows (the engine's ladder at its Soft step: DECISIONS 2026-12-17 17:37 UTC, Soft kinds at Soft
      levels in the Lab's checks too). */
  L.softKinds = function () {
    var V = E().events;
    if (V && typeof V.softKinds === 'function') { try { var k = V.softKinds(); if (k && k.length) return k.slice(); } catch (e) { /* the fallback below */ } }
    var EP = V && V.P, st = EP && EP.LADDER && EP.LADDER[EP.SOFT_MAX];
    return st && Array.isArray(st.kinds) && st.kinds.length ? st.kinds.slice() : ['siren', 'cheer', 'laugh', 'horn', 'impact'];
  };
  /** The session's stop control was used (ES.ui.session.eventsOff: training's Stop surprises, for the rest of that
      session); the Lab's checks with sounds then wait (DECISIONS 2026-12-17 17:37 UTC: every Lab check reads it). */
  L.eventsStopped = function () {
    try { var S = ES.ui && ES.ui.session; return !!(S && typeof S.eventsOff === 'function' && S.eventsOff()); } catch (e) { return false; }
  };
  /** Before each Lab trial with sounds (the runner asks): the settings as they are now still allow its sounds (on, not
      stopped this session, no kind of it switched off, and for Soft only Soft kinds at Soft's level; the Lab-only kinds
      have no switch). */
  L.eventsAllowed = function (trial) {
    var evs = (trial && trial.audio && trial.audio.events) || [];
    if (!evs.length) return true;
    if (L.eventsStopped()) return false;
    var s = L.surprise();
    if (!s.on) return false;
    var lab = P12.through.labKinds, SW = (E().events && E().events.P && E().events.P.SWITCH) || { laugh: 'cheer' };
    var soft = s.mode === 'soft' ? L.softKinds() : null, cap = 3;
    try { if (E().events && typeof E().events.capOf === 'function') cap = E().events.capOf('soft'); } catch (e) { cap = 3; }
    return evs.every(function (e) {
      var k = e && e.kind;
      if (lab.indexOf(k) >= 0) return !soft || !(+e.db > cap);
      if (s.kinds[SW[k] || k] === false) return false;
      return !soft || (soft.indexOf(k) >= 0 && !(+e.db > cap));
    });
  };
  /** Kinds the Through check plays for a player: the Lab-only kinds, plus the player's own held-out kind when it renders
      without recordings, is not switched off and, for a Soft player (mode 'soft'), is a Soft kind. */
  L.throughKinds = function (seed, off, mode) {
    var P = P12.through, H = E().heldout, held = [], soft = mode === 'soft' ? L.softKinds() : null;
    try { held = H && seed ? H.forSeed(seed).eventKinds : []; } catch (e) { held = []; }
    var out = P.labKinds.slice();
    P.ownKinds.forEach(function (k) { if (held.indexOf(k) >= 0 && !(off && off[k] === false) && (!soft || soft.indexOf(k) >= 0) && out.indexOf(k) < 0) out.push(k); });
    return out;
  };

  /* ---- F3 New places ---- */
  /** The places a seed holds out, in the order the checks use them: [{id, kind: 'scene'|'room'|'lang', label, beds:
      [clip ids], room: {ir, label} | null, groups: [group ids]}]. Pure given the engine's held-out table. */
  L.places = function (seed) {
    var H = E().heldout;
    if (!H || !seed) return [];
    var h, T;
    try { h = H.forSeed(seed); T = H.table(); } catch (e) { return []; }
    var find = function (list, id) { return ((list && list.groups) || []).filter(function (g) { return g.id === id; })[0] || null; };
    var scenes = h.groups.beds.map(function (id) { return find(T.beds, id); }).filter(Boolean);
    var rooms = h.groups.rooms.map(function (id) { return find(T.rooms, id); }).filter(Boolean);
    var langs = h.groups.maskerKinds.map(function (id) { return find(T.maskerKinds, id); }).filter(Boolean);
    var out = [], cafe = M.idx().cafe;
    if (scenes[0]) out.push({ id: scenes[0].id, kind: 'scene', label: sceneLabel(scenes[0]), beds: scenes[0].items.slice(), room: null, groups: [scenes[0].id] });
    if (rooms[0]) {
      var s2 = scenes[1] || null, ir = nearest(rooms[0].items, P12.newplace.roomNear);
      if (ir) out.push({ id: rooms[0].id + (s2 ? '+' + s2.id : ''), kind: 'room', label: roomLabel(rooms[0]) + (s2 ? ', with ' + sceneLabel(s2) : ''),
        beds: s2 ? s2.items.slice() : cafe ? [cafe] : [], room: { ir: ir, label: roomLabel(rooms[0]) }, groups: [rooms[0].id].concat(s2 ? [s2.id] : []) });
    }
    langs.forEach(function (g) { out.push({ id: g.id, kind: 'lang', label: 'a crowd speaking ' + (g.label || 'another language'), beds: g.items.slice(), room: null, groups: [g.id] }); });
    scenes.slice(rooms[0] ? 2 : 1).forEach(function (g) { out.push({ id: g.id, kind: 'scene', label: sceneLabel(g), beds: g.items.slice(), room: null, groups: [g.id] }); });
    // a place whose sounds this build cannot have (a pack the single offline file leaves out: data/packs.js `single`)
    // waits for a build that has them; its id stays unused, so it comes later and never twice
    return out.filter(function (p) { return p.beds.length && L.soundsHere(p.beds.concat(p.room ? [p.room.ir] : [])); });
  };
  /** Whether every clip's pack can be had in this build: in the single offline file only packs it inlines. */
  L.soundsHere = function (ids) {
    var Ld = ES.core && ES.core.loader, T = (ES.data && ES.data.packs) || {}, inl = !!(Ld && typeof Ld.inline === 'function' && Ld.inline());
    return (ids || []).every(function (id) {
      var c = M.meta(id), pk = c && c.pack;
      if (!pk) return false;
      if (inl) return !!(Ld.present && Ld.present(pk));
      return !Object.keys(T).length || !!T[pk];
    });
  };
  var SCENE_WORD = { station: 'a station', cafe: 'a café', hall: 'a canteen hall', hum: 'a room with machine hum', street: 'a street', babble: 'a crowd', party: 'a party', bar: 'a bar', music: 'music playing' };
  function sceneLabel(g) { return SCENE_WORD[g.category] || ('a ' + (g.category || 'new') + ' scene'); }
  function roomLabel(g) {
    var name = String(g.label || 'room').replace(/ \(.*\)$/, '');
    return /^(a|an|the) /i.test(name) ? name : (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name;
  }
  function nearest(ids, m) {
    var best = null, bd = Infinity;
    (ids || []).forEach(function (id) { var c = M.meta(id), d = c && c.room && +c.room.dist > 0 ? Math.abs(Math.log(+c.room.dist / m)) : 9; if (d < bd) { bd = d; best = id; } });
    return best;
  }
  /** Place ids already used by this player's New places runs. */
  L.placesUsed = function (runs) {
    var u = {};
    (runs || []).forEach(function (r) { if (r && r.probe === 'newplace' && !r.aborted && r.extra && typeof r.extra.place === 'string') u[r.extra.place] = 1; });
    return u;
  };
  PROBES.newplace = {
    id: 'newplace', name: 'New places', distance: 'mid', reach: 'a step from training', minutes: 3, core: false, proc: 'newplace-1', n: P12.newplace.n,
    // sigmaW: the gain's spread for a simulated listener who does not adapt (words weighted, sentence SD 0.5–1 logit,
    // start 45–75 %: 17–23 points, about 19; RV12-science M5)
    unit: 'points', better: 1, sigmaW: 19, sigmaSource: 'working', sigmaX: 5, practice: { c0: 0, sd: 5, q: 0.35 }, ref: null,
    practiceRuns: 0, drift: 0, rtPerUnit: null, needs: 'places',
    short: 'Sentences in a place you have never trained in, kept aside for this check. How fast it gets easier.',
    measures: 'How many points more of the words you catch at the last of 16 sentences than at the first, in a place new to you, with its likely range. Higher is better.',
    answerHow: 'Tap one word in each column. The place is new on purpose: it often starts hard and eases as you get used to it, and how fast it eases is what this check measures. Guess when unsure.',
    available: function () {
      var a = PROBES.matrix.available();
      if (!a.ok) return a;
      var c = this.context();
      if (!c.heldSeed) return { ok: false, needs: 'training', why: 'This check-in opens after your first training session: it uses places your training keeps aside for it.' };
      if (!c.place) return { ok: false, needs: 'places', why: 'You have met every place kept aside for you; new ones come with new sounds in a later build.' };
      return { ok: true };
    },
    context: function () {
      var seed = L.heldSeed(), used = {};
      try { used = L.placesUsed(L.records ? L.records.all() : []); } catch (e) { used = {}; }
      var list = L.places(seed).filter(function (p) { return !used[p.id]; }), m = null;
      try { m = L.records ? L.records.prevEst('matrix') : null; } catch (e) { m = null; }
      return { heldSeed: seed, place: list[0] || null, left: list.length, matrixEst: m };
    },
    /** Packs the run's sounds come from (beyond the Lab's own): the place's recordings and room. */
    packs: function (ctx) {
      var p = ctx && ctx.place, out = [];
      if (!p) return out;
      p.beds.concat(p.room ? [p.room.ir] : []).forEach(function (id) { var c = M.meta(id); if (c && c.pack && out.indexOf(c.pack) < 0) out.push(c.pack); });
      return out;
    },
    make: function (form, rng, opts) {
      opts = opts || {};
      var def = this, P = P12.newplace, X = M.idx(), place = opts.place, run = K.base(def, form, rng, def.n), avoid = Object.assign({}, opts.avoid);
      if (!place || !place.beds || !place.beds.length) throw new Error('New places needs a held-out place');
      var voices = K.shuffle(rng.fork('voices'), X.matrix.voices), base = num(opts.matrixEst) ? opts.matrixEst : P.base;
      var snr = clamp(Math.round((base + (P.offset[place.kind] || 0)) * 2) / 2, P.min, P.max);
      var bed = place.beds[Math.floor(rng.fork('bed').next() * place.beds.length)], ir = place.room ? place.room.ir : null, rc = ir ? M.meta(ir) : null;
      var room = rc ? { rt60: +rc.rt60 || (rc.room && +rc.room.rt60) || 0.8, dist: rc.room && +rc.room.dist > 0 ? +rc.room.dist : 2, size: (rc.room && rc.room.size) || 'medium',
        seed: 10000 + Math.floor(rng.fork('room').next() * 9000), ir: ir, name: (rc.room && rc.room.name) || '' } : null;
      var prev = null;
      run.next = function () {
        if (run.i >= def.n) return null;
        var i = run.i, r = rng.fork(K.tag(run, 's')), v = voices[i % voices.length];
        var s = K.matrixSentence(r, v, prev, { avoid: avoid, room: !!room, lead: 0.5 });
        prev = s.words;
        var tag = run.redraws ? 'r' + run.redraws : '';
        return { id: 'newplace-' + form + '-' + i + tag, probe: 'newplace', i: i, seed: rng.seed + ':' + i + tag, level: snr,
          audio: { out: OUT, spatial: 'mono', dur: r2(s.dur + (room ? 0.9 : 0.4)), parts: s.parts, beds: [{ kind: 'ambience', bed: bed, db: K.bedDb(snr, s.parts) }], room: room },
          ui: { kind: 'matrix', columns: K.matrixColumns(), prompt: 'Which words did you hear?' }, answer: s.words,
          meta: { probe: true, items: s.words, voices: [v], form: form, place: place.id, synthetic: M.synthetic(v) } };
      };
      run.record = function (trial, resp) {
        var k = K.countWords(trial.answer, resp && resp.picks);
        run.log.push([trial.i, trial.level, k, trial.answer.length, X.matrix.voices.indexOf(trial.meta.voices[0])].concat(K.tail(resp, K.matrixCode(trial.answer))));
        run.i++;
        return { score: k / trial.answer.length, k: k };
      };
      run.progress = function () { return { i: run.i, n: def.n }; };
      run.finish = function () {
        var props = run.log.map(function (x) { return x[3] ? x[2] / x[3] : 0; }), f = L.learningRate(props, run.log.map(function (x) { return x[3]; }));
        var est = { m: r2(100 * f.gain), s: r2(100 * f.gainSd) }, v = L.placeVerdict(est);
        return { est: est, n: run.i, trials: run.log, edge: null,
          extra: { place: place.id, kind: place.kind, groups: (place.groups || []).slice(), bed: bed, room: ir, snr: snr, acc: r2(100 * S.mean(props)),
            first: r2(100 * f.first), last: r2(100 * f.last), slope: f.slope, slopeSe: f.se, phi: f.phi || 1, fit: f.how, verdict: v.verdict, lo: v.lo, hi: v.hi } };
      };
      return run;
    }
  };
  /** New places' reading of one run (RV12-science M5; DECISIONS 2026-12-17 17:48 UTC: an interval or a verdict under the
      claim rule, never a bare gain): 'easier' when the careful-side bound (one-sided 98 %, the claim rule of the level
      and the recovery meter) clears zero, else 'none' ("no change seen"); lo, hi: the 90 % range in points. The words
      are weighted per sentence with the fit's dispersion, so a listener who does not adapt reads 'easier' in about
      2–3.5 % of runs (simulated: 2,000 runs a cell, start 45–75 %, sentence SD 0.5–1 logit); one run shows a
      20-point easing in about 1 run in 6, so the check speaks for one place, and pooled runs carry the average. */
  L.placeVerdict = function (est) {
    var m = est && num(est.m) ? est.m : null, s = est && num(est.s) ? est.s : null;
    if (m === null || s === null) return { verdict: 'none', lo: null, hi: null };
    var z = (L.recovery && L.recovery.P && L.recovery.P.CLAIM_Z) || 2.054;
    return { verdict: m - z * s > 0 ? 'easier' : 'none', lo: r2(Math.max(-100, m - 1.645 * s)), hi: r2(Math.min(100, m + 1.645 * s)) };
  };
  /** Learning over a block of trials (props in order; ns: scored words per trial, so each word counts, RV12-science M5):
      the engine's logistic in trial index when it is loaded (ES.engine.adapt.rate, F3), else a straight line; gain =
      fitted last − first with its SD (delta method; the fit's dispersion widens it when a sentence's words co-vary). */
  L.learningRate = function (props, ns) {
    var A = E().adapt, n = props.length;
    if (A && typeof A.rate === 'function' && n >= 4) {
      var rows = props.map(function (p, i) { return { prop: p, w: ns && num(ns[i]) && ns[i] > 0 ? ns[i] : 1 }; }), f = A.rate(rows, function () { return true; }, { n: n });
      if (f && num(f.slope)) {
        var mid = (n - 1) / 2, d = mid * (f.last * (1 - f.last) + f.first * (1 - f.first));
        return { gain: f.last - f.first, gainSd: Math.abs(d) * f.se, first: f.first, last: f.last, slope: f.slope, se: f.se, phi: f.phi, how: 'logistic' };
      }
    }
    var a = PR.adaptation(props, 5, 0.7), span = Math.max(1, n - 1) / 10;
    return { gain: a.slope10 * span, gainSd: a.s * 2, first: a.first, last: a.last, slope: null, se: null, how: 'line' };
  };

  /* ---- F4 Story through surprises ---- */
  /** Kinds the Story's event version plays: trained kinds that render without recordings, switched on, not held out,
      and for a Soft player (mode 'soft') only Soft kinds (no alarm, no jump). */
  L.storyKinds = function (seed, off, mode) {
    var H = E().heldout, held = [], soft = mode === 'soft' ? L.softKinds() : null;
    try { held = H && seed ? H.forSeed(seed).eventKinds : []; } catch (e) { held = []; }
    return P12.storyev.kinds.filter(function (k) { return held.indexOf(k) < 0 && !(off && off[k] === false) && (!soft || soft.indexOf(k) >= 0); });
  };
  /** Stories heard in Story or its event version (ids from the runs' extras). */
  L.storiesHeard = function (runs) {
    var u = {};
    (runs || []).forEach(function (r) { if (r && (r.probe === 'story' || r.probe === 'storyev') && r.extra && typeof r.extra.story === 'string') u[r.extra.story] = 1; });
    return u;
  };
  /** Word times estimated from a clip's text when it carries none (story clips): [{w, t0, t1}] in clip time, or null
      when the text's words and the clip's word list disagree (P12.storyev.times). */
  L.textTimes = function (text, words, dur) {
    var T = P12.storyev.times, toks = [];
    // a hyphenated token ("wind-up") is two words in the clip's list, as M.norm splits it
    String(text || '').split(/\s+/).filter(Boolean).forEach(function (t) {
      var end = /[.!?]["')\u201d\u2019]*$/.test(t) ? 'sent' : /[,;:]["')\u201d\u2019]*$/.test(t) ? 'comma' : '', ws = M.norm(t).split(' ').filter(Boolean);
      ws.forEach(function (w, j) { toks.push({ w: w, end: j === ws.length - 1 ? end : '' }); });
    });
    if (!Array.isArray(words) || toks.length !== words.length || !(dur > 2 * T.edge)) return null;
    var tot = 0, ws = toks.map(function (t, i) { var w = t.w.replace(/'/g, '').length + T.word, p = i < toks.length - 1 && t.end ? T[t.end] : 0; tot += w + p; return [w, p]; });
    var span = dur - 2 * T.edge, x = T.edge;
    return ws.map(function (q, i) { var d = q[0] / tot * span, o = { w: toks[i].w, t0: x, t1: x + d }; x += d + q[1] / tot * span; return o; });
  };
  var STOPW = ' the and his her its their our your they them she him was were had has have with for from into onto than then that this there what who which when where why how not but all are one some any off out over under upon about after before again just very too also only ';
  function same(a, b) { return a === b || a + 's' === b || b + 's' === a || a + "'s" === b || b + "'s" === a || a + 'es' === b || b + 'es' === a; }
  /** The passage's scored words: every place it says a content word of a question's answer (three letters or more, not
      a function word). story: {questions}; words: the clip's word list. → [word index]. */
  L.storyScored = function (story, words) {
    var keys = [];
    ((story && story.questions) || []).forEach(function (q) {
      var a = typeof q.answer === 'number' || (/^\d+$/.test(String(q.answer)) && (q.options || []).map(String).indexOf(String(q.answer)) < 0) ? (q.options || [])[+q.answer] : q.answer;
      String(a || '').split(/\s+/).map(function (w) { return M.norm(w); }).forEach(function (w) { if (w.length >= 3 && STOPW.indexOf(' ' + w + ' ') < 0 && keys.indexOf(w) < 0) keys.push(w); });
    });
    var out = [];
    (words || []).forEach(function (w, i) { var n = M.norm(w); if (keys.some(function (k) { return same(k, n); })) out.push(i); });
    return out;
  };
  /** A Soft sound's start near `at` (s, trial time) whose span [t, t + d], widened by m on each side, meets no scored span
      ([[t0, t1]] in trial time), within [lo, hi]; the nearest to `at`, or null. */
  function softFit(spans, at, d, m, lo, hi) {
    for (var k = 0; k <= 200; k++) {
      var dt = k * 0.05, c = [at - dt, at + dt];
      for (var j = 0; j < (k ? 2 : 1); j++) {
        var t = c[j];
        if (t < lo - 1e-9 || t > hi + 1e-9) continue;
        if (!spans.some(function (s) { return t - m < s[1] && t + d + m > s[0]; })) return t;
      }
      if (at - dt < lo && at + dt > hi) break;
    }
    return null;
  }
  var STORY = PROBES.story, storyMake = STORY.make;
  /** Story picks the first passage in its seeded order that the player has not heard in either version; with none
      heard in the event version this is exactly the 1.1 order. */
  STORY.make = function (form, rng, opts) {
    var o = Object.assign({}, opts || {}), X = M.idx(), heard = o.heardStories || {};
    if (Object.keys(heard).length && X.stories.length) {
      var order = ES.core && ES.core.rng ? ES.core.rng('story-order:' + (o.playerSeed || 'p')).shuffle(X.stories) : X.stories.slice();
      var k = order.map(function (s) { return s.id; }).indexOf((order.filter(function (s) { return !heard[s.id]; })[0] || {}).id);
      if (k >= 0) return storyMake.call(this, k, rng, o);
    }
    return storyMake.call(this, form, rng, o);
  };
  STORY.context = function () { var h = {}; try { h = L.storiesHeard(L.records ? L.records.all() : []); } catch (e) { h = {}; } return { heardStories: h }; };
  PROBES.storyev = {
    id: 'storyev', name: 'Story through surprises', distance: 'far', reach: 'far from training', minutes: 2, core: false, proc: 'storyev-1', n: 1, snr: STORY.snr,
    unit: '%', better: 1, sigmaW: 15, sigmaSource: 'working', sigmaX: 6, practice: { c0: 0, sd: 5, q: 0.35 }, ref: null,
    practiceRuns: 0, drift: 0, rtPerUnit: null, needs: 'surprises', events: true,
    short: 'A short story in a busy restaurant with a few sudden sounds, then five questions. Needs Surprises on.',
    measures: 'How much of a short passage you take in and keep when sudden sounds cut in. A check that surprise training costs nothing here. Higher is better.',
    answerHow: 'Listen to the whole story once; a few sudden sounds will cut in. Then answer five questions about it and say how much effort it took.',
    available: function () {
      var X = M.idx();
      if (!X.stories.length) return { ok: false, why: 'The recorded stories arrive in a later build.' };
      var s = L.surprise();
      if (!s.on) return { ok: false, needs: 'surprises', why: 'This check-in plays sudden sounds, so it opens once you switch Surprises on (Settings › Surprises).' };
      if (L.eventsStopped()) return { ok: false, needs: 'surprises', why: 'You stopped surprises in this session, so this check-in, which plays them, waits for your next session.' };
      if (!this.context().kinds.length) return { ok: false, needs: 'surprises', why: 'Every kind of sudden sound this check-in uses is switched off in Settings › Surprises.' };
      return { ok: true };
    },
    context: function () {
      var s = L.surprise(), h = {};
      try { h = L.storiesHeard(L.records ? L.records.all() : []); } catch (e) { h = {}; }
      return { kinds: L.storyKinds(L.heldSeed(), s.kinds, s.mode), mode: s.mode, heardStories: h };
    },
    make: function (form, rng, opts) {
      opts = opts || {};
      var P = P12.storyev, soft = opts.mode === 'soft' ? L.softKinds() : null;
      // the kinds come from context() (switches, held-out set, Soft); a kind Soft does not allow never plays for a Soft
      // player, and with no kind left the passage plays without events (available() keeps the check closed then)
      var kinds = (opts.kinds && opts.kinds.length ? opts.kinds : ['horn', 'alarm', 'impact']).filter(function (k) { return KINDS12.indexOf(k) >= 0 && (!soft || soft.indexOf(k) >= 0); });
      var run = STORY.make.call(STORY, form, rng, opts), next0 = run.next, finish0 = run.finish, made = null;
      run.probe = 'storyev'; run.proc = 'storyev-1';
      run.next = function () {
        var t = next0();
        if (!t) return null;
        if (made && made.t === t) return t;
        var clip = t.audio.parts[0], start = clip.at, end = start + M.dur(clip.clip, 35), r = rng.fork('events' + (run.redraws ? 'r' + run.redraws : '')), evs = [];
        var ks = kindSeq(r.fork('kinds'), kinds, P.max), at = start + P.first + r.next() * P.jitter;
        // Soft: the scored words' estimated spans in trial time (null when no estimate can be made: then no sound plays)
        var spans = null, skipped = 0, lastEnd = -Infinity;
        if (soft) {
          var cm = M.meta(clip.clip) || {}, st = (M.idx().stories || []).filter(function (s) { return s.id === t.meta.items[0]; })[0] || null;
          var tt = L.textTimes(cm.text, cm.words, M.dur(clip.clip, 35)), sc = tt && st ? L.storyScored(st, cm.words) : null;
          spans = sc ? sc.map(function (i) { return [start + tt[i].t0, start + tt[i].t1]; }) : null;
        }
        while (kinds.length && at < end - P.endGap && evs.length < P.max) {
          var kind = ks[evs.length], e = { id: 'e' + evs.length, kind: kind, at: r2(at), db: kind === 'jump' ? 0 : P.db, az: azOf(r.fork('az' + evs.length), P12.through),
            seed: 'storyev:' + rng.seed + ':' + evs.length + (run.redraws ? 'r' + run.redraws : ''), p: kind === 'jump' ? { db: P.jumpDb, dur: P.jumpDur } : {} };
          if (soft) {
            // Full keeps the slot as drawn; Soft moves the sound off the scored words, or leaves it out
            var d = P.softDur[kind] || 0.5, ft = spans ? softFit(spans, at, d, P.softMargin + 0.01 /* the rounding of e.at */, Math.max(start + 0.5, at - P.softWin, lastEnd + P.softGap), Math.min(end - d, at + P.softWin)) : null;
            if (ft === null) { skipped++; at += P.every + (2 * r.next() - 1) * P.jitter; continue; }
            e.at = r2(ft); e.dur = d; e.hard = true;
            e.p = kind === 'siren' ? { dur: d } : kind === 'horn' ? { taps: 1, tap: 0.3, blast: 0 } : kind === 'impact' ? { type: 'door' } : {};
            lastEnd = ft + d;
          }
          evs.push(e);
          at += P.every + (2 * r.next() - 1) * P.jitter;
        }
        if (soft) t.meta = Object.assign({}, t.meta, { softSkipped: skipped, softSpans: spans ? spans.length : null });
        t.id = t.id.replace(/^story-/, 'storyev-'); t.probe = 'storyev';
        t.audio = Object.assign({}, t.audio, { events: evs, react: { raise: 0.35, pauseAbove: 6, maxPause: 4 } });
        t.meta = Object.assign({}, t.meta, { events: evs.map(function (e) { return e.kind + '@' + e.at; }) });
        made = { t: t };
        return t;
      };
      run.finish = function () {
        var f = finish0();
        f.extra = Object.assign({}, f.extra, { events: made ? made.t.audio.events.length : 0, kinds: made ? made.t.audio.events.map(function (e) { return e.kind; }) : [], mode: opts.mode || null, db: P.db,
          skipped: made && soft ? made.t.meta.softSkipped || 0 : null });
        return f;
      };
      return run;
    }
  };

  /* ---- F4 diary item: getting back in after a sudden sound (everyone; outside the weekly average) ---- */
  var DIARY = PROBES.diary;
  if (DIARY && !DIARY.items.some(function (it) { return it.id === 'sudden'; })) {
    DIARY.items.push({ id: 'sudden', extra: true, text: 'A sudden sound cut into a conversation (a siren, a crash, someone calling out): getting back into what was being said.' });
  }
  DIARY.coreIds = ['loud', 'far', 'unusual', 'memory', 'effort'];

  L.probeOrder = ['matrix', 'digits', 'twovoices', 'open', 'rooms', 'newvoice', 'story', 'space', 'through', 'newplace', 'storyev', 'diary'];
})(typeof window !== 'undefined' ? window : globalThis);
