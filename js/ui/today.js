/* ES.ui.today — today's amount per exercise (plan B1), for the Results screens and Home. A sitting trains a few
   exercises, each to an amount for the day (ES.engine.planner.today / ES.engine.dose: the exercise at its edge 60,
   the others 40, accent work 80 of which 40 answered and the rest heard in listen-only blocks; B7 may raise an arm's
   amount). The card shows how far each exercise is and marks "Today's amount reached"; it never counts minutes, and
   nothing rewards play past the amount (hours played did not predict gains: Reynard 2022, R8). Static: no motion. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  function E() { return ES.engine || {}; }
  function name(ex) { return ES.ui.sessionInfo.exInfo(ex).name; }
  function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }

  /** One row per exercise: {ex, name, scored, need, heard, heardNeed, total, reached, unit} (need null: no amount). */
  function rows(exIds) {
    var seen = {};
    return (exIds || []).filter(function (ex) { if (!ex || seen[ex] || ex === 'demo') return false; seen[ex] = 1; return true; }).map(function (ex) {
      var t = ES.ui.sessionInfo.today(ex), a = t.amount || null, unit = (E().dose && E().dose.UNIT && E().dose.UNIT[ex]) || 1;
      var heardNeed = a ? Math.max(0, a.total - a.scored) : 0;
      return { ex: ex, name: name(ex), scored: t.scored | 0, need: a ? a.scored : null, heard: t.heard | 0, heardNeed: heardNeed,
        total: a ? a.total : null, reached: !!t.reached, unit: unit };
    }).filter(function (r) { return r.need !== null; });
  }
  /** Exercises with practice today (scored or heard), in the engine's order. */
  function trainedToday() {
    var list = E().exercises || [];
    return list.filter(function (ex) { var t = ES.ui.sessionInfo.today(ex); return t && !t.none && ((t.scored | 0) > 0 || (t.heard | 0) > 0); });
  }
  function bar(done, of) {
    var f = of > 0 ? Math.max(0, Math.min(1, done / of)) : 0;
    return U.el('span', { class: 't-bar', 'aria-hidden': 'true' }, U.el('i', { style: 'width:' + Math.round(f * 100) + '%' }));
  }
  /** fix4-ui (RV11b-C3, FRESH-C 7): the example is a row whose numbers are trials when the card has one; an Echo, Seek or
      Conversation row counts each trial as 2 or 3, so its example says how many trials its count holds. */
  function exampleRow(rs) { var plain = rs.filter(function (x) { return x.heardNeed <= 0; }); return plain.filter(function (x) { return x.unit === 1; })[0] || plain[0] || null; }
  function explain(rs) {
    var r = exampleRow(rs);
    if (!r) return 'Answers given today, of the amount that makes a full day for each exercise.';
    var n = Math.min(r.scored, r.need), head = '“' + n + ' of ' + r.need + '”: ';
    if (r.unit > 1) {
      var tr = Math.round(n / r.unit);
      return head + tr + ' ' + ES.ui.sessionInfo.noun(r.ex, tr) + ' in ' + r.name + ' today, ' + (tr === 1 ? 'counted' : 'each counted') + ' as ' + r.unit + ', of the ' + r.need + ' that make a full day of ' + r.name + '.';
    }
    return head + n + ' ' + ES.ui.sessionInfo.noun(r.ex, n) + ' answered today, of the ' + r.need + ' that make a full day of ' + r.name + '.';
  }
  /** The card, or null when no listed exercise has an amount. opts: {title, lead}. */
  function card(exIds, opts) {
    opts = opts || {};
    var rs = rows(exIds);
    if (!rs.length) return null;
    var ex0 = exampleRow(rs);                                // its example already says how its trials count
    var units = rs.filter(function (r) { return r.unit > 1 && r !== ex0; }).map(function (r) { return 'a' + (r.ex === 'echo' ? 'n ' : ' ') + r.name + ' ' + ES.ui.sessionInfo.noun(r.ex, 1) + ' counts as ' + r.unit; });
    var maxEx = E().dose && E().dose.DOSE ? E().dose.DOSE.maxEx : 3;
    return U.el('section', { class: 'card today', 'data-today': '', 'aria-label': 'Today’s amount' }, [
      U.el('h2', { class: 'h-small' }, opts.title || 'Today'),
      // FRESH-C 7: the plan's rotation, not a limit on play
      opts.lead === false ? null : U.el('p', { class: 'hint' }, opts.lead || 'Each day’s plan brings up to ' + maxEx + ' exercises to a full amount; the others come on other days. You can play any exercise any day.'),
      // FRESH-B L13: what "1 of 40" means, with the card's own numbers
      U.el('p', { class: 'hint t-explain', 'data-today-explain': '' }, explain(rs)),
      U.el('ul', { class: 'today-list' }, rs.map(function (r) {
        var accent = r.heardNeed > 0, got = accent ? r.scored + Math.min(r.heard, r.heardNeed) : r.scored, of = accent ? r.total : r.need;
        // RV11-play P10: past the amount the count stops at it, the extra trials in brackets ("40 of 40 (+8)")
        var upTo = function (n, of2) { return Math.min(n, of2) + ' of ' + of2 + (n > of2 ? ' (+' + (n - of2) + ')' : ''); };
        var nums = accent ? upTo(r.scored, r.need) + ' answered · ' + Math.min(r.heard, r.heardNeed) + ' of ' + r.heardNeed + ' heard' : upTo(r.scored, r.need);
        return U.el('li', { class: 'today-row' + (r.reached ? ' is-reached' : '') + (accent ? ' is-accent' : ''), 'data-today-ex': r.ex, 'data-reached': r.reached ? '1' : '0' }, [
          U.el('span', { class: 't-name' }, r.name), bar(got, of), U.el('span', { class: 't-num mono' }, nums),
          r.reached ? U.el('span', { class: 't-ok' }, [ES.ui.glyph('right'), ' Today’s amount reached']) : null]);
      })),
      units.length ? U.el('p', { class: 'hint t-units' }, cap(units.join('; ')) + '.') : null
    ]);
  }
  /** 1.3 (S1, K35): an exercise's day in one line for Results: "Crowd today: 24 of 40 answers." → element or null. o.now: this
      set filled it, said once with a tick. */
  function line(exId, o) {
    var r = rows([exId])[0];
    if (!r) return null;
    var word = r.ex === 'seek' ? '' : ' answers', full = r.name + ' has its full day';
    var heard = r.heardNeed > 0 ? ' and ' + Math.min(r.heard, r.heardNeed) + ' of ' + r.heardNeed + ' sentences to hear' : '';
    var text = r.reached ? full + (r.scored > r.need ? ': ' + r.need + word + ', and ' + (r.scored - r.need) + ' more.' : '.')
      : r.name + ' today: ' + Math.min(r.scored, r.need) + ' of ' + r.need + word + heard + '.';
    return U.el('p', { class: 'day-line' + (r.reached ? ' is-full' : ''), 'data-day-line': exId, 'data-reached': r.reached ? '1' : '0', 'data-reached-now': o && o.now ? exId : null }, [r.reached ? ES.ui.glyph('right') : null, r.reached ? ' ' : null, text]);
  }
  ES.ui.today = { rows: rows, card: card, line: line, trainedToday: trainedToday };
})(window.ES, window);
