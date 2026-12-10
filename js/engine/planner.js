/* Earshot engine — session planner (PLAN §7). A session is ~3-minute sets from different exercises (default
   15 min → 5 sets). Default weights follow the owner's priorities: loud places (Crowd, Repair, Seek) > distance
   (Far) > unusual speech (Strange) > memory (Echo) > Voices; Conversation (1.1 D7: following talkers at a party) weighs
   as much as Repair and Echo, and joins from a player's second day (its sounds are all in a later pack: packs.js). Listen-only exposure interludes (20–30 s, with the
   words) follow some Strange, Far and Repair sets (practice plus exposure: Wright 2010/2015). The first set of the
   first session of a calendar day re-tests the last training day's hardest condition with voices not in that set
   (overnight gains: Xie, Earle & Myers 2018); after ≥ 2 days away a "fresh ears" set opens instead. Absence is
   never penalised; after three sessions in a day the plan suggests coming back after sleep (Mednick 2002).
   Partial sets (ended early) never count as the hardest condition. Focus-mode sets carry `focusEx: true`. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var W = { crowd: 0.20, repair: 0.12, seek: 0.08, far: 0.22, strange: 0.18, echo: 0.12, voices: 0.08, conversation: 0.12 };
  var INTERLUDE = { strange: 1, far: 1, repair: 1 };
  // exercises whose overnight check leaves the last set's voices out (their generators draw voices from a pool)
  var NEW_VOICES = { crowd: 1, far: 1, strange: 1, repair: 1, echo: 1, seek: 1 };
  var DAY = 86400000;

  function dayKey(t) { return new Date(t).toDateString(); }
  function timesText(n) { return (['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times'][n] || n + ' times'); }
  // Sessions that count: at least one answered trial (s.answered when the shell logs it, else a set with n ≥ 1);
  // an opened-and-left session is not a session (FRESH-A #6).
  function answered(s) { return typeof s.answered === 'number' ? s.answered > 0 : (s.sets || []).some(function (t) { return (t.n || 0) > 0; }); }
  function sessions(log) { return ((log && log.sessions) || []).filter(function (s) { return s && s.start && answered(s); }); }
  // Exercises the player has already played (a set with answered trials, or trials in the learner record).
  function played(log, lr) {
    var out = {};
    sessions(log).forEach(function (s) { (s.sets || []).forEach(function (t) { if (t.ex && (t.n || 0) > 0) out[t.ex] = 1; }); });
    Object.keys((lr && lr.state && lr.state.recent) || {}).forEach(function (ex) { if ((lr.state.recent[ex] || []).length) out[ex] = 1; });
    return out;
  }
  // the order a new player meets exercises: Crowd first (FRESH-A-11 M4), then by the owner's priorities (W)
  var FIRST = 'crowd';
  function introOrder(avail) { return function (a, b) { return (b === FIRST) - (a === FIRST) || (W[b] || 0) - (W[a] || 0) || avail.indexOf(a) - avail.indexOf(b); }; }
  function weights(mode, opts) {
    opts = opts || {};
    var avail = opts.available || E.exercises, lr = E.lrOf(opts.learner), w = {};
    avail.forEach(function (ex) {
      var base = mode === 'variety' ? 1 : (W[ex] || 0.05);
      var pl = lr.state.plat[ex];
      if (pl && pl.rest > 0) base *= 0.2;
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

  function overnight(opts) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), now = opts.now || lr.clock(), ss = sessions(opts.log);
    if (!ss.length) return null;
    // the training day: a sitting that goes on past midnight is still its first day (no night between: RV11-science L8)
    var today = E.dose && E.dose.dayOf ? E.dose.dayOf(lr, now) : dayKey(now), prev = ss.filter(function (s) { return dayKey(s.start) !== today && s.start < now; });
    // only the first session of a calendar day opens with it (review M4)
    if (ss.some(function (s) { return dayKey(s.start) === today && s.start <= now; })) return null;
    if (!prev.length) return null;
    var lastDay = dayKey(prev[prev.length - 1].start);
    if (now - prev[prev.length - 1].start > 2 * DAY) return null;
    var sets = [];
    prev.filter(function (s) { return dayKey(s.start) === lastDay; }).forEach(function (s) { (s.sets || []).forEach(function (t) { sets.push(t); }); });
    // an overnight check is not itself a candidate (else one exercise would be re-checked day after day)
    sets = sets.filter(function (t) { return t.focus && !t.partial && t.learn !== false && t.kind !== 'overnight' && t.end && t.end[t.focus] !== undefined && (opts.available || E.exercises).indexOf(t.ex) >= 0; });
    if (!sets.length) return null;
    // hardest condition = the focus dial that ended furthest above its prior (in its own SDs)
    var best = null, bz = -Infinity;
    sets.forEach(function (t) {
      var d = E.dialDef(t.ex, t.focus); if (!d) return;
      var z = d.dir * (t.end[t.focus] - d.prior.m) / d.prior.s;
      if (z > bz) { bz = z; best = t; }
    });
    if (!best) return null;
    var d = E.dialDef(best.ex, best.focus), dials = {};
    dials[best.focus] = d.kind === 'ord' ? Math.max(d.min, Math.min(d.max, Math.round(best.end[best.focus]))) : lr.snap(d, best.end[best.focus]);
    // "Yesterday" only when the last training day was the previous calendar day (it can be up to 48 h back). The
    // words hold whatever the check's other dials turn out to be (they are chosen at trial time: dialPhraseAny); the
    // first three trials re-test the level (controller.js), with that set's voices left out where the exercise draws
    // its voices from a pool (flow.js; not Voices, whose cast is the point, nor Conversation, whose exchanges have
    // their own voices) (fix-2 task 5)
    var when = lastDay === dayKey(now - DAY) ? 'Yesterday\'s hardest: ' : 'Your last day\'s hardest: ';
    var said = (E.dialPhraseAny || E.dialPhrase)(best.ex, best.focus, dials[best.focus]);
    return { exId: best.ex, hint: { focus: best.focus, family: d.family || null, dials: dials, p: E.model.target }, avoidVoices: best.voices || [],
      text: when + said + '. The first three trials check it again after a night\'s sleep' + (NEW_VOICES[best.ex] ? ', with voices that were not in that set.' : '.') };
  }
  function freshEars(opts) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), now = opts.now || lr.clock(), ss = sessions(opts.log);
    if (!ss.length) return null;
    var last = ss[ss.length - 1], away = (now - (last.end || last.start)) / DAY;
    if (away < 2) return null;
    var cnt = {};
    ss.slice(-10).forEach(function (s) { (s.sets || []).forEach(function (t) { cnt[t.ex] = (cnt[t.ex] || 0) + (W[t.ex] || 0.05) * t.n; }); });
    var avail = opts.available || E.exercises, ex = Object.keys(cnt).filter(function (k) { return avail.indexOf(k) >= 0; }).sort(function (a, b) { return cnt[b] - cnt[a]; })[0] || avail[0];
    return { exId: ex, daysAway: Math.floor(away), text: 'Fresh ears: ' + Math.floor(away) + ' days away. A gentle start, then we check how much of your edge you kept.' };
  }

  function session(opts) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), mode = opts.mode || 'edge', now = opts.now || lr.clock(), rng = opts.rng || ES.core.rng('plan:' + now);
    // Focus without a Lab target plans exactly like Edge (FINAL-CHECK FC-02); the plan still reports the chosen mode
    var chosen = mode;
    if (mode === 'focus' && !E.controller.hasTarget(opts.lab, opts.headphones === undefined ? undefined : !!opts.headphones)) mode = 'edge';
    // 1.2 E2: Storm sessions are planned as Edge's (each set then plays Storm where its exercise is ready: wild.js)
    if (mode === 'storm') mode = 'edge';
    // only exercises with material in this build (items[ex].ready), among those the caller can run
    var minutes = opts.minutes || opts.sessionMin || 15, nSets = Math.max(1, Math.round(minutes / 3)), avail = (opts.available || E.exercises).filter(function (ex) {
      var g = E.items[ex]; if (!g) return false; try { return !g.ready || g.ready(); } catch (e) { return false; } });
    if (!avail.length) return { sets: [], minutes: minutes, notes: [{ kind: 'nodata', text: 'No exercise has its sounds installed yet.' }], mode: chosen, effective: mode };
    // D1: on a new player's first day only exercises with their own material in the 'first' packs are planned (packs.js)
    var phase = E.packs ? E.packs.phase(lr, now) : null;
    if (phase === 'first') { var fa = E.packs.runnable(avail, 'first'); if (fa.length) avail = fa; }
    var sets = [], notes = [], w = weights(mode, { available: avail, learner: lr, lab: opts.lab, headphones: opts.headphones }), C = E.items.common;
    // sessions already logged today (this one is not in the log yet): the note opens the fourth and later sessions
    var today = sessions(opts.log).filter(function (s) { return dayKey(s.start) === dayKey(now) && s.start <= now; }).length;
    if (today >= 3) notes.push({ kind: 'sleep', times: today, text: 'You have trained ' + timesText(today) + ' today. Sleep consolidates practice, so tomorrow is a good time for the next session. Nothing is lost by stopping here.' });
    var fresh = freshEars({ learner: lr, now: now, log: opts.log, available: avail });
    var night = fresh ? null : overnight({ learner: lr, now: now, log: opts.log, available: avail });
    if (mode === 'free' && opts.exId) {
      for (var f = 0; f < nSets; f++) sets.push({ exId: opts.exId, trials: E.dialMeta[opts.exId].setTrials, kind: 'normal', interlude: null });
      return { sets: sets, minutes: minutes, notes: notes };
    }
    if (E.SCHEDULE !== '1.0' && E.dose && E.stage) {
      sets = session11(opts, { lr: lr, mode: mode, now: now, rng: rng, avail: avail, notes: notes, minutes: minutes, fresh: fresh, night: night });
      return withPacks({ sets: sets, minutes: minutes, notes: notes, mode: chosen, effective: mode }, phase);
    }
    if (fresh) sets.push({ exId: fresh.exId, trials: E.dialMeta[fresh.exId].setTrials, kind: 'fresh', daysAway: fresh.daysAway, text: fresh.text, interlude: null });
    else if (night && mode !== 'path') sets.push({ exId: night.exId, trials: E.dialMeta[night.exId].setTrials, kind: 'overnight', hint: night.hint, avoidVoices: night.avoidVoices, text: night.text, interlude: null });
    var used = {};
    sets.forEach(function (s) { used[s.exId] = 1; });
    // a new player meets every exercise within the first three sessions (FRESH-B C1): up to three not yet played
    // come first, the owner's priorities first; no further new exercise joins the session
    var allowed = null;
    if (mode === 'edge' || mode === 'path' || mode === 'variety') {
      var pl = played(opts.log, lr), unplayed = avail.filter(function (ex) { return !pl[ex]; });
      if (unplayed.length) {
        var intro = unplayed.slice().sort(introOrder(avail)).slice(0, 3);
        allowed = {}; avail.forEach(function (ex) { if (pl[ex] || intro.indexOf(ex) >= 0) allowed[ex] = 1; });
        intro.forEach(function (ex) { if (sets.length < nSets && !used[ex]) { sets.push({ exId: ex, trials: E.dialMeta[ex].setTrials, kind: 'normal', interlude: null, newEx: true }); used[ex] = 1; } });
      }
    }
    var nInter = 0;
    // Focus mode: the exercise behind the weakest probe takes ~60 % of sets (it may repeat, never back to back)
    var fex = mode === 'focus' && E.controller.targetOf(opts.lab, opts.headphones) ? E.controller.targetOf(opts.lab, opts.headphones).ex : null;
    if (fex && avail.indexOf(fex) < 0) fex = null;
    var nF = fex ? Math.max(1, Math.round(0.6 * nSets)) - sets.filter(function (x) { return x.exId === fex; }).length : 0;
    while (sets.length < nSets) {
      var last = sets.length ? sets[sets.length - 1].exId : null, left = nSets - sets.length;
      if (fex && nF > 0 && (last !== fex || nF >= left)) { sets.push({ exId: fex, trials: E.dialMeta[fex].setTrials, kind: 'normal', interlude: null, focusEx: true }); nF--; continue; }
      var pool = allowed ? avail.filter(function (ex) { return allowed[ex]; }) : avail;
      var cand = pool.filter(function (ex) { return !used[ex] && ex !== last && ex !== fex; });
      if (!cand.length) { used = {}; cand = pool.filter(function (ex) { return ex !== last && ex !== fex; }); if (!cand.length) cand = pool; }
      var ex = C.weighted(rng, cand, cand.map(function (k) { return w[k]; }));
      used[ex] = 1;
      sets.push({ exId: ex, trials: E.dialMeta[ex].setTrials, kind: 'normal', interlude: null });
    }
    sets.forEach(function (s, i) {
      if (INTERLUDE[s.exId] && i < sets.length - 1 && nInter < 2) { s.interlude = { kind: 'exposure', ex: s.exId, seconds: 25 }; nInter++; }
    });
    Object.keys(lr.state.plat).forEach(function (ex) { var pl = lr.state.plat[ex]; if (pl.rest > 0) pl.rest--; });
    return withPacks({ sets: sets, minutes: minutes, notes: notes, mode: chosen, effective: mode }, phase);
  }
  // D1: the plan names its pack phase and the packs its sets read (ES.engine.packsNeeded), for the shell's loader
  function withPacks(plan, phase) {
    if (!E.packs) return plan;
    plan.phase = phase || 'all';
    plan.packs = E.packs.packsNeeded(plan, { phase: phase });
    plan.sets.forEach(function (s) { s.packs = plan.phase; });
    return plan;
  }

  /* 1.1 sitting (plan B1): at most three exercises, each given today's amount where the sitting's time allows (the
     one at its edge ≥ 60 scored items, the others ≥ 40; accent work 80 items with ≥ 40 scored, its listen-only items
     inside its sets), the rest on other days. Exercises already started today and not yet at their amount come
     first (the day's amount may span two sittings); then the day's opening set (fresh ears or the overnight check),
     a new player's first exercises (FRESH-B C1), then a weighted draw that favours exercises not trained lately.
     Sets of one exercise alternate with another's where possible (A B A B). Time per set: trials × seconds per trial
     plus about 4.5 s per listen-only item. No exposure interludes: the 1.0 interludes (25 s) were far below any tested
     dose (R12) and listen-only blocks replace them. */
  var LISTEN_SEC = 4.5;
  function setSec(ex, trials, listen) { var m = E.dialMeta[ex] || {}; return trials * (m.secPerTrial || 9) + (listen ? trials * LISTEN_SEC : 0); }
  function daysSince(lr, ex, now) {
    var a = (lr.state.days || {})[ex] || [], last = a.length ? a[a.length - 1][0] : null;
    if (!last) return 7;
    return Math.max(0, Math.min(14, Math.round((new Date(E.dose.dayOf ? E.dose.dayOf(lr, now) : E.dose.dayKey(now)).getTime() - new Date(last).getTime()) / DAY)));
  }
  function session11(opts, ctx) {
    var lr = ctx.lr, mode = ctx.mode, now = ctx.now, rng = ctx.rng, avail = ctx.avail, notes = ctx.notes, D = E.dose, maxEx = D.DOSE.maxEx;
    var budget = ctx.minutes * 60, w = weights(mode, { available: avail, learner: lr, lab: opts.lab, headphones: opts.headphones }), order = [], role = {};
    var startedToday = D.trainedToday(lr, now).filter(function (ex) { return avail.indexOf(ex) >= 0; }), edgeToday = null;
    startedToday.forEach(function (ex) { if (D.today(ex, { learner: lr, now: now }).role === 'edge') edgeToday = ex; });
    function add(ex, r) { if (order.indexOf(ex) >= 0 || order.length >= maxEx) return false; order.push(ex); role[ex] = r || role[ex] || 'other'; return true; }
    // 1. the day's unfinished exercises (after a new player's first exercises, which come first: FRESH-B C1)
    var pl = played(opts.log, lr), introPhase = (mode === 'edge' || mode === 'path' || mode === 'variety') && avail.some(function (ex) { return !pl[ex]; });
    if (!introPhase) startedToday.forEach(function (ex) { if (!D.today(ex, { learner: lr, now: now }).reached) add(ex, ex === edgeToday ? 'edge' : 'other'); });
    // 2. the opening set: after days away, a gentle start on the exercise trained most lately (it is trained today);
    // the overnight check of yesterday's hardest condition opens the day as a full set when its exercise is trained
    // today anyway, else as a short check of 6 trials that is measurement, not a training block (not one of the three)
    var lead = ctx.fresh ? { exId: ctx.fresh.exId, kind: 'fresh' } : ctx.night && mode !== 'path' ? { exId: ctx.night.exId, kind: 'overnight' } : null;
    if (lead && lead.kind === 'fresh' && order.length < maxEx) add(lead.exId);
    // 3. Focus mode: the exercise behind the weakest probe is the day's main exercise on about every other day (stable
    // through a day; drawn by day), so the others still get their days: about 60 % of all sets go to it, as in 1.0
    var fex = mode === 'focus' && E.controller.targetOf(opts.lab, opts.headphones) ? E.controller.targetOf(opts.lab, opts.headphones).ex : null;
    if (fex && avail.indexOf(fex) < 0) fex = null;
    if (fex && ES.core.hash(D.dayKey(now) + ':focus:' + (lr.state.seed || '')) % 2 && order.indexOf(fex) < 0) fex = null;
    if (fex) { add(fex, 'edge'); role[fex] = 'edge'; }
    // 3b. the plateau's dose lever (B4): its exercise comes first in its next sessions, as the edge, with time kept for
    // its full amount (RV11-play P5)
    var dosed = Object.keys(lr.state.plat || {}).filter(function (ex) { var p = lr.state.plat[ex]; return p && p.doseN > 0 && avail.indexOf(ex) >= 0 && !D.today(ex, { learner: lr, now: now }).reached; });
    dosed.forEach(function (ex) { add(ex, 'edge'); role[ex] = 'edge'; });
    // 4. a new player's first exercises (up to three not yet played, the owner's priorities first; Crowd opens: loud
    // places are the owner's first priority and its tutorial is the shortest of the first day's, FRESH-A-11 M4)
    var intro = [];
    if (introPhase) {
      intro = avail.filter(function (ex) { return !pl[ex]; }).sort(introOrder(avail)).slice(0, maxEx);
      intro.forEach(function (ex) { add(ex); });
    }
    // 5. a weighted draw among the rest (exercises not trained lately weigh more; a dose lever doubles; rests cut);
    // while a new player still meets exercises, no other new one joins (FRESH-B C1)
    var guard = 0, misfit = {};
    while (order.length < maxEx && guard++ < 20 && !(order.length >= 2 && planSec(order) >= budget)) {
      var cand = avail.filter(function (ex) { return order.indexOf(ex) < 0 && !misfit[ex] && (!intro.length || pl[ex]) && !(startedToday.indexOf(ex) >= 0 && D.today(ex, { learner: lr, now: now }).reached); });
      if (!cand.length) break;
      var ww = cand.map(function (ex) { var p = lr.state.plat[ex] || {}; return w[ex] * (1 + 0.25 * daysSince(lr, ex, now)) * (p.doseN > 0 ? 2 : 1); });
      var pick = C().weighted(rng, cand, ww);
      // another exercise joins only when the sitting can still give each its amount (B1: the rest on other days); one
      // that does not fit is passed over and the draw goes on (RV11-play P6)
      if (order.length && planSec(order.concat([pick])) > budget * 1.1) { misfit[pick] = 1; continue; }
      add(pick);
    }
    // the day's edge exercise: Focus's, else the one already chosen today, else the first new one of the day
    if (!edgeToday && !fex) { var e0 = order.filter(function (ex) { return startedToday.indexOf(ex) < 0; })[0] || order[0]; if (e0) role[e0] = 'edge'; }
    order.forEach(function (ex) { var p = lr.state.plat[ex] || {}; if (p.doseN > 0) role[ex] = 'edge'; if (role[ex] === 'edge') D.role(lr, ex, 'edge', now); });
    // sets per exercise: what is left of today's amount, as long as the sitting's time allows
    function need(ex) {
      var td = D.today(ex, { learner: lr, now: now, role: role[ex] }), unit = D.UNIT[ex] || 1, st = E.dialMeta[ex].setTrials || 20;
      return Math.max(1, Math.ceil(Math.max(td.left.scored, td.reached ? 0 : 1) / unit / st));
    }
    function planSec(exs) { return exs.reduce(function (a, ex) { if (!role[ex]) role[ex] = 'other'; return a + need(ex) * setSec(ex, E.dialMeta[ex].setTrials, !!D.listenPlan(ex, lr)); }, 0); }
    var queue = {}, sets = [], used = 0;
    order.forEach(function (ex) { queue[ex] = need(ex); });
    if (lead) {
      var ls = mkSet(lead.exId, lead.kind), inDay = order.indexOf(lead.exId) >= 0;
      if (lead.kind === 'fresh') { ls.daysAway = ctx.fresh.daysAway; ls.text = ctx.fresh.text; } else { ls.hint = ctx.night.hint; ls.avoidVoices = ctx.night.avoidVoices; ls.text = ctx.night.text; }
      if (!inDay) { ls.trials = 6; ls.check = true; ls.role = 'check'; delete ls.listen; }
      sets.push(ls); used += setSec(lead.exId, ls.trials, !!ls.listen);
      if (inDay) queue[lead.exId] = Math.max(0, queue[lead.exId] - 1);
    }
    // interleave: A B A B …, edge exercise first; stop when the time is used (always at least one set per exercise
    // planned for the sitting when the time allows it)
    var turn = order.slice().sort(function (a, b) { return (role[b] === 'edge') - (role[a] === 'edge'); }), last = sets.length ? sets[sets.length - 1].exId : null;
    while (true) {
      var open = turn.filter(function (ex) { return queue[ex] > 0; });
      if (!open.length) break;
      // the exercise with the most sets still to go (never the same twice in a row when another is open)
      var alt = open.filter(function (ex) { return ex !== last; }), pool = alt.length ? alt : open;
      var has = function (ex) { return sets.some(function (x) { return x.exId === ex && !x.check; }) ? 1 : 0; };
      var nx = pool.slice().sort(function (a, b) { return has(a) - has(b) || queue[b] - queue[a] || turn.indexOf(a) - turn.indexOf(b); })[0], sec = setSec(nx, E.dialMeta[nx].setTrials, !!D.listenPlan(nx, lr));
      // the dose lever's exercise gets every set of its amount (up to a quarter over the sitting's time); another
      // exercise's set goes in only when that time stays free (RV11-play P5)
      var keep = dosed.filter(function (ex) { return ex !== nx; }).reduce(function (a, ex) { return a + Math.max(0, queue[ex]) * setSec(ex, E.dialMeta[ex].setTrials, !!D.listenPlan(ex, lr)); }, 0);
      if (dosed.indexOf(nx) >= 0 ? sets.length && used + sec > budget * 1.25 : sets.length && used + sec + keep > budget * 1.1) {
        if (dosed.indexOf(nx) < 0 && keep > 0) { queue[nx] = 0; continue; }
        break;
      }
      var s = mkSet(nx, 'normal');
      if (intro.indexOf(nx) >= 0 && !sets.some(function (x) { return x.exId === nx; })) s.newEx = true;
      if (fex && nx === fex) s.focusEx = true;
      sets.push(s); used += sec; queue[nx]--; last = nx;
    }
    // time left over (RV11-play P6): another exercise whose sets fit (never a fourth), never more sets of an exercise
    // past its day's amount; else the sitting ends early (B1: nothing rewards play past the amount)
    var k = 0, tried = {};
    while (order.length < maxEx && used + 120 < budget && k++ < 8) {
      var rest = avail.filter(function (ex) { return order.indexOf(ex) < 0 && !tried[ex] && (!intro.length || pl[ex]) && !D.today(ex, { learner: lr, now: now }).reached; });
      if (!rest.length) break;
      var nx2 = C().weighted(rng, rest, rest.map(function (ex) { return w[ex] * (1 + 0.25 * daysSince(lr, ex, now)); }));
      tried[nx2] = 1; role[nx2] = 'other';
      // only one whose whole amount fits: practice spread thinly can stay below what a day needs (B1)
      var sec2 = setSec(nx2, E.dialMeta[nx2].setTrials, !!D.listenPlan(nx2, lr));
      if (used + need(nx2) * sec2 > budget * 1.1) continue;
      order.push(nx2);
      for (var q2 = need(nx2); q2 > 0 && used + sec2 <= budget * 1.1; q2--) { sets.push(mkSet(nx2, 'normal')); used += sec2; last = nx2; }
    }
    function mkSet(ex, kind) {
      var s = { exId: ex, trials: E.dialMeta[ex].setTrials, kind: kind, interlude: null, role: role[ex] || 'other' };
      var lp = D.listenPlan(ex, lr); if (lp) s.listen = lp;
      // M4: the answer format flow.start will give this set (a preview: "Type it" rounds, six options, typed top step)
      if (E.answers && kind === 'normal' && ['edge', 'focus', 'variety'].indexOf(mode) >= 0) {
        var before = sets.filter(function (x) { return x.exId === ex && x.kind === 'normal'; }).length;
        s.answer = E.answers.setFormat(lr, ex, { now: now, headphones: !!opts.headphones, eligible: true, kAdd: before }, false);
      }
      return s;
    }
    var amounts = order.map(function (ex) { var a = D.amountOf(ex, role[ex], lr); return { ex: ex, role: role[ex], scored: a.scored, total: a.total }; });
    notes.push({ kind: 'plan', exercises: amounts, text: planText(amounts) });
    Object.keys(lr.state.plat).forEach(function (ex) { var p = lr.state.plat[ex]; if (p.rest > 0) p.rest--; if (order.indexOf(ex) >= 0 && p.doseN > 0) p.doseN--; });
    return sets;
  }
  var NAMES = { crowd: 'Crowd', far: 'Far', strange: 'Strange voices', repair: 'Repair', echo: 'Echo', seek: 'Seek', voices: 'Voices', conversation: 'Conversation' };
  function planText(a) {
    var parts = a.map(function (x) { return NAMES[x.ex] + ' (' + (x.total > x.scored ? x.scored + ' answered and ' + (x.total - x.scored) + ' heard' : x.scored + ' trials') + ')'; });
    return 'Today: ' + (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]) +
      '. A full block of a few exercises a day, the others on other days.';
  }
  function C() { return E.items.common; }
  /** Today's amount for an exercise (plan B1): {ex, scored, heard, amount:{scored,total}, reached, left, role}. */
  function today(exId, opts) { return E.dose ? E.dose.today(exId, opts || {}) : null; }

  E.planner = { session: session, overnight: overnight, freshEars: freshEars, weights: weights, WEIGHTS: W, answered: answered, played: played, today: today };
})(typeof window !== 'undefined' ? window : globalThis);
