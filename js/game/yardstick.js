/* ES.game.yardstick — yardstick sets (plan C2; Whitton 2017's fixed boards, docs/research/v1.1/R10 §4): about every
   two weeks per exercise, a short set at FIXED settings with fresh items measures in-game growth apart from the
   adaptive track: the same setting as last time, so more right means a sharper ear there. Pure; loads in Node.
   - Settings: a small ladder of tiers per keyword exercise, the same for everyone (so pooled exports compare). A
     player's tier is chosen at their first yardstick, the hardest tier where the model expects at least TIER_P right,
     and kept; after two runs at ≥ UP_P right the next run moves one tier up (its first run is its new baseline).
   - Trials: fresh items from the engine's generators with setting.yardstick (no live movement, not even the always-on
     floor: js/engine/items/common.js) and learn:false (no threshold moves; the adaptive track stays apart).
   - Due: the first when the exercise's measuring week is over, then DUE_DAYS after the last run, for exercises trained
     in the last EVERY days. The home card offers a due yardstick; the planner may also include one (requests.md).
   - Marks (C1): on a tier, a run's careful gain over that tier's first run, p − p0 − Z·√(p(1−p)/n + p0(1−p0)/n0)
     (Z = core.Z, 1.28), gives a yardstick mark for each STEP (10 points right); a mark counts when two runs on
     different days pass it (marks.js keeps the record and the level).
   Record: game.yard[ex] = {tier, at, runs:[{at, day, tier, k, n}]}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var DAY = 864e5;
  var P = { every: 14, dueDays: 13, tierP: 0.55, upP: 0.85, step: 0.10, minSlots: 12 };
  // Tiers (dial units). Crowd never goes below 0 dB (plan A1, ruling R4); Strange uses the phone-line family.
  var TIERS = {
    crowd: [{ tmr: 9, talkers: 0, similar: 1 }, { tmr: 6, talkers: 1, similar: 1 }, { tmr: 3, talkers: 2, similar: 2 }],
    far: [{ dist: 2, rt60: 2, noise: 15 }, { dist: 4, rt60: 3, noise: 9 }, { dist: 6, rt60: 5, noise: 6 }],
    strange: [{ phone: 2 }, { phone: 4 }, { phone: 6 }],
    repair: [{ gap: 2, context: 0, gate: 0, fill: 1 }, { gap: 3, context: 1, gate: 1, fill: 2 }, { gap: 4, context: 2, gate: 2, fill: 3 }],
    echo: [{ snr: 12, details: 1, rate: 0, delay: 1 }, { snr: 6, details: 2, rate: 1, delay: 2 }, { snr: 0, details: 3, rate: 2, delay: 3 }],
    // Conversation (1.1 D7): two slots a trial (what was said, who said it), so 8 trials give 16 answers
    conversation: [{ snr: 12, talkers: 0, overlap: 1, similar: 0 }, { snr: 6, talkers: 0, overlap: 3, similar: 1 }, { snr: 2, talkers: 1, overlap: 4, similar: 1 }]
  };
  var FAMILY = { strange: 'phone' };
  var TRIALS = { crowd: 12, far: 12, strange: 12, repair: 14, echo: 6, conversation: 8 };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function MK() { return ES.game.marks; }
  // the two passes of a yardstick mark are two runs, about two weeks apart: a longer window than the adaptive marks'
  function YP() { var o = {}, b = MK().P; Object.keys(b).forEach(function (k) { o[k] = b[k]; }); o.windowDays = 45; return o; }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function exName(ex) { return ES.game.venues ? ES.game.venues.exName(ex) : ex; }
  // exercises whose generator this build can run (Conversation needs its exchanges: ready())
  function exercises() {
    return Object.keys(TIERS).filter(function (ex) {
      var I = E().items, g = I && I[ex];
      if (!I) return true;
      try { return !!g && typeof g.make === 'function' && (typeof g.ready !== 'function' || g.ready()); } catch (e) { return false; }
    });
  }
  function yrec(r, ex) { return obj(obj(r).yard)[ex] || null; }
  /** The setting of a tier in words ("2 other voices · same sex · the voice you follow 6 dB …"). */
  function tierText(ex, t) {
    var dials = TIERS[ex] && TIERS[ex][t];
    if (!dials) return '';
    var parts = [];
    Object.keys(dials).forEach(function (id) {
      var V = ES.game.venues, x = dials[id], d = K().dialDef(ex, id);
      if (!d) return;
      parts.push(V && V.plainLevel ? V.plainLevel(ex, id, x, dials) || K().levelText(ex, d, x) : K().levelText(ex, d, x));
    });
    return parts.filter(Boolean).join(' · ');
  }
  /** The hardest tier where the model expects ≥ P.tierP right (else the first). */
  function chooseTier(ex) {
    var best = 0;
    (TIERS[ex] || []).forEach(function (dials, i) {
      var p = K().predict(ex, dials, { family: FAMILY[ex] || undefined });
      if (typeof p === 'number' && p >= P.tierP) best = i;
    });
    return best;
  }
  function lastRun(y) { var a = y && y.runs || []; return a.length ? a[a.length - 1] : null; }
  /** Exercises with a yardstick due now: [{ex, tier, first, last}]. */
  function due(r, now) {
    r = r || K().rec(); now = now === undefined ? K().now() : now;
    var st = obj(r.start), out = [];
    exercises().forEach(function (ex) {
      var s = st[ex];
      if (!s || typeof s.at !== 'number' || MK().measuring(r, ex, now).on) return;
      if (!(s.last >= now - P.every * DAY)) return;                         // trained in the last two weeks
      var y = yrec(r, ex), lr = lastRun(y);
      if (lr && now - lr.at < P.dueDays * DAY) return;
      out.push({ ex: ex, name: exName(ex), tier: y && typeof y.tier === 'number' ? y.tier : null, first: !lr, last: lr ? lr.at : null });
    });
    return out;
  }
  function seedOf(ex, n, r) { var sd = (E().learner && E().learner.state && E().learner.state.seed) || 'p'; return 'yard:' + sd + ':' + ex + ':' + n; }
  /** A session plan with one yardstick set for ex (tier chosen now on a first run). */
  function plan(ex, opts) {
    opts = opts || {};
    var r = opts.rec || K().rec(), y = yrec(r, ex), tier = y && typeof y.tier === 'number' ? y.tier : chooseTier(ex), dials = TIERS[ex] && TIERS[ex][tier];
    if (!dials) return null;
    var nRuns = y && y.runs ? y.runs.length : 0, seed = seedOf(ex, nRuns, r), gen = E().items && E().items[ex], made = {};
    var set = { exId: ex, trials: TRIALS[ex] || 12, kind: 'yardstick', yard: { ex: ex, tier: tier, run: nRuns }, learn: false, interlude: null,
      title: 'Yardstick · ' + exName(ex), make: function (i) {
        if (made[i]) return JSON.parse(JSON.stringify(made[i]));
        var ctx = { breadth: 0.5, headphones: false, recentVoices: [], playerSeed: seed, learner: E().learner || null, family: FAMILY[ex] || null, tutorial: false, yardstick: true };
        var setting = { dials: JSON.parse(JSON.stringify(dials)), focus: Object.keys(dials)[0], anchor: false, warmup: false, noUpdate: true, yardstick: true, seed: seed + ':' + i };
        var t = K().fixedScope(ex, function () { return gen.make(ES.core.rng(seed + ':' + i), setting, ctx); });   // D1: no draw from a pack this set did not name
        t.setting = t.setting || {};
        t.setting.noUpdate = true; t.setting.learn = false; t.setting.yardstick = true;
        t.seed = setting.seed;
        t.meta = t.meta || {};
        t.meta.learn = false; t.meta.yardstick = true;
        t.meta.levelText = 'Yardstick · the same setting every time';
        made[i] = t;
        return JSON.parse(JSON.stringify(t));
      } };
    // its packs as the planner names them, plus the exact packs of its trials, made now (D1; review RV11-code H1)
    return K().withPacks({ kind: 'yardstick', title: 'Yardstick · ' + exName(ex), learn: false, sets: [set], done: { name: 'progress', params: { yard: ex } } });
  }
  /** Slots right and slots answered in a set's results (set-aside trials leave out). */
  function score(results) {
    var k = 0, n = 0;
    (results || []).forEach(function (x) {
      if (!x || x.aside || x.notThere || x.memoryPossible === true) return;   // R14 c: an answer memory could give
      var s = Math.max(1, x.slots | 0);
      n += s; k += Math.round((+x.prop || (x.correct ? 1 : 0)) * s);
    });
    return { k: k, n: n };
  }
  /** Careful gain of a run over the tier's first run (proportion right), or null. */
  function gain(run, base) {
    if (!run || !base || !(run.n > 0) || !(base.n > 0)) return null;
    var p = run.k / run.n, p0 = base.k / base.n, c = function (x) { return Math.min(0.98, Math.max(0.02, x)); };
    return p - p0 - K().Z * Math.sqrt(c(p) * (1 - c(p)) / run.n + c(p0) * (1 - c(p0)) / base.n);
  }
  function markId(ex, tier, k) { return 'y:' + ex + ':' + tier + '#' + k; }
  /** Record a finished yardstick set (inside a store update). Returns news {ex, tier, k, n, base, text, marks}. */
  function onSet(r, plan0, results, now) {
    var y0 = plan0 && plan0.yard, ex = y0 && y0.ex;
    if (!ex || !TIERS[ex]) return null;
    r.yard = r.yard || {};
    var y = r.yard[ex] = r.yard[ex] || { tier: y0.tier, runs: [] }, sc = score(results), day = MK().dayKey(now);
    if (sc.n < P.minSlots / 2) return { ex: ex, text: 'Yardstick · ' + exName(ex) + ': too few answers to count.', marks: [] };
    var tier = typeof y0.tier === 'number' ? y0.tier : y.tier || 0, run = { at: now, day: day, tier: tier, k: sc.k, n: sc.n };
    y.runs = (y.runs || []).concat([run]).slice(-40);
    y.at = now;
    var onTier = y.runs.filter(function (x) { return x.tier === tier; }), base = onTier[0], out = { ex: ex, tier: tier, k: sc.k, n: sc.n, marks: [] };
    if (onTier.length === 1) out.text = 'Yardstick · ' + exName(ex) + ': ' + sc.k + ' of ' + sc.n + ' right. This is your first at this setting: the next one, in about two weeks, compares with it.';
    else {
      out.base = { k: base.k, n: base.n };
      out.text = 'Yardstick · ' + exName(ex) + ': ' + sc.k + ' of ' + sc.n + ' right at the same setting (first time: ' + base.k + ' of ' + base.n + ').';
      var g = gain(run, base), kmax = g === null ? 0 : Math.min(9, Math.floor(g / P.step + 1e-9));
      r.marks = r.marks || {};
      for (var k = 1; k <= kmax; k++) {
        var id = markId(ex, tier, k), m = r.marks[id];
        if (m && m.c) continue;
        if (!m) m = r.marks[id] = { kind: 'yard', ex: ex, tier: tier, k: k, p: [], n: 0, at: now };
        if (MK().pass(m, onTier.length, day, YP())) { m.c = now; out.marks.push(describeMark(id, m)); }
      }
    }
    // two runs at ≥ UP_P right: the next run moves one tier up
    var last2 = onTier.slice(-2);
    if (last2.length === 2 && last2.every(function (x) { return x.n && x.k / x.n >= P.upP; }) && tier + 1 < TIERS[ex].length) {
      y.tier = tier + 1; out.up = true;
      out.text += ' Next time the yardstick moves one step harder.';
    } else if (typeof y.tier !== 'number') y.tier = tier;
    return out;
  }
  function describeMark(id, m) {
    var pts = Math.round(m.k * P.step * 100);
    return { id: id, kind: 'yard', ex: m.ex, at: m.c || 0, name: exName(m.ex) + ' · yardstick',
      text: 'Yardstick: ' + pts + ' points more right than your first at the same setting (careful)' };
  }
  /** For Progress: per exercise {ex, name, tier, setting, runs:[{at, k, n}]}. */
  function history(r) {
    r = r || K().rec();
    return Object.keys(obj(r.yard)).filter(function (ex) { return TIERS[ex]; }).map(function (ex) {
      var y = r.yard[ex];
      return { ex: ex, name: exName(ex), tier: y.tier, runs: (y.runs || []).slice(), setting: function (t) { return tierText(ex, t); } };
    });
  }

  ES.game.yardstick = { P: P, TIERS: TIERS, TRIALS: TRIALS, exercises: exercises, tierText: tierText, chooseTier: chooseTier, due: due, plan: plan,
    score: score, gain: gain, onSet: onSet, describeMark: describeMark, history: history, markId: markId };
})(typeof window !== 'undefined' ? window : globalThis);
