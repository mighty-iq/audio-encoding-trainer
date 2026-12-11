/* Earshot engine — answers (PLAN-v1.1 A2, A4, A6, A7; CONTRACTS-v1.1 §8). One place for how a set asks and how
   an answer is read beyond right or wrong.
   - Formats (A2, A4): a per-exercise ladder of answer formats, entered by readiness in days like the live kinds (B2,
     D9: the exercise's level held over ≥ 2 training days, never in the first week): Crowd, Far, Strange and Repair go
     from 4 options to 6 options drawn from real confusions (Clopper 2006: a closed set behaves like open recognition
     only when its options are many and truly confusable, R11 §4); Repair and Echo end in typed answers (their top
     step); Crowd, Far, Strange and Voices play one set in four as a "Type it" round once their edge has held.
     A format's extra difficulty is a logit offset on the hearing term, learned per exercise from its trials
     (priors: 6 options 0.15, typed 0.5 logit: Clopper's 6 real-error options vs typing, 67 % vs 47 % correct).
     Fix round 4 (RV11b-science H2): a format is played only where the plan can still reach the adaptation floor with
     it (every dial at its easiest level ≥ 0.65 + roomMargin); else the set plays the step below, and after backAfter
     such sets in a row the ladder steps back. In the Edge sims this keeps typed trials at the target (planned
     0.71–0.75 in every exercise, 0.1–0.3 % below the floor; before: 28 %, Echo 75–83 %), and Echo, whose easiest
     typed plan is below the floor for most simulated players, is rarely typed. Six options from a crossed set count
     1 in 4 for guessing (fitOf: the pool pair can be told apart, RV11b-C2).
   - "Not there" trials (A6, a bet; Kidd 2005 on uncertainty, R9 §2.3): in Crowd and Far, at most one a set and
     about 3.5 % of scored trials, never in a tutorial or the first week: the voice with the call sign (Crowd) or the
     sentence after the room cue (Far) is left out, and "Not there" is the right answer. They never move a threshold;
     each player's false-alarm rate is kept. Crowd's call sign comes 0.5–1 s late in 10 % of trials once its runs are
     random (items/crowd.js).
   - "I didn't catch it" (A7): Crowd and Far trials carry question.again, the same mix with the voice 3 dB louder; asking
     for it is a miss without a guess, learned as wrong at the planned level.
   - Fast answers (A7; R9 §6: rapid-guess thresholds, Soland 2021): a tap faster than the player's own threshold — the
     1st percentile of their response times on correct trials over the last 200 (all of them, set aside or not), and
     never under 400 ms after the answers open (ruling R8 as amended by the lead, 2026-12-03: a genuine fast listener
     takes about half a second to choose among four to six visible options) — is set aside: not scored, no learner
     update; the set goes on.
   - Error profiles (A7): misses by kind (another voice's word, a sound-alike, a detail of the wrong question, a
     number, a false "not there"…) per exercise, a tip between sets when one kind dominates the set's misses, and the
     plateau card's reason. The player's own confusions (answer → what was picked) feed the options (A2). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var NOT_THERE = '(not there)';
  var P = {
    catchP: 0.035, catchEx: { crowd: 1, far: 1 }, catchMax: 1, catchFrom: 3,
    lateP: 0.1, lateMin: 0.5, lateMax: 1.0,
    typeItEvery: 4, againDb: 3, fastFloor: 400, fastPct: 0.01, fastKeep: 200, fastMin: 40,
    // RV11b-science H2: a format needs its easiest plan at the floor + roomMargin; backAfter sets without it step back
    roomMargin: 0.05, backAfter: 3, midMargin: 0.02,
    firstWeekDays: 7, heldDays: 2, dayTrials: 40,
    zPrior: { six: 0.15, type: 0.5 }, zMax: 2.5, zMin: { six: 0, type: -1.5 }, eta: 0.08, typedGamma: 0.02,
    // RV11-science M4: a typed slot keeps the tapped step's floor where that floor is attribution between heard voices
    // (B9: Crowd; Voices, whose names and words come from the voices the player knows): typing one of the heard words
    // is right 1/(1 + k) of the time; elsewhere a typed guess is nearly never right (typedGamma)
    typedTapFloor: { crowd: 1, voices: 1 },
    // B-01 (RV11b-science H2's other route): Echo's typed step asks ONE of a message's questions typed and the others
    // tapped (question.mode 'mixed', slot.mode 'type' | 'tap'): its easiest plan at the prior is about 0.73 against 0.63
    // with every question typed, so the step can stay above the floor; the typed offset learns from the typed slot only
    typedOne: { echo: 1 },
    tipMin: 5, tipShare: 0.5, profKeep: 0.98, confKeep: 6
  };
  // the format ladder of each exercise ('tap' = the exercise's own option count)
  // Conversation (D7): its typed top step asks two questions about what was said, one line each (no "who said it")
  var STEPS = { crowd: ['tap', 'six'], far: ['tap', 'six'], strange: ['tap', 'six'], repair: ['tap', 'six', 'type'], echo: ['tap', 'type'], seek: ['tap'], voices: ['tap'],
    conversation: ['tap', 'type'] };
  var TYPE_IT = { crowd: 1, far: 1, strange: 1, voices: 1 };
  var SIX = { crowd: 1, far: 1, strange: 1, repair: 1 };

  function dayKey(t) { return new Date(t).toDateString(); }
  function lrOf(x) { return E.lrOf ? E.lrOf(x) : x; }
  function L(z) { return E.math.L(z); }
  function logit(p) { return E.math.logit(p); }

  // ---- readiness and the format record (learner state fmt[ck] = {s, d, k, z6, n6, zt, nt, at})
  function firstWeekOver(lr, now) { var st = lr.state; return !!st.first && (now - st.first) / 86400000 >= P.firstWeekDays; }
  /** The exercise's level has held over ≥ 2 training days (its level history, as for the live kinds), after the first week. */
  function held(lr, ex, ck, now) {
    if (!E.stage || !firstWeekOver(lr, now)) return false;
    var h = ((lr.state.lvl || {})[ck] || []);
    return h.length >= P.heldDays + 1 && E.stage.flatOrImproving(lr, ck);
  }
  function rec(lr, ck) { var st = lr.state; st.fmt = st.fmt || {}; return (st.fmt[ck] = st.fmt[ck] || { s: 0, d: '', k: 0, z6: P.zPrior.six, n6: 0, zt: P.zPrior.type, nt: 0, at: 0 }); }
  function trainingDaysSince(lr, ex, day) {
    if (!E.dose || !day) return 0;
    var t0 = new Date(day).getTime();
    return E.dose.trainingDays(lr, ex, P.dayTrials).filter(function (d) { return new Date(d).getTime() > t0; }).length;
  }
  function eligible(sc) {
    return !!(sc && sc.learn && sc.set && sc.set.sched && !sc.check && (sc.kind === 'normal' || !sc.kind) && !sc.pin && !sc.set.pin &&
      !(typeof sc.set.focus === 'string' && !sc.set.sched.hp) && ['edge', 'focus', 'variety'].indexOf(sc.mode) >= 0);
  }
  /** The format of a set: {mode: 'tap'|'type', n: 4|6|null, step, why: 'type-it'|'top'|null}. write: advance the
      ladder and count the set (flow.start); else a preview (planner). */
  function setFormat(lr, ex, opts, write) {
    opts = opts || {};
    lr = lrOf(lr);
    var now = opts.now || lr.clock(), ck = opts.ck || lr.ctxKey(ex, !!opts.headphones), steps = STEPS[ex] || ['tap'];
    var today = E.dose && E.dose.dayOf ? E.dose.dayOf(lr, now) : dayKey(now);           // the sitting's day (RV11 L8)
    var out = { mode: 'tap', n: null, step: 'tap', why: null };
    if (!opts.eligible) return out;
    var r = write ? rec(lr, ck) : JSON.parse(JSON.stringify((lr.state.fmt || {})[ck] || { s: 0, d: '', k: 0 })), ok = held(lr, ex, ck, now);
    if (!write && opts.kAdd) r.k = (r.k || 0) + opts.kAdd;       // a preview of a later set of the same plan
    // a step enters once the level has held and the step before it has been played on ≥ 2 training days
    if (ok && r.s < steps.length - 1 && r.d !== today && (r.s === 0 || trainingDaysSince(lr, ex, r.d) >= P.heldDays)) { r.s++; r.d = today; r.fb = 0; if (write) r.at = now; }
    var step = steps[Math.min(r.s, steps.length - 1)];
    out.step = step;
    if (step === 'six' && SIX[ex]) out.n = 6;
    if (step === 'type') { out.mode = 'type'; out.why = 'top'; }
    else if (TYPE_IT[ex] && ok) {
      if ((r.k || 0) % P.typeItEvery === P.typeItEvery - 1) { out.mode = 'type'; out.why = 'type-it'; }
      r.k = (r.k || 0) + 1;
    }
    if (out.mode === 'type') { out.n = null; if (typedOne(ex)) out.one = true; }
    // RV11b-science H2 (fix round 4): a format makes trials harder only where the dials can still bring the plan to the
    // edge: when even every dial at its easiest level is predicted below the floor + P.roomMargin with it, the set plays
    // the step below (typed → the tapped step, six options → four); after P.backAfter such sets in a row the ladder
    // itself steps back (it can step up again by the usual rule: the level held, two training days on the step below)
    var failed = opts.room !== false ? fallback(lr, ex, ck, out, P.roomMargin) : null, fell = out.fell || null;
    if (write && opts.room !== false) {
      // only sets that could not play the ladder's own step count toward stepping it back ("Type it" rounds do not)
      var own = steps[Math.min(r.s, steps.length - 1)];
      if (fell && r.s > 0 && failed && failed[own]) {
        r.fb = (r.fb || 0) + 1;
        if (r.fb >= P.backAfter) { r.s--; r.d = today; r.fb = 0; r.at = now; out.back = true; }
      } else if (!fell && (out.mode === 'type' || out.n === 6)) r.fb = 0;
    }
    return out;
  }
  /** The step below for a set whose format has no room (out = {mode, n, step, why}, changed in place: typed → the
      tapped step below it ("Type it": the ladder's own step), six options → four; out.fell = the format first left,
      out.why 'room'). Returns the formats that had no room ({type, six}) or null. flow.next calls it mid-set too. */
  function fallback(lr, ex, ck, out, margin) {
    var steps = STEPS[ex] || ['tap'], failed = null;
    for (var g = 0; g < 3 && (out.mode === 'type' || out.n === 6) && !hasRoom(lr, ex, ck, out.mode === 'type' ? 'type' : 'six', margin); g++) {
      var f = out.mode === 'type' ? 'type' : 'six';
      failed = failed || {}; failed[f] = 1; out.fell = out.fell || f;
      if (f === 'type') {
        var below = out.step === 'type' ? steps[Math.max(0, steps.indexOf('type') - 1)] : out.step;
        out.mode = 'tap'; out.n = below === 'six' && SIX[ex] ? 6 : null; out.step = below === 'six' ? 'six' : 'tap';
      } else { out.n = null; out.step = 'tap'; }
      out.why = 'room';
    }
    return failed;
  }
  /** A format's plan context for the controller ({z, g, fmt}: learned offset, guessing floor at the planned dials). */
  function fmtPlan(lr, ex, ck, fmt) {
    // B-01: one typed question in k (the plan mixes the typed slot's chance with the tapped slots')
    if (fmt === 'type' && typedOne(ex)) return { z: fmtZ(lr, ck, 'type'), g: planFloor(ex, 'type'), fmt: 'type', share: 1 / Math.max(1, (E.dialMeta && E.dialMeta[ex] && E.dialMeta[ex].slots) || 1) };
    if (fmt === 'type') return { z: fmtZ(lr, ck, 'type'), g: planFloor(ex, 'type'), fmt: 'type' };
    if (fmt === 'six') return { z: fmtZ(lr, ck, 'six'), g: planFloor(ex, 'six'), fmt: 'six' };
    return null;
  }
  /* B-01: the mixed format plays only where the answer box can show a typed line beside tapped options (the shell sets
     ES.engine.answers.uiMixed = true; sims and tests set it themselves); else Echo's typed step types every question. */
  function typedOne(ex) { return !!P.typedOne[ex] && E.answers && E.answers.uiMixed === true; }
  /** B-01: the planned chance of the typed slot in a mixed trial planned at p (the hearing term found from p). */
  function typedSlotP(lr, ex, ck, dials, p) {
    var f = fmtPlan(lr, ex, ck, 'type'); if (!f || !f.share) return null;
    var lp = E.model.lapse, g0 = lrOf(lr).gammaOf(ex, dials), gt = typeof f.g === 'number' ? f.g : g0;
    var ft = function (F) { return f.z ? L(logit(Math.max(1e-9, Math.min(1 - 1e-9, F))) - f.z) : F; };
    var mix = function (F) { return (1 - f.share) * (g0 + (1 - g0 - lp) * F) + f.share * (gt + (1 - gt - lp) * ft(F)); };
    var lo = 1e-6, hi = 1 - 1e-6;
    for (var i = 0; i < 40; i++) { var mid = (lo + hi) / 2; if (mix(mid) < p) lo = mid; else hi = mid; }
    return gt + (1 - gt - lp) * ft((lo + hi) / 2);
  }
  /** Whether the plan can reach the floor + margin (default P.roomMargin) with a format here (controller.room). */
  function hasRoom(lr, ex, ck, fmt, margin) {
    var C = E.controller, M = E.model;
    if (!C || typeof C.room !== 'function' || !M) return true;
    var p = C.room(lr, ex, { ck: ck, fmt: fmtPlan(lr, ex, ck, fmt) });
    return p === null || p >= M.floor + (typeof margin === 'number' ? margin : P.roomMargin);
  }
  /* RV11b-C2 (lead, fix round 4): six options built from a crossed set (R14: the answer and the frame's other endings,
     src 'cue', after any other voices' words, src 'masker') plus a pool pair (items/common.js pairMore) can be told
     apart: in Repair's strong-context frames the pair never fits the sentence ("For her birthday she got a … curry /
     puppy"), and elsewhere it shares neither the crossed set's class nor its rhyme (real data, 2,000 seeds a generator:
     the most-typical and phonetic-hub responders pick the answer 0.23–0.25 of the time at six options in Far and
     Strange, against 1/6). A guesser drops the pair, so the floor counts only the rest: `fit` = the options that still
     fit (set by flow.answer11; a generator that makes all six alike sets slot.fit = 6 itself); learner.slotFloor reads
     it. Options that are not from a crossed set (no src 'cue') keep 1/options. */
  function fitOf(spec, sl) {
    var n = sl && Array.isArray(sl.options) ? sl.options.length : 0;
    if (!n) return null;
    if (typeof sl.fit === 'number') return sl.fit >= 1 && sl.fit <= n ? sl.fit : null;
    if (!sl.src || n <= 4) return null;
    var ks = Object.keys(sl.src), cue = ks.filter(function (w) { return sl.src[w] === 'cue'; }).length;
    if (!cue) return null;
    var f = 1 + cue + ks.filter(function (w) { return sl.src[w] === 'masker'; }).length;
    return f >= 2 && f < n ? f : null;
  }
  /** The guessing floor a plan uses for a format before its trial exists: null = the exercise's own (lr.gammaOf: four
      options, Crowd's B9 floor, Voices' cast); typed: typedGamma, or the exercise's own where typed slots keep it
      (typedTapFloor); six options: 1 in the options that fit (fitOf): 1/4 where six-option slots come from a crossed set
      (real data: Far and Repair all of them, Strange 9 in 10), else 1/6. */
  var SIX_FIT = { far: 4, strange: 4, repair: 4 };
  function planFloor(ex, fmt, dials) {
    if (fmt === 'type') return P.typedTapFloor[ex] ? null : P.typedGamma;
    if (fmt !== 'six' || ex === 'crowd') return null;
    return 1 / (SIX_FIT[ex] || 6);
  }
  /** The format's difficulty offset (logits on the hearing term) for this exercise context: 0 for its own tap format. */
  function fmtZ(lr, ck, fmt) {
    var r = ((lrOf(lr).state.fmt || {})[ck]) || {};
    if (fmt === 'type') return typeof r.zt === 'number' ? r.zt : P.zPrior.type;
    if (fmt === 'six') return typeof r.z6 === 'number' ? r.z6 : P.zPrior.six;
    return 0;
  }
  /** Learn a format's offset from one trial: the plan expected p (with the offset), the player got prop. */
  function learnFmt(lr, ck, fmt, p, prop) {
    if (fmt !== 'six' && fmt !== 'type') return;
    var r = rec(lrOf(lr), ck), zk = fmt === 'type' ? 'zt' : 'z6', nk = fmt === 'type' ? 'nt' : 'n6';
    var n = r[nk] || 0, eta = Math.max(P.eta / 4, P.eta * 20 / (20 + n));
    var g = Math.max(0.15, p * (1 - p));
    // typed answers may turn out no harder than tapped ones in an exercise (zt below 0; RV11-science M4): the offset
    // follows what the trials show, so typed rounds never inflate the threshold
    r[zk] = Math.round(Math.max(P.zMin[fmt === 'type' ? 'type' : 'six'], Math.min(P.zMax, (typeof r[zk] === 'number' ? r[zk] : P.zPrior[fmt === 'type' ? 'type' : 'six']) + eta * (p - prop) / g)) * 1000) / 1000;
    r[nk] = n + 1;
  }

  // ---- "not there" trials
  function catchDue(sc, dec, rng) {
    if (!P.catchEx[sc.ex] || !eligible(sc) || dec.warmup || dec.overnight) return false;
    if ((sc.catchN || 0) >= P.catchMax || (sc.i || 0) < P.catchFrom) return false;
    if (!firstWeekOver(sc.lr, sc.lr.clock())) return false;
    return rng.next() < P.catchP;
  }
  /** Leave the voice out (Crowd: the call sign's voice; Far: the sentence after the room cue); "Not there" is right. */
  function makeCatch(spec) {
    var a = spec.audio, map = {}, kept = [];
    (a.parts || []).forEach(function (p, i) { if (p.role !== 'target') { map[i] = kept.length; kept.push(p); } });
    if (kept.length === (a.parts || []).length) return null;
    a.parts = kept;
    var m = spec.meta;
    m.catch = { kind: 'absent', answers: spec.question.slots.map(function (s) { return s.answer; }) };
    spec.question.slots.forEach(function (s) { if (s.foils) s.foils[s.answer] = 'absent'; s.answer = NOT_THERE; });
    m.scoredAt = (m.scoredAt || []).map(function () { return null; });
    if (m.live && m.live.parts) m.live.parts = m.live.parts.filter(function (lp) { return map[lp.i] !== undefined; }).map(function (lp) { lp.i = map[lp.i]; return lp; });
    m.levelRank = null;
    var who = spec.ex === 'crowd' && m.callSign && m.cue === 'callsign' ? m.callSign : null;
    spec.feedback.text = spec.ex === 'crowd' ? (who ? who + ' did not call this time: nobody said “' + who + '”.' : 'The voice you were waiting for did not speak this time.')
      : 'The voice said nothing after the first phrase this time.';
    spec.feedback.replays = (spec.feedback.replays || []).filter(function (r) { return r.audio === a; });
    if (spec.question.again) spec.question.again.audio = againAudio(spec);
    return spec;
  }
  /** The same mix with the voice to follow P.againDb louder ("I didn't catch it"); a "not there" trial plays as it was. */
  function againAudio(spec) {
    var a = JSON.parse(JSON.stringify(spec.audio));
    (a.parts || []).forEach(function (p) { if (p.role === 'target') p.db = Math.round(((+p.db || 0) + P.againDb) * 100) / 100; });
    return a;
  }

  // ---- response times and fast answers (rt: ms from the moment the answer keys became active to the first input)
  function rtOf(response) {
    if (!response) return null;
    if (typeof response.rt === 'number' && isFinite(response.rt)) return response.rt;
    return null;
  }
  function threshold(lr, ex) {
    var a = (((lrOf(lr).state.rt || {})[ex]) || []).filter(function (x) { return typeof x === 'number'; });
    if (a.length < P.fastMin) return P.fastFloor;
    var b = a.slice().sort(function (x, y) { return x - y; }), pq = b[Math.floor(P.fastPct * (b.length - 1))];
    return Math.max(P.fastFloor, pq);
  }
  function noteRT(lr, ex, rt) {
    var st = lrOf(lr).state; st.rt = st.rt || {};
    var a = st.rt[ex] = st.rt[ex] || [];
    a.push(Math.round(rt / 10) * 10);
    if (a.length > P.fastKeep) a.splice(0, a.length - P.fastKeep);
  }

  // ---- error profiles, confusions, tips
  // talker: Conversation's "Who said it?" given to another voice (the right word, the wrong talker)
  // hedge: a typed line with two guesses for one word (R15)
  var KIND_OF = { masker: 'voice', neighbour: 'soundalike', context: 'binding', number: 'number', random: 'other', none: 'none', absent: 'notthere', again: 'again', typed: 'typed',
    talker: 'talker', hedge: 'hedge' };
  function noteErrors(lr, ex, spec, res) {
    var st = lrOf(lr).state; st.ep = st.ep || {}; st.conf = st.conf || {};
    var e = st.ep[ex] = st.ep[ex] || { n: 0 };
    Object.keys(e).forEach(function (k) { if (k !== 'n' && k !== 'at') e[k] = Math.round(e[k] * P.profKeep * 1000) / 1000; });
    e.n = Math.round(((e.n || 0) * P.profKeep + 1) * 1000) / 1000; e.at = lrOf(lr).clock();
    (res.slots || []).forEach(function (r, i) {
      if (r.correct) return;
      var k = KIND_OF[r.foil] || (r.foil && /real-word|wrong|typo/.test(r.foil) ? 'typed' : 'other');
      e[k] = Math.round(((e[k] || 0) + 1) * 1000) / 1000;
      // the player's own confusion: this answer heard as that word (A2: it can come back as this word's foil)
      var sl = spec.question.slots[i], ans = sl && sl.answer, pk = r.picked;
      if (ans && pk && typeof pk === 'string' && ans !== NOT_THERE && pk !== NOT_THERE && sl.kind !== 'locate' && (sl.options || []).indexOf(pk) >= 0) {
        // the key moves to the end (the store keeps the most recently written confusions: RV11-code M1, fix3-core)
        var key = String(ans).toLowerCase(), c = (st.conf[key] || []).filter(function (w) { return w !== String(pk).toLowerCase(); });
        delete st.conf[key]; st.conf[key] = c;
        c.push(String(pk).toLowerCase()); if (c.length > P.confKeep) c.splice(0, c.length - P.confKeep);
      }
    });
  }
  /** The player's misses in an exercise by kind (shares of the recent misses, older ones fading). */
  function profile(lr, ex) {
    var e = ((lrOf(lr).state.ep || {})[ex]) || null;
    if (!e) return null;
    var keys = Object.keys(e).filter(function (k) { return k !== 'n' && k !== 'at'; }), miss = keys.reduce(function (a, k) { return a + e[k]; }, 0), out = { trials: e.n, misses: Math.round(miss * 10) / 10, kinds: {} };
    keys.forEach(function (k) { out.kinds[k] = miss ? Math.round(e[k] / miss * 100) / 100 : 0; });
    var top = keys.filter(function (k) { return TIPS[k]; }).sort(function (a, b) { return e[b] - e[a]; })[0];
    if (top && miss >= 8 && out.kinds[top] >= P.tipShare) out.top = top;
    return out;
  }
  // tips name what the player can do; they claim nothing about results
  var TIPS = {
    voice: { title: 'Wrong voice, not wrong ears', text: 'Most misses were words another voice said. Lock on to the voice that says the call sign and stay with that voice to its last word.' },
    soundalike: { title: 'Sound-alikes', text: 'Most misses were words that sound like the right one. Listen for the first and the last sound of the word as well as its vowel.' },
    binding: { title: 'Right detail, wrong question', text: 'Most misses were details from the message given to the wrong question. As each detail comes, tie it to what it is: who, where, when.' },
    number: { title: 'The number at the end', text: 'Most misses were the number. Keep some attention for the end of the phrase, where the number comes.' },
    notthere: { title: 'Not there is an answer', text: 'You picked a word when the voice never called. When you did not hear the call, "Not there" is the right answer.' },
    // R8 (RV11-claims C11-05): a tap is set aside when it is faster than the player's own quickest correct answers
    fast: { title: 'A breath before the tap', text: 'Some answers came faster than your own quickest answers, so they were set aside. A moment after the sound costs nothing.' },
    again: { title: 'Hear it again', text: 'You asked to hear several trials again. That is what the key is for; the louder replay shows what was said.' },
    talker: { title: 'Who said it', text: 'Most misses were a right word given to the wrong voice. As each voice starts, give it a label and tie its key words to it.' },
    hedge: { title: 'One answer per word', text: 'Several answers held two guesses for one word, and two guesses count as a miss. Type the one you heard best.' }
  };
  /** One tip for the set just played, from its misses (and fast answers), or null. */
  function tipFor(results) {
    var cnt = {}, miss = 0, fast = 0;
    (results || []).forEach(function (r) {
      if (r.aside) { fast++; return; }
      (r.foils || []).forEach(function (f) { if (!f) return; var k = KIND_OF[f] || 'other'; cnt[k] = (cnt[k] || 0) + 1; miss++; });
    });
    if (fast >= 2) return { kind: 'fast', title: TIPS.fast.title, text: TIPS.fast.text, n: fast };
    var top = Object.keys(cnt).filter(function (k) { return TIPS[k]; }).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
    if (!top || miss < P.tipMin || cnt[top] / miss < P.tipShare) return null;
    return { kind: top, title: TIPS[top].title, text: TIPS[top].text, n: cnt[top], of: miss };
  }
  /** A sentence for the plateau card's reason when one kind of miss dominates, or ''. */
  function profileText(lr, ex) {
    var p = profile(lr, ex);
    if (!p || !p.top) return '';
    var what = { voice: 'another voice’s words', soundalike: 'sound-alikes of the right word', binding: 'details given to the wrong question', number: 'the number',
      notthere: 'a word picked when the voice never called', again: 'trials you asked to hear again', talker: 'a right word given to the wrong voice',
      hedge: 'two guesses typed for one word' }[p.top];
    return what ? 'About ' + Math.round(p.kinds[p.top] * 100) + ' % of your recent misses here were ' + what + '.' : '';
  }
  function noteCatch(lr, ex, fa) {
    var st = lrOf(lr).state; st.fa = st.fa || {};
    var r = st.fa[ex] = st.fa[ex] || { n: 0, fa: 0, at: 0 };
    r.n++; if (fa) r.fa++; r.at = lrOf(lr).clock();
  }
  /** "Not there" trials so far and the false alarms among them (a word picked when the voice never called). */
  function faRate(lr, ex) {
    var r = ((lrOf(lr).state.fa || {})[ex]) || { n: 0, fa: 0 };
    return { n: r.n, fa: r.fa, rate: r.n ? Math.round(r.fa / r.n * 100) / 100 : null };
  }
  function confusions(lr, word) {
    var l = lr && lr.state ? lr : null;
    return l && l.state.conf ? (l.state.conf[String(word).toLowerCase()] || []).slice().reverse() : [];
  }

  E.answers = { NOT_THERE: NOT_THERE, P: P, STEPS: STEPS, TYPE_IT: TYPE_IT, SIX: SIX, TIPS: TIPS, held: held, eligible: eligible, setFormat: setFormat, fmtZ: fmtZ,
    fitOf: fitOf, planFloor: planFloor, fmtPlan: fmtPlan, hasRoom: hasRoom, fallback: fallback, typedOne: typedOne, typedSlotP: typedSlotP, uiMixed: false,
    learnFmt: learnFmt, catchDue: catchDue, makeCatch: makeCatch, againAudio: againAudio, rtOf: rtOf, threshold: threshold, noteRT: noteRT, noteErrors: noteErrors,
    profile: profile, tipFor: tipFor, profileText: profileText, noteCatch: noteCatch, faRate: faRate, confusions: confusions, firstWeekOver: firstWeekOver };
})(typeof window !== 'undefined' ? window : globalThis);
