/* Screen 'progress' — your growth: the Earshot level with its ± band (1.1 plan C1), one skill meter per exercise with
   its start, today's careful level and the bar to the next mark (C2, measured against your own first week; the first
   week reads "measuring your start", C3), yardstick results at their fixed settings (C2), the marks confirmed and,
   apart, where you started (ruling R16: the start's marks, never counted), then
   the levels over time in real units: one small chart per dial with data (the engine's estimate after each session's
   last set of that exercise, ±1 SD shaded; up = harder), milestones and the weekly nights. Honest by design: estimates
   only, the axis in the dial's own units, a table view for every chart; in-game levels and Lab results are never
   drawn on one chart. */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  var ORDER = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation'];

  function logRec() { try { return ES.core.store.peek('log'); } catch (e) { return { sessions: [] }; } }
  function exSection(ex, byCk) {
    var hpNote = null, cks = Object.keys(byCk).sort(function (a, b) { return a.length - b.length; });
    var charts = [];
    cks.forEach(function (ck) {
      var hp = ck.indexOf('@hp') > 0, dials = byCk[ck];
      (ES.engine.dials[ex] || []).forEach(function (d) {
        var pts = dials[d.id];
        if (!pts || pts.length < 2) return;
        var best = G.milestones.bestOf(ex, d.id, pts), last = pts[pts.length - 1];
        charts.push(G.ui.levelChart({ ex: ex, dial: d.id, points: pts, title: d.label + (hp ? ' (headphones)' : ''),
          sub: 'Now ' + G.core.levelText(ex, d, last.y) + ' · best ' + G.core.levelText(ex, d, best) + ' · ' + pts.length + ' sessions' }));
      });
      if (hp) hpNote = el('p', { class: 'g-note' }, 'With headphones, Crowd keeps its own levels: voices from different directions make it easier.');
    });
    if (!charts.length) return null;
    return el('section', { class: 'g-prog-ex', 'data-progress-ex': ex }, [el('h2', { class: 'g-sec' }, G.venues.exName(ex)), el('div', { class: 'g-charts' }, charts), hpNote]);
  }
  function milestonesBlock() {
    // 1.1: a rung confirmed as a mark is listed with the marks; here the other milestones (cast voices known, whole
    // lines of venues, rungs reached under the 1.0 rules) and the next rung per dial
    var mk = G.core.rec().marks || {};
    var got = G.milestones.reachedList().filter(function (m) { return !(mk['r:' + m.id] && mk['r:' + m.id].c); }), next = G.milestones.nextUp();
    if (!got.length && !next.length) return null;
    var kids = [el('h2', { class: 'g-sec' }, 'Milestones and next rungs')];
    if (got.length) {
      var row = function (m) {
        return el('li', null, [el('span', null, [el('span', { class: 'g-vname' }, m.name), m.text ? el('span', { class: 'g-vdesc' }, m.text) : null]),
          el('span', { class: 'g-vval' }, G.ui.dateText(m.at))]);
      };
      var list = el('ul', { class: 'g-also', 'data-milestones': '' }, got.slice(0, 8).map(row));
      kids.push(list);
      if (got.length > 8) {
        var more = el('button', { type: 'button', class: 'g-link', 'data-more-milestones': '' }, 'Show all ' + got.length);
        more.addEventListener('click', function () { got.slice(8).forEach(function (m) { list.appendChild(row(m)); }); more.parentNode.removeChild(more); });
        kids.push(el('p', { class: 'g-note' }, more));
      }
    }
    if (next.length) {
      kids.push(el('p', { class: 'eyebrow mono', style: 'margin-top:14px' }, 'Next up'));
      kids.push(el('ul', { class: 'g-also' }, next.slice(0, 5).map(function (m) {
        return el('li', null, [el('span', null, [el('span', { class: 'g-vname' }, m.name), el('span', { class: 'g-vdesc' }, G.venues.exName(m.ex) + ' · now ' + m.now)]),
          el('span', { class: 'g-vval' }, m.value)]);
      })));
    }
    return el('section', null, kids);
  }
  // ---- 1.1: the level, meters, yardsticks and marks
  function levelBlock(now) {
    var r = G.core.rec(), lv = G.marks.level(r, now), st = G.rhythm.status(r, now), se = G.season.current(r, now);
    return el('section', { class: 'card g-levelcard', 'data-level-card': lv.level }, [
      el('p', { class: 'g-level' }, [el('span', { class: 'g-level-lab' }, 'Earshot level'), el('span', { class: 'g-level-num' }, G.home.levelText(lv))]),
      el('p', { class: 'g-note' }, 'Your level counts growth, never time played: one mark for each step beyond where you started, shown on two different days. A mark is a rung of a ladder in real units (decibels, metres, line quality) passed beyond your start, a step of growth over your start, a yardstick gain or a venue mastered after your start. Marks are never lost. ' +
        (lv.band > 1 ? 'The ± is wider after time away from some exercises; it narrows again as you train them.' : 'The ± says how sure the number is today; it widens after time away and never lowers the number.')),
      el('div', { class: 'g-row' }, [el('span', { class: 'g-note' }, 'This week: ' + st.done + ' of ' + st.n + ' sittings · sittings in all: ' + st.total),
        el('a', { href: '#season', class: 'g-link', 'data-go': 'season' }, se ? 'Season ' + se.i + (se.goal ? ' · goal ' + se.progress.have + ' of ' + se.progress.need : ' · pick a goal') : 'Seasons')])]);
  }
  function lowerFirst(t) { t = String(t || ''); return /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function meterRow(m) {
    var kids = [el('div', { class: 'g-meter-head' }, [el('span', { class: 'g-vname' }, m.name), el('span', { class: 'g-vval' }, m.marks + (m.marks === 1 ? ' mark' : ' marks'))])];
    if (m.trace) {                                           // Seek's meter is the Trace's tracking error (plan D8)
      var t = m.trace, f = function (x) { return G.core.num(x, 2) + '\u00a0m'; };
      kids.push(el('p', { class: 'g-note', 'data-trace-meter': '' }, 'Trace: ' + (t.recent !== null ? 'on average ' + f(t.recent) + ' from the path on your last ' + U().plural(t.recentN, 'board') : U().plural(t.boards, 'board') + ' so far') +
        (t.yardN >= 2 ? ' · yardstick boards: first ' + f(t.yardFirst) + ', now ' + f(t.yardNow) : '') + ' · the voice at ' + G.core.fmtDb(t.ceil) + ' on the path now. Lower is better.'));
    }
    if (!m.started) kids.push(el('p', { class: 'g-note' }, 'Not played yet.'));
    else if (m.measuring) kids.push(el('p', { class: 'g-note', 'data-measuring': '' }, 'Measuring your start until ' + G.record.dateWords(m.until) + '. Rungs you pass this week are where you started; your marks count growth beyond them.'));
    else if (!m.next) kids.push(el('p', { class: 'g-note' }, 'Your start is taken for each dial once it has enough of your trials (' + G.marks.P.startN + ').'));
    else {
      var n = m.next, pct = Math.round(n.frac * 100);
      kids.push(el('div', { class: 'g-bar', role: 'img', 'aria-label': 'Next mark ' + pct + ' % of the way' }, [el('span', { style: 'width:' + pct + '%' })]));
      var where = [n.startText ? 'your start ' + n.startText : null, n.nowText ? 'now ' + n.nowText + ' on the careful side' : null].filter(Boolean).join(', ');
      kids.push(el('p', { class: 'g-note' }, (n.pending ? 'Passed once; a second day confirms it: ' : 'Next mark: ') + n.label + ' — ' + lowerFirst(n.goal) + (where ? ' (' + where + ')' : '') + '.' +
        (n.held ? ' The bar holds the furthest you have reached toward it; today’s estimate reads a little lower.' : '')));
    }
    return el('li', { class: 'g-meter', 'data-meter': m.ex }, kids);
  }
  function metersBlock(now) {
    var ms = G.marks.meters(G.core.rec(), now).filter(function (m) { return m.started; });
    if (!ms.length) return null;
    return el('section', null, [el('h2', { class: 'g-sec' }, 'Skill meters'),
      el('p', { class: 'g-note' }, 'Each meter shows your own start beside today’s level, and its ladders begin low enough for every ear. The bar fills toward your next mark (the next rung of a ladder, or a step beyond your start), read on the careful side of the estimate (the 90 % bound).'),
      el('ul', { class: 'g-meters' }, ms.map(meterRow))]);
  }
  function yardBlock() {
    var hs = G.yardstick.history(G.core.rec()).filter(function (h) { return h.runs.length; });
    if (!hs.length) return null;
    return el('section', null, [el('h2', { class: 'g-sec' }, 'Yardsticks'),
      el('p', { class: 'g-note' }, 'The same fixed setting about every two weeks, with new items: more right means a sharper ear at that setting. These are in-game numbers; the Lab’s check-ins measure what carries over.'),
      el('ul', { class: 'g-also' }, hs.map(function (h) {
        var byTier = {}; h.runs.forEach(function (x) { (byTier[x.tier] = byTier[x.tier] || []).push(x); });
        return Object.keys(byTier).map(function (t) {
          var runs = byTier[t];
          return el('li', { 'data-yard': h.ex + ':' + t }, [el('span', null, [el('span', { class: 'g-vname' }, h.name), el('span', { class: 'g-vdesc' }, h.setting(+t))]),
            el('span', { class: 'g-vval' }, runs.map(function (x) { return x.k + '/' + x.n; }).join(' → '))]);
        });
      }))]);
  }
  /** A list of marks with "Show all" past eight (the marks of growth, or where you started). */
  function markList(list, title, attr, note) {
    if (!list.length) return null;
    var row = function (m) { return el('li', null, [el('span', null, [el('span', { class: 'g-vname' }, m.name), m.text ? el('span', { class: 'g-vdesc' }, m.text) : null]), el('span', { class: 'g-vval' }, G.ui.dateText(m.at))]); };
    var a = { class: 'g-also' }; a[attr] = list.length;
    var ul = el('ul', a, list.slice(0, 8).map(row)), kids = [el('h2', { class: 'g-sec' }, title), note ? el('p', { class: 'g-note' }, note) : null, ul];
    if (list.length > 8) {
      var more = el('button', { type: 'button', class: 'g-link', 'data-more-marks': attr }, 'Show all ' + list.length);
      more.addEventListener('click', function () { list.slice(8).forEach(function (m) { ul.appendChild(row(m)); }); more.parentNode.removeChild(more); });
      kids.push(el('p', { class: 'g-note' }, more));
    }
    return el('section', null, kids);
  }
  function marksBlock() { return markList(G.marks.confirmed(G.core.rec()), 'Marks confirmed', 'data-marks'); }
  /** Ruling R16: what each exercise's first week showed, shown and never counted. */
  function startBlock() {
    return markList(G.marks.startMarks(G.core.rec()), 'Where you started', 'data-start-marks',
      'Abilities you showed from the start, each on two days: your starting line. They are not counted in your level, which counts growth beyond them.');
  }
  function weeklyBlock() {
    var rec = G.core.rec(), weeks = Object.keys(rec.weekly || {}).filter(G.weekly.validWeek).sort().reverse().slice(0, 8);
    if (!weeks.length) return null;
    return el('section', null, [el('h2', { class: 'g-sec' }, 'Weekly nights'), el('ul', { class: 'g-hist' }, weeks.map(function (w) {
      var r = G.weekly.result(w, rec);
      return el('li', null, [el('a', { href: '#weekly', 'data-go': 'weekly', 'data-params': JSON.stringify({ week: w }), class: 'g-mono' }, w),
        el('span', null, r.stops.map(function (s) { return s.marks ? G.weekly.glyphs(s.marks) : '·'; }).join('  ')), el('span', { class: 'g-mono' }, r.right + '/' + r.n)]);
    }))]);
  }

  function mount(root) {
    var S = G.milestones.series(logRec()), secs = ORDER.filter(function (ex) { return S[ex]; }).map(function (ex) { return exSection(ex, S[ex]); }).filter(Boolean);
    var empty = !secs.length, now = G.core.now();
    root.appendChild(el('div', { class: 'wrap g-wrap g-progress' }, [
      ES.ui.w.header({ back: true, title: 'Progress' }),
      el('p', { class: 'eyebrow mono' }, 'Progress'),
      el('h1', { class: 'h-mid' }, 'Your ear'),
      levelBlock(now),
      metersBlock(now),
      yardBlock(),
      marksBlock(),
      startBlock(),
      el('h2', { class: 'g-sec' }, 'Your levels over time'),
      el('p', { class: 'g-sub' }, 'Each level is where you get about 7 in 10 right, in its own units: decibels, metres, seconds of echo, line quality. Higher on a chart is harder.'),
      empty ? el('div', { class: 'g-empty', 'data-progress-empty': '' }, [el('p', null, 'Your levels appear here after your first two sessions with an exercise.'),
        el('p', { class: 'g-note' }, 'Nothing is drawn before there is something real to draw.')]) : null,
      secs,
      milestonesBlock(),
      weeklyBlock(),
      empty ? null : el('p', { class: 'g-note' }, 'Shaded: the estimate’s spread (±1 SD). Untrained check-ins that test carry-over live in the Lab.'),
      ES.ui.w.footer()
    ]));
    if (ES.core.playtest && ES.core.playtest.enabled()) setTimeout(function () { ES.core.playtest.sampleFrames('progress', 1000); }, 400);
  }

  ES.ui.screens.progress = { mount: mount, unmount: function () {} };
})(window.ES, window);
