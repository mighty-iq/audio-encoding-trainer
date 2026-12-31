/* Earshot engine — sudden events (1.2; PLAN-v1.2 B3–B5, B8, B10, C1–C3; CONTRACTS-v1.2 §2.2–§2.4; R18 §6–§8,
   R19 §7–§8). The engine side of the surprise layer: which sets and trials carry an event, which kind, when, how loud
   and from where (the renderer, js/audio, makes the sound from the event's seed); how a trial's scored words are tagged
   (during / after / clear) from the render report; the `events` dial (a ladder of six rungs) and how it moves.
   - Who: only players with settings.surprise.mode 'soft' or 'full' (default 'off': CONTRACTS-v1.2 §0) and the trial's
     venue family unlocked (settings.surprise.unlocked[family], recorded by the shell when ready() says so); only in
     scheduled training sets (Edge, Focus, Variety: flow + stage.js), never in tutorials, fixed sets (learn:false),
     Path, Free, the Lab or "not there" trials. B8: Crowd, Conversation, Repair, Far. Missions has no rendered trials
     (dials.js: D.missions = []), so its surprise part is a real-world mission, not an engine dial; Echo later.
   - B5 rate: per set 25, 40 or 60 % of its trials (drawn from the set's seed), one set in five without; never the set's
     first two trials (R19 §8.2: not in the first trial; the set's warm-ups); two events in one trial only on rung 5.
     Nothing on screen announces them (R18 §8.5): the plan lives in sc.set.ev and spec.audio.events only.
   - B3 timing (R18 §8.4, §8.7; DECISIONS 2026-12-17 17:37 and 17:48 UTC): never in the first 0.5 s of target speech.
     At rungs 1–2 (and so for every Soft player) a surprise never covers a key word: it starts after one key word ends
     and ends 0.1–0.3 s before the next begins ('clear'), or sits in the lead-in or the tail ('tail', the trial made
     longer to hold it); the renderer cuts it at its planned length (ev.hard). Key words: the scored words; in Crowd
     also the call sign and a cue phrase (they say which voice to follow); in Conversation every word of the question's
     options. From rung 3 an event may cover words: onset 100–300 ms before a scored word ('before') or over one
     ('over', one event in three), at least 1.5 s of target speech after the onset where the exercise has that much
     (else ≥ one scored word after it: ev.short). Conversation places each event by an option drawn uniformly from the
     question's options, never by the answer (RV12-science M3), so where the sound falls tells nothing of it. From 45°
     to 180° away from the target, never from its place.
   - Settings are read again at every trial (RV12-code H1, H2): Off, a kind switched off, Soft and the session's stop
     take effect from the next trial, Wild Night included. A trial that cannot hold the accuracy floor with its event
     (or has no place for it) gets the event of a lower rung instead (C12-09), and none only when rung 1 does not fit.
   - B4 ladder (R18 §8.7; R19 §8.2 axes predictability, intensity, overlap, density, novelty; R18 addendum (Levy 2025):
     artificial alerts arouse more, so alarms come late): one axis per step on the low rungs — 1 distant (density on:
     gradual onsets, −6..0 dB, everyday kinds, never over a key word) → 2 sudden (intensity: abrupt onsets, 0..+6 dB,
     horns and impacts) → 3 overlap (one event in three over a key word; scene jumps) → 4 mixed (novelty, intensity and
     predictability: every kind incl. alarms, calls and names, +3..+10 dB, from behind) → 5 rush (density: a second
     event in a third of event trials, pass-by sirens with Doppler; louder events make the talker pause). Soft caps at
     rung 2. Up after success (accuracy on the rung's event trials near the plan), at most one step a training day; down
     on a safety signal (the stop control used, high tension taps, many misses, a surprise set left early).
   - B10: an event trial moves no threshold (1.3 C-07: but by its 'clear' words, learner.js clearSlots), no format offset, no response-time record, no switch cost and never the
     Earshot level (E.evidence(spec) is false; learner.update counts its exposure only); its words feed the recovery
     model (recovery.js) through the trial row's `ev` and `tags` columns (migrate.js).
   - C1 coping actions, C2 notice-then-return, C3 tension taps: question.actions / question.notice / question.tense on
     event trials (the shell's screens), logged with the trial (response.act, response.notice, response.tense).
   State in the learner record (store v3, merge: newest `at` per exercise): ev[ex] = {r, since, d, at, n, h, last, k}:
   rung, when it started, the day of its last move, last write, event trials at the rung, their last outcomes
   [[prop, planned-without-event, rung]], the last two kinds, kinds met (counts).
   Every number from the research notes sits in P with its source; numbers that wait on a paper say which one. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  function I() { return E.items; }
  function X() { return E.items.data; }
  function C() { return E.items.common; }

  var P = {
    // B8: exercises with events and their venue family (the Night out map's lines, js/game/data.js)
    EX: { crowd: 'crowd', conversation: 'crowd', repair: 'crowd', far: 'far' },
    // the head exercise of each family (ready(): a confirmed level there opens the family)
    HEAD: { crowd: 'crowd', far: 'far' },
    KINDS: ['siren', 'horn', 'alarm', 'impact', 'cheer', 'laugh', 'shout', 'callout', 'jump'],
    // B1/D3: held out for the Lab for every player; the engine never puts them in training
    HELD: ['bark', 'bell', 'chirp'],
    // settings.surprise.kinds has no switch of its own for laughs: the crowd-burst switch (cheer) covers them
    SWITCH: { laugh: 'cheer' },
    // B5 (R18 §8.5): rates per set and the share of sets without events
    RATES: [0.25, 0.4, 0.6], NONE: 0.2, FIRST: 2,
    // Soft: rungs 1–2 (contract §2.3) and events at most +3 dB re speech (R18 §5.1 (2)); Full: event RMS at most +10 dB
    // re speech (R18 §5.1 (1)); the renderer's peak cap (−5 dBFS, +15 over the mix) holds besides
    SOFT_MAX: 2, CAP: { soft: 3, full: 10 },
    LADDER: [
      { name: 'none', kinds: [] },
      { name: 'distant', kinds: ['siren', 'cheer', 'laugh'], db: [-6, 0], fade: [1, 5], over: 0, az: [45, 135], two: 0 },
      { name: 'sudden', kinds: ['siren', 'cheer', 'laugh', 'horn', 'impact'], db: [0, 6], fade: [0, 0], over: 0, az: [45, 135], two: 0 },
      { name: 'overlap', kinds: ['siren', 'cheer', 'laugh', 'horn', 'impact', 'jump'], db: [0, 6], fade: [0, 0], over: 1 / 3, az: [45, 135], two: 0 },
      { name: 'mixed', kinds: ['siren', 'cheer', 'laugh', 'horn', 'impact', 'jump', 'alarm', 'shout', 'callout'], db: [3, 10], fade: [0, 3], fadeP: 0.4, over: 1 / 3, az: [45, 180], two: 0 },
      { name: 'rush', kinds: ['siren', 'cheer', 'laugh', 'horn', 'impact', 'jump', 'alarm', 'shout', 'callout'], db: [4, 10], fade: [0, 3], fadeP: 0.4, over: 1 / 3, az: [45, 180], two: 1 / 3, pass: true }
    ],
    // R18 §8.2: each kind's own level range (dB of its loudest 0.4 s re the mix's active level; impacts: RMS ≤ +3 with
    // peaks up to +15, which the renderer caps) and duration range (s); a scene jump's db is the bed's rise (6–12)
    DB: { siren: [-6, 6], pass: [-3, 10], horn: [0, 10], alarm: [-3, 6], impact: [-10, 3], cheer: [0, 6], laugh: [0, 6], shout: [-3, 6], callout: [0, 6], jump: [6, 12] },
    DUR: { wail: [3, 15], yelp: [2, 8], twotone: [3, 10], pass: [6, 15], horn: [0.15, 2], alarm: [1, 5], impact: [0.1, 1.5], cheer: [1.5, 4], laugh: [1.5, 4],
      shout: [0.5, 2.5], callout: [0.4, 1], jump: [2, 5] },
    // per exercise: how often each kind comes when it may (Far: outdoor sirens and horns; Conversation: a party)
    W: { far: { siren: 2, horn: 1.5, impact: 0.7 }, conversation: { cheer: 1.5, laugh: 1.5, impact: 1.3, shout: 1.3 }, crowd: {}, repair: {} },
    // B3 timing (R18 §8.4)
    T: { lock: 0.5, before: [0.1, 0.3], overFrac: 0.5, after: 1.5, tail: 1.0, second: 2.5 },
    // no-cover placement (rungs 1–2, Soft; R18 §8.7): the event ends gap s before the next key word (R18 §1.1's
    // interrupters: 100–300 ms), starts ≥ after s past the last one (≥ start s into the trial); in the tail it starts
    // tail s after the last key word and lasts at most tailMax s, the trial lengthened to hold it plus pad s (ours)
    NOCOVER: { gap: [0.1, 0.3], after: 0.05, start: 0.15, tail: [0.1, 0.3], tailMax: 2.5, pad: 0.3 },
    // the shortest each kind may be made to fit a gap (s; ours): a siren of 1.2 s still sweeps or alternates, a cheer
    // keeps a 0.3-s rise and fall, one horn tap, one door or dish
    MINDUR: { siren: 1.2, cheer: 0.6, laugh: 0.6, horn: 0.15, impact: 0.3, alarm: 0.5, shout: 0.4, callout: 0.4, jump: 2 },
    // Conversation (RV12-science M3, DECISIONS 2026-12-17 17:48 UTC): the first option word after a sound is the answer at
    // most CONV_T of the time (the rule: chance + 0.05 = 0.30; 0.03 of margin)
    CONV_T: 0.27,
    // the 'after' window: words that start after an event's end and before the later of end + 2 s (contract §2.2) and
    // onset + 3 s (R18 addendum, Levy 2025: skin conductance peaks 2–3 s after an event)
    AFTER: { end: 2, onset: 3 },
    // Planned cost of an event on a trial's accuracy, per rung (accuracy units), before the player's own data: R18 §6.3's
    // assumption of 15–20 points on the next item at a 75–85 % baseline, about half of a trial's scored words hit.
    // PAPER: Liang, Brown, Noyce & Shinn-Cunningham 2025, JASA 158(5):4048–4058, supplementary material (absolute
    // accuracies with and without events) — correct COST from it. K0: the prior's weight in trials.
    COST: [0, 0.04, 0.08, 0.11, 0.14, 0.17], COST_K0: 10, COST_MAX: 0.25,
    // B4 moves (R19 §8.2: up after success, down on safety signals); acc on the 0–1 proportion right
    UP: { n: 12, acc: 0.62 }, DOWN: { n: 8, acc: 0.45, tense: 2.5, tenseN: 3 },
    H: 16,
    // C2 (R19 §8.4): own call sign on about 1 in 12 event trials at Full; C3 (R19 §4.3, §5.4): tension tap on about 1 in
    // 4 event trials, at most 3 a set; C1 (R19 §8.3): one of each action a set
    NOTICE: 1 / 12, TENSE: 1 / 4, TENSE_MAX: 3, ACTION_DB: 3,
    REACT: { raise: 0.35, pauseAbove: 6, maxPause: 4 }
  };

  function num(x) { return typeof x === 'number' && isFinite(x); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function uni(r, a) { return a[0] + (a[1] - a[0]) * r.next(); }
  function dayOf(lr, t) { return E.dose && E.dose.dayOf ? E.dose.dayOf(lr, t) : new Date(typeof t === 'number' ? t : lr.clock()).toDateString(); }

  // ---- settings (profile.settings.surprise, store v3; flow.start's opts.surprise overrides it: sims and tests)
  var OFF = { mode: 'off', kinds: {}, myCall: '', unlocked: {}, stops: [] };
  function settings(opts) {
    var s = opts && opts.surprise;
    if (!s) {
      try { var S = ES.core && ES.core.store; s = S && S.peek ? (((S.peek('profile') || {}).settings || {}).surprise) : null; } catch (e) { s = null; }
    }
    if (!s || typeof s !== 'object') return OFF;
    var mode = s.mode === 'soft' || s.mode === 'full' ? s.mode : 'off', kinds = {};
    P.KINDS.forEach(function (k) { var sw = P.SWITCH[k] || k; kinds[k] = !(s.kinds && s.kinds[sw] === false); });
    return { mode: mode, kinds: kinds, myCall: typeof s.myCall === 'string' ? C().norm(s.myCall) : '', unlocked: s.unlocked && typeof s.unlocked === 'object' ? s.unlocked : {},
      stops: Array.isArray(s.stops) ? s.stops.filter(num) : [] };
  }
  function familyOf(ex) { return P.EX[ex] || null; }
  /** Soft's kinds (the Soft rung's list): one filter for training, Wild Night, the sample and the Lab (RV12-code M1). */
  function softKinds() { return P.LADDER[P.SOFT_MAX].kinds.slice(); }
  /** The level cap of a mode (dB over the target voice's active level: DECISIONS 2026-12-17 17:37 UTC). */
  function capOf(mode) { return P.CAP[mode === 'soft' ? 'soft' : 'full']; }
  /* What the current settings allow for a set's events (RV12-code H1, H2: read at every trial, so Off, a kind switched
     off, Soft and the session's stop act from the next trial): {mode, ok: {kind: true}, myCall} or null when none may
     come. ev.src: the settings the set was started with by its caller (flow.start's opts.surprise: the session's stop,
     sims), else the stored profile's. */
  function live(set) {
    var ev = set && set.ev;
    if (!ev || ev.stopped) return null;
    var S = settings(ev.src ? { surprise: ev.src } : null);
    if (S.mode === 'off' || (ev.fam && !S.unlocked[ev.fam])) return null;
    var soft = S.mode === 'soft' || ev.mode === 'soft', sk = softKinds(), ok = {}, n = 0;
    (ev.kinds || []).forEach(function (k) { if (S.kinds[k] !== false && (!soft || sk.indexOf(k) >= 0)) { ok[k] = true; n++; } });
    return n ? { mode: soft ? 'soft' : 'full', ok: ok, myCall: S.myCall } : null;
  }

  /** Is a venue family ready to open for surprises (R19 §8.1: after a confirmed level there; R18 §8.7: once the base
      thresholds are stable)? One of its exercises has ≥ 3 training days and the player's first trial is ≥ 7 days old.
      1.3 X6: any exercise of the family that is on in the player's mix (opts.mix, else the profile's) opens it, so a player
      who has Crowd off is not kept waiting for Crowd; with the family's exercises all off nothing opens it. `head` is the
      exercise that is furthest: {ok, days (its training days), week, head}.
      The shell records settings.surprise.unlocked[family] the first day this is true. */
  function ready(lr, family, opts) {
    lr = E.lrOf(lr);
    var st = lr.state, off = mixOff(opts), all = Object.keys(P.EX).filter(function (ex) { return P.EX[ex] === family; });
    if (!P.HEAD[family]) return { ok: false, why: 'no family' };
    var head = P.HEAD[family], days = 0;
    [P.HEAD[family]].concat(all).forEach(function (ex) {
      var n = !off[ex] && E.dose && E.dose.trainingDays ? E.dose.trainingDays(lr, ex, 1).length : 0;
      if (n > days) { days = n; head = ex; }
    });
    var week = !!st.first && (lr.clock() - st.first) / 86400000 >= 7;
    return { ok: days >= 3 && week, days: days, week: week, head: head };
  }
  // the exercises that are off in the player's mix (settings.mix.ex, js/engine/mix.js)
  function mixOff(opts) {
    var mix = opts && opts.mix, out = {};
    if (mix === undefined) { try { mix = ES.core && ES.core.store && ES.core.store.peek ? ((ES.core.store.peek('profile') || {}).settings || {}).mix : null; } catch (e) { mix = null; } }
    var ex = mix && typeof mix === 'object' && mix.ex && typeof mix.ex === 'object' ? mix.ex : {};
    Object.keys(ex).forEach(function (k) { if (ex[k] === 'off') out[k] = true; });
    return out;
  }
  /** The families ready now (for the shell's one-time Home card). */
  function open(lr, opts) { return Object.keys(P.HEAD).filter(function (f) { return ready(lr, f, opts).ok; }); }

  // ---- the ladder record
  // pv: the placement the history was recorded under (2: rungs 1–2 cover no key word, the M7 fix round)
  var PV = 2;
  function rec(lr, ex, make) {
    var st = lr.state;
    if (!st.ev || typeof st.ev !== 'object') { if (!make) return null; st.ev = {}; }
    if (!st.ev[ex] && make) st.ev[ex] = { r: 1, since: lr.clock(), d: '', at: lr.clock(), n: 0, h: [], last: [], k: {}, pv: PV };
    return st.ev[ex] || null;
  }
  /** The events rung of an exercise for a player (0 when the layer is off for it). */
  function level(lr, ex, opts) {
    lr = E.lrOf(lr);
    var S = settings(opts), fam = familyOf(ex), r = rec(lr, ex, false);
    if (!fam || S.mode === 'off' || !S.unlocked[fam]) return 0;
    var rung = r ? r.r : 1;
    return S.mode === 'soft' ? Math.min(rung, P.SOFT_MAX) : rung;
  }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  /* B4 moves at a set's start: down on a safety signal — the stop control used since the rung began (settings.surprise.
     stops), the mean of the last 3 tension taps ≥ 2.5 (1–3 scale), the last 8 event trials below 45 % right, or a
     surprise set left early (r.left) — else up after 12 event trials at the rung with ≥ 62 % right on them (the plan
     eases the other dials by the event's cost, so this is "near the plan"), at most one step a sitting day and never on
     a day gone back. The player's own signals (a stop, tension) step down whatever the day (RV12-play M1: the once-a-day
     rule is for steps up) and count as handled even where the rung cannot go lower (H2: r.sh, the last stop handled, so
     one stop never blocks the ladder for good); `lo`: the lowest rung that still has a kind switched on (H3). */
  function move(lr, ex, r, S, today, lo) {
    lo = Math.max(1, lo || 1);
    var t = lr.clock(), h = r.h.filter(function (x) { return x[2] === r.r; }), cap = S.mode === 'soft' ? P.SOFT_MAX : P.LADDER.length - 1;
    var seen = Math.max(num(r.since) ? r.since : 0, num(r.sh) ? r.sh : 0), stop = S.stops.some(function (x) { return x > seen; });
    var taps = (r.tense || []).slice(-P.DOWN.tenseN), tense = taps.length >= P.DOWN.tenseN && mean(taps) >= P.DOWN.tense;
    var newDay = E.stage.newer(r.d, today);
    var last = h.slice(-P.DOWN.n), poor = newDay && last.length >= P.DOWN.n && mean(last.map(function (x) { return x[0]; })) < P.DOWN.acc;
    var why = stop ? 'stop' : tense ? 'tense' : poor ? 'misses' : newDay && r.left ? 'left' : null;
    if (why) {
      if (stop) r.sh = Math.max.apply(null, S.stops.concat([t]));
      r.tense = []; r.left = 0; r.at = t;
      if (r.r > lo) { r.r--; r.since = t; r.d = today; r.n = 0; return { dir: -1, why: why }; }
      return null;
    }
    if (!newDay) return null;                                         // up: once a sitting day; never on a day gone back
    var lastUp = h.slice(-P.UP.n);
    if (r.r < cap && lastUp.length >= P.UP.n && mean(lastUp.map(function (x) { return x[0]; })) >= P.UP.acc) {
      r.r++; r.since = t; r.d = today; r.n = 0; r.at = t; return { dir: 1, why: 'success' };
    }
    return null;
  }

  /* ---- the set's plan (flow.start, after stage.begin): sc.set.ev = {rung, rate, at: {trial index: 1}, mode, kinds,
     myCall, act: {again, lean}, tense: n asked, notice: n, moved} or null */
  function begin(sc, opts) {
    var set = sc.set, src = opts && opts.surprise && typeof opts.surprise === 'object' ? opts.surprise : null;
    set.ev = null;
    // E1 Wild Night (wild.js): the night's own slots and kinds (only for a player who opted in; at most their rung); a
    // learn:false set moves no rung. Every stop reads the settings as they are now (RV12-code H1): Off, the session's
    // stop (opts.surprise {mode: 'off'}), the family, kinds switched off, and Soft (its kinds, rungs 1–2: M1)
    if (opts && opts.wild && opts.wild.events && P.EX[sc.ex]) {
      var we = opts.wild.events, S0 = settings(opts), fam0 = familyOf(sc.ex);
      if (S0.mode === 'off' || !S0.unlocked[fam0]) return null;
      var soft0 = S0.mode === 'soft' || we.mode === 'soft', sk0 = softKinds(), wr = Math.max(1, Math.min(soft0 ? P.SOFT_MAX : 5, we.rung || 1));
      var wk = (we.kinds || []).filter(function (k) {
        return P.KINDS.indexOf(k) >= 0 && P.HELD.indexOf(k) < 0 && S0.kinds[k] !== false && (!soft0 || sk0.indexOf(k) >= 0) && !(E.heldout && E.heldout.kindHeld(sc.playerSeed, k));
      });
      if (!wk.length) return null;
      set.ev = { rung: wr, name: P.LADDER[wr].name, rate: null, at: JSON.parse(JSON.stringify(we.at || {})), n: Object.keys(we.at || {}).length, mode: soft0 ? 'soft' : 'full', kinds: wk,
        myCall: S0.myCall || we.myCall || '', act: { again: true, lean: true }, tense: P.TENSE_MAX, notice: 0, moved: null, used: 0, wild: true, fam: fam0, src: src };
      return set.ev;
    }
    // C5 pressure run (composure.js): its own plan, which carries its event slots whatever the training mode (RV12-code
    // M2; the game plans it in Edge, and a run without a schedule still gets its slots)
    var pres = opts && opts.pressure && typeof opts.pressure === 'object' ? opts.pressure : null;
    if (!sc.learn || !(set.sched || pres) || !P.EX[sc.ex] || sc.kind === 'overnight' || sc.check || (opts && opts.events === false)) return null;
    var S = settings(opts), fam = familyOf(sc.ex);
    if (S.mode === 'off' || !S.unlocked[fam]) return null;
    var lr = sc.lr, r = rec(lr, sc.ex, true), today = sc.day || dayOf(lr), rng = ES.core.rng(String(sc.seed) + ':events');
    // never a Lab-only kind, nor the trainable kind this player's seed holds out (heldout.js, D3), nor one switched off
    var allow = function (k) { return S.kinds[k] !== false && P.HELD.indexOf(k) < 0 && !(E.heldout && E.heldout.kindHeld(sc.playerSeed, k)); };
    // RV12-play H3: switches can leave the low rungs without a kind (sirens and crowd bursts off empty rung 1): the ladder
    // starts at the lowest rung that has one (Soft: within its two rungs, else no surprise at all; Settings says so)
    var capR = S.mode === 'soft' ? P.SOFT_MAX : P.LADDER.length - 1, lo = 0;
    for (var g = 1; g <= capR && !lo; g++) if (P.LADDER[g].kinds.some(allow)) lo = g;
    if (lo && r.r < lo) { r.r = lo; r.since = lr.clock(); r.n = 0; r.at = lr.clock(); }
    var moved = move(lr, sc.ex, r, S, today, lo);
    var rung = S.mode === 'soft' ? Math.min(r.r, P.SOFT_MAX) : r.r;
    var kinds = P.LADDER[rung].kinds.filter(allow);
    // the first surprise set of an exercise (no event trial yet) always holds events: a player who just switched them on
    // meets one within the set's first minutes (shell12, requests 2026-12-11 00:06 UTC); P.NONE applies from the next set
    var firstSet = !r.n && !(r.h && r.h.length), none = rng.next() < P.NONE && !firstSet;
    var rate = none || !kinds.length ? 0 : P.RATES[Math.floor(rng.next() * P.RATES.length)];
    // C5 pressure run: every trial after the first two carries an event, never a set without
    if (pres && kinds.length) rate = 1;
    // which trials: round(rate × eligible) of the trials after the set's first two, placed at random
    var elig = []; for (var i = P.FIRST; i < sc.n; i++) elig.push(i);
    var k = Math.round(rate * elig.length), at = {};
    rng.shuffle(elig).slice(0, k).forEach(function (j) { at[j] = 1; });
    set.ev = { rung: rung, name: P.LADDER[rung].name, rate: rate, at: at, n: k, mode: S.mode, kinds: kinds, myCall: S.myCall,
      act: { again: true, lean: true }, tense: 0, notice: 0, moved: moved, used: 0, fam: fam, src: src };
    if (pres) set.ev.pressure = { target: pres.target, counted: pres.counted !== false };
    return set.ev;
  }
  /** Is trial i of this set planned with an event (and do the settings, read now, still allow one)? */
  function planned(set, i) { return !!(set && set.ev && set.ev.at && set.ev.at[i === undefined ? set.i || 0 : i]) && !!live(set); }
  /** The planned cost of this trial's event (accuracy units) for the controller: the rung's prior, shrunk toward what
      the player's own event trials at that rung cost (planned without the event minus right), K0 trials of prior. */
  function cost(set, lr, ex) {
    if (!planned(set)) return 0;
    return costAt(lr && rec(E.lrOf(lr), ex, false), set.ev.rung);
  }
  /* The cost an event trial incurs is measured against the same player's trials without an event in surprise sets
     (rec.z: their decayed sum of planned minus right, and count), so a player who is generally below or above the plan
     does not read as one whom events cost more or less. */
  function costAt(r, rung) {
    var prior = P.COST[rung] || 0, h = r ? r.h.filter(function (x) { return x[2] === rung; }) : [];
    var b = r && r.z && r.z[1] > 0 ? r.z[0] / r.z[1] : 0;
    var sum = h.reduce(function (a, x) { return a + (x[1] - x[0] - b); }, 0);
    return r3(clamp((P.COST_K0 * prior + sum) / (P.COST_K0 + h.length), 0, P.COST_MAX));
  }
  /** A trial without an event in a set with surprises (flow.answer): its planned-minus-right residual, the baseline that
      events.cost measures event trials against (decayed, so it follows the player). */
  function note0(sc, spec, res) {
    if (!sc.set.ev || !sc.learn || isEvent(spec) || !spec.meta || !spec.meta.decision || res.again || res.aside || res.isCatch || spec.setting.warmup) return;
    if (spec.meta.memoryPossible === true) return;
    var r = rec(sc.lr, sc.ex, true), p0 = Math.max(0, (spec.meta.decision.p || 0) - (spec.meta.decision.sw || 0) - (spec.meta.decision.ev || 0));
    var z = r.z || [0, 0];
    r.z = [r3(z[0] * 0.97 + (p0 - (res.prop || 0))), r3(z[1] * 0.97 + 1)];
  }

  // ---- words and times from the spec (manifest word times; the render report gives the delivered ones)
  /** The target's words in trial time: [{part, k, t0, t1, w}] sorted by start, from part.at + the clip's word times. */
  function targetWords(spec) { return roleWords(spec, 'target'); }
  /** The same for the parts of another role (Crowd's cue phrase: 'cue'). */
  function roleWords(spec, role) {
    var out = [], parts = (spec.audio && spec.audio.parts) || [];
    parts.forEach(function (p, i) {
      if (!p || p.role !== role) return;
      var c = X().clip(p.clip) || {}, wt = Array.isArray(c.wt) ? c.wt : [], at = +p.at || 0, ws = c.words || [];
      wt.forEach(function (w, k) { if (Array.isArray(w)) out.push({ part: i, k: k, t0: r3(at + +w[0]), t1: r3(at + +w[1]), w: ws[k] ? C().norm(ws[k]) : '' }); });
      if (!wt.length && num(c.dur)) out.push({ part: i, k: -1, t0: r3(at), t1: r3(at + c.dur), w: '' });
    });
    return out.sort(function (a, b) { return a.t0 - b.t0; });
  }
  function find(words, part, k) { for (var i = 0; i < words.length; i++) if (words[i].part === part && words[i].k === k) return words[i]; return null; }
  /** Per slot, its scored words (meta.scoredAt) with times: [[{part, k, t0, t1}] or null]. */
  function slotWords(spec, words) {
    return ((spec.meta && spec.meta.scoredAt) || []).map(function (sa) {
      var ws = [];
      (sa || []).forEach(function (pw) { (pw[1] || []).forEach(function (k) { var w = find(words, pw[0], k); if (w) ws.push(w); }); });
      return ws.length ? ws : null;
    });
  }
  /** Words an event may be anchored on: the scored words; in Conversation, any content word of the exchange (four
      letters or more), because any statement can be asked about and an event that kept to the asked word, or to the
      question's options, would point at the answer (tests/sim/surprise.mjs: the "word after the event" responder). */
  function anchorWords(spec, words, slots) {
    var scored = [];
    slots.forEach(function (ws) { (ws || []).forEach(function (w) { if (scored.indexOf(w) < 0) scored.push(w); }); });
    if (spec.ex !== 'conversation') return scored;
    var content = words.filter(function (w) { return w.w && w.w.length >= 4; });
    return content.length >= 4 ? content : scored;
  }

  // ---- kinds, levels, places
  function pickKind(r, ex, kinds, last) {
    var w = P.W[ex] || {}, pool = kinds.filter(function (k) { return last.indexOf(k) < 0; });
    if (!pool.length) pool = kinds.slice();
    // the season's event pool (game12: ES.game.season.weight(kind), 2.5 for a featured kind, else 1), a soft read
    var sw = ES.game && ES.game.season && typeof ES.game.season.weight === 'function' ? ES.game.season.weight : null;
    var tot = 0, ws = pool.map(function (k) { var x = (w[k] || 1) * (sw ? seasonW(sw, k) : 1); tot += x; return x; }), u = r.next() * tot;
    for (var i = 0; i < pool.length; i++) { u -= ws[i]; if (u <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }
  function seasonW(sw, k) { try { var v = +sw(k); return isFinite(v) && v > 0 ? v : 1; } catch (e) { return 1; } }
  function levelFor(r, rung, kind, pass, mode) {
    var a = P.LADDER[rung].db, b = P.DB[pass ? 'pass' : kind] || a, cap = P.CAP[mode === 'soft' ? 'soft' : 'full'];
    if (kind === 'jump') return Math.round(uni(r, P.DB.jump));
    var lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1], cap);
    if (lo > hi) { var v = a[1] < b[0] ? b[0] : b[1]; lo = hi = Math.min(v, cap); }
    return Math.round(uni(r, [lo, hi]) * 2) / 2;
  }
  function azFor(r, rung, tAz) {
    var a = P.LADDER[rung].az, d = uni(r, a) * (r.next() < 0.5 ? -1 : 1), z = (tAz || 0) + d;
    while (z > 180) z -= 360;
    while (z <= -180) z += 360;
    return Math.round(z);
  }
  // callout and shout clips by call sign / voice (stimuli12: kinds 'callout' {call, form} and 'shout' {item})
  function eventClips(kind) {
    var x = X().idx(), key = '_ev_' + kind;
    if (x[key]) return x[key];
    var out = [];
    Object.keys(x.byVK).forEach(function (vk) { if (vk.slice(-kind.length - 1) === '|' + kind) x.byVK[vk].forEach(function (id) { out.push(id); }); });
    return (x[key] = out);
  }
  /* A crowd burst's voices (audio12, requests 2026-12-10 23:21 UTC): the renderer builds a cheer or laugh from p.clips,
     else from the trial's babble-like beds (babble, rev, mod with clips), never from its parts (a masker's words are
     Crowd's foils). Without such a bed: 4–6 babble-pack sentences by voices not in the trial (pack 'babble', loaded
     with any set that can hold events: packs.js); null when the bed serves or the pack is not in. */
  function burstClips(r, spec) {
    var beds = (spec.audio && spec.audio.beds) || [];
    if (beds.some(function (b) { return b && (b.kind === 'babble' || b.kind === 'rev' || b.kind === 'mod') && b.clips && b.clips.length; })) return null;
    var x = X().idx(), ok = X().packTest(), busy = voicesIn(spec);
    if (!ok('babble')) return null;
    if (!x._ev_babble) x._ev_babble = Object.keys(x.man).filter(function (id) { var c = x.man[id]; return c.pack === 'babble' && c.kind === 'sentence'; }).sort();
    var ids = x._ev_babble.filter(function (id) { return busy.indexOf(x.man[id].voice) < 0; });
    if (ids.length < 3) return null;
    return r.shuffle(ids).slice(0, 4 + Math.floor(r.next() * 3));
  }
  function castNames() { var V = (X().idx().vocab || {}); return (V.names || []).map(function (n) { return C().norm(n); }); }
  function voicesIn(spec) { return ((spec.meta && spec.meta.voices) || []).slice(); }
  function speakerFor(r, spec, kind, call) {
    var ok = X().packTest(), busy = voicesIn(spec), M = X().idx().man;
    var ids = eventClips(kind).filter(function (id) { var c = M[id]; return c && busy.indexOf(c.voice) < 0 && ok(c.pack || '') && (!call || C().norm(c.call || '') === call); });
    if (ids.length) { var id = ids[Math.floor(r.next() * ids.length)]; return { voice: M[id].voice, clip: id, dur: num(M[id].dur) ? M[id].dur : null }; }
    // no clip in this build (or its pack is not in): a cast voice not in the trial, the renderer's DSP fallback
    var cast = I().voices && I().voices.cast ? I().voices.cast() : [], free = cast.filter(function (v) { return busy.indexOf(v) < 0; });
    return { voice: free.length ? free[Math.floor(r.next() * free.length)] : null, clip: null, dur: null };
  }
  /* Event parameters, named as the renderer reads them (js/audio/events.js): siren {type, dur, fade, d0, v (> 0 only for
     a pass-by), tc (trial time of the closest approach, pass-by only)}; horn {pattern 'tap' | 'blast', taps, len};
     alarm {type 'alt' | 'beep', f, ratio, on, off, dur}; impact {type 'dishes' | 'door', n}; cheer and laugh {rise, hold,
     fall}; shout {voice, clip}; callout {callsign, voice, clip, own}; jump {db, dur}. `dur` returned = the event's
     length as these parameters make it. */
  function params(r, ex, rung, kind, spec, own, myCall, at) {
    var L = P.LADDER[rung], p = {}, dur = null, fade = 0;
    if (L.fadeP !== undefined ? r.next() < L.fadeP : L.fade[1] > 0) fade = r2(uni(r, [Math.max(L.fade[0], 1), Math.max(L.fade[1], 1)]));
    if (kind === 'siren') {
      var u = r.next(), type = u < 0.4 ? 'wail' : u < 0.7 ? 'yelp' : 'twotone', pass = !!L.pass && r.next() < 0.5;
      dur = r2(uni(r, P.DUR[pass ? 'pass' : type]));
      p = { type: type, dur: dur, fade: pass ? 0 : fade, d0: Math.round(uni(r, [10, 30])), v: pass ? Math.round(uni(r, [30, 80]) / 3.6 * 10) / 10 : 0 };
      if (pass) p.tc = r3((at || 0) + dur * uni(r, [0.3, 0.7]));
    } else if (kind === 'horn') {
      if (r.next() < 0.2) { p = { pattern: 'blast', len: r2(uni(r, [1, 2])) }; dur = p.len; }
      else { p = { pattern: 'tap', taps: 1 + Math.floor(r.next() * 3), len: r2(uni(r, [0.15, 0.6])) }; dur = r2(p.taps * p.len + (p.taps - 1) * 0.14); }
    } else if (kind === 'alarm') {
      dur = r2(uni(r, P.DUR.alarm));
      p = r.next() < 0.5 ? { type: 'alt', f: 800, ratio: 1.25, on: 0.5, dur: dur }
        : { type: 'beep', f: Math.round(uni(r, [500, 3000]) / 10) * 10, on: r2(uni(r, [0.2, 1])), off: r2(uni(r, [0.2, 1])), dur: dur };
    } else if (kind === 'impact') {
      var door = r.next() < (ex === 'far' ? 0.5 : 0.25);
      p = { type: door ? 'door' : 'dishes', n: door ? 1 : 1 + Math.floor(r.next() * 6) };
      dur = door ? 0.3 : r2(Math.min(P.DUR.impact[1], 0.45 + (p.n - 1) * 0.2));
    } else if (kind === 'cheer' || kind === 'laugh') {
      p = { rise: r2(fade ? Math.min(1, fade) : uni(r, [0.3, 1])), hold: r2(uni(r, [0, 0.5])), fall: r2(uni(r, [1, 3])) };
      dur = r2(p.rise + p.hold + p.fall);
      var bc = burstClips(r.fork('clips'), spec);
      if (bc) p.clips = bc;
    } else if (kind === 'shout') {
      var sp = speakerFor(r, spec, 'shout', null);
      p = { voice: sp.voice, clip: sp.clip };
      dur = r2(sp.dur || uni(r, P.DUR.shout));
    } else if (kind === 'callout') {
      var names = castNames(), tn = spec.meta && spec.meta.callSign ? C().norm(spec.meta.callSign) : '', call = own ? myCall : null;
      if (!call) { var ok = names.filter(function (n) { return n !== tn && n !== myCall; }); call = ok.length ? ok[Math.floor(r.next() * ok.length)] : null; }
      var sp2 = speakerFor(r, spec, 'callout', call);
      p = { callsign: call, voice: sp2.voice, clip: sp2.clip, own: !!own };
      dur = r2(sp2.dur || uni(r, P.DUR.callout));
    } else if (kind === 'jump') {
      dur = r2(uni(r, P.DUR.jump));
      p = { dur: dur };
    }
    return { p: p, dur: dur, fade: kind === 'siren' ? p.fade : fade };
  }

  /* B3: an onset for an event on one of `anchors` ('before' or 'over'), never in the first 0.5 s of target speech, with
     ≥ 1.5 s of target speech after it where some anchor allows (else ≥ one scored word after it: ev.short), and after
     `from` (a second event). Returns {at, anchor: {part, word, rel}, how, short} or null. */
  function onset(r, words, anchors, how, from) {
    if (!words.length || !anchors.length) return null;
    var s0 = words[0].t0, s1 = words[words.length - 1].t1, T = P.T, cand = [];
    anchors.forEach(function (w) {
      var rel = how === 'before' ? -uni(r, T.before) : uni(r, [0, T.overFrac]) * (w.t1 - w.t0);
      var at = w.t0 + rel;
      if (at < s0 + T.lock || (from !== undefined && at < from)) return;
      cand.push({ at: r3(at), anchor: { part: w.part, word: w.k, rel: r3(rel) }, how: how, long: s1 - at >= T.after });
    });
    if (!cand.length) return null;
    var longs = cand.filter(function (c) { return c.long; }), pool = longs.length ? longs : cand, c = pool[Math.floor(r.next() * pool.length)];
    if (!longs.length) c.short = true;
    delete c.long;
    return c;
  }

  /* ---- no-cover placement (rungs 1–2 and every Soft surprise: DECISIONS 2026-12-17 17:37 and 17:48 UTC; R18 §8.7) ---- */
  /** The options of the question a Conversation event is placed by (its first gist slot, normalised), or null. */
  function convOptions(spec) {
    var sl = ((spec.question && spec.question.slots) || []).filter(function (s) { return s && s.ask !== 'who' && Array.isArray(s.options) && s.options.length > 1; })[0];
    return sl ? sl.options.map(function (o) { return C().norm(o); }) : null;
  }
  /** Key spans, which a no-cover event never overlaps: the scored words; Crowd's call sign and preview cue (they say
      which voice to follow); Conversation's option words wherever they are said; and the lock zone (the first 0.5 s of
      target speech: R18 §8.4). [{t0, t1, w, lock}] by start. */
  function keySpans(spec, words, slots, opts) {
    var ks = [], add = function (w) { if (w && ks.indexOf(w) < 0) ks.push(w); };
    slots.forEach(function (ws) { (ws || []).forEach(add); });
    var cs = spec.meta && spec.meta.callSign ? C().norm(spec.meta.callSign) : '';
    if (cs) words.forEach(function (w) { if (w.w === cs) add(w); });
    // Crowd's preview cue names the voice to follow; Far's carrier sentence (also a cue part) does not, and may be covered
    if (spec.ex === 'crowd') roleWords(spec, 'cue').forEach(add);
    if (opts) words.forEach(function (w) { if (opts.indexOf(w.w) >= 0) add(w); });
    var out = ks.map(function (w) { return { t0: w.t0, t1: w.t1, w: w }; });
    if (words.length) out.push({ t0: words[0].t0, t1: r3(words[0].t0 + P.T.lock), w: words[0], lock: true });
    return out.sort(function (a, b) { return a.t0 - b.t0 || a.t1 - b.t1; });
  }
  /** The gaps between key spans, [{a, b (the next span's start), next}], and last the tail {a (the end of the latest
      span), last (that span), tail: true}. */
  function gapsOf(spans) {
    var out = [], end = null, lastS = null, NC = P.NOCOVER;
    spans.forEach(function (s) {
      var a = end === null ? NC.start : end + NC.after;
      if (s.t0 > a) out.push({ a: a, b: s.t0, next: s });
      if (end === null || s.t1 > end) { end = s.t1; lastS = s; }
    });
    out.push({ a: end === null ? NC.start : end, last: lastS, tail: true });
    return out;
  }
  /** Make an event's own parameters fit `dur` s (the renderer also cuts it there: ev.hard). */
  function shorten(kind, pr, dur) {
    var p = pr.p;
    if (!(pr.dur > dur + 1e-9)) return pr;
    if (kind === 'siren' || kind === 'alarm' || kind === 'jump') { p.dur = dur; if (p.fade) p.fade = r2(Math.min(p.fade, 0.5 * dur)); }
    else if (kind === 'horn') {
      if (p.pattern === 'blast') p.len = r2(Math.max(0.15, dur));
      else { while (p.taps > 1 && p.taps * p.len + (p.taps - 1) * 0.2 > dur) p.taps--; if (p.len > dur) p.len = r2(Math.max(0.15, dur)); }
    } else if (kind === 'impact') { if (p.type === 'dishes') while (p.n > 1 && 0.45 + (p.n - 1) * 0.25 > dur) p.n--; }
    else if (kind === 'cheer' || kind === 'laugh') {
      var over = p.rise + p.hold + p.fall - dur, f;
      if (over > 0) { f = Math.min(over, Math.max(0, p.fall - 0.3)); p.fall = r2(p.fall - f); over -= f; }
      if (over > 0) { f = Math.min(over, p.hold); p.hold = r2(p.hold - f); over -= f; }
      if (over > 0) p.rise = r2(Math.max(0.3, p.rise - over));
    }
    pr.dur = dur;
    return pr;
  }
  /* Conversation (RV12-science M3): which option an event is placed by. The answer is always said in the exchange and a
     wrong option only sometimes, so a sound just before a said option is the answer's with chance 1/s (s: options said).
     An option is drawn uniformly among the said ones, and with probability tau(s) none is (the sound then comes after
     the last option word, so none follows it): tau(s) = (1/s − CONV_T) / (1/s − 1/n) when 1/s > CONV_T (n options), so
     the first option word after the sound is the answer at most CONV_T of the time, and avoiding that word gains
     nothing over knowing which options were said. → {opt (a said option, or null), opts, said} or null (no options). */
  function convPick(spec, words, r) {
    var opts = convOptions(spec);
    if (!opts) return null;
    var said = opts.filter(function (o, i) { return opts.indexOf(o) === i && words.some(function (w) { return w.w === o; }); }), s = said.length, n = opts.length;
    var tau = !s ? 1 : 1 / s > P.CONV_T ? Math.min(1, (1 / s - P.CONV_T) / (1 / s - 1 / n)) : 0;
    if (!s || r.next() < tau) return { opt: null, opts: opts, said: said };
    return { opt: said[Math.floor(r.next() * s)], opts: opts, said: said };
  }
  /* One event that covers no key word: it ends gap s before the next key span (R18 §1.1: 100–300 ms) and starts after
     the last one, made as short as the gap needs (never under the kind's MINDUR). The kind is drawn as usual; when no
     gap holds it, another allowed kind that fits a gap is drawn; when none fits, the event plays in the tail (how
     'tail'), the trial lengthened to hold it. Conversation (RV12-science M3): the gap is the one before an occurrence of
     the option convPick draws, used only when the kind fits before every said option (so the choice never leans on
     where the answer sits); otherwise, and when convPick draws none, the tail, where no option word follows. */
  function placeClear(sc, spec, r, rung, kinds, words, slots, last, mode, tAz, tailOnly) {
    // (never a scene jump, a shout or a call here: a jump's length is the bed's, a voice's is its clip's)
    kinds = kinds.filter(function (k) { return k !== 'jump' && k !== 'shout' && k !== 'callout'; });
    if (!words.length || !kinds.length) return null;
    var er = r.fork('e0'), kind = pickKind(er, sc.ex, kinds, last), NC = P.NOCOVER, conv = spec.ex === 'conversation';
    var cp = conv ? convPick(spec, words, er.fork('opt')) : null, gp = uni(er, NC.gap);
    var gs = gapsOf(keySpans(spec, words, slots, cp ? cp.opts : null)), tail = gs[gs.length - 1];
    var room = function (g) { return g.b - gp - g.a; }, minOf = function (k) { return P.MINDUR[k] || 0.3; };
    var open = gs.filter(function (g) { return !g.tail && (!cp || (!g.next.lock && cp.said.indexOf(g.next.w.w) >= 0)); });
    // outside Conversation, gaps after which a scored word starts within the 'after' window come first (the capture R18
    // §1.1 measures; the recovery meter's and a pressure run's words): a lead-in far before the words gives neither
    var sw = [];
    slots.forEach(function (ws) { (ws || []).forEach(function (w) { sw.push(w); }); });
    var useful = function (g) { var end = g.b - gp; return sw.some(function (w) { return w.t0 >= end - 1e-9 && w.t0 <= end + P.AFTER.end; }); };
    if (!conv && open.some(useful)) open = open.filter(useful);
    // the largest room before each said option (Conversation), or before any key span
    var best = function (o) { var m = -1; open.forEach(function (g) { if ((o === null || g.next.w.w === o) && room(g) > m) m = room(g); }); return m; };
    var fits = conv ? function (k) { return !!(cp && cp.opt) && cp.said.every(function (o) { return best(o) >= minOf(k) - 1e-9; }); } : function (k) { return best(null) >= minOf(k) - 1e-9; };
    if (!fits(kind)) { var alt = kinds.filter(fits); if (alt.length) kind = pickKind(er.fork('fit'), sc.ex, alt, last); }
    var pr = params(er, sc.ex, rung, kind, spec, false, '', 0), min = minOf(kind), cand = [];
    if (fits(kind) && !tailOnly) open.forEach(function (g) { if ((!conv || g.next.w.w === cp.opt) && room(g) >= min - 1e-9) cand.push(g); });
    var at, dur, how, aw;
    if (cand.length) {
      var c = cand[Math.floor(er.next() * cand.length)], end = c.b - gp;
      dur = Math.floor(Math.max(min, Math.min(pr.dur || min, end - c.a)) * 100) / 100; at = r3(end - dur); how = 'clear'; aw = c.next.w;
    } else {
      dur = r2(Math.max(min, Math.min(pr.dur || min, NC.tailMax))); at = r3(tail.a + uni(er, NC.tail)); how = 'tail'; aw = tail.last ? tail.last.w : words[words.length - 1];
    }
    shorten(kind, pr, dur);
    var e = { id: 'e0', kind: kind, at: at, dur: dur, db: levelFor(er, rung, kind, false, mode), az: azFor(er, rung, tAz), p: pr.p, seed: String(spec.seed || spec.id) + ':e0', how: how, hard: true };
    if (aw) e.anchor = { part: aw.part, word: aw.k, rel: r3(at - aw.t0) };
    return [e];
  }
  /** Conversation, rungs 3–5 (RV12-science M3): anchors from convPick: 'before' the drawn option's occurrences; 'over'
      the word just before one with no option word between, so that the first option word after the onset is the drawn
      one. Used only when every said option has such an anchor that the timing rules allow (after the first 0.5 s of
      speech and after `from`), so that which option can carry the sound never leans on where the answer sits; else,
      and when convPick draws none, words late enough that no option word follows the onset. */
  function convAnchors(spec, words, r, how, from) {
    var cp = convPick(spec, words, r);
    if (!cp) return anchorWords(spec, words, slotWords(spec, words));
    var isOpt = function (w) { return cp.opts.indexOf(w.w) >= 0; }, t0 = Math.max(words.length ? words[0].t0 + P.T.lock : 0, from === undefined ? -Infinity : from);
    var ok = function (o) {
      var out = [];
      words.forEach(function (T, i) {
        if (T.w !== o) return;
        if (how === 'before') { if (T.t0 - P.T.before[1] >= t0 - 1e-9) out.push(T); return; }
        var x = i > 0 ? words[i - 1] : null;
        if (x && x.w && !isOpt(x) && x.t1 <= T.t0 + 1e-9 && x.t0 >= t0 - 1e-9) out.push(x);
      });
      return out;
    };
    if (cp.opt && cp.said.every(function (o) { return ok(o).length > 0; })) return ok(cp.opt);
    var lastO = words.filter(isOpt).pop(), late = lastO ? lastO.t0 + 0.05 + P.T.before[1] : -Infinity;
    return words.filter(function (w) { return w.w && w.t0 >= late; });
  }
  /* Rungs 3–5: events that may cover words (the 1.2 placement): onset 100–300 ms before a scored word or over one (one
     event in three), a second one at rung 5 in a third of the trials. */
  function placeCover(sc, spec, rng, rung, kinds, words, slots, last, own, myCall, mode, tAz) {
    var L = P.LADDER[rung], conv = spec.ex === 'conversation', anchors = conv ? null : anchorWords(spec, words, slots);
    var n = 1 + (L.two && rng.fork('two').next() < L.two ? 1 : 0), out = [], from;
    for (var j = 0; j < n; j++) {
      var er = rng.fork('e' + j), kind = j === 0 && own ? 'callout' : pickKind(er, sc.ex, kinds, last), jdb = null;
      // a scene jump whose rise would take the beds past the mode's cap over the voice gives way to another kind
      if (kind === 'jump' && (jdb = jumpDb(er.fork('jump'), spec, mode)) === null) {
        var nj = kinds.filter(function (k) { return k !== 'jump'; });
        if (!nj.length) break;
        kind = pickKind(er, sc.ex, nj, last);
      }
      var how = L.over && er.next() < L.over ? 'over' : 'before';
      var on = onset(er, words, conv ? convAnchors(spec, words, er.fork('opt'), how, from) : anchors, how, from);
      if (!on && how === 'over') on = onset(er, words, conv ? convAnchors(spec, words, er.fork('opt'), 'before', from) : anchors, 'before', from);
      if (!on) break;
      var pr = params(er, sc.ex, rung, kind, spec, j === 0 && own, myCall, on.at);
      if (kind === 'callout' && !pr.p.callsign) { kind = 'cheer'; pr = params(er, sc.ex, rung, kind, spec, false, myCall, on.at); }
      var end = (spec.audio.dur || 0) + P.T.tail, dur = r2(Math.max(0.1, Math.min(pr.dur, Math.max(0.3, end - on.at))));
      if (pr.p.dur !== undefined && pr.p.dur > dur) pr.p.dur = dur;      // the renderer reads p.dur for sirens, alarms, jumps
      if ((kind === 'cheer' || kind === 'laugh') && pr.dur > dur) pr.p.fall = r2(Math.max(0.3, dur - pr.p.rise - pr.p.hold));
      var e = { id: 'e' + j, kind: kind, at: on.at, dur: dur, db: kind === 'jump' ? jdb : levelFor(er, rung, kind, kind === 'siren' && pr.p.v > 0, mode), az: azFor(er, rung, tAz), p: pr.p,
        seed: String(spec.seed || spec.id) + ':e' + j, anchor: on.anchor, how: on.how };
      if (j === 0 && own && kind === 'callout') e.own = true;
      if (on.short) e.short = true;
      out.push(e);
      last = last.concat([kind]).slice(-2);
      from = on.at + Math.max(P.T.second, dur + 0.5);
    }
    return out.length ? out : null;
  }
  /* A scene jump's rise (R18 §8.2: the bed up 6–12 dB), held so that the raised beds stay at most the mode's cap over
     the voice (beds are planned in dB re the target and delivered at that level); null when even 6 dB would pass it. */
  function jumpDb(r, spec, mode) {
    var v = Math.round(uni(r, P.DB.jump)), bp = 0;
    ((spec.audio && spec.audio.beds) || []).forEach(function (b) { if (b && num(b.db)) bp += Math.pow(10, b.db / 10); });
    if (!(bp > 0)) return v;
    var room = Math.floor(capOf(mode) - 10 * Math.log10(bp));
    return room >= P.DB.jump[0] ? Math.min(v, room) : null;
  }
  /** Where the player's call sign is said in the trial: 'target', 'talker' (another voice), or null (RV12-code M3). */
  function saidIn(spec, name) {
    if (!name) return null;
    var who = null;
    ((spec.audio && spec.audio.parts) || []).forEach(function (p) {
      if (!p || who === 'target') return;
      var c = X().clip(p.clip) || {}, ws = (c.words && c.words.length ? c.words : String(c.text || '').split(/\s+/)).map(function (w) { return C().norm(w); });
      if (ws.indexOf(name) >= 0) who = p.role === 'target' ? 'target' : 'talker';
    });
    return who;
  }

  /* ---- a trial's events (flow.nextRaw, after the generator and the answer format; never on a "not there" trial):
     adds spec.audio.events (and the same to "I didn't catch it"'s mix), spec.audio.react, spec.meta.ev, and the C1–C3
     question fields. `fit` (flow): {p, sw, scn, floor}: the trial as delivered must hold the floor with the event's
     planned cost; else a lower rung's event (cheaper; at rungs 1–2 it covers no key word) and, below rung 1, none
     (C12-09). The settings are read again here (live). Returns the events or null. */
  function plan(sc, spec, fit) {
    var set = sc.set, ev = set.ev;
    if (!ev || !ev.at[sc.i] || !spec || !spec.audio || (spec.meta && spec.meta.catch) || spec.ex !== sc.ex) return null;
    var lv = live(set);
    if (!lv) return null;
    var rng = ES.core.rng(String(spec.seed || spec.id) + ':events'), words = targetWords(spec), slots = slotWords(spec, words);
    var lr = sc.lr, r = rec(lr, sc.ex, !!sc.learn) || { last: [], k: {} }, cr = rec(E.lrOf(lr), sc.ex, false), last = (r.last || []).slice(-2);
    var dc = spec.meta.decision, top = lv.mode === 'soft' ? Math.min(ev.rung, P.SOFT_MAX) : ev.rung, myCall = lv.myCall;
    var costOf = function (g) { return g === ev.rung && dc && num(dc.ev) ? dc.ev : costAt(cr, g); };
    var holds = function (g) { return !fit || (fit.p || 0) - (fit.sw || 0) - (fit.scn || 0) - costOf(g) >= fit.floor - 1e-9; };
    var tn = spec.meta && spec.meta.callSign ? C().norm(spec.meta.callSign) : '';
    var tAz = (spec.audio.parts || []).filter(function (p) { return p.role === 'target'; }).map(function (p) { return +p.az || 0; })[0] || 0;
    var out = null, rung, own = false;
    for (rung = top; rung >= 1 && !out; rung--) {
      if (!holds(rung)) continue;
      var kinds = P.LADDER[rung].kinds.filter(function (k) { return lv.ok[k]; });
      if (!kinds.length) continue;
      var rr = rung === top ? rng : rng.fork('down' + rung);
      // C2: on about 1 in 12 event trials at Full, the player's own call sign called from elsewhere (never the trial's
      // own call sign; callouts switched off: no notice trials)
      own = lv.mode === 'full' && !!myCall && myCall !== tn && kinds.indexOf('callout') >= 0 && rr.fork('notice').next() < P.NOTICE;
      out = P.LADDER[rung].over ? placeCover(sc, spec, rr, rung, kinds, words, slots, last, own, myCall, lv.mode, tAz) : placeClear(sc, spec, rr, rung, kinds, words, slots, last, lv.mode, tAz);
      if (!out) own = false;
    }
    if (out) rung++;
    // no rung's event holds the floor: a sound in the tail, after every key word, which costs the trial nothing (C12-09:
    // the floor protection keeps the rate; the trial itself must still hold the floor)
    for (var g1 = 1; !out && g1 <= top && (!fit || (fit.p || 0) - (fit.sw || 0) - (fit.scn || 0) >= fit.floor - 1e-9); g1++) {
      var k1 = P.LADDER[g1].kinds.filter(function (k) { return lv.ok[k]; });
      if (k1.length) { out = placeClear(sc, spec, rng.fork('tail' + g1), g1, k1, words, slots, last, lv.mode, tAz, true); rung = g1; if (out) out.floor = true; }
    }
    if (!out) return null;
    own = out.some(function (e) { return e.own; });         // (a callout without a clip in this build fell back to a cheer)
    var L = P.LADDER[rung], a = spec.audio, q = spec.question = spec.question || {};
    a.events = out;
    a.react = { raise: P.REACT.raise, pauseAbove: P.REACT.pauseAbove, maxPause: P.REACT.maxPause };
    // a sound in the tail: the trial is made long enough to hold it (and "I didn't catch it"'s mix with it)
    var need = 0;
    out.forEach(function (e) { if (e.hard) need = Math.max(need, e.at + e.dur + P.NOCOVER.pad); });
    if (need > (a.dur || 0)) a.dur = r2(need);
    if (q.again && q.again.audio) { q.again.audio.events = JSON.parse(JSON.stringify(out)); q.again.audio.react = a.react; if (need > (q.again.audio.dur || 0)) q.again.audio.dur = r2(need); }
    // the plan's expectation carries the cost of the event placed (a sound in the tail, after every key word: none)
    var tailOnly = out.every(function (e) { return e.how === 'tail'; }), cst = tailOnly ? 0 : costOf(rung);
    if (dc) dc.ev = cst;
    spec.meta.ev = { rung: rung, name: L.name, cost: cst, list: out.map(function (e) { var o = { id: e.id, kind: e.kind, at: e.at, end: r3(e.at + e.dur), db: e.db, how: e.how }; if (e.own) o.own = true; return o; }) };
    if (rung !== ev.rung) spec.meta.ev.down = ev.rung;     // a milder event than the set's rung (the floor, or no place)
    if (out.floor) spec.meta.ev.floor = true;              // no rung held the floor: a sound in the tail (FRESH-12 H1)
    // C2: "I heard my name" is right whenever the player's call sign is said in the trial, by the target, another voice
    // or a callout (DECISIONS 2026-12-17 17:37 UTC, RV12-code M3)
    var notice = lv.mode === 'full' && !!myCall && !!lv.ok.callout, named = own ? 'callout' : notice ? saidIn(spec, myCall) : null;
    if (own || named) { spec.meta.ev.own = true; spec.meta.ev.named = named; }
    // R19 §8.2 / C6: the first event of a sitting (no event trial in the last 45 minutes) is logged apart
    var gap = E.dose && E.dose.SIT_GAP ? E.dose.SIT_GAP : 2700000;
    if (!num(r.la) || lr.clock() - r.la > gap) spec.meta.ev.first = true;
    // C1: one "Say that again" and one "Lean in" a set, offered after the sound of an event trial while unused
    q.actions = { again: !!ev.act.again, lean: !!ev.act.lean };
    var cp = coping(spec);
    if (cp) spec.coping = cp;
    // C2: "I heard my name" is offered on every event trial of a Full set with a call sign and callouts (its presence
    // tells nothing)
    if (notice) q.notice = { label: 'I heard my name', own: !!(own || named) };
    // C3: a one-tap tension label on about 1 in 4 event trials, at most 3 a set (never blocks the trial)
    if (ev.tense < P.TENSE_MAX && rng.fork('tense').next() < P.TENSE) { q.tense = true; ev.tense++; }
    return out;
  }
  /* C1 renders' specs (CONTRACTS-v1.2 §2.4; audio12 renders them): again = the target's phrase again without the event,
     over a lighter bed (every other sound 3 dB down); lean = the same mix, with the target 3 dB up from the first word
     that starts after the first event's onset (part.lean = {from: word index, db}). */
  function coping(spec) {
    var a = spec.audio, evs = a.events || [];
    if (!evs.length) return null;
    var again = JSON.parse(JSON.stringify(a));
    delete again.events; delete again.react;
    (again.parts || []).forEach(function (p) { if (p.role !== 'target') p.db = r2((+p.db || 0) - P.ACTION_DB); });
    (again.beds || []).forEach(function (b) { if (num(b.db)) b.db = r2(b.db - P.ACTION_DB); });
    var lean = JSON.parse(JSON.stringify(a)), words = targetWords(spec), t = evs[0].at, w = words.filter(function (x) { return x.t0 >= t; })[0];
    if (w) {
      lean.parts.forEach(function (p, i) {
        if (p.role !== 'target') return;
        if (i === w.part) p.lean = { from: w.k, db: P.ACTION_DB };
        else if ((+p.at || 0) > (+lean.parts[w.part].at || 0)) p.lean = { from: 0, db: P.ACTION_DB };
      });
    }
    return { again: { label: 'Say that again', audio: again }, lean: { label: 'Lean in', audio: lean, from: w ? { part: w.part, word: w.k } : null } };
  }

  /* ---- tags (B9, contract §2.2): each scored slot's words tagged from the render report: 'during' (overlaps an event
     or a change), 'after' (starts after its end, before the later of end + 2 s and onset + 3 s), else 'clear'; a slot of
     several words takes its worst tag (during > after > clear). Delivered times: report.parts[i].words (trial time,
     after any talker pause) and report.events / report.changes; the plan's times when the report lacks them.
     Writes meta.tags (per slot) and meta.lags (s: for 'after' from the event's end, for 'during' from its onset). */
  function spans(spec, report) {
    var out = [], re = report && Array.isArray(report.events) ? report.events : null;
    (re || ((spec.audio && spec.audio.events) || []).map(function (e) { return { kind: e.kind, at: e.at, end: e.at + (e.dur || 0) }; })).forEach(function (e) {
      if (e && num(e.at)) out.push({ at: +e.at, end: num(e.end) ? +e.end : +e.at + (num(e.dur) ? +e.dur : 0), kind: e.kind || 'event' });
    });
    var rc = report && Array.isArray(report.changes) ? report.changes : (spec.audio && spec.audio.changes) || [];
    rc.forEach(function (c) {
      if (!c || !num(c.at) || c.kind === 'walk' && c.ignored) return;
      out.push({ at: +c.at, end: +c.at + (num(c.dur) ? +c.dur : 0), kind: c.kind, change: true });
    });
    return out;
  }
  function tagWord(w, sp) {
    var tag = 'clear', lag = null;
    sp.forEach(function (e) {
      if (w.t0 < e.end && w.t1 > e.at || (e.end <= e.at && w.t0 <= e.at && w.t1 >= e.at)) { if (tag !== 'during') { tag = 'during'; lag = r2(Math.max(0, w.t0 - e.at)); } return; }
      var lim = e.change ? e.end + P.AFTER.end : Math.max(e.end + P.AFTER.end, e.at + P.AFTER.onset);
      if (tag === 'clear' && w.t0 >= e.end && w.t0 <= lim) { tag = 'after'; lag = r2(w.t0 - e.end); }
      else if (tag === 'after' && w.t0 >= e.end && w.t0 <= lim && w.t0 - e.end < lag) lag = r2(w.t0 - e.end);
    });
    return { tag: tag, lag: lag };
  }
  var RANK = { clear: 0, after: 1, during: 2 };
  function tag(spec, report) {
    if (!spec || !spec.meta) return null;
    var sp = spans(spec, report);
    // RV12-code L4: an event trial is tagged by its events alone (composure, the pressure verdict and the recovery cost
    // count words through surprises, not near a swell or a join); a trial with changes only, by its changes
    var evs = sp.filter(function (e) { return !e.change; });
    if (evs.length) sp = evs;
    if (!sp.length) return null;
    var rp = (report && report.parts) || [], planned = targetWords(spec);
    var words = function (pw) {
      var ws = [];
      (pw[1] || []).forEach(function (k) {
        var p = rp[pw[0]], w = p && p.words && p.words[k];
        if (w && num(w.t0) && num(w.t1)) ws.push({ t0: +w.t0, t1: +w.t1 });
        else { var q = find(planned, pw[0], k); if (q) ws.push(q); }
      });
      return ws;
    };
    var tags = [], lags = [];
    (spec.meta.scoredAt || []).forEach(function (sa) {
      var best = null;
      (sa || []).forEach(function (pw) { words(pw).forEach(function (w) { var t = tagWord(w, sp); if (!best || RANK[t.tag] > RANK[best.tag]) best = t; }); });
      tags.push(best ? best.tag : 'clear'); lags.push(best ? best.lag : null);
    });
    spec.meta.tags = tags; spec.meta.lags = lags;
    if (spec.meta.ev && report && Array.isArray(report.events)) {
      // the delivered onset, end and level (the renderer's peak cap may lower an event: audio12, requests 22:44)
      spec.meta.ev.list.forEach(function (e) {
        var d = report.events.filter(function (x) { return x && x.id === e.id; })[0] || null;
        if (!d || !num(d.at)) return;
        e.at = r3(d.at); if (num(d.end)) e.end = r3(d.end); if (num(d.peakDb)) e.peakDb = r2(d.peakDb);
        if (num(d.db) && Math.abs(d.db - e.db) > 1e-9) { e.asked = e.db; e.db = r2(d.db); }
        if (d.cut) e.cut = true;
      });
    }
    return { tags: tags, lags: lags };
  }
  /** Right/total per tag: {during: [r, n], after: [r, n], clear: [r, n]} (result.slots: the scorer's per-slot results). */
  function counts(spec, result) {
    var out = { during: [0, 0], after: [0, 0], clear: [0, 0] }, tg = (spec && spec.meta && spec.meta.tags) || [], rs = (result && result.slots) || [];
    tg.forEach(function (t, i) { if (!out[t] || !rs[i]) return; out[t][1]++; if (rs[i].correct) out[t][0]++; });
    return out;
  }
  /** The compact `tags` column: one entry per scored slot, tag letter, 1 right / 0 wrong, and the lag (s), e.g.
      "c1 a0@0.42 d1@0.1"; null when the trial has no tags. */
  function tagText(spec, result) {
    var tg = spec && spec.meta && spec.meta.tags, lg = (spec && spec.meta && spec.meta.lags) || [], rs = (result && result.slots) || [];
    if (!Array.isArray(tg) || !tg.length) return null;
    return tg.map(function (t, i) { return t.charAt(0) + (rs[i] && rs[i].correct ? 1 : 0) + (num(lg[i]) && t !== 'clear' ? '@' + r2(lg[i]) : ''); }).join(' ');
  }
  /** Parse a tags column back into counts (game and Lab readers). */
  function parseTags(s) {
    var out = { during: [0, 0], after: [0, 0], clear: [0, 0] }, M = { d: 'during', a: 'after', c: 'clear' };
    String(s || '').split(' ').forEach(function (x) { var k = M[x.charAt(0)]; if (!k) return; out[k][1]++; if (x.charAt(1) === '1') out[k][0]++; });
    return out;
  }
  /** The compact `ev` column: "r3 c0.11 horn@1.23+4 siren@2.4-2" (rung, planned cost, each event kind@onset±db), with
      "!" after a notice trial's own call sign; null on other trials. */
  function evText(spec) {
    var m = spec && spec.meta && spec.meta.ev;
    if (!m) return null;
    return ['r' + m.rung + (m.first ? 'f' : ''), 'c' + r2(m.cost || 0)].concat(m.list.map(function (e) {
      return e.kind + (e.kind === 'callout' && e.own ? '!' : '') + '@' + r2(e.at) + (e.db >= 0 ? '+' : '') + e.db;
    })).join(' ');
  }
  function isEvent(spec) { return !!(spec && spec.meta && spec.meta.ev && spec.meta.ev.list && spec.meta.ev.list.length); }

  /* ---- after an answered event trial (flow.answer): the ladder's history, kinds met, actions, notice, tension.
     response.act: 'again' | 'lean' (C1, once a set each); response.notice: true when "I heard my name" was tapped (C2);
     response.tense: 1–3 (C3). Returns what goes on the trial's result: {act, notice, tense}. */
  function after(sc, spec, res, response) {
    if (!isEvent(spec)) return null;
    var ev = sc.set.ev, m = spec.meta.ev, out = {};
    var act = response && (response.act === 'again' || response.act === 'lean') ? response.act : null;
    if (act && ev && ev.act && ev.act[act]) { ev.act[act] = false; out.act = act; }
    if (spec.question && spec.question.notice) out.notice = m.own ? (response && response.notice ? 1 : 0) : (response && response.notice ? -1 : null);
    if (response && num(response.tense) && response.tense >= 1 && response.tense <= 3) out.tense = Math.round(response.tense);
    if (ev) ev.used++;
    // a learn:false set (Wild Night) puts the taps on its result and moves nothing in the record
    if (!sc.learn) return out;
    var lr = sc.lr, r = rec(lr, sc.ex, true);
    var p0 = spec.meta.decision ? Math.max(0, (spec.meta.decision.p || 0) - (spec.meta.decision.sw || 0)) : null;
    // a trial whose sounds all came in the tail, after every key word, tells nothing of the rung: not in its history;
    // nor one whose sound was taken out before it played (Pause › Stop surprises: the trial view's dropEvents)
    var tailOnly = m.list.every(function (e) { return e.how === 'tail'; }) || !(spec.audio && spec.audio.events && spec.audio.events.length);
    if (num(p0) && !tailOnly && !res.again && !res.aside && !res.isCatch) { r.h.push([r2(res.prop || 0), r2(p0), m.rung]); if (r.h.length > P.H) r.h.splice(0, r.h.length - P.H); if (m.rung === r.r) r.n++; }
    m.list.forEach(function (e) { r.k[e.kind] = (r.k[e.kind] || 0) + 1; });
    // words caught during and after events (decayed tallies: the player's share for composure marks and pressure targets)
    if (!res.again && !res.aside && Array.isArray(spec.meta.tags) && Array.isArray(res.slots)) {
      var tg = r.tg || [0, 0];
      spec.meta.tags.forEach(function (t, i) { if ((t === 'during' || t === 'after') && res.slots[i]) { tg = [tg[0] * 0.99 + (res.slots[i].correct ? 1 : 0), tg[1] * 0.99 + 1]; } });
      r.tg = [r3(tg[0]), r3(tg[1])];
    }
    r.la = lr.clock();
    if (E.composure) E.composure.noteDay(lr, sc.day || dayOf(lr));
    r.last = (r.last || []).concat(m.list.map(function (e) { return e.kind; })).slice(-2);
    if (out.tense) r.tense = (r.tense || []).concat([out.tense]).slice(-P.DOWN.tenseN);
    r.at = lr.clock();
    return out;
  }
  /** A tension tap given after the answer (C3; the shell's label comes after the trial): records it for the ladder and
      returns the value for the trial row's `tense` column (E.features.set(row, 'tense', v)). */
  function tense(sc, spec, v) {
    if (!isEvent(spec) || !num(v) || v < 1 || v > 3) return null;
    var t = Math.round(v);
    if (sc.learn) { var r = rec(sc.lr, sc.ex, true); r.tense = (r.tense || []).concat([t]).slice(-P.DOWN.tenseN); r.at = sc.lr.clock(); }
    var res = sc.results.filter(function (x) { return x.id && x.id === spec.id; })[0];
    if (res) res.tense = t;
    return t;
  }
  /** The set record's surprise summary (flow.end): rung, rate, event trials, tags right/total, actions used, notices,
      tension taps; a surprise set left early is a safety signal for the next set (B4). */
  function end(sc, out, partial) {
    var ev = sc.set.ev;
    if (!ev) return;
    var R = sc.results.filter(function (x) { return x.ev; }), tg = { during: [0, 0], after: [0, 0], clear: [0, 0] }, nt = { own: 0, hit: 0, fa: 0 }, taps = [];
    R.forEach(function (x) {
      if (x.tags) Object.keys(tg).forEach(function (k) { tg[k][0] += x.tags[k][0]; tg[k][1] += x.tags[k][1]; });
      if (x.notice === 1 || x.notice === 0) { nt.own++; if (x.notice === 1) nt.hit++; } else if (x.notice === -1) nt.fa++;
      if (x.tense) taps.push(x.tense);
    });
    out.ev = { rung: ev.rung, name: ev.name, rate: ev.rate, n: R.length, tags: tg, act: { again: !ev.act.again, lean: !ev.act.lean } };
    if (ev.stopped) out.ev.stopped = true;
    if (ev.pressure) { out.ev.pressure = ev.pressure; if (E.composure) out.ev.pressure = Object.assign({}, ev.pressure, E.composure.result(out, ev.pressure.target) || { got: 0, n: 0, share: null, hit: null }); }
    if (nt.own || nt.fa) out.ev.notice = nt;
    if (taps.length) out.ev.tense = taps;
    if (ev.moved) out.ev.moved = ev.moved;
    if (partial && R.length && sc.learn) { var r = rec(sc.lr, sc.ex, true); r.left = (r.left || 0) + 1; r.at = sc.lr.clock(); }
  }

  /** The stop control between trials (B7; R19 §6.4): no more events in this set (its trials not yet made), the set
      record says so (ev.stopped), and the stop time the shell appends to settings.surprise.stops steps the rung down at
      the next set (move). Returns the number of planned events dropped. */
  function stop(sc) {
    var ev = sc && sc.set && sc.set.ev;
    if (!ev) return 0;
    var from = sc.pending ? sc.i + 1 : sc.i, n = 0;
    Object.keys(ev.at).forEach(function (k) { if (+k >= from) { delete ev.at[k]; n++; } });
    ev.stopped = true;
    if (sc.learn) { var r = rec(sc.lr, sc.ex, true); r.left = (r.left || 0) + 1; r.at = sc.lr.clock(); }
    return n;
  }
  /* The sample the opt-in plays (B7; R18 §5.1 (3): the player meets the loudest sound of the mode before training):
     one voice saying a sentence over a light bed (speech-shaped noise 15 dB down) and one event of `kind` (default: the
     loudest kind switched on) at the mode's cap, onset 1.2 s into the sentence, the talker reacting as in training.
     opts {mode 'soft' | 'full', kind, seed, kinds (the switches)}. Returns {audio, seed, kind, db} or null (no voice). */
  var LOUD = ['horn', 'siren', 'alarm', 'jump', 'impact', 'cheer', 'shout', 'callout', 'laugh'];
  /* Soft samples Soft's kinds only (RV12-code M1); neither mode plays the kind this player's seed holds out for the
     Lab (L5: opts.playerSeed, else the app learner's seed). */
  function sampleKinds(opts) {
    var mode = opts.mode === 'soft' ? 'soft' : 'full', kinds = opts.kinds || {}, sk = softKinds(), lr = null;
    try { lr = E.learner && E.learner.state ? E.learner : null; } catch (e) { lr = null; }
    var ps = opts.playerSeed !== undefined ? opts.playerSeed : lr ? lr.state.seed : null;
    return LOUD.filter(function (k) { return kinds[P.SWITCH[k] || k] !== false && (mode !== 'soft' || sk.indexOf(k) >= 0) && !(ps && E.heldout && E.heldout.kindHeld(ps, k)); });
  }
  function sample(opts) {
    opts = opts || {};
    var mode = opts.mode === 'soft' ? 'soft' : 'full', seed = String(opts.seed || 'sample'), r = ES.core.rng(seed + ':sample');
    var kind = opts.kind && P.KINDS.indexOf(opts.kind) >= 0 && (mode !== 'soft' || softKinds().indexOf(opts.kind) >= 0) ? opts.kind : sampleKinds(opts)[0];
    if (!kind) return null;
    var okP = X().packTest(), cast = I().voices && I().voices.cast ? I().voices.cast() : X().idx().voices, clip = null;
    for (var i = 0; i < cast.length && !clip; i++) {
      var ids = X().drawableOf(cast[(i + Math.floor(r.next() * cast.length)) % cast.length], 'sentence', okP).filter(function (id) { var c = X().clip(id); return c && c.dur >= 2 && c.dur <= 4 && c.wt; });
      if (ids.length) clip = ids[Math.floor(r.next() * ids.length)];
    }
    if (!clip) return null;
    var c = X().clip(clip), at0 = 0.6, onset = at0 + 1.2, w = (c.wt || []).filter(function (x) { return at0 + x[0] >= onset; })[0];
    var db = kind === 'jump' ? 12 : Math.min(P.CAP[mode], (P.DB[kind === 'siren' && mode === 'full' ? 'pass' : kind] || [0, 10])[1]);
    var pr = params(r.fork('p'), 'crowd', mode === 'soft' ? P.SOFT_MAX : P.LADDER.length - 2, kind, { meta: { voices: [c.voice] }, audio: {} }, false, '', onset);
    var dur = r2(Math.max(0.2, Math.min(pr.dur || 1, 3)));
    if (pr.p.dur !== undefined) pr.p.dur = dur;
    var e = { id: 'e0', kind: kind, at: r3(onset), dur: dur, db: db, az: 90, p: pr.p, seed: seed + ':e0' };
    if (w) e.anchor = { part: 0, word: c.wt.indexOf(w), rel: r3(onset - at0 - w[0]) };
    var audio = { out: { db: -20 }, dur: r2(Math.max(at0 + c.dur, onset + dur) + 0.5), spatial: 'mono', parts: [{ clip: clip, at: at0, db: 0, role: 'target' }],
      beds: [{ kind: 'ssn', db: -15 }], events: [e], react: { raise: P.REACT.raise, pauseAbove: P.REACT.pauseAbove, maxPause: P.REACT.maxPause } };
    return { audio: audio, seed: seed, kind: kind, db: db, mode: mode };
  }
  /** A stored ladder record of one exercise, cleaned (learner.js CLEAN.ev); null when it is not one. */
  function clean(x) {
    if (!x || typeof x !== 'object' || !num(x.r) || !num(x.at)) return null;
    var str = function (v) { return typeof v === 'string' ? v : ''; }, k = {};
    Object.keys(x.k && typeof x.k === 'object' ? x.k : {}).forEach(function (n) { if (P.KINDS.indexOf(n) >= 0 && num(x.k[n]) && x.k[n] >= 0) k[n] = Math.floor(x.k[n]); });
    var o = { r: clamp(Math.round(x.r), 1, P.LADDER.length - 1), since: num(x.since) ? x.since : 0, d: str(x.d), at: x.at, n: num(x.n) && x.n >= 0 ? Math.floor(x.n) : 0,
      h: (Array.isArray(x.h) ? x.h : []).filter(function (e) { return Array.isArray(e) && num(e[0]) && num(e[1]) && num(e[2]); }).map(function (e) { return [clamp(e[0], 0, 1), clamp(e[1], 0, 1), clamp(Math.round(e[2]), 0, 5)]; }).slice(-P.H),
      last: (Array.isArray(x.last) ? x.last : []).filter(function (n) { return P.KINDS.indexOf(n) >= 0; }).slice(-2), k: k, pv: PV };
    // a history recorded before the no-cover placement measured covering events at rungs 1–2: those entries go once, so
    // the floor check reads the cost of the events as they are placed now (FRESH-12 H1)
    if (x.pv !== PV) o.h = o.h.filter(function (e) { return e[2] > P.SOFT_MAX; });
    if (Array.isArray(x.tense)) o.tense = x.tense.filter(function (t) { return num(t) && t >= 1 && t <= 3; }).slice(-P.DOWN.tenseN);
    if (num(x.left) && x.left > 0) o.left = Math.floor(x.left);
    if (Array.isArray(x.z) && num(x.z[0]) && num(x.z[1]) && x.z[1] >= 0) o.z = [x.z[0], x.z[1]];
    if (Array.isArray(x.tg) && num(x.tg[0]) && num(x.tg[1]) && x.tg[1] >= 0) o.tg = [Math.max(0, x.tg[0]), x.tg[1]];
    if (num(x.la) && x.la > 0) o.la = x.la;
    if (num(x.sh) && x.sh > 0) o.sh = x.sh;
    return o;
  }
  /** Is this trial evidence for thresholds, format offsets, response times and the level? Not a "not there" trial, not
      one memory could answer (R14 c), not an event trial (B10). */
  function evidence(spec) { var m = (spec && spec.meta) || {}; return !m.catch && m.memoryPossible !== true && m.storm !== true && m.wild !== true && !isEvent(spec); }
  E.evidence = evidence;

  E.events = { P: P, clean: clean, evidence: evidence, stop: stop, sample: sample, sampleKinds: sampleKinds, settings: settings, familyOf: familyOf, ready: ready, open: open, level: level, rec: rec, begin: begin, planned: planned, cost: cost,
    costAt: costAt, note0: note0, plan: plan, coping: coping, tag: tag, counts: counts, tagText: tagText, parseTags: parseTags, evText: evText, isEvent: isEvent, after: after, tense: tense,
    end: end, targetWords: targetWords, roleWords: roleWords, slotWords: slotWords, anchorWords: anchorWords, onset: onset, move: move, live: live, softKinds: softKinds, capOf: capOf,
    keySpans: keySpans, gapsOf: gapsOf, convOptions: convOptions, convPick: convPick, saidIn: saidIn };
})(typeof window !== 'undefined' ? window : globalThis);
