/* Earshot engine — session planner (PLAN §7; 1.1 plan B1; 1.3 plan P5b, P5c, P6, X1, X3, X4, S4; CONTRACTS-v1.3 §2.2, §2.5
   and rows K2, K4, K11, K17, K18, K28, K29, K31, K32, K43, K44 of docs/dev/reviews/RV13-contracts.md).
   One pure rule makes a plan, and three functions ask it:
   - tonight(opts) returns the plan and leaves no trace (Home's chips).
   - session(opts) returns the same plan, then writes what a started session owes: the day's main exercise, one session
     less of a rest and of a dose lever. Nothing else in this file writes to a record.
   - forecast(opts, k) runs the rule on a copy over the next k sessions, every planned amount taken as done.
   The same record, log, mix, mode, length and skips give the same plan all through a training day (dose.dayOf: a sitting
   across midnight stays on its day), so what Home shows is what Start plays. The draw's seed is the player's seed, the
   training day, the planned sessions with an answer that day (log entries with plan: 1), the mix, the mode and the
   length; never the session's id or the skips. A caller's rng wins (simulations).
   opts: {learner, log, now, mode, minutes, available, lab, headphones, mix, skip: [ex], rng, exId (Free mode)}.

   What a session holds: at most three exercises, each with its whole amount for the day (dose.js: 40 scored items), the
   rest on other days (B1: thin practice of everything taught nothing). Places are filled from the top, the first rule
   that applies wins (contracts 2.5):
   1. The day's unfinished exercises keep their places.
   2. After two days without a session, a gentle opening set (kind 'fresh'): on the More exercise when it is More's turn,
      else on the exercise that has waited longest (P6; until 1.2 always the one trained most).
   3. Who leads: Focus's exercise on about every other day, a plateau's dose lever, else More. One exercise on More leads
      every second session, two take turns and lead two sessions in three; whose turn it is comes from the log (each
      entry's `lead`), not from a draw. After a session led by Focus or a lever More leads the next one. More starts with
      a player's third session.
   4. A new player's first exercises, up to three a session, Crowd first, then by weight (FRESH-B C1, FRESH-A-11 M4).
   5. One exercise that is due: 14 days without a training day.
   6. A draw by weight: the owner's priorities (W), more for what has waited (1 + days / 4), double for More (its own
      weight or the average one, the larger), a fifth for an exercise at rest. An exercise joins only when its whole
      amount fits the time.
   The day's first session opens with the overnight check of the last day's hardest condition (Xie, Earle & Myers 2018),
   as a full set where its exercise is trained tonight, else as a check of six trials beside the three exercises.
   Off exercises are in none of this. Conversation plays only talks that count (E.items.fresh): under five of them it
   gives its place away, under More too. "Not tonight" (skip) takes an exercise out and fills its place; the others stay.
   Sets alternate (A B A B), the main exercise first. Absence is never a fault and no text counts missed days. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  // default weights follow the owner's priorities: loud places (Crowd, Repair, Seek) > distance (Far) > unusual speech
  // (Strange) > memory (Echo) > Voices; Conversation (1.1 D7: following talkers at a party) weighs
  // as much as Repair and Echo, and joins from a player's second day (its sounds are all in a later pack: packs.js)
  var W = { crowd: 0.20, repair: 0.12, seek: 0.08, far: 0.22, strange: 0.18, echo: 0.12, voices: 0.08, conversation: 0.12 };
  var NAMES = { crowd: 'Crowd', far: 'Far', strange: 'Strange voices', repair: 'Repair', echo: 'Echo', seek: 'Seek', voices: 'Voices', conversation: 'Conversation' };
  // exercises whose overnight check leaves the last set's voices out (their generators draw voices from a pool)
  var NEW_VOICES = { crowd: 1, far: 1, strange: 1, repair: 1, echo: 1, seek: 1 };
  var FIRST = 'crowd';                                  // the exercise that opens a new player's first session
  var DAY = 86400000;
  /** Session lengths in real minutes (K11): the one place the default and the choices are read from. 20 minutes hold what
      1.2's "15" held (R22 §2.3: at 15 real minutes players would get on more slowly than in 1.2). */
  var MINUTES = { def: 20, choices: [10, 15, 20, 25, 40] };
  var P = {
    AWAY: 2,             // days without a session before the gentle opening set (1.0)
    NIGHT: 2,            // the overnight check reaches back at most this many days
    DUE: 14,             // days without a training day after which an exercise takes the next free place (plan P6)
    MORE_WEIGHT: 2,      // an exercise on More weighs double in the draw (plan X1), never under double the average
    MORE_FROM: 2,        // sessions before More leads (contracts 2.5: a new player's first two follow the introduction)
    REST_WEIGHT: 0.2,    // the plateau's rest lever
    WAIT_MAX: 14, WAIT_UNKNOWN: 7,   // the draw's days since the last training day: at most, and where no day is known
    OVER: 1.1,           // a session may run a tenth over its length to keep amounts whole (1.1)
    LONE: 1.25,          // the only exercise of a session a quarter (as 1.2's dose lever; Seek's amount takes 12 minutes)
    PAST: 1.25,          // whole sets may pass the day's amount by a quarter (Crowd's two sets of 24 for 40)
    SLACK: 3,            // items a day may be short of its amount and count as full
    CHECK: 6,            // trials of an overnight check whose exercise is not trained tonight
    LISTEN_SEC: 4.5,     // seconds a listen-only item takes (1.1)
    COUNTED: { conversation: 5 }     // sets that hold only items that count, and the fewest such a set may hold (K2)
  };
  // S4: an aimed set. minP: the plan's bound (the engine expects at least 55 % right); trials: plan S4.
  var AIM = { minP: 0.55, trials: 16, short: 10, SHORT: { echo: 1, conversation: 1 } };

  // an engine without js/engine/mix.js (a test that loads a part of it): everything is on
  var ALL_ON = { of: function () { return null; }, state: function () { return 'on'; }, on: function (m, a) { return a; }, more: function () { return []; }, key: function () { return ''; } };
  function X() { return E.mix || ALL_ON; }
  function noun(ex, n) { var w = (X().NOUN || {})[ex] || ['trial', 'trials']; return n + ' ' + w[n === 1 ? 0 : 1]; }

  // ---- days and the log
  function dayKey(t) { return new Date(t).toDateString(); }
  function dayMs(k) { var x = new Date(k).getTime(); return isFinite(x) ? x : 0; }
  function dayOf(lr, t) { return E.dose && E.dose.dayOf ? E.dose.dayOf(lr, t) : dayKey(t); }
  /** Days from day b to day a (day keys; a change to or from summer time does not count). */
  function between(a, b) { return Math.round((dayMs(a) - dayMs(b)) / DAY); }
  function timesText(n) { return (['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times'][n] || n + ' times'); }
  // Sessions that count: at least one answered trial (s.answered when the shell logs it, else a set with n ≥ 1);
  // an opened-and-left session is not a session (FRESH-A #6).
  function answered(s) { return typeof s.answered === 'number' ? s.answered > 0 : (s.sets || []).some(function (t) { return (t.n || 0) > 0; }); }
  function sessions(log, now) { return ((log && log.sessions) || []).filter(function (s) { return s && s.start && answered(s) && !(s.start > now); }); }
  /** The training day of a logged session: the day its sets counted on (flow: set.day), else the day it started. */
  function dayOfSession(s) {
    var t = (s.sets || []).filter(function (x) { return x && typeof x.day === 'string' && dayMs(x.day) > 0; })[0];
    return t ? t.day : dayKey(s.start);
  }
  function taught(t, ex) { return !!t && (t.n || 0) > 0 && t.learn !== false && (!ex || t.ex === ex); }
  // Exercises the player has already played (a set with answered trials, or trials in the learner record).
  function played(log, lr) {
    var out = {};
    sessions(log).forEach(function (s) { (s.sets || []).forEach(function (t) { if (t.ex && (t.n || 0) > 0) out[t.ex] = 1; }); });
    Object.keys((lr && lr.state && lr.state.recent) || {}).forEach(function (ex) { if ((lr.state.recent[ex] || []).length) out[ex] = 1; });
    return out;
  }
  // the order a new player meets exercises: Crowd first (FRESH-A-11 M4), then by the owner's priorities (W)
  function introOrder(avail) { return function (a, b) { return (b === FIRST) - (a === FIRST) || (W[b] || 0) - (W[a] || 0) || avail.indexOf(a) - avail.indexOf(b); }; }

  /** The draw's base weights: W (even in Variety mode), a fifth at rest (never for More), 0.6 of all for Focus's exercise. */
  function weights(mode, opts) {
    opts = opts || {};
    var avail = opts.available || E.exercises, lr = E.lrOf(opts.learner), w = {};
    avail.forEach(function (ex) {
      var base = mode === 'variety' ? 1 : (W[ex] || 0.05);
      var pl = lr.state.plat[ex];
      if (pl && pl.rest > 0 && X().state(opts.mix, ex) !== 'more') base *= P.REST_WEIGHT;
      w[ex] = base;
    });
    if (mode === 'focus' && E.controller.targetOf(opts.lab, opts.headphones)) {
      var fx = E.controller.targetOf(opts.lab, opts.headphones).ex;
      if (w[fx] !== undefined) {
        var rest = 0; Object.keys(w).forEach(function (k) { if (k !== fx) rest += w[k]; });
        Object.keys(w).forEach(function (k) { w[k] = k === fx ? 0.6 : 0.4 * w[k] / (rest || 1); });
      }
    }
    return w;
  }

  // ---- what a plan is made from (whole: the caller's list as it is, without asking what can play in this build today)
  function context(opts, whole) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), now = opts.now || lr.clock(), mode = opts.mode || 'edge', hp = opts.headphones === undefined ? undefined : !!opts.headphones;
    var c = { lr: lr, now: now, day: dayOf(lr, now), chosen: mode, mix: X().of({ mix: opts.mix }), lab: opts.lab, hp: hp, minutes: opts.minutes || opts.sessionMin || MINUTES.def,
      notes: [], spent: opts.spent || null, preview: opts.preview !== false };
    // only exercises with material in this build (items[ex].ready), among those the caller can run
    c.ready = (opts.available || E.exercises).filter(function (ex) { var g = E.items[ex]; if (whole || !g) return !!whole; try { return !g.ready || g.ready(); } catch (e) { return false; } });
    c.on = X().on(c.mix, c.ready);
    // Focus without a Lab target plans exactly like Edge (FINAL-CHECK FC-02), and so it does while its exercise is Off
    // (K44); the plan still reports the chosen mode. 1.2 E2: Storm sessions are planned as Edge's (each set then plays
    // Storm where its exercise is ready: wild.js)
    var target = mode === 'focus' ? E.controller.targetOf(opts.lab, hp) : null;
    if (target && X().state(c.mix, target.ex) === 'off') {
      c.notes.push({ kind: 'focus-off', ex: target.ex, text: 'Focus aims at ' + NAMES[target.ex] + ', and ' + NAMES[target.ex] + ' is Off in your mix. Until it is on, Focus trains like Edge.' });
      target = null;
    }
    if (mode === 'storm' || (mode === 'focus' && !target)) mode = 'edge';
    c.mode = mode;
    // noon of the training day: what the packs and the counts of items say is the same all day, past midnight inside a
    // sitting too
    c.at = dayMs(c.day) + DAY / 2;
    // D1: on a new player's first day only exercises with their own material in the 'first' packs are planned (packs.js)
    c.phase = E.packs ? E.packs.phase(lr, c.at) : null;
    if (c.phase === 'first' && !whole) { var fa = E.packs.runnable(c.on, 'first'); if (fa.length) c.on = fa; }
    c.ss = sessions(opts.log, now);
    c.planned = c.ss.filter(function (s) { return s.plan === 1 || s.plan === true; });
    c.today = c.ss.filter(function (s) { return dayOfSession(s) === c.day; });
    c.last = c.ss.length ? dayOfSession(c.ss[c.ss.length - 1]) : null;
    c.away = c.last ? between(c.day, c.last) - 1 : 0;                    // days without a session since the last one
    c.met = played({ sessions: c.ss }, lr);
    c.unmet = c.on.filter(function (ex) { return !c.met[ex]; });
    c.newcomer = c.unmet.length > 0 && c.ss.filter(function (s) { return (s.sets || []).some(function (t) { return taught(t); }); }).length < P.MORE_FROM;
    c.more = X().more(c.mix, c.on);
    c.trained = lastDays(c);
    c.dayRow = {}; c.stocks = {};
    c.fex = target && c.on.indexOf(target.ex) >= 0 ? target.ex : null;
    var same = c.today.filter(function (s) { return c.planned.indexOf(s) >= 0; }).length;
    c.rng = opts.rng || ES.core.rng(['tonight', lr.state.seed || '', c.day, same, X().key(c.mix), mode, c.minutes].join('|'));
    return c;
  }
  // the last training day of each exercise (scored practice): the learner's day rows, else the log (a 1.0 history)
  function lastDays(c) {
    var out = {}, open = [];
    c.ready.forEach(function (ex) { var a = E.dose ? E.dose.trainingDays(c.lr, ex, 1) : []; if (a.length) out[ex] = a[a.length - 1]; else open.push(ex); });
    for (var i = c.ss.length - 1; i >= 0 && open.length; i--) {
      open = open.filter(function (ex) { if (!(c.ss[i].sets || []).some(function (t) { return taught(t, ex); })) return true; out[ex] = dayOfSession(c.ss[i]); return false; });
    }
    return out;
  }
  function waited(c, ex) { return c.trained[ex] ? Math.max(0, between(c.day, c.trained[ex])) : null; }
  function dayRow(c, ex) { return c.dayRow[ex] || (c.dayRow[ex] = E.dose.today(ex, { learner: c.lr, day: c.day })); }
  // a day short of an item or two is full: an answer quicker than the player's own quickest is set aside and not counted
  // (answers.js, about one in a hundred), and one more whole set would be the price
  function reached(c, ex) { var td = dayRow(c, ex); return !c.again && (td.reached || (td.scored > 0 && td.left.scored <= P.SLACK && td.left.heard <= P.SLACK)); }
  function plat(c, ex) { return (c.lr.state.plat || {})[ex] || {}; }
  function isMore(c, ex) { return c.more.indexOf(ex) >= 0; }
  function resting(c, ex) { return plat(c, ex).rest > 0 && !isMore(c, ex); }
  /** Items of an exercise that count today (P8: E.items.fresh, in the pack phase the set will play in: K43); Infinity where
      the engine keeps no count. ahead: days from now; c.spent: what a forecast has used up already. */
  function stock(c, ex, ahead) {
    var f = E.items.fresh, n = null, k = ex + (ahead || 0);
    if (typeof f !== 'function') return Infinity;
    if (c.stocks[k] !== undefined) return c.stocks[k];
    try { n = f(ex, c.at + (ahead || 0) * DAY, { packs: c.phase === 'first' ? 'first' : 'all', learner: c.lr }); } catch (e) { n = null; }
    return (c.stocks[k] = typeof n === 'number' && n >= 0 ? Math.max(0, n - ((c.spent || {})[ex] || 0)) : Infinity);
  }
  /** Has the exercise something to play that teaches? Conversation needs five talks that count, under More too (K2); the
      others give their place away only when nothing counts and they are not More. */
  function can(c, ex) { var n = stock(c, ex); return P.COUNTED[ex] ? n >= P.COUNTED[ex] : n > 0 || isMore(c, ex); }
  function free(c, ex) { return can(c, ex) && !reached(c, ex); }

  // ---- the sets of an exercise's day
  function listens(c, ex) { return E.dose.listenPlan(ex, c.lr); }
  function setSec(ex, trials, listen) { var m = E.dialMeta[ex] || {}; return trials * (m.secPerTrial || 9) + (listen ? trials * P.LISTEN_SEC : 0); }
  /** Trials of each set still to play today: whole sets, or, where those would pass what is left of the day's amount by
      more than a quarter, that amount in sets of one length (Seek: 7 and 7 boards for 40 items, not three sets of 6; a
      day broken off is finished, not doubled). A set that holds only items that count is as long as they allow (K2: 14
      talks make 7 and 7). */
  function setsOf(c, ex) {
    var st = E.dialMeta[ex].setTrials || 20, unit = E.dose.UNIT[ex] || 1, td = dayRow(c, ex), need = Math.max(1, Math.ceil((c.again ? td.amount.scored : td.left.scored) / unit));
    var n = Math.ceil(need / st), all = n * st, out = [], i;
    if (all > need * P.PAST) { n = Math.max(1, Math.round(need / st)); all = Math.max(need, Math.ceil(st / 2)); }
    if (P.COUNTED[ex] && stock(c, ex) < all) { all = stock(c, ex); n = Math.max(1, Math.ceil(all / st)); }
    for (i = 0; i < n; i++) out.push(Math.floor(all / n) + (i < all % n ? 1 : 0));
    return out;
  }
  function secOf(c, ex) { return setsOf(c, ex).reduce(function (a, n) { return a + setSec(ex, n, !!listens(c, ex)); }, 0); }

  // ---- who leads
  /** Whether an exercise led a logged session: it is the entry's lead and was played in it. */
  function led(s, ex) { return !!(s && s.lead && s.lead.ex === ex) && (s.sets || []).some(function (t) { return t && t.ex === ex && (t.n || 0) > 0; }); }
  /** The More exercise whose turn it is, or null: one leads until it has led the last session, two until they have led the
      last two; of two the one that led longer ago. */
  function moreTurn(c) {
    if (!c.more.length || c.newcomer) return null;
    var pl = c.planned, run = 0;
    while (run < pl.length && c.more.some(function (ex) { return led(pl[pl.length - 1 - run], ex); })) run++;
    if (run >= c.more.length) return null;
    function at(ex) { for (var i = pl.length - 1; i >= 0; i--) if (led(pl[i], ex)) return i; return -1; }
    return c.more.filter(function (ex) { return free(c, ex); }).sort(function (a, b) { return at(a) - at(b) || wait(c, b) - wait(c, a) || E.exercises.indexOf(a) - E.exercises.indexOf(b); })[0] || null;
  }
  function wait(c, ex) { var w = waited(c, ex); return w === null ? P.WAIT_UNKNOWN : w; }
  /** The exercises met before that have waited at least `min` days, the longest first (none at rest). */
  function waiting(c, min) {
    return c.on.filter(function (ex) { return c.met[ex] && free(c, ex) && !resting(c, ex) && wait(c, ex) >= min; })
      .sort(function (a, b) { return wait(c, b) - wait(c, a) || E.exercises.indexOf(a) - E.exercises.indexOf(b); });
  }
  function dosed(c) { return c.on.filter(function (ex) { return plat(c, ex).doseN > 0 && free(c, ex); }); }
  function leadOf(c) {
    var more = moreTurn(c), last = c.planned[c.planned.length - 1], by = last && last.lead && led(last, last.lead.ex) ? last.lead.by : null, ds = dosed(c);
    // Focus's exercise is the day's main exercise on about every other day (stable through a day; drawn by day), so the
    // others still get their days: about 60 % of all sets go to it, as in 1.0
    var focus = c.fex && free(c, c.fex) && ES.core.hash(c.day + ':focus:' + (c.lr.state.seed || '')) % 2 === 0;
    if (!(more && (by === 'focus' || by === 'dose'))) {
      if (focus) return { ex: c.fex, by: 'focus' };
      if (ds.length) return { ex: ds[0], by: 'dose' };
    }
    return more ? { ex: more, by: 'more' } : null;
  }

  // ---- the opening set
  /** After two days or more without a session the first set starts gently on one exercise met before. */
  function openingOf(c, lead) {
    if (c.away < P.AWAY) return null;
    return lead && lead.by === 'more' && c.met[lead.ex] ? lead.ex : waiting(c, 0)[0] || null;
  }
  function freshOf(c, ex) { return { exId: ex, daysAway: c.away, text: 'A gentle start. Then we check how much of your level you kept.' }; }
  /* The overnight check: the hardest condition of the last training day (the focus dial that ended furthest above its
     prior, in its own SDs) comes again after a night, with voices that were not in that set. */
  function nightOf(c, out) {
    // only the first session of a calendar day opens with it (review M4); a sitting that goes on past midnight is still
    // its first day, and the next session after a sleep is the first of a new one (RV11-science L8)
    if (!c.last || c.today.length || between(c.day, c.last) > P.NIGHT) return null;
    var sets = [], best = null, bz = -Infinity;
    c.ss.filter(function (s) { return dayOfSession(s) === c.last; }).forEach(function (s) { (s.sets || []).forEach(function (t) { sets.push(t); }); });
    // an overnight check is not itself a candidate (else one exercise would be re-checked day after day)
    sets.filter(function (t) { return t && t.focus && !t.partial && t.learn !== false && t.kind !== 'overnight' && t.end && t.end[t.focus] !== undefined && c.on.indexOf(t.ex) >= 0 && !(out || {})[t.ex] && can(c, t.ex); }).forEach(function (t) {
      var d = E.dialDef(t.ex, t.focus); if (!d) return;
      var z = d.dir * (t.end[t.focus] - d.prior.m) / d.prior.s;
      if (z > bz) { bz = z; best = t; }
    });
    if (!best) return null;
    var d = E.dialDef(best.ex, best.focus), dials = {};
    dials[best.focus] = d.kind === 'ord' ? Math.max(d.min, Math.min(d.max, Math.round(best.end[best.focus]))) : c.lr.snap(d, best.end[best.focus]);
    // "Yesterday" only when the last training day was the previous calendar day (it can be two days back). The words hold
    // whatever the check's other dials turn out to be (they are chosen at trial time: dialPhraseAny); the first three
    // trials re-test the level (controller.js), with that set's voices left out where the exercise draws its voices from
    // a pool (flow.js; not Voices, whose cast is the point, nor Conversation, whose exchanges have their own voices)
    // (fix-2 task 5)
    var when = between(c.day, c.last) === 1 ? 'Yesterday\'s hardest: ' : 'Your last day\'s hardest: ';
    return { exId: best.ex, hint: { focus: best.focus, family: d.family || null, dials: dials, p: E.model.target }, avoidVoices: best.voices || [],
      text: when + (E.dialPhraseAny || E.dialPhrase)(best.ex, best.focus, dials[best.focus]) + '. The first three ' + (((X().NOUN || {})[best.ex] || [])[1] || 'trials') + ' check it again after a night\'s sleep' +
        (NEW_VOICES[best.ex] ? ', with voices that were not in that set.' : '.') };
  }

  // ---- the exercises of a session
  /** The order of all exercises for the free places, made once (K28): a weighted draw without replacement as one key each
      (−ln u / weight, each u from its own stream), so taking one out never moves the others. */
  function draw(c) {
    var w = weights(c.mode, { available: c.on, learner: c.lr, lab: c.lab, headphones: c.hp, mix: c.mix });
    // the default weights rank what nobody asked for: More doubles an exercise's own weight or the average one, the larger
    var mean = c.on.reduce(function (a, ex) { return a + w[ex]; }, 0) / c.on.length;
    return c.on.map(function (ex) {
      var x = (isMore(c, ex) ? P.MORE_WEIGHT * Math.max(w[ex], mean) : w[ex]) * (1 + 0.25 * Math.min(P.WAIT_MAX, wait(c, ex))) * (plat(c, ex).doseN > 0 ? 2 : 1);
      return { ex: ex, k: -Math.log(Math.max(1e-12, c.rng.fork('draw:' + ex).next())) / Math.max(1e-9, x) };
    }).sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.ex; });
  }
  /** Tonight's exercises: {order, lead, opening, night, unfinished}. out: the exercises not wanted tonight. The plan is
      first made without them; the others keep their places and the freed ones are filled. */
  function arrange(c, out) {
    var maxEx = E.dose.DOSE.maxEx, base = out ? arrange(c, null) : null, o = { order: [], lead: null, opening: null, night: null, unfinished: [], intro: [] };
    var budget = c.minutes * 60 * P.OVER, intro = (c.mode === 'edge' || c.mode === 'path' || c.mode === 'variety') && c.unmet.length > 0;
    function here(ex) { return o.order.indexOf(ex) >= 0; }
    function open(ex) { return !here(ex) && !(out && out[ex]) && free(c, ex); }
    function checkSec(order) { return o.night && order.indexOf(o.night.exId) < 0 ? setSec(o.night.exId, P.CHECK) : 0; }
    function fits(ex) { var l = o.order.concat([ex]); return !o.order.length || l.reduce(function (a, x) { return a + secOf(c, x); }, checkSec(l)) <= budget; }
    function add(ex, whole) { if (ex && o.order.length < maxEx && open(ex) && (!whole || fits(ex))) o.order.push(ex); }
    if (base) {
      o.order = base.order.filter(function (ex) { return !out[ex]; });
      o.unfinished = base.unfinished.filter(here); o.intro = base.intro.filter(here);
      o.lead = base.lead && here(base.lead.ex) ? base.lead : null;
      o.opening = base.opening && here(base.opening) ? base.opening : null;
    } else {
      // the day's unfinished exercises (after a new player's first exercises, which come first: FRESH-B C1)
      if (!intro && !c.again) E.dose.trainedToday(c.lr, c.day).forEach(function (ex) { if (c.on.indexOf(ex) >= 0) add(ex); });
      o.unfinished = o.order.slice();
      o.lead = leadOf(c);
      o.opening = openingOf(c, o.lead);
      // where the time holds only one of the two, the leading exercise opens gently itself
      if (o.lead && o.opening && o.opening !== o.lead.ex && !intro && secOf(c, o.opening) + secOf(c, o.lead.ex) > budget) o.opening = c.met[o.lead.ex] ? o.lead.ex : null;
      add(o.opening);
      if (o.lead) add(o.lead.ex, !intro);
      if (o.lead && !here(o.lead.ex)) o.lead = null;                      // the day's unfinished exercises leave no place
    }
    o.night = c.mode === 'path' || c.away >= P.AWAY ? null : nightOf(c, out);
    if (!base) dosed(c).forEach(function (ex) { add(ex, true); });
    // a new player's first exercises (up to three not yet played, the owner's priorities first; Crowd opens: loud
    // places are the owner's first priority and its tutorial is the shortest of the first day's, FRESH-A-11 M4)
    if (intro) c.unmet.slice().sort(introOrder(c.on)).forEach(function (ex) { var n = o.order.length; add(ex); if (o.order.length > n) o.intro.push(ex); });
    // what has waited two weeks (P6): one a session, the longest first that fits; the opening set's exercise is that one
    // when it has waited as long
    var due = waiting(c, P.DUE);
    if (!due.some(function (ex) { return ex === o.opening; })) due.some(function (ex) { var n = o.order.length; add(ex, true); return o.order.length > n; });
    // the draw; while a new player still meets exercises, no other new one joins (FRESH-B C1)
    draw(c).forEach(function (ex) { if (c.met[ex] || !intro) add(ex, true); });
    if (base && c.away >= P.AWAY && !o.opening) o.opening = o.order.filter(function (ex) { return c.met[ex]; })[0] || null;
    if (!o.lead) o.lead = o.opening ? { ex: o.opening, by: 'fresh' } : o.intro.length ? { ex: o.intro[0], by: 'intro' } : null;
    return o;
  }

  // ---- the sets of a session
  /** The sets in the order they are played: the opening set, then A B A B, first the day's unfinished exercises, then the
      main one; an exercise's further sets wait for the others' first. Stops when the time is used. */
  function sequence(c, o) {
    var sets = [], used = 0, last = null, queue = {}, main = mainOf(c, o), role = {}, budget = c.minutes * 60 * (o.order.length === 1 ? P.LONE : P.OVER);
    o.order.forEach(function (ex) { queue[ex] = setsOf(c, ex); role[ex] = 'other'; });
    [main, c.fex && o.lead && o.lead.by === 'focus' ? c.fex : null].concat(dosed(c)).forEach(function (ex) { if (role[ex]) role[ex] = 'edge'; });
    var turn = o.unfinished.concat(main && o.unfinished.indexOf(main) < 0 ? [main] : []); o.order.forEach(function (ex) { if (turn.indexOf(ex) < 0) turn.push(ex); });
    function has(ex) { return sets.some(function (x) { return x.exId === ex && !x.check; }) ? 1 : 0; }
    function push(ex, trials, kind, more) {
      var s = { exId: ex, trials: trials, kind: kind, interlude: null, role: role[ex] || 'other' }, lp = listens(c, ex);
      if (lp) s.listen = lp;
      Object.keys(more || {}).forEach(function (k) { if (more[k] === undefined) delete s[k]; else s[k] = more[k]; });
      // M4: the answer format flow.start will give this set (a preview: "Type it" rounds, six options, typed top step)
      if (c.preview && E.answers && kind === 'normal' && ['edge', 'focus', 'variety'].indexOf(c.mode) >= 0) {
        s.answer = E.answers.setFormat(c.lr, ex, { now: c.now, headphones: !!c.hp, eligible: true, kAdd: sets.filter(function (x) { return x.exId === ex && x.kind === 'normal'; }).length }, false);
      }
      if (o.intro.indexOf(ex) >= 0 && !has(ex) && !s.check) s.newEx = true;
      if (o.lead && o.lead.by === 'focus' && o.lead.ex === ex && !s.check) s.focusEx = true;
      sets.push(s); used += setSec(ex, trials, !!s.listen); if (!s.check) last = ex;
    }
    if (o.opening) { var fr = freshOf(c, o.opening); push(o.opening, queue[o.opening].shift(), 'fresh', { daysAway: fr.daysAway, text: fr.text }); }
    else if (o.night) {
      var nt = { hint: o.night.hint, avoidVoices: o.night.avoidVoices, text: o.night.text }, inDay = !!queue[o.night.exId];
      // a full set when its exercise is trained tonight anyway, else a short check that is measurement, not training
      if (inDay) push(o.night.exId, queue[o.night.exId].shift(), 'overnight', nt);
      else push(o.night.exId, Math.min(P.CHECK, stock(c, o.night.exId)), 'overnight', Object.assign(nt, { check: true, role: 'check', listen: undefined }));
      last = o.night.exId;
    }
    for (;;) {
      var open = turn.filter(function (ex) { return queue[ex].length; });
      if (!open.length) break;
      var alt = open.filter(function (ex) { return ex !== last; }), pool = alt.length ? alt : open;
      var nx = pool.sort(function (a, b) { return has(a) - has(b) || (has(a) ? queue[b].length - queue[a].length : 0) || turn.indexOf(a) - turn.indexOf(b); })[0];
      if (sets.length && used + setSec(nx, queue[nx][0], !!listens(c, nx)) > budget) { queue[nx] = []; continue; }
      push(nx, queue[nx].shift(), 'normal');
    }
    return { sets: sets, seconds: Math.round(used), main: has(main) ? main : null };
  }
  // the day's main exercise while it is unfinished, else the one that leads, else the first
  function mainOf(c, o) {
    var day = o.unfinished.filter(function (ex) { return dayRow(c, ex).role === 'edge'; })[0];
    return day || (o.lead && o.order.indexOf(o.lead.ex) >= 0 ? o.lead.ex : o.order[0]);
  }

  // ---- the plan
  function result(c, sets, more) {
    var p = Object.assign({ sets: sets, exercises: [], seconds: 0, minutes: c.minutes, notes: c.notes, mode: c.chosen, effective: c.mode, lead: null, check: null, mix: X().key(c.mix) }, more || {});
    // D1: the plan names its pack phase and the packs its sets read (ES.engine.packsNeeded), for the shell's loader
    if (E.packs && sets.length) { p.phase = c.phase || 'all'; p.packs = E.packs.packsNeeded(p, { phase: c.phase, learner: c.lr }); sets.forEach(function (s) { s.packs = p.phase; }); }
    return p;
  }
  function empty(c, kind, text) { c.notes.push({ kind: kind, text: text }); return result(c, []); }
  function plan(opts) {
    opts = opts || {};
    var c = context(opts);
    if (!c.ready.length) return empty(c, 'nodata', 'No exercise has its sounds installed yet.');
    // sessions already logged today (this one is not in the log yet): the note opens the fourth and later sessions
    if (c.today.length >= 3) c.notes.push({ kind: 'sleep', times: c.today.length, text: 'You have trained ' + timesText(c.today.length) + ' today. Sleep consolidates practice, so tomorrow is a good time for the next session. Nothing is lost by stopping here.' });
    // Free mode is the player's own pick: the mix and the skips have no say (K18)
    if (c.chosen === 'free' && opts.exId) return freePlan(c, opts.exId);
    noStock(c);
    var able = c.on.filter(function (ex) { return can(c, ex); });
    if (!able.length) return empty(c, 'mix', 'Nothing in your mix can play here yet. You can change your mix, or play one exercise by hand.');
    if (able.length < 2 && c.ready.length > 1 && c.phase !== 'first') c.notes.push({ kind: 'mix', ex: able[0], text: 'Of your mix only ' + NAMES[able[0]] + ' can play here today.' });
    // "Not tonight": the last exercise that can play stays
    var skip = (opts.skip || []).filter(function (ex) { return able.indexOf(ex) >= 0; });
    while (skip.length && able.every(function (ex) { return skip.indexOf(ex) >= 0; })) skip.pop();
    var out = null; skip.forEach(function (ex) { out = out || {}; out[ex] = 1; });
    var o = arrange(c, out);
    if (!o.order.length) {                                                 // everything has its amount for today: once more
      c.again = true; c.notes.push({ kind: 'again', text: 'Every exercise in your mix has its amount for today. This session is extra.' });
      o = arrange(c, out);
    }
    var q = sequence(c, o), seen = {}, exs = [];
    q.sets.forEach(function (s) {
      if (s.check) return;
      var a = E.dose.amountOf(s.exId, s.role), row = seen[s.exId];
      if (!row) exs.push(row = seen[s.exId] = { ex: s.exId, role: s.role, trials: 0, scored: a.scored, total: a.total });
      row.trials += s.trials;
    });
    var chk = q.sets.filter(function (s) { return s.check; })[0], lead = o.lead && seen[o.lead.ex] ? { ex: o.lead.ex, by: o.lead.by } : null;
    c.notes.push({ kind: 'plan', exercises: exs.map(function (x) { return { ex: x.ex, role: x.role, scored: x.scored, total: x.total }; }), text: planText(c, exs) });
    return result(c, q.sets, { exercises: exs, seconds: q.seconds, lead: lead, check: chk ? { ex: chk.exId, trials: chk.trials } : null,
      owes: { day: c.day, main: q.main, dose: exs.map(function (x) { return x.ex; }).filter(function (ex) { return plat(c, ex).doseN > 0; }), rest: Object.keys(c.lr.state.plat || {}).filter(function (ex) { return plat(c, ex).rest > 0; }) } });
  }
  function freePlan(c, ex) {
    var st = E.dialMeta[ex].setTrials, n = Math.max(1, Math.round(c.minutes * 60 / setSec(ex, st))), sets = [];
    for (var i = 0; i < n; i++) sets.push({ exId: ex, trials: st, kind: 'normal', interlude: null });
    return result(c, sets, { exercises: [{ ex: ex, role: 'other', trials: n * st, scored: E.dose.amountOf(ex).scored, total: E.dose.amountOf(ex).total }], seconds: Math.round(n * setSec(ex, st)) });
  }
  /* K2: an exercise that gives its place away because too few of its items count says so, and in how many days it is back
     (days: null when time alone does not bring enough back within four months; the count only grows while nothing is heard). */
  function noStock(c) {
    c.on.forEach(function (ex) {
      if (can(c, ex)) return;
      var need = P.COUNTED[ex] || 1, enough = function (d) { return stock(c, ex, d) >= need; }, lo = 0, hi = 120, mid;
      while (enough(hi) && hi - lo > 1) { mid = Math.floor((lo + hi) / 2); if (enough(mid)) hi = mid; else lo = mid; }
      var d = enough(hi) ? hi : null;
      c.notes.push({ kind: 'stock', ex: ex, days: d, text: NAMES[ex] + ' has no new ' + (((X().NOUN || {})[ex] || [])[1] || 'trials') + ' left for now, so its place goes to another exercise' +
        (d === null ? '.' : '. It is back in ' + d + (d === 1 ? ' day.' : ' days.')) });
    });
  }
  function planText(c, exs) {
    var parts = exs.map(function (x) { return NAMES[x.ex] + ' (' + noun(x.ex, x.trials) + (x.total > x.scored ? ' to answer, as many to hear' : '') + ')'; });
    return 'Today: ' + (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]) + '. The others come on other days.';
  }

  /** The plan of the next session, without any side effect. exercises: [{ex, role, trials (tonight), scored, total (the day's
      amount)}] as they come, check: {ex, trials} or null (an overnight check beside them), seconds, lead: {ex, by}. */
  function tonight(opts) {
    if (old()) return session10(opts, true);
    var p = plan(opts); delete p.owes; return p;
  }
  function session(opts) {
    if (old()) return session10(opts);
    var p = plan(opts), lr = E.lrOf(opts && opts.learner), w = p.owes;
    delete p.owes;
    if (w) {
      if (w.main) E.dose.role(lr, w.main, 'edge', w.day);
      w.rest.forEach(function (ex) { lr.state.plat[ex].rest--; });
      w.dose.forEach(function (ex) { lr.state.plat[ex].doseN--; });
    }
    return p;
  }
  /** What the next session opens with after two days or more without one ({exId, daysAway, text}), else null. */
  function freshEars(opts) { var c = context(opts, true), ex = openingOf(c, leadOf(c)); return ex ? freshOf(c, ex) : null; }
  /** The overnight check of the day's first session ({exId, hint, avoidVoices, text}), else null. */
  function overnight(opts) {
    var out = {};
    ((opts || {}).skip || []).forEach(function (ex) { out[ex] = 1; });
    return nightOf(context(opts, true), out);
  }

  /* X4, K31: the next k sessions if every planned amount is done, from the rule itself on a copy. The first is tonight's
     plan; the next ones lie as far apart as the player's last training days did (median of the last eight gaps, at least a
     day). → {sessions: [{exercises: [ex], seconds}], share: {ex: in how many of them}, gap: days} */
  function forecast(opts, k) {
    opts = opts || {}; k = k || 4;
    var lr = E.lrOf(opts.learner), t0 = opts.now || lr.clock(), t = t0, copy = E.learner.create(lr.toJSON(), function () { return t; });
    var log = { sessions: ((opts.log || {}).sessions || []).slice() }, days = [], gaps = [], spent = {}, res = { sessions: [], share: {}, gap: 1 };
    sessions(log, t0).forEach(function (s) { var d = dayOfSession(s); if (days[days.length - 1] !== d) days.push(d); });
    days = days.slice(-9);
    for (var i = 1; i < days.length; i++) gaps.push(between(days[i], days[i - 1]));
    gaps.sort(function (a, b) { return a - b; });
    if (gaps.length) res.gap = Math.max(1, gaps[Math.floor((gaps.length - 1) / 2)]);
    for (var j = 0; j < k; j++) {
      t = t0 + j * res.gap * DAY;
      var p = session(Object.assign({}, opts, { learner: copy, log: log, now: t, skip: j ? [] : opts.skip, rng: opts.rng && j ? opts.rng.fork('forecast:' + j) : opts.rng, preview: false, spent: spent }));
      res.sessions.push({ exercises: p.exercises.map(function (x) { return x.ex; }), seconds: p.seconds });
      p.exercises.forEach(function (x) { res.share[x.ex] = (res.share[x.ex] || 0) + 1; });
      log.sessions.push(done(copy, p, t, spent));
    }
    return res;
  }
  // a planned session as if it had been played: the copy's day tallies, and the log entry the next plan reads
  function done(copy, p, t, spent) {
    var day = dayOf(copy, t), D = E.dose, st = copy.state;
    if (E.packs) E.packs.stamp(copy, t);
    var sets = p.sets.map(function (s) {
      var f = hardest(copy, s.exId), e = { ex: s.exId, n: s.trials, day: day };
      if (s.kind !== 'normal') e.kind = s.kind;
      if (f) { e.focus = f.id; e.end = {}; e.end[f.id] = f.m; }
      if (!s.check) { D.note(copy, s.exId, 's', s.trials, day); if (s.listen) D.note(copy, s.exId, 'h', s.trials, day); }
      if (P.COUNTED[s.exId]) spent[s.exId] = (spent[s.exId] || 0) + s.trials;
      (st.recent[s.exId] = st.recent[s.exId] || []).push(0.7); st.n += s.trials;
      return e;
    });
    return { id: 'forecast', start: t, end: t + p.seconds * 1000, answered: 1, sets: sets, plan: 1, lead: p.lead, mix: p.mix, minutes: p.minutes };
  }
  // the dial an exercise stands furthest on (as the overnight check would find it)
  function hardest(lr, ex) {
    var best = null, bz = -Infinity;
    (E.dials[ex] || []).forEach(function (d) { var r = lr.state.dials[ex + '.' + d.id], z = r && r.n ? d.dir * (r.m - d.prior.m) / d.prior.s : -9; if (!d.live && z > bz) { bz = z; best = { id: d.id, m: r ? r.m : d.prior.m }; } });
    return best;
  }

  /* S4: a set at exactly one rung ({learner, exId, dial, at, headphones, now, log}) → {ok, why, p, set}. set: {exId, trials,
     kind: 'aim', aim: {dial, at}, role: 'other'} for a session started by hand. why, when not ok: 'seek' (no Aim there in
     1.3: K8), 'unknown' (no such dial, step or sounds), 'headphones', 'later' (a kind of voice not met yet), 'build' (this
     build plays no harder than that), 'stock' (too few talks that count: K2), 'today' (one aimed set an exercise a day),
     'stage' (a fine step while the exercise still plays one kind at a time: K17), 'hard' (under 55 % expected right with the
     other dials at comfort). p: the share expected right, where it could be told. */
  function aim(opts) {
    opts = opts || {};
    var ex = opts.exId, c = context({ learner: opts.learner, now: opts.now, log: opts.log, headphones: opts.headphones, available: ex && E.exercises.indexOf(ex) >= 0 ? [ex] : [] });
    var lr = c.lr, d = ex ? E.dialDef(ex, opts.dial) : null, at = opts.at, S = E.stage;
    function no(why, p) { return { ok: false, why: why, p: p === undefined ? null : p, set: null }; }
    if (ex === 'seek') return no('seek');
    if (!d || !c.ready.length || typeof at !== 'number' || !isFinite(at) || at < d.min || at > d.max) return no('unknown');
    var ck = lr.ctxKey(ex, !!c.hp), kind = S.liveId(d) || (d.family && S.FAMILY_KIND[d.family]) || null;
    if (d.requires === 'headphones' && !(c.hp && ck !== ex)) return no('headphones');
    if (kind && !S.liveOn(lr, ck, kind)) return no('later');
    var zs = lr.zStar(ex, ck), dials = {};
    lr.active(ex, { ctxKey: ck, family: d.family }).forEach(function (x) { dials[x.id] = E.controller.comfortOf(lr, ex, ck, x, zs); });
    dials[d.id] = at;
    if (d.dir * (at - E.controller.hardOf(ex, d, dials)) > 1e-9) return no('build');
    if (!can(c, ex)) return no('stock');
    if (c.today.some(function (s) { return (s.sets || []).some(function (t) { return t && t.ex === ex && t.kind === 'aim' && (t.n || 0) > 0; }); })) return no('today');
    var p = Math.round(lr.predict(ex, dials, 0, { ctxKey: ck, family: d.family, focus: d.id }) * 1000) / 1000;
    if (S.kindOfDial(ex, d.id, at) === 'confusable') {
      var rec = (lr.state.stage || {})[S.recKey(ck, S.liveId(d) || 'focus')];
      if (!rec || rec.s === 'blocked') return no('stage', p);
    }
    if (p < AIM.minP) return no('hard', p);
    var n = AIM.SHORT[ex] ? AIM.short : AIM.trials;
    if (P.COUNTED[ex]) n = Math.min(n, stock(c, ex));
    return { ok: true, why: null, p: p, set: { exId: ex, trials: n, kind: 'aim', aim: { dial: d.id, at: at }, role: 'other', interlude: null, packs: c.phase || 'all' } };
  }

  /** P5c, K11: a session length stored by 1.2 or older as the choice of 1.3 that holds the same (10 → 15, 15 → 20, 20 → 25,
      30 → 40): 1.2 counted too few seconds, so its minutes took about a quarter longer. Anything else times 1.25 to the
      nearest choice, the longer one on a tie; not a number: the default. For the profile's step to 1.3, once. */
  function lengthFrom12(min) {
    if (typeof min !== 'number' || !isFinite(min) || min <= 0) return MINUTES.def;
    return MINUTES.choices.reduce(function (a, x) { return Math.abs(x - min * 1.25) <= Math.abs(a - min * 1.25) ? x : a; });
  }
  /** Today's amount for an exercise (plan B1): {ex, scored, heard, amount:{scored,total}, reached, left, role}. */
  function today(exId, opts) { return E.dose ? E.dose.today(exId, opts || {}) : null; }

  /* The 1.0 schedule (E.SCHEDULE = '1.0': comparisons in tests/sim): one set of each of five exercises, no daily amounts. */
  function old() { return E.SCHEDULE === '1.0' || !E.dose || !E.stage; }
  function session10(opts, dry) {
    opts = opts || {};
    var c = context(Object.assign({}, opts, { minutes: opts.minutes || opts.sessionMin || 15 })), avail = c.on, nSets = Math.max(1, Math.round(c.minutes / 3)), w, sets = [], used = {}, cnt = {}, last = c.ss[c.ss.length - 1];
    if (!avail.length) return empty(c, 'nodata', 'No exercise has its sounds installed yet.');
    w = weights(c.mode, { available: avail, learner: c.lr, lab: opts.lab, headphones: opts.headphones });
    function add(ex, kind, more) { sets.push(Object.assign({ exId: ex, trials: E.dialMeta[ex].setTrials, kind: kind || 'normal', interlude: null }, more || {})); used[ex] = 1; }
    if (c.chosen === 'free' && opts.exId) { while (sets.length < nSets) add(opts.exId); return result(c, sets); }
    c.ss.slice(-10).forEach(function (s) { (s.sets || []).forEach(function (t) { cnt[t.ex] = (cnt[t.ex] || 0) + (W[t.ex] || 0.05) * t.n; }); });
    var most = Object.keys(cnt).filter(function (k) { return avail.indexOf(k) >= 0; }).sort(function (a, b) { return cnt[b] - cnt[a]; })[0] || avail[0];
    var days = last ? (c.now - (last.end || last.start)) / DAY : 0, night = days >= 2 ? null : nightOf(c);
    if (days >= 2) add(most, 'fresh', { daysAway: Math.floor(days), text: freshOf(c, most).text });
    else if (night && c.mode !== 'path') add(night.exId, 'overnight', { hint: night.hint, avoidVoices: night.avoidVoices, text: night.text });
    // a new player meets every exercise within the first three sessions (FRESH-B C1)
    var intro = c.mode === 'focus' ? [] : c.unmet.slice().sort(introOrder(avail)).slice(0, 3);
    intro.forEach(function (ex) { if (sets.length < nSets && !used[ex]) add(ex, 'normal', { newEx: true }); });
    var nF = c.fex ? Math.max(1, Math.round(0.6 * nSets)) - sets.filter(function (x) { return x.exId === c.fex; }).length : 0;
    while (sets.length < nSets) {
      var prev = sets.length ? sets[sets.length - 1].exId : null, left = nSets - sets.length, pool = intro.length ? avail.filter(function (ex) { return c.met[ex] || intro.indexOf(ex) >= 0; }) : avail;
      if (c.fex && nF > 0 && (prev !== c.fex || nF >= left)) { add(c.fex, 'normal', { focusEx: true }); nF--; continue; }
      var cand = pool.filter(function (ex) { return !used[ex] && ex !== prev && ex !== c.fex; });
      if (!cand.length) { used = {}; cand = pool.filter(function (ex) { return ex !== prev && ex !== c.fex; }); if (!cand.length) cand = pool; }
      add(E.items.common.weighted(c.rng, cand, cand.map(function (k) { return w[k]; })));
    }
    var n = 0;                                                             // listen-only examples after some sets (1.0)
    sets.forEach(function (s, i) { if (({ strange: 1, far: 1, repair: 1 })[s.exId] && i < sets.length - 1 && n < 2) { s.interlude = { kind: 'exposure', ex: s.exId, seconds: 25 }; n++; } });
    if (!dry) Object.keys(c.lr.state.plat).forEach(function (ex) { var pl = c.lr.state.plat[ex]; if (pl.rest > 0) pl.rest--; });
    return result(c, sets);
  }

  E.planner = { session: session, tonight: tonight, forecast: forecast, aim: aim, lengthFrom12: lengthFrom12, MINUTES: MINUTES, P: P, AIM: AIM, overnight: overnight, freshEars: freshEars,
    weights: weights, WEIGHTS: W, answered: answered, played: played, dayOfSession: dayOfSession, today: today };
})(typeof window !== 'undefined' ? window : globalThis);
