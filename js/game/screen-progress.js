/* Screen 'progress' — your ear: the Earshot level with its ± band (1.1 plan C1; ruling R16, second amendment: the
   rungs a player handles now, a description that makes no growth claim), one skill meter per exercise with the
   careful level its recent trials show and the bar to the next rung (C2, read from the window of recent scored trials,
   window.js; the first week reads "measuring", C3), yardstick results side by side at their fixed settings (C2), the
   rungs handled (what the level counts), then the levels over time in real units: one small chart per dial with data
   (the engine's estimate after each session's last set of that exercise, ±1 SD shaded; up = harder), milestones and
   the weekly nights; 1.2: composure (C4: surprises weathered, words through surprises, composure marks). Honest by design: estimates only, the axis in the dial's own units, a table view for every chart;
   in-game levels and Lab results are never drawn on one chart, and only the Lab says whether a player improved. */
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
    var got = G.milestones.reachedList().filter(function (m) { return !(mk['r:' + m.id] && mk['r:' + m.id].c); });
    var next = G.marks.throughWindow(G.core.rec(), function () { return G.milestones.nextUp(); });   // the meters' scale (R16)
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
      el('p', { class: 'g-level', 'data-level-measuring': lv.measuring ? '' : null }, [el('span', { class: 'g-level-lab' }, lv.measuring ? 'Earshot level' : 'Your level'), el('span', { class: 'g-level-num' }, G.home.levelText(lv))]),
      el('p', { class: 'g-note' }, (lv.measuring ? 'Measuring' + (lv.until ? ' until ' + G.record.dateWords(lv.until) : ' your first week') + '. ' : '') +
        'Your level counts the rungs you handle: steps on each exercise’s ladders in real units, venues mastered and Trace ceilings. A rung counts when your recent scored trials of that exercise (up to the last ' + G.window.P.n +
        ') show it on the careful side (the ' + G.marks.boundPct() + ' % bound), on two training days, the second time on mostly new trials (Trace ceilings: from your last ' + G.marks.P.traceN + ' boards). It says what you handle, not how far you have come: the Lab’s check-ins measure change. A rung, once counted, stays counted. ' +
        (lv.band > 1 ? 'The ± is wider after time away from some exercises; it narrows again as you train them.' : 'The ± says how sure the number is today; it widens after time away and never lowers the number.')),
      // RV11b-C8: a record from a test build of 1.1 keeps its earlier marks, which this level does not count
      G.marks.oldMarks(r) ? el('p', { class: 'g-note', 'data-old-marks': G.marks.oldMarks(r) }, U().plural(G.marks.oldMarks(r), 'mark') + ' from a test build of 1.1 (steps beyond your start, growth and yardstick marks) ' + (G.marks.oldMarks(r) === 1 ? 'stays' : 'stay') + ' in your record but ' + (G.marks.oldMarks(r) === 1 ? 'counts' : 'count') + ' toward nothing: this level counts rungs only, so it may read lower than the test build did.') : null,
      el('div', { class: 'g-row' }, [el('span', { class: 'g-note' }, 'This week: ' + st.done + ' of ' + st.n + ' sittings · sittings in all: ' + st.total),
        el('a', { href: '#season', class: 'g-link', 'data-go': 'season' }, se ? 'Season ' + se.i + (se.goal ? ' · goal ' + se.progress.have + ' of ' + se.progress.need : ' · pick a goal') : 'Seasons')])]);
  }
  function lowerFirst(t) { t = String(t || ''); return /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function meterRow(m) {
    var kids = [el('div', { class: 'g-meter-head' }, [el('span', { class: 'g-vname' }, m.name), el('span', { class: 'g-vval' }, m.marks + (m.marks === 1 ? ' rung' : ' rungs'))])];
    if (m.trace) {                                           // Seek's meter is the Trace's tracking error (plan D8)
      var t = m.trace, f = function (x) { return G.core.num(x, 2) + '\u00a0m'; };
      kids.push(el('p', { class: 'g-note', 'data-trace-meter': '' }, 'Trace: ' + (t.recent !== null ? 'on average ' + f(t.recent) + ' from the path on your last ' + U().plural(t.recentN, 'board') : U().plural(t.boards, 'board') + ' so far') +
        (t.yardN >= 2 ? ' · yardstick boards: first ' + f(t.yardFirst) + ', now ' + f(t.yardNow) : '') + ' · the voice at ' + G.core.fmtDb(t.ceil) + ' on the path now. Lower is better.'));
    }
    if (!m.started) kids.push(el('p', { class: 'g-note' }, 'Not played yet.'));
    else if (m.measuring) kids.push(el('p', { class: 'g-note', 'data-measuring': '' }, 'Measuring your first week until ' + G.record.dateWords(m.until) + '. From then, the rungs you handle here count toward your level.'));
    else if (!m.next) kids.push(el('p', { class: 'g-note', 'data-meter-wait': m.top ? 'top' : 'n' }, m.top ? 'Every rung of this exercise’s ladders is handled.'
      : 'This meter fills once your recent trials hold ' + G.window.P.minFocus + ' or more on one of its scales.'));
    else {
      var n = m.next, pct = Math.round(n.frac * 100);
      kids.push(el('div', { class: 'g-bar', role: 'img', 'aria-label': 'Next rung ' + pct + ' % of the way' }, [el('span', { style: 'width:' + pct + '%' })]));
      kids.push(el('p', { class: 'g-note', 'data-next-rung': m.ex }, (n.pending ? 'Handled on one day; a second training day confirms it: ' : 'Next: ') + lowerFirst(n.goal) + ' (now ' + n.nowText + ' on the careful side, from your last ' + U().plural(n.n, 'trial') + ' on this scale).' +
        (n.held ? ' The bar holds the furthest you have reached toward it; today’s reading is lower.' : '')));
    }
    return el('li', { class: 'g-meter', 'data-meter': m.ex }, kids);
  }
  function metersBlock(now) {
    var ms = G.marks.meters(G.core.rec(), now).filter(function (m) { return m.started; });
    if (!ms.length) return null;
    return el('section', null, [el('h2', { class: 'g-sec' }, 'Skill meters'),
      el('p', { class: 'g-note' }, 'Each meter reads your recent scored trials of the exercise (up to the last ' + G.window.P.n + '): the hardest setting they show you handle, on the careful side (the ' + G.marks.boundPct() + ' % bound). The bar fills toward the next rung.'),
      el('ul', { class: 'g-meters' }, ms.map(meterRow))]);
  }
  function yardBlock() {
    var hs = G.yardstick.history(G.core.rec()).filter(function (h) { return h.runs.length; });
    if (!hs.length) return null;
    return el('section', null, [el('h2', { class: 'g-sec' }, 'Yardsticks'),
      el('p', { class: 'g-note' }, 'The same fixed setting about every two weeks, with new items, its results side by side. These are in-game numbers; the Lab’s check-ins measure change and what carries over.'),
      el('ul', { class: 'g-also' }, hs.map(function (h) {
        var byTier = {}; h.runs.forEach(function (x) { (byTier[x.tier] = byTier[x.tier] || []).push(x); });
        return Object.keys(byTier).map(function (t) {
          var runs = byTier[t];
          return el('li', { 'data-yard': h.ex + ':' + t }, [el('span', null, [el('span', { class: 'g-vname' }, h.name), el('span', { class: 'g-vdesc' }, h.setting(+t))]),
            el('span', { class: 'g-vval' }, runs.map(function (x) { return x.k + '/' + x.n; }).join(' → '))]);
        });
      }))]);
  }
  /** A list of rungs with "Show all" past eight. */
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
  /** The rungs the level counts (R16, second amendment). */
  function marksBlock() { return markList(G.marks.confirmed(G.core.rec()), 'Rungs handled', 'data-marks', 'Each seen on two training days; together they make your level.'); }
  /** 1.2 C4: composure — surprises weathered (by kind), words through surprises beside the normal, the baseline and the
      last window against it (with its 90 % band), composure marks (windows and pressure runs passed). Totals only; it
      never counts days in a row. Shown once surprises are on or a surprise was weathered (a Wild Night has them too). */
  function compBlock() {
    var CP = G.composure, PR = G.pressure;
    if (!CP) return null;
    var sm = CP.summary(G.core.rec(), PR ? PR.rec() : null), st = PR ? PR.status() : { on: false };
    if (!sm.ev && !st.on) return null;
    var P = CP.P, kids = [el('h2', { class: 'g-sec' }, 'Composure')];
    var kinds = Object.keys(sm.evk).sort(function (a, b) { return sm.evk[b] - sm.evk[a]; }).map(function (k) { return CP.kindWords(k, sm.evk[k]); });
    kids.push(el('p', { 'data-comp-ev': String(sm.ev) }, [el('strong', { class: 'g-mono' }, String(sm.ev)), ' ' + (sm.ev === 1 ? 'surprise' : 'surprises') + ' weathered' + (kinds.length ? ': ' + kinds.join(', ') + '.' : '.')]));
    if (sm.through.n) kids.push(el('p', { 'data-comp-through': '' }, CP.throughText(sm.through.c, sm.through.n, sm.normal.right, sm.normal.n).replace('Through surprises you caught', 'Through surprises you have caught, in all,')));
    var pts = function (x) { return Math.round(Math.abs(x) * 100); };
    // fixL12 (requests 2026-12-17 20:12 UTC; RV12-science M6): composure compares at the same surprise step
    if (!sm.base) kids.push(el('p', { class: 'g-note', 'data-comp-base': 'pending' }, 'Your start for composure marks: the first ' + P.baseN + ' words through surprises at each step of the surprise ladder' + (sm.through.n ? ' (' + sm.toBase + ' to go at your current step)' : '') +
      '. Each word is judged against what the plan expected without the surprise, so the difficulty you play at cancels out.'));
    else {
      var w = sm.wins.filter(function (x) { return x && typeof x.g === 'number'; }).slice(-1)[0];
      kids.push(el('p', { class: 'g-note', 'data-comp-base': 'set' }, (w ? 'Your last window of ' + P.winN + ' words: surprises cost you ' + pts(w.g) + ' points of accuracy ' + (w.g >= 0 ? 'less' : 'more') + ' than when you first met them at the same steps (90 % band: ± ' + pts((P.band || 1.645) * w.se) + '). ' : '') +
        'Next window in ' + sm.toWindow + ' words. A mark needs two windows, one right after the other, whose careful reading beats your start.'));
    }
    if (sm.marks.length) kids.push(el('ul', { class: 'g-also', 'data-comp-marks': String(sm.marks.length) }, sm.marks.slice().reverse().slice(0, 12).map(function (m) {
      return el('li', null, [el('span', null, [el('span', { class: 'g-vname' }, m.name), el('span', { class: 'g-vdesc' }, m.text)]), el('span', { class: 'g-vval' }, G.ui.dateText(m.at))]);
    })));
    else kids.push(el('p', { class: 'g-note', 'data-comp-marks': '0' }, 'No composure marks yet. A counted pressure run that reaches your target is one; so are windows that beat your start.'));
    if (st.on) kids.push(el('p', { class: 'g-note' }, ['Pressure runs: ' + st.runs + ' counted, ' + st.passes + ' passed. ', el('a', { href: '#pressure', class: 'g-link', 'data-go': 'pressure' }, 'Pressure run')]));
    var pool = st.on && G.season.pool ? G.season.pool(G.core.rec(), G.core.now()) : null;
    if (pool) kids.push(el('p', { class: 'g-note', 'data-comp-pool': '' }, pool.text));
    kids.push(el('p', { class: 'g-note' }, 'Composure marks describe your training. Whether it carries over to surprises you never trained is for the Lab’s Through check to show.'));
    return el('section', { 'data-progress-comp': '' }, kids);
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
      compBlock(),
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
