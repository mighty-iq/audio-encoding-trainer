/* Earshot engine — daily dose per exercise (plan B1) and the seeded schedule assignment (plan B7).
   B1 is a working rule and a model parameter, not a measured threshold: a daily minimum exists and is task-specific
   (360 tone trials a day did nothing, 900 worked; 40 written sentences a day did nothing on a new talker, 80 worked;
   Wright & Sabin 2007; Wright et al. 2010, 2015: docs/research/v1.1/R10 §5, R12 §1–2). So a sitting trains at most
   three exercises; the one at its edge gets ≥ 60 scored trials, the others ≥ 40, the rest come on other days.
   Accent and talker work (Strange voices) counts ≥ 80 items a day of which ≥ 40 scored, in blocks of about 8 scored
   then 8 heard: listen-only items of the same talkers and conditions, played right after their scored block (the
   tested dose was 1:1 with practice and exposure 15 minutes later already weakened; R12). A listen-only item counts
   only on a day with scored practice of that exercise (exposure alone did nothing), never for other material.
   Nothing rewards play past the day's amount: the record says "reached", never total minutes (Reynard 2022).
   B7 (optional bet, recorded in the pooled export): each player is assigned once, from their seed, to blocked-first or
   serial-first for new confusable conditions (stage.js) and to 40 or 80 scored trials per exercise per day.
   State lives in the learner record: days[ex] = [[dayKey, scored, heard, role], …] (the last ≤ 40 training days),
   assign = {schedule, amount, at}. Day keys are local calendar days, as in the planner. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  // Parameters (one place to correct them). block = scored trials per listen-only block in accent work.
  var DOSE = { edge: 60, other: 40, accent: 80, accentScoredMin: 40, block: 8, maxEx: 3, keepDays: 40 };
  // Exercises whose daily amount counts listen-only items (accent and talker work; Wright et al. 2015 Exp 2).
  var KIND = { strange: 'accent' };
  // Items per trial where one trial holds several (Echo: 2–3 questions on a 4–5-s message; Seek: a 20–40-s search
  // with repeated calls; Conversation: a gist question and who said it after a 10–15-s exchange), so an amount in items
  // fits a sitting. A working rule like the amounts themselves.
  var UNIT = { echo: 2, seek: 3, conversation: 2 };
  var ARMS = { schedule: ['blocked-first', 'serial-first'], amount: [40, 80] };

  function dayKey(t) { return new Date(t).toDateString(); }
  function lrOf(x) { return E.lrOf(x); }
  function now(lr, opts) { return (opts && opts.now) || lr.clock(); }
  function kindOf(ex) { return KIND[ex] || 'plain'; }

  // ---- B7: one assignment per player, from the player's seed (stable across devices that share the record)
  function assign(lr) {
    lr = lrOf(lr);
    var st = lr.state, a = st.assign;
    if (a && ARMS.schedule.indexOf(a.schedule) >= 0 && ARMS.amount.indexOf(a.amount) >= 0) return a;
    var seed = st.seed || (st.seed = 'p' + ES.core.hash(String(lr.clock())));
    var h = ES.core.hash(String(seed) + ':assign:b7');
    st.assign = { schedule: ARMS.schedule[h % 2], amount: ARMS.amount[Math.floor(h / 2) % 2], at: lr.clock() };
    return st.assign;
  }

  // ---- amounts. role: 'edge' (the sitting's main exercise) or 'other'.
  /** {scored, total, kind, trials}: scored items needed and all items (scored + heard) needed today. */
  function amountOf(ex, role, lr) {
    var arm = lr ? assign(lr).amount : DOSE.other, base = role === 'edge' ? Math.max(DOSE.edge, arm) : arm, k = kindOf(ex);
    var scored = base, total = base;
    if (k === 'accent') { scored = Math.max(DOSE.accentScoredMin, Math.round(base / 2)); total = Math.max(DOSE.accent, base); }
    return { scored: scored, total: total, kind: k, unit: UNIT[ex] || 1, trials: Math.ceil(scored / (UNIT[ex] || 1)) };
  }

  // ---- day tally (learner state)
  function days(lr, ex) { var st = lr.state; st.days = st.days || {}; return (st.days[ex] = st.days[ex] || []); }
  function todayRow(lr, ex, t, create) {
    var a = days(lr, ex), k = dayKey(t), last = a[a.length - 1];
    if (last && last[0] === k) return last;
    if (!create) return null;
    var row = [k, 0, 0, 'other'];
    a.push(row);
    if (a.length > DOSE.keepDays) a.splice(0, a.length - DOSE.keepDays);
    return row;
  }
  /** Count scored trials (what = 's') or listen-only items (what = 'h') toward today's amount. */
  function note(lr, ex, what, n, t) {
    lr = lrOf(lr);
    var row = todayRow(lr, ex, t || lr.clock(), true);
    if (what === 'h') row[2] += n || 1; else row[1] += (n || 1) * (UNIT[ex] || 1);
    return row;
  }
  /** Mark the exercise's role today (the planner's choice: 'edge' or 'other'). */
  function role(lr, ex, r, t) { var row = todayRow(lrOf(lr), ex, t || lrOf(lr).clock(), true); if (r === 'edge') row[3] = 'edge'; return row; }

  /** Today's amount for one exercise: {ex, scored, heard, amount:{scored,total}, reached, left:{scored, heard}, role}.
      Heard items count only on a day with scored practice of that exercise. */
  function today(ex, opts) {
    opts = opts || {};
    var lr = lrOf(opts.learner), t = now(lr, opts), row = todayRow(lr, ex, t, false) || [dayKey(t), 0, 0, 'other'];
    var r = opts.role || row[3] || 'other', amt = amountOf(ex, r, lr), s = row[1], h = s > 0 ? row[2] : 0;
    var heardNeed = Math.max(0, amt.total - amt.scored);
    var reached = s >= amt.scored && s + Math.min(h, heardNeed) >= amt.total;
    return { ex: ex, scored: s, heard: h, amount: { scored: amt.scored, total: amt.total }, reached: reached, role: r, kind: amt.kind,
      left: { scored: Math.max(0, amt.scored - s), heard: Math.max(0, amt.total - Math.max(s, amt.scored) - h) } };
  }
  /** Exercises trained today (scored > 0), in the order they were first trained. */
  function trainedToday(lr, t) {
    lr = lrOf(lr);
    var k = dayKey(t || lr.clock()), out = [];
    Object.keys(lr.state.days || {}).forEach(function (ex) { var a = lr.state.days[ex], last = a[a.length - 1]; if (last && last[0] === k && last[1] > 0) out.push(ex); });
    return out;
  }
  /** Training days of an exercise with at least `min` scored items (newest last). */
  function trainingDays(lr, ex, min) {
    return days(lrOf(lr), ex).filter(function (r) { return r[1] >= (min || 1); }).map(function (r) { return r[0]; });
  }
  /** Listen-only blocks for a set: {k} (k scored trials, then k heard items of the same talkers and conditions), or
      null. Accent work always; any exercise while the plateau lever "listen" runs (plateau.js). */
  function listenPlan(ex, lr) {
    lr = lrOf(lr);
    var pl = lr.state.plat && lr.state.plat[ex];
    if (kindOf(ex) === 'accent' || (pl && pl.listenN > 0)) return { k: DOSE.block };
    return null;
  }

  E.dose = { DOSE: DOSE, KIND: KIND, UNIT: UNIT, ARMS: ARMS, dayKey: dayKey, assign: assign, amountOf: amountOf, note: note, role: role,
    today: today, trainedToday: trainedToday, trainingDays: trainingDays, listenPlan: listenPlan, kindOf: kindOf, days: days };
})(typeof window !== 'undefined' ? window : globalThis);
