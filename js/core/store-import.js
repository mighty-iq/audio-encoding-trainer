/* ES.core.storeSchema.apart / seasons — one record from two that went separate ways (1.2.1; RV121b play H1, code I-1 to
   I-8). Pure. MIT licence.
   The merge rules (store-schema.js, store-merge.js) are for two tabs, whose records share a past: the newer write of a
   dial or a stage is the better one, and what adds up (log, training days, marks, heard items …) is joined. A backup may
   also come from another device or, on an iPhone, from the browser into the new home-screen app. There "newer" can be
   four answers of a first evening against six weeks of training.
   Learner: a record's origin is its seed and the mark of the last import that joined two origins (imp). Where they differ
   (SCHEMAS.learner.apart), mergeLearner (store-merge.js) hands its result to apart(). So an import (store.js) and a tab
   that still holds the record from before one follow the same rule:
     - Estimates, conditions and the Trace record: the newer side leads once at least half as many answers stand behind it
       as behind the other; until then the other one leads. The same over all dials of an exercise for what belongs
       together: the last answers, false alarms, error profile, talker voices.
     - What was reached stays reached: every kind of scene change and live voice, the wider breadth, the higher answer
       step, the higher rung of surprises, the further stage of variety. A stage counts as reached with REACHED answers
       behind it (another schedule may simply start there). A rung and a stage give way to a step back that came later.
     - A personal best counts when its side has at least half of the other's answers on that dial.
     - The seed, and with it what is kept out of training and the schedule drawn from it, goes with the earlier first day,
       unless that side has less than half of the other's answers.
   Game: seasons() knows a season by its first moment. Every finished one keeps a card, numbered again by date when two
   have the same number; the running season (one with a goal, else the one that began first) comes after the cards. */
(function (ES) {
  'use strict';
  var U = ES.core.util, SC = ES.core.storeSchema;
  var REACHED = 40, STAGES = ['blocked', 'runs', 'random'], NONE = { n: 0, at: 0 };      // 40: one training day (stage.js GATE, 1.3 P4)
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function num(x) { x = +x; return isFinite(x) ? x : 0; }
  function obj(x) { return U.isObj(x) ? x : {}; }
  function day(d) { return num(Date.parse(d)); }
  function later(a, b) { return day(b) > day(a) ? b : a; }
  /** 'crowd.tmr', 'crowd:base', 'crowd|focus', 'crowd' and its headphone context → 'crowd'. */
  function exOf(key) { return String(key).split(/[^A-Za-z]/)[0]; }

  /** Do n answers count beside those of the other side? */
  function counts(n, other) { return num(n) * 2 >= num(other); }
  /** Does a lead over b ({n, at})? In a tie b stays (mergeLearner's `inc`). */
  function leads(a, b) {
    var d = num(a.at) - num(b.at);
    return !d ? num(a.n) > num(b.n) : d > 0 ? counts(a.n, b.n) : !counts(b.n, a.n);
  }
  function lead(a, b) { return leads(a, b) ? a : b; }
  function stage(a, b) {
    var d = STAGES.indexOf(a.s) - STAGES.indexOf(b.s), far = d > 0 ? a : b, low = d > 0 ? b : a;
    if (!d || num(far.n) < REACHED) return lead(a, b);
    return num(low.at) > num(far.at) && num(low.back) > num(far.back) ? low : far;
  }
  /** Surprises: a side came down when its history holds a higher rung than its own, or it was stopped since. */
  function rung(a, b) {
    var d = num(a.r) - num(b.r), high = d > 0 ? a : b, low = d > 0 ? b : a;
    if (!d) return lead(a, b);
    var down = num(low.sh) > num(high.at) || (Array.isArray(low.h) ? low.h : []).some(function (e) { return Array.isArray(e) && num(e[2]) > num(low.r); });
    return down && num(low.at) > num(high.at) ? low : high;
  }
  /** Per exercise: answers over all dials and the time of the newest one. */
  function footing(dials) {
    var o = {};
    Object.keys(obj(dials)).forEach(function (k) {
      var d = obj(dials[k]), e = exOf(k);
      o[e] = { n: (o[e] || NONE).n + num(d.n), at: Math.max((o[e] || NONE).at, num(d.at)) };
    });
    return o;
  }

  /** Two learner records of different origin; out: their two-tab merge, settled here and returned. */
  function apart(a, b, out) {
    var fa = footing(a.dials), fb = footing(b.dials);
    /** What decide(a's, b's, key) returns, for every key that both sides have; the rest stays as merged. */
    function settle(field, decide) {
      var x = obj(a[field]), y = obj(b[field]);
      Object.keys(x).forEach(function (k) { if (!U.badKey(k) && has(y, k)) out[field][k] = U.copy(decide(x[k], y[k], k)); });
    }
    function byEx(x, y, k) { return leads(fa[exOf(k)] || NONE, fb[exOf(k)] || NONE) ? x : y; }
    ['dials', 'cond', 'trace'].forEach(function (f) { settle(f, lead); });
    ['recent', 'edge', 'fa', 'ep', 'tvoice'].forEach(function (f) { settle(f, byEx); });
    settle('stage', stage);
    settle('ev', rung);
    settle('bday', later);
    settle('breadth', function (x, y) { return Math.max(num(x), num(y)); });
    settle('fmt', function (x, y, k) { return num(x.s) === num(y.s) ? byEx(x, y, k) : num(x.s) > num(y.s) ? x : y; });
    settle('scn', function (x, y, k) {
      var o = U.copy(byEx(x, y, k));
      o.k = out.scn[k].k; o.d = later(x.d, y.d);                  // the kinds of both: joined already, like the live voices
      return o;
    });
    settle('best', function (x, y, k) {
      var na = obj(obj(a.dials)[k]).n, nb = obj(obj(b.dials)[k]).n;
      return !counts(na, nb) ? y : !counts(nb, na) ? x : Math.max(num(x), num(y));
    });
    var all = function (f) { return Object.keys(f).reduce(function (n, e) { return n + f[e].n; }, 0); }, na = all(fa), nb = all(fb);
    var early = num(a.first) > 0 && !(num(b.first) > 0 && num(b.first) < num(a.first));
    var root = early ? (counts(na, nb) ? a : b) : counts(nb, na) ? b : a;
    out.seed = root.seed;
    if (U.isObj(root.assign)) out.assign = U.copy(root.assign);
    if (num(a.imp) || num(b.imp)) out.imp = Math.max(num(a.imp), num(b.imp));
    return out;
  }

  /** The seasons of two game records; out: their merge, settled here and returned. */
  function seasons(a, b, out) {
    var all = {}, taken = {}, twice = false, cards = {}, top = 0, sides = [a, b];
    sides.forEach(function (r) {
      Object.keys(obj(r.seasons)).forEach(function (i) {
        var c = r.seasons[i], s = U.isObj(c) ? num(c.start) : 0;
        if (U.badKey(i) || !s) return;
        if (taken[i] !== undefined && taken[i] !== s) twice = true;
        taken[i] = s;
        if (!all[s] || num(c.at) > num(all[s].card.at)) all[s] = { card: c, i: +i };
      });
    });
    Object.keys(all).map(Number).sort(function (x, y) { return x - y; }).forEach(function (s, j) {
      var i = twice ? j + 1 : all[s].i;
      all[s].i = i; top = Math.max(top, i);
      cards[i] = U.copy(all[s].card); cards[i].i = i;
    });
    var on = sides.map(function (r) { return r.season; }).filter(function (s) { return U.isObj(s) && num(s.start) > 0 && !all[num(s.start)]; });
    var s = !on.length ? null : on.length > 1 && num(on[0].start) === num(on[1].start) ? out.season
      : on.sort(function (x, y) { return !!y.goal - !!x.goal || num(x.start) - num(y.start); })[0];
    if (s) { s = U.copy(s); if (twice || num(s.i) <= top) s.i = top + 1; }
    // the offer after a season names its card: by its new number
    var k = out.keep, side = U.isObj(k) ? sides.filter(function (r) { return obj(r.keep).at === k.at && obj(r.keep).season === k.season; })[0] : null;
    var c = side && obj(side.seasons)[k.season];
    if (c && all[num(c.start)]) { out.keep = U.copy(k); out.keep.season = all[num(c.start)].i; }
    out.seasons = cards; out.season = s;
    return out;
  }

  SC.apart = apart;
  SC.seasons = seasons;
  SC.IMPORT = { leads: leads, stage: stage, rung: rung, REACHED: REACHED };
})(window.ES);
