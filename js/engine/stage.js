/* Earshot engine — variety by readiness (plan B2) and mastery across days (plan B3).
   B2. Confusable conditions within an exercise (fine steps of one dial, spatial layouts, small pitch gaps, the steps
   of a live-voice kind, and which dial carries the difficulty) go blocked → runs → random: blocked = one condition
   for the whole set; runs = a condition held for 5–8 trials, each trial labelled with the condition's name (runs of
   3 gave no learning, 5 did, 8 more; a named label restored learning; Kuai 2005, Zhang 2008: R11 §1–2); random =
   the condition may change every trial (1.0). Each stage starts after a training day on the one before (1.3 P4: one,
   two in 1.1 to 1.2: a working rule, which cost a week at three sessions a week, R22 §5 `gate1`), only at the first
   set of a new day (a night between: a random run right after practice erased that day's gain, safe after ≥ 8 h;
   Zhang 2008), and the runs stage is not judged on its first day (Nahum 2010: R10 §6). A training day is a day whose
   amount holds 40 items, counted as dose.js counts them (1.3 P1b, K37: Echo and Conversation two an answer, Seek's
   Trace boards too; until 1.2.1 the stage counted trials, and with 40 items a day Echo and Conversation never left the
   first stage, R22 §4 `items`). Distinct, nameable conditions (talker counts, context levels, rooms, Strange families) end their runs
   freely. A day that taught a new condition of an exercise plays no random-stage set of it afterwards. Widening
   (runs → random, content variety) happens only when the exercise's level is flat or improving and the switch cost
   is ≤ 0.05; random falls back to runs when the switch cost exceeds 0.10. Difficulty or variety rises, never both
   in one set: a set that widens holds every edge level at its start value (Raviv 2022; Uchihara 2025). Crowd's
   headphone context starts blocked whatever the arm; its sets no longer train the direction of the voices alone (1.3
   P1c: 1.1's rule, after Nahum 2010, kept an average player 192 answers from the edge, 24 without it: R22 §4
   `hpfree`). New target voices in Strange voices come one per set at first (a talker block; Zhang, Cheng & Zhang
   2021), mixed within sets after a training day. Live voices (D9): a kind enters once the exercise's level has held for ≥ 2 training days after the first week, or by
   the plateau lever; it then has its own stage record. B7: a new confusable condition starts blocked or in runs by
   the player's arm (dose.js).
   B3. A level left behind (an ordinal condition the player's edge has moved past) counts as mastered after it was
   passed on ≥ 2 days and is still passed after a night; it then returns as short review runs in about 12 % of that
   exercise's trials for 4 training days (Wright, Wilson & Sabin 2010: generalisation lagged learning by days).
   State in the learner record: stage[ck|fam] = {s, since, d, days, n, back, sw, at}, sched[ck] = {push, d, at},
   lvl[ck] = [[day, index]], live[ck] = {kind: day entered}, mast[ck|dial:level] = {days, done, left, ld},
   taught = {d, ex}, cseen[condId] = trials. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var STAGES = ['blocked', 'runs', 'random'];
  // days: training days a stage needs (1.3 P4: 1; R22 §5); dayItems: the items that make one (P1b: dose.js days)
  var GATE = { days: 1, dayItems: 40, dayTrials: 40, runMin: 5, runMax: 8, swMax: 0.05, swBack: 0.10, swPrior: 0.03, swN0: 40, swMinN: 8, swBackN: 20,
    flatTol: 0.3, liveDays: 7, reviewShare: 0.12, reviewDays: 4, breadthStep: 0.1 };

  // ---- the condition table: how each dial's steps behave when they change between trials
  // 'level' = an intelligibility ladder adapted every trial (its steps are not conditions: Nahum's adaptive SNR);
  // 'confusable' = its steps are neighbouring conditions; 'distinct' = nameable categories that may mix freely.
  var DIALS = {
    crowd: { tmr: 'level', talkers: 'distinct', similar: 'confusable', space: 'confusable' },
    far: { dist: 'level', rt60: 'distinct', noise: 'level' },
    strange: {},                                   // families are the conditions (distinct, named); ladders are levels
    repair: { gap: 'level', context: 'distinct', gate: 'level', fill: 'distinct' },
    echo: { snr: 'level', details: 'distinct', rate: 'level', delay: 'level' },
    seek: { snr: 'level', decoys: 'distinct', size: 'level', gap: 'level' },
    voices: { cast: 'distinct', similar: 'confusable', snr: 'level', length: 'level' },
    // D7: the party noise and the turn timing are ladders; two or three voices are nameable; voice similarity steps are
    // neighbours, except women-and-men (as Crowd's other-sex step)
    conversation: { snr: 'level', talkers: 'distinct', overlap: 'level', similar: 'confusable' }
  };
  var DISTINCT_AT = { 'crowd.similar': [0], 'voices.similar': [0], 'conversation.similar': [0] };   // other-sex / mixed voices: a distinct step
  // (M7 fix round, FRESH-12 L2: the trial header names the level dial in a player's words; its size is on the bar beside it)
  var NAME = { 'crowd.tmr': 'Loudness gap', 'far.dist': 'Distance', 'far.noise': 'Room noise', 'repair.gap': 'Lost part of the word',
    'repair.gate': 'Broken-up sentence', 'echo.snr': 'Speech in noise', 'echo.rate': 'Speech rate', 'echo.delay': 'Wait before the questions',
    'seek.snr': 'Voice in noise', 'seek.size': 'Target size', 'seek.gap': 'Pause between calls', 'voices.snr': 'Speech in noise', 'voices.length': 'Clip length',
    'conversation.snr': 'Party noise', 'conversation.overlap': 'Turn-taking' };
  var LEVELS = {
    'crowd.talkers': ['One other voice', 'Two other voices', 'Three other voices'],
    'crowd.similar': ['Other-sex voices', 'Same-sex voice', 'Same sex, similar pitch', 'Near-twin voice'],
    'repair.context': ['Strong context', 'Some context', 'Little context'],
    'repair.fill': ['Gap filled with loud noise', 'Gap filled with noise', 'Gap filled with soft noise', 'Silent gap'],
    'voices.similar': ['Mixed voices', 'Same-sex voices', 'Same sex, similar pitch'],
    'conversation.talkers': ['Two voices', 'Three voices'],
    'conversation.similar': ['Women and men', 'Same-sex voices', 'Same sex, similar pitch']
  };
  var PREFIX = { 'crowd.space': 'Voices ', 'far.rt60': 'Echo ', 'echo.details': '', 'seek.decoys': '', 'voices.cast': '' };
  // the accent family is voices from speech models built for other languages reading English (RV-stimuli ST-08): plain
  // words for its label (RV11-play P12), short enough for the one-line label
  var FAMILY = { accent: 'Voice from another language', fast: 'Fast speech', whisper: 'Whisper', phone: 'Phone line', muffled: 'Through a wall', vocoded: 'Robot voice',
    uneven: 'An uneven talker' };
  var LIVE = { swell: 'Loudness moves', pace: 'Uneven pace' };
  // Strange families that are a live kind (dials.js: 'uneven' is D9's pace as a family): they enter like a kind.
  var FAMILY_KIND = { uneven: 'pace' };

  function v11() { return E.SCHEDULE !== '1.0'; }
  function dayKey(t) { return new Date(t).toDateString(); }
  // the training day: the day the sitting started (a sitting across midnight is one day: RV11-science L8)
  function dayOf(lr, t) { return E.dose && E.dose.dayOf ? E.dose.dayOf(lr, t) : dayKey(typeof t === 'number' ? t : lr.clock()); }
  function dayMs(k) { var x = new Date(k).getTime(); return isFinite(x) ? x : 0; }
  // B-15: "once a day" guards compare sitting days (dose.dayOf: a sitting across midnight stays on its first day) and
  // only a later day counts as a new one (a clock set back or a time-zone change westward never makes a second day)
  function newer(prev, today) { return !prev || dayMs(today) > dayMs(prev); }
  function dialOf(ex, id) { return E.dialDef(ex, id); }
  function liveId(d) { return d ? (typeof d.live === 'string' ? d.live : LIVE[d.id] ? d.id : null) : null; }
  function isLive(d) { return !!liveId(d); }
  function liveDials(ex) { return (E.dials[ex] || []).filter(isLive); }
  /** Live kinds an exercise can take: its live dials, and families that are a kind (Strange's uneven talker). */
  function liveKinds(ex) {
    var out = liveDials(ex).map(liveId);
    (E.dials[ex] || []).forEach(function (d) { var k = d.family && FAMILY_KIND[d.family]; if (k && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  function kindFamily(ex, kind) { var f = null; Object.keys(FAMILY_KIND).forEach(function (k) { if (FAMILY_KIND[k] === kind && (E.dials[ex] || []).some(function (d) { return d.family === k; })) f = k; }); return f; }
  /** 'level' | 'confusable' | 'distinct' for a dial at a value (ordinal value = level index). */
  function kindOfDial(ex, id, value) {
    var d = dialOf(ex, id);
    if (!d) return 'level';
    if (isLive(d)) return 'confusable';
    if (d.family) return 'level';
    var k = (DIALS[ex] || {})[id];
    if (!k) k = d.kind === 'ord' ? 'confusable' : 'level';
    var da = DISTINCT_AT[ex + '.' + id];
    if (k === 'confusable' && da && value !== undefined && value !== null && da.indexOf(Math.round(value)) >= 0) return 'distinct';
    return k;
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  /** The trial's condition: {id, label, family, kind}. Ordinal confusable or distinct focus dials name their step;
      level dials name the dial; Strange names the voice family; live kinds name the kind and its step. */
  function condOf(ex, focus, value, family) {
    var d = dialOf(ex, focus);
    if (family && d && d.family && !isLive(d)) return { id: ex + ':' + family, label: FAMILY[family] || cap(d.label), family: family, kind: 'distinct' };
    if (!d) return { id: ex + ':base', label: '', family: 'focus', kind: 'distinct' };
    var k = kindOfDial(ex, focus, value), key = ex + '.' + focus;
    // a change of the dial that carries the difficulty is a change of configuration: confusable (B2 runs ≥ 5)
    if (k === 'level') return { id: ex + ':' + focus, label: NAME[key] || cap(d.label), family: 'focus', kind: 'confusable' };
    var i = Math.max(d.min, Math.min(d.max, Math.round(+value || 0))), lv = d.levels ? d.levels[i] : String(value);
    // a live kind at step 0 moves nothing: no condition label ("Loudness moves · none"; RV11-play P2)
    if (isLive(d) && i <= d.min) return { id: ex + ':' + focus + ':' + i, label: '', family: liveId(d), kind: 'confusable' };
    var label = LEVELS[key] && LEVELS[key][i] !== undefined ? LEVELS[key][i] : isLive(d) ? LIVE[liveId(d)] + ' · ' + lv
      : LEVELS[key] ? cap(lv) : (PREFIX[key] !== undefined ? PREFIX[key] + lv : cap(d.label) + ': ' + lv);
    if (key === 'crowd.space') label = lv === 'same place' ? 'Voices in the same place' : 'Voices ' + lv + ' apart';
    return { id: ex + ':' + focus + ':' + i, label: cap(label), family: isLive(d) ? liveId(d) : 'focus', kind: k };
  }
  /** Is the focus dial's step held for the run (its steps are conditions)? */
  function holdsLevel(ex, id, value) { var d = dialOf(ex, id); return !!d && d.kind === 'ord' && (isLive(d) || !d.family) && kindOfDial(ex, id, value) !== 'level'; }

  // ---- stage records
  function recKey(ck, fam) { return ck + '|' + fam; }
  function hasHistory(lr, ex) {
    var st = lr.state, n = 0;
    Object.keys(st.cond || {}).forEach(function (k) { if (k.indexOf(ex + ':') === 0) n += st.cond[k].n || 0; });
    var days = E.dose ? E.dose.trainingDays(lr, ex, 1).length : 0;
    return n >= GATE.dayTrials && (days >= 2 || ((st.v1days || {})[ex] || 0) >= 2);
  }
  /** The record for (context, family), created on first use: conditions the player already knows (≥ 40 trials on
      ≥ 2 days, 1.0 history included) start in runs; new ones by the B7 arm; Crowd's headphone context and Strange's
      talker block always start blocked. */
  function record(lr, ex, ck, fam) {
    var st = lr.state, k = recKey(ck, fam);
    st.stage = st.stage || {};
    if (st.stage[k]) return st.stage[k];
    var arm = E.dose ? E.dose.assign(lr).schedule : 'blocked-first', s = arm === 'serial-first' ? 'runs' : 'blocked';
    if (fam === 'focus' && ck.indexOf('@hp') < 0 && hasHistory(lr, ex)) s = 'runs';
    if ((fam === 'focus' && ck.indexOf('@hp') > 0) || fam === 'talker') s = 'blocked';
    var t = lr.clock();
    return (st.stage[k] = { s: s, since: dayOf(lr, t), d: '', days: 0, n: 0, back: 0, sw: { sn: 0, ss: 0, rn: 0, rs: 0 }, at: t });
  }
  // Roll the record's day: the day it was last trained counts as a training day in its stage when the exercise's amount
  // row of that day holds dayItems items (1.3 K37: E.dose counts them, the stage has no count of its own). Days only move
  // forward: a date that goes back (a time-zone change westward, a clock correction) stays in the record's current day
  // (RV11-code L3).
  function roll(lr, ex, rec, today) {
    if (rec.d === today) return false;
    if (rec.d && dayMs(today) < dayMs(rec.d)) return false;
    if (rec.d && E.dose && E.dose.trainingDays(lr, ex, GATE.dayItems).indexOf(rec.d) >= 0) rec.days++;
    rec.d = today;
    return true;
  }
  function move(rec, s, today, t) { rec.s = s; rec.since = today; rec.days = 0; rec.sw = { sn: 0, ss: 0, rn: 0, rs: 0 }; rec.at = t; }
  /** Switch cost (accuracy units: repeat minus switch residual), shrunk toward a pooled prior: {s, n, hi}. */
  function switchCost(rec) {
    var w = rec && rec.sw ? rec.sw : { sn: 0, ss: 0, rn: 0, rs: 0 };
    var neff = w.sn > 0 && w.rn > 0 ? w.sn * w.rn / (w.sn + w.rn) : 0;
    var diff = neff ? w.rs / w.rn - w.ss / w.sn : 0;
    var s = (neff * diff + GATE.swN0 * GATE.swPrior) / (neff + GATE.swN0);
    return { s: Math.round(s * 1000) / 1000, n: Math.round(neff * 10) / 10, hi: Math.round((s + 1.2816 * 0.45 / Math.sqrt(neff + GATE.swN0)) * 1000) / 1000 };
  }
  // The exercise's level per training day (flow.index at set ends), for "flat or improving".
  // t: a time or the set's day key (flow passes the day its sitting started)
  function noteLevel(lr, ck, idx, t) {
    var today = typeof t === 'string' && t ? t : dayOf(lr, t), h = (lr.state.lvl = lr.state.lvl || {})[ck] = lr.state.lvl[ck] || [];
    for (var i = h.length - 1; i >= 0; i--) if (h[i][0] === today) { h[i][1] = idx; return; }
    var j = h.length; while (j > 0 && dayMs(h[j - 1][0]) > dayMs(today)) j--;
    h.splice(j, 0, [today, idx]); if (h.length > 12) h.shift();
  }
  /** The last training day's level is not below the level two training days before it (by more than 0.3 dB-eq). */
  function flatOrImproving(lr, ck) {
    var h = (lr.state.lvl || {})[ck] || [];
    if (h.length < 2) return false;
    return h[h.length - 1][1] >= h[Math.max(0, h.length - 3)][1] - GATE.flatTol;
  }
  // One gate check for a record at the first set of a new day: step back on a high switch cost; widen if allowed.
  function gate(lr, ck, rec, today, t, mayWiden) {
    var sw = switchCost(rec);
    if (rec.s === 'random' && sw.n >= GATE.swBackN && sw.s > GATE.swBack) { move(rec, 'runs', today, t); rec.back++; return 'back'; }
    if (!mayWiden || rec.days < GATE.days) return null;
    if (rec.s === 'blocked') { move(rec, 'runs', today, t); return 'runs'; }
    if (rec.s === 'runs' && sw.n >= GATE.swMinN && sw.s <= GATE.swMax && flatOrImproving(lr, ck)) { move(rec, 'random', today, t); return 'random'; }
    return null;
  }

  // ---- set start: gates, widening, live kinds, the headphone rule, talker blocks, difficulty-or-variety
  /** Called by flow.start for scheduled sets (Edge, Focus, Variety; learn:true; not Path or Free). Sets sc.set.sched. */
  function begin(sc) {
    // 1.3 S4: an aimed set has no schedule: no stage, no variety, no changes or surprises, and the day's one look at the
    // gates stays for the exercise's first other set (CONTRACTS-v1.3 2.3, K17); its answers count into the day's amount
    if (!v11() || !sc.learn || sc.aim || sc.mode === 'path' || sc.mode === 'free' || !E.dose) return null;
    var lr = sc.lr, ex = sc.ex, ck = lr.ctxKey(ex, sc.headphones), t = lr.clock(), today = sc.day || dayOf(lr, t), st = lr.state, set = sc.set;
    // 1.2 E2: a Storm set mixes what is there and never moves the default record's gates, as Variety does; its day is
    // no training day of a stage and leaves the day's look at the gates to the first set of another mode (RV12-code M4)
    var variety = sc.mode === 'variety' || sc.mode === 'storm', storm = sc.mode === 'storm' && !!E.wild && E.wild.stormy(lr, ex, ck);
    var rec = record(lr, ex, ck, 'focus'), first = !storm && roll(lr, ex, rec, today);
    var prev = (st.sched = st.sched || {})[ck] || {}, mayWiden = prev.push !== 'variety' || newer(prev.d, today), rises = [], notes = [];
    if (first && !variety) { var g = gate(lr, ck, rec, today, t, mayWiden); if (g === 'back') notes.push('back'); else if (g) rises.push('stage:' + g); }
    var kinds = {};
    liveKinds(ex).forEach(function (id) {
      if (!liveOn(lr, ck, id)) return;
      var kr = record(lr, ex, ck, id), kf = !storm && roll(lr, ex, kr, today);
      if (kf && !variety) { var g2 = gate(lr, ck, kr, today, t, mayWiden && !rises.length); if (g2 && g2 !== 'back') rises.push(id + ':' + g2); }
      kinds[id] = variety ? 'random' : kr.s;
    });
    // content variety (voices, rooms, items): one step per training day, by readiness, never in the set after a widening
    if (!variety && sc.breadth === undefined) {
      var b = typeof st.breadth[ex] === 'number' ? st.breadth[ex] : 0.2, w = st.bday = st.bday || {}, sw = switchCost(rec);
      var er = st.edge[ex] || [], acc = er.length >= 20 ? er.slice(-20).reduce(function (a, x) { return a + x; }, 0) / 20 : null;
      if (newer(w[ck], today) && b > 0 && acc !== null && (acc < 0.55 || (sw.n >= GATE.swBackN && sw.s > GATE.swBack))) {
        st.breadth[ex] = Math.max(0, Math.round((b - GATE.breadthStep) * 100) / 100); w[ck] = today; notes.push('narrower');
      } else if (newer(w[ck], today) && b < 1 && first && mayWiden && !rises.length && E.dose.trainingDays(lr, ex, 1).length >= 2 && flatOrImproving(lr, ck) && sw.s <= GATE.swMax) {
        st.breadth[ex] = Math.min(1, Math.round((b + GATE.breadthStep) * 100) / 100); w[ck] = today; rises.push('breadth');
      }
    }
    // a kind enters by readiness (not in Variety mode, which mixes what is there), or when the plateau lever unlocked it
    var entered = mayWiden && !rises.length && (!variety || ((st.unlock || {})[ck])) ? enter(lr, ex, ck, today, t) : null;
    if (entered) { rises.push('live:' + entered); kinds[entered] = record(lr, ex, ck, entered).s; }
    var stage = variety ? 'random' : rec.s, taught = st.taught && st.taught.d === today && st.taught.ex === ex;
    if (taught && stage === 'random') stage = 'runs';                 // no random mix after a day taught a condition
    Object.keys(kinds).forEach(function (k) { if (taught && kinds[k] === 'random') kinds[k] = 'runs'; });
    set.sched = { stage: stage, ck: ck, kinds: kinds, push: rises.length ? 'variety' : 'difficulty', rises: rises, notes: notes, entered: entered || null };
    if (entered && !set.focus && !set.pin) set.sched.forceKind = entered;   // a kind that enters gets its first set
    if (ex === 'strange') {
      var tr = record(lr, ex, ck, 'talker'), tf = !storm && roll(lr, ex, tr, today);
      if (tf && tr.s === 'blocked' && tr.days >= GATE.days) move(tr, 'random', today, t);
      set.sched.talker = variety ? 'random' : tr.s;
    }
    if (set.sched.push === 'variety') set.capLevels = true;            // filled by the controller at its first edge trial
    st.sched[ck] = { push: set.sched.push, d: today, at: t };
    return set.sched;
  }
  // D9 live kinds: a kind enters an exercise once the exercise's level has held for ≥ 2 training days after the
  // player's first week, or when the plateau lever unlocked it; until then its dial stays at 0 (the floor only).
  function enter(lr, ex, ck, today, t) {
    var st = lr.state, on = (st.live = st.live || {})[ck] = st.live[ck] || {};
    var kinds = liveKinds(ex).filter(function (k) { return on[k] === undefined; });
    if (!kinds.length) return null;
    var lock = (st.unlock || {})[ck], week = st.first && (t - st.first) / 86400000 >= GATE.liveDays;
    var held = ((st.lvl || {})[ck] || []).length >= 3 && flatOrImproving(lr, ck);
    if (!lock && !(week && held)) return null;
    var id = lock && kinds.indexOf(lock) >= 0 ? lock : kinds[0];
    on[id] = today;
    if (lock) delete st.unlock[ck];
    return id;
  }
  /** Unlock a live kind for an exercise context (the plateau lever). Returns the kind's name, or null when none is left. */
  function unlock(lr, ex, ck) {
    var on = ((lr.state.live || {})[ck]) || {}, k = liveKinds(ex).filter(function (x) { return on[x] === undefined; })[0];
    if (!k) return null;
    (lr.state.unlock = lr.state.unlock || {})[ck] = k;
    return kindFamily(ex, k) ? FAMILY[kindFamily(ex, k)] : LIVE[k];
  }
  function liveOn(lr, ck, id) { return !!(((lr.state.live || {})[ck] || {})[id]); }
  /** 1.2 (scene.js A2/A4): a scene-change or template kind's stage record ('ch:<kind>'), rolled to today and gated at the
      first set of a training day like a live kind's (blocked → runs → random, each after a training day; back to runs
      on a high switch cost). Returns {s, moved, rec}. */
  function kindStage(lr, ex, ck, fam, today, mayWiden) {
    var rec = record(lr, ex, ck, fam), first = roll(lr, ex, rec, today), g = first ? gate(lr, ck, rec, today, lr.clock(), mayWiden) : null;
    return { s: rec.s, moved: g, rec: rec };
  }

  // ---- per trial
  /** Run length for a new run: blocked = the rest of the set; runs = 5–8 (a distinct condition: 1); random = 1. */
  function runLength(stage, cond, rng) {
    if (stage === 'blocked') return 1e9;
    if (stage === 'runs' && !(cond && cond.kind === 'distinct')) return GATE.runMin + Math.floor(rng.next() * (GATE.runMax - GATE.runMin + 1));
    return 1;
  }
  /** The stage that governs a condition in a scheduled set (live kinds have their own records). */
  function stageFor(set, cond) {
    var sc = set && set.sched;
    if (!sc) return 'random';
    if (cond && sc.kinds && sc.kinds[cond.family]) return sc.kinds[cond.family];
    return sc.stage;
  }
  /** After an answered trial (flow.answer): day counts, switch statistics, conditions seen, levels passed (B3). */
  function after(sc, spec, res) {
    if (!v11() || !sc.learn) return;
    var lr = sc.lr, set = sc.set, ex = sc.ex, s = spec.setting || {}, cd = s.cond, t = lr.clock(), today = sc.day || dayOf(lr, t), st = lr.state;
    if (!st.first) st.first = t;
    var sched = set.sched;
    if (sched) {
      var recs = [record(lr, ex, sched.ck, 'focus')];
      Object.keys(sched.kinds || {}).forEach(function (k) { recs.push(record(lr, ex, sched.ck, k)); });
      if (ex === 'strange') recs.push(record(lr, ex, sched.ck, 'talker'));
      // 1.2 (RV12-code M4; DECISIONS 2026-12-17 17:37 UTC): a Storm trial trains but never moves the default record, so
      // it adds nothing to its stages' days and trials (the gates read them)
      var stormT = !!(spec.meta && spec.meta.storm === true);
      if (!stormT) recs.forEach(function (r) { roll(lr, ex, r, today); r.n++; });
      // switch cost: the residual on trials whose condition differs from the previous trial's (a confusable side)
      var rec = cd && sched.kinds && sched.kinds[cd.family] ? record(lr, ex, sched.ck, cd.family) : recs[0];
      var prev = set.prevCond, judged = rec.s !== 'blocked' && !(rec.s === 'runs' && rec.since === today);
      var dp = spec.meta && spec.meta.decision ? spec.meta.decision.p : null;
      // a trial its player may answer from memory is no evidence for the switch cost (R14 c)
      // nor is an event trial (1.2 B10: its residual holds the event's cost)
      var evT = !!(spec.meta && ((spec.meta.ev && spec.meta.ev.list && spec.meta.ev.list.length) || spec.meta.storm === true));
      if (cd && prev && !s.warmup && judged && typeof dp === 'number' && !(spec.meta && spec.meta.memoryPossible === true) && !evT) {
        var r0 = (res.prop || 0) - dp, w = rec.sw;
        if (cd.id !== prev.id && (cd.kind === 'confusable' || prev.kind === 'confusable')) { w.sn++; w.ss += r0; }
        else if (cd.id === prev.id) { w.rn++; w.rs += r0; }
        w.sn *= 0.995; w.ss *= 0.995; w.rn *= 0.995; w.rs *= 0.995;
      }
    }
    if (cd) {
      var cs = st.cseen = st.cseen || {};
      if ((cs[cd.id] || 0) < 3 && cd.kind === 'confusable' && sched) st.taught = { d: today, ex: ex };
      cs[cd.id] = (cs[cd.id] || 0) + 1;
    }
    set.prevCond = cd || null;
    if (sched && !s.warmup && !s.anchor && !s.review && !(spec.meta && (spec.meta.ev || spec.meta.storm)) && s.focus && holdsLevel(ex, s.focus, s.dials && s.dials[s.focus])) passLevel(lr, ex, sched.ck, s, today);
  }

  // ---- B3: levels left behind, mastered across days, then reviewed
  // An ordinal level that was trained at the limit counts as passed on a day when an edge trial was planned beyond it; mastered when passed on two
  // days and passed again on a later day (it held after a night); then reviewed on the next 4 training days.
  function passLevel(lr, ex, ck, s, today) {
    var d = dialOf(ex, s.focus), lv = Math.round(s.dials[s.focus]), m = lr.state.mast = lr.state.mast || {};
    // 1.3: a review keeps what training taught, so only a level this player once trained at the limit has a record; with a
    // start near the player (P3) the levels below it were never trained and their reviews were easy answers without use
    // (4 to 8 % of a strong player's answers, tests/sim/checks13.mjs check 5)
    if (lv > d.min || !isLive(d)) m[ck + '|' + s.focus + ':' + lv] = m[ck + '|' + s.focus + ':' + lv] || { days: [], done: '', left: 0, ld: '' };
    // a live kind's step 0 moves nothing: nothing to master or review there (RV11-play P2)
    for (var L = isLive(d) ? d.min + 1 : d.min; L < lv; L++) {
      var r = m[ck + '|' + s.focus + ':' + L];
      if (!r) continue;
      if (r.done || r.days[r.days.length - 1] === today) continue;
      if (r.days.length >= 2) { r.done = today; r.left = GATE.reviewDays; r.ld = ''; } else r.days.push(today);
    }
  }
  /** Mastered levels due for review in this exercise context today ([{dial, level, key}]); counts review days. */
  function due(lr, ck) {
    var m = lr.state.mast || {}, today = dayOf(lr), out = [];
    Object.keys(m).forEach(function (k) {
      var r = m[k];
      if (!r.done || r.done === today || k.indexOf(ck + '|') !== 0) return;
      if (r.ld !== today) { if (r.left <= 0) return; r.ld = today; r.left--; }
      var p = k.slice(ck.length + 1).split(':');
      out.push({ dial: p[0], level: +p[1], key: k });
    });
    return out;
  }

  E.stage = { STAGES: STAGES, GATE: GATE, DIALS: DIALS, FAMILY: FAMILY, LIVE: LIVE, kindOfDial: kindOfDial, condOf: condOf, holdsLevel: holdsLevel,
    record: record, switchCost: switchCost, begin: begin, after: after, runLength: runLength, stageFor: stageFor, unlock: unlock, liveOn: liveOn, kindStage: kindStage,
    isLive: isLive, liveId: liveId, liveDials: liveDials, liveKinds: liveKinds, kindFamily: kindFamily, FAMILY_KIND: FAMILY_KIND, due: due, noteLevel: noteLevel, flatOrImproving: flatOrImproving, dayKey: dayKey, dayOf: dayOf, newer: newer, recKey: recKey };
})(typeof window !== 'undefined' ? window : globalThis);
