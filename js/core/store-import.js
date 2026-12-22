/* ES.core.storeSchema.fairImport — which side leads where a backup and this device's record both have something (1.2.1;
   RV121b play H1). Pure. MIT licence.
   The merge rules (store-schema.js, store-merge.js) are for two tabs, whose records share a past: there the newer write
   of a dial or a stage is the better one. A backup may come from another device or, on an iPhone, from the browser into
   the new home-screen app, and there "newer" can be four answers of a first evening against six weeks of training. So
   the backup is prepared before the merge. Per dial, condition, events ladder and Trace record:
     - the newer side leads when it rests on ENOUGH trials of its own, or on at least half as many as the other;
     - otherwise the other side leads.
   Per exercise the same rule over all its dials decides about what belongs together: the last answers, the breadth of
   voices, answer formats, false alarms, error profile, scene changes. A stage of variety follows the newer side when that
   has at least half of the other's trials (a step back stays one); otherwise the further stage stays reached. A season
   with a goal stays with its goal and its first day.
   How a choice is written down: where the backup leads, its entry gets a time just after this device's; where this
   device leads, the entry leaves the copy of the backup. The merge, and every later save (which merges by the newer
   time again), then keep it. What simply adds up (log, days, marks, heard items …) stays with the merge rules. */
(function (ES) {
  'use strict';
  var U = ES.core.util, SC = ES.core.storeSchema;
  var ENOUGH = { dial: 60, ex: 120, events: 40, boards: 12 };
  var STAGES = ['blocked', 'runs', 'random'];
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function num(x) { x = +x; return isFinite(x) ? x : 0; }
  /** 'crowd.tmr', 'crowd:base', 'crowd|focus', 'crowd' and its headphone context → 'crowd'. */
  function exOf(key) { return String(key).split(/[^A-Za-z]/)[0]; }

  /** 'ours' or 'backup': who leads with {n, at} on each side. */
  function lead(ours, backup, enough) {
    var no = num(ours.n), nb = num(backup.n), newer = num(ours.at) > num(backup.at);     // is this device's the newer one?
    var n = newer ? no : nb, other = newer ? nb : no;
    return (n >= enough || n * 2 >= other) === newer ? 'ours' : 'backup';
  }
  function stageLead(ours, backup) {
    var no = num(ours.n), nb = num(backup.n), newer = num(ours.at) > num(backup.at), n = newer ? no : nb, other = newer ? nb : no;
    if (n * 2 >= other) return newer ? 'ours' : 'backup';
    var so = STAGES.indexOf(ours.s), sb = STAGES.indexOf(backup.s);
    if (so !== sb) return so > sb ? 'ours' : 'backup';
    return num(ours.days) !== num(backup.days) ? (num(ours.days) > num(backup.days) ? 'ours' : 'backup') : no > nb ? 'ours' : 'backup';
  }

  /** Per exercise: trials over all dials and the time of the newest one. */
  function footing(dials) {
    var o = {};
    Object.keys(U.isObj(dials) ? dials : {}).forEach(function (k) {
      var d = dials[k], e = exOf(k);
      if (!U.isObj(d)) return;
      o[e] = o[e] || { n: 0, at: 0 };
      o[e].n += num(d.n);
      o[e].at = Math.max(o[e].at, num(d.at));
    });
    return o;
  }

  function learner(ours, backup) {
    var out = U.copy(backup), fo = footing(ours.dials), fb = footing(backup.dials);
    /** Settle every key that both sides have: decide(ours, backup, key) → 'ours' | 'backup'. */
    function settle(field, decide) {
      var a = ours[field], b = out[field];
      if (!U.isObj(a) || !U.isObj(b)) return;
      Object.keys(b).forEach(function (k) {
        if (U.badKey(k) || !has(a, k)) return;
        if (decide(a[k], b[k], k) === 'ours') { delete b[k]; return; }
        if (U.isObj(a[k]) && U.isObj(b[k]) && num(b[k].at) <= num(a[k].at)) b[k].at = num(a[k].at) + 1;
      });
    }
    function byTrials(enough) { return function (a, b) { return U.isObj(a) && U.isObj(b) ? lead(a, b, enough) : 'backup'; }; }
    function byExercise(a, b, k) {
      var e = exOf(k), o = fo[e], t = fb[e];
      return !t ? (o ? 'ours' : 'backup') : !o ? 'backup' : lead(o, t, ENOUGH.ex);
    }
    settle('dials', byTrials(ENOUGH.dial));
    settle('cond', byTrials(ENOUGH.dial));
    settle('ev', byTrials(ENOUGH.events));
    settle('trace', byTrials(ENOUGH.boards));
    settle('stage', function (a, b) { return U.isObj(a) && U.isObj(b) ? stageLead(a, b) : 'backup'; });
    ['recent', 'edge', 'breadth', 'bday', 'tvoice', 'unlock', 'fmt', 'fa', 'ep', 'scn'].forEach(function (f) { settle(f, byExercise); });
    return out;
  }

  function game(ours, backup) {
    var a = ours.season, b = backup.season;
    if (!U.isObj(a) || !U.isObj(b) || num(a.i) !== num(b.i)) return backup;                // the later season wins, as ever
    var mine = !!a.goal !== !!b.goal ? !!a.goal : num(a.start) > 0 && (num(a.start) <= num(b.start) || !(num(b.start) > 0));
    var out = U.copy(backup);
    out.season.at = mine ? Math.min(num(b.at), num(a.at) - 1) : Math.max(num(b.at), num(a.at) + 1);
    return out;
  }

  /** The backup's record of `key`, prepared for the merge into `ours` (a copy when anything changes). */
  function fairImport(key, ours, backup) {
    if (!U.isObj(ours) || !U.isObj(backup)) return backup;
    return key === 'learner' ? learner(ours, backup) : key === 'game' ? game(ours, backup) : backup;
  }

  SC.fairImport = fairImport;
  SC.IMPORT = { ENOUGH: ENOUGH, lead: lead, stageLead: stageLead };
})(window.ES);
