/* ES.ui.w — small shared pieces for the shell's screens: the weekly ring (4–5 sessions a week, PLAN's dose, or the
   player's own weekly plan once set in the game, 1.1 C5; a new week simply starts a new ring, and nothing is ever lost
   or warned about), the after-set glyph row, the page
   header and footer with the permanent Chimera link, and dial-value formatting. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var RING_SEGMENTS = 5, GOOD_RHYTHM = [4, 5];   // one number for the ring, the guide and PLAN.md (RV C29)

  /** One definition of a session everywhere: the game's sitting rule when it is there (a set with an answer, not
      partial, not fixed: daily, weekly, yardstick); else at least one answered trial (round 2). */
  function counts(s) {
    if (!s) return false;
    // FRESH-B M6, RV11-play P18 (fix3-game): a sitting counts when one of its sets has an answer, is not partial and is
    // not a fixed set; the game's rhythm.sitting(s) says so, so the ring, the plan line and the game always agree
    var R = ES.game && ES.game.rhythm;
    // (a demo session, counted only while the voice exercises are not installed, keeps the shell's own rule)
    if (R && typeof R.sitting === 'function' && !s.demo) { try { return !!R.sitting(s); } catch (e) { /* the shell's own rule below */ } }
    if (typeof s.answered === 'number') return s.answered >= 1;
    return (s.sets || []).some(function (x) { return x && (x.n | 0) >= 1; });
  }
  function sessionsThisWeek() {
    var log = ES.core.store.peek('log'), wk = U.weekKey(), real = ES.ui.session.realAvailable();
    return (log.sessions || []).filter(function (s) { return U.weekKey(s.start) === wk && (!s.demo || !real) && counts(s); }).length;
  }
  /** Sessions this week with answered trials that the week does not count (every set ended before halfway, or a fixed
      set alone: the Daily minute, the weekly night out, a yardstick), for the line that says why (FRESH-C 6). */
  function uncountedThisWeek() {
    var log = ES.core.store.peek('log'), wk = U.weekKey(), real = ES.ui.session.realAvailable();
    return (log.sessions || []).filter(function (s) {
      var answered = typeof s.answered === 'number' ? s.answered >= 1 : (s.sets || []).some(function (x) { return x && (x.n | 0) >= 1; });
      return U.weekKey(s.start) === wk && (!s.demo || !real) && answered && !counts(s);
    }).length;
  }
  function sessionsToday() {
    var log = ES.core.store.peek('log'), d = U.dayKey(), real = ES.ui.session.realAvailable();
    return (log.sessions || []).filter(function (s) { return U.dayKey(s.start) === d && (!s.demo || !real) && counts(s); }).length;
  }
  /** The player's own weekly plan when they set one in the game (plan C5: ES.game.rhythm.status() → {n, set}), so the
      card and the game never disagree (requests 2026-12-03 19:19 UTC); null without one (the 4–5 rhythm). */
  function weekPlan() {
    var R = ES.game && ES.game.rhythm;
    try { var s = R && typeof R.status === 'function' ? R.status() : null; return s && s.set && s.n >= 1 && s.n <= 7 ? s.n : null; }
    catch (e) { return null; }
  }
  /** The weekly ring: five segments (or the plan's sittings and one more); the first four (the plan's) are the goal,
      the rest extra. */
  function weekRing(count, plan) {
    var goal = plan || GOOD_RHYTHM[0], segs = Math.max(RING_SEGMENTS, goal + 1);
    var r = 34, c = 2 * Math.PI * r, gap = 4, seg = c / segs - gap;
    var svg = U.svg('svg', { class: 'week-ring', viewBox: '0 0 88 88', role: 'img',
      'aria-label': U.plural(count, 'session') + ' this week; ' + (plan ? 'your plan is ' + plan : GOOD_RHYTHM[0] + ' to ' + GOOD_RHYTHM[1] + ' is a good rhythm') });
    for (var i = 0; i < segs; i++) {
      var on = i < count;
      svg.appendChild(U.svg('circle', { class: 'wr-seg' + (on ? ' is-on' : '') + (i >= goal ? ' is-extra' : ''), cx: 44, cy: 44, r: r,
        'stroke-dasharray': U.round(seg, 2) + ' ' + U.round(c - seg, 2), 'stroke-dashoffset': U.round(-(i * (seg + gap)) + c / 4, 2) }));
    }
    svg.appendChild(U.svg('text', { class: 'wr-num', x: 44, y: 50 }, count > segs ? segs + '+' : String(count)));
    return svg;
  }
  function weekCard() {
    var n = sessionsThisWeek(), p = weekPlan();
    var text = p ? (n === 0 ? 'A new week. Your plan: ' + U.plural(p, 'session') + '; any day works.'
      : n < p ? 'Your plan: ' + U.plural(p, 'session') + ' this week. Missed days cost nothing.'
      : n <= p + 1 ? 'Your plan for this week is met. Extra sessions are welcome, never needed.'
      : 'Beyond your plan this week. Sleep between sessions helps learning settle; extra sessions are never needed.')
      : n === 0 ? 'A new week. Four or five sessions make a good rhythm; any day works.'
      : n < GOOD_RHYTHM[0] ? 'Four or five sessions a week make a good rhythm. Missed days cost nothing.'
      : n <= GOOD_RHYTHM[1] ? 'You are in the good rhythm for this week. Extra sessions are welcome, never needed.'
      : 'Beyond the good rhythm this week. Sleep between sessions helps learning settle; extra sessions are never needed.';
    var why = uncountedThisWeek() ? 'A session counts once one of its sets is played at least halfway (fixed sets such as the Daily minute do not count here).' : '';
    return U.el('section', { class: 'card week', 'aria-label': 'This week', 'data-week-plan': p ? String(p) : '' }, [
      weekRing(n, p),
      U.el('div', { class: 'week-text' }, [U.el('h2', { class: 'h-small' }, 'This week · ' + U.plural(n, 'session')), U.el('p', { class: 'hint' }, text),
        why ? U.el('p', { class: 'hint week-why', 'data-week-why': '' }, why) : null])
    ]);
  }
  /** 1.3 K13: this week in one line (Home, Progress): "This week: 3 of 4 sessions". The goal is the player's own plan, else
      the good rhythm. No word about missed days. → text; done and goal as numbers in weekLine.of(). */
  function weekOf() { return { done: sessionsThisWeek(), goal: weekPlan() || GOOD_RHYTHM[0], own: !!weekPlan() }; }
  function weekLine() {
    var w = weekOf();
    return w.done > w.goal ? 'This week: ' + U.plural(w.done, 'session') + ' (' + (w.own ? 'your plan: ' + w.goal : 'a good rhythm is ' + GOOD_RHYTHM.join(' to ')) + ').'
      : 'This week: ' + w.done + ' of ' + w.goal + ' sessions' + (w.done === w.goal ? ', all done.' : '.');
  }
  weekLine.of = weekOf;
  /** ✓/✕ glyphs for the trials of a finished set (shown only after the set). */
  function glyphRow(results) {
    var t = tally(results);
    function kind(r) { var n = Math.max(1, r.slots | 0); return r.correct ? 'right' : n > 1 && (+r.prop || 0) > 0 ? 'partial' : 'wrong'; }
    // M4: a fast tap set aside is not scored: a plain dot, out of the counts (plan A7)
    var ol = U.el('ol', { class: 'glyph-row', 'aria-label': t.right + ' right, ' + (t.partial ? t.partial + ' partly right, ' : '') + (t.trials - t.right - t.partial) + ' wrong' +
      (t.aside ? ', ' + t.aside + ' set aside' : '') },
      results.map(function (r) {
        if (r.aside) return U.el('li', { class: 'is-aside', title: 'Set aside: faster than your own quickest answers' }, U.el('span', { class: 'glyph-dot', 'aria-hidden': 'true' }));
        var k = kind(r); return U.el('li', { class: 'is-' + k }, ES.ui.glyph(k));
      }));
    // FRESH-A L5: labelled, so a lone ✕ reads as a missed trial, not a close button
    return U.el('div', { class: 'glyph-wrap' }, [U.el('span', { class: 'glyph-lab', 'aria-hidden': 'true' }, results.length === 1 ? 'Your answer:' : 'Your answers:'), ol]);
  }
  function mark() {
    return U.svg('svg', { class: 'wordmark-mark', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, [
      U.svg('circle', { cx: 12, cy: 12, r: 10.5, class: 'wm-ring' }), U.svg('circle', { cx: 12, cy: 12, r: 6, class: 'wm-ring' }),
      U.svg('circle', { cx: 12, cy: 12, r: 2.2, class: 'wm-you' }), U.svg('circle', { cx: 16.2, cy: 7.8, r: 2.4, class: 'wm-target' })]);
  }
  /** Page header: wordmark (home link), optional back, Settings. */
  function header(opts) {
    opts = opts || {};
    return U.el('header', { class: 'page-head' }, [
      opts.back ? U.el('button', { type: 'button', class: 'btn btn-ghost btn-small head-back', 'data-back': '' }, '‹ Back') :
        U.el('a', { href: '#home', class: 'wordmark', 'aria-label': 'Earshot, home' }, [mark(), U.el('span', null, 'Earshot')]),
      opts.title ? U.el('span', { class: 'head-title' }, opts.title) : null,
      opts.settings === false ? null : U.el('a', { href: '#settings', class: 'head-link' }, 'Settings')
    ]);
  }
  /** The permanent Chimera link at the foot of every main screen. */
  function footer() {
    return U.el('footer', { class: 'page-foot' }, [ES.core.chimera.mark(), U.el('span', null, ['Built by the Chimera community on Discord · ',
      ES.core.chimera.linkEl('discord.gg/chmr', { where: 'footer' })])]);
  }
  function dialDef(exId, id) { var defs = (ES.engine.dials || {})[exId] || []; return defs.filter(function (d) { return d.id === id; })[0] || null; }
  /** Format a dial value for people: dB with a true minus, metres, ordinal level names. */
  /** The one level formatter (RV P3): an estimate or a level in the dial's own words. Ordinal levels are floored
      (a level fully reached) and clamped; past the hardest level the last level reads "(top)", never a raw number.
      Continuous values snap to the dial's step and clamp to its range, "(top)" past the hard end, and so does a value
      past what this build plays (a delivery limit, dials.js). The game reads it as ES.ui.fmt.level for its news and cards. */
  function fmtLevel(exId, id, x) {
    var d = typeof id === 'object' && id ? id : dialDef(exId, id);
    if (typeof x !== 'number' || !isFinite(x)) return '';
    if (!d) return U.fmtNum(x, 1);
    // past what this build plays (a delivery limit: Crowd never below 0 dB, R4) an estimate reads as that limit, "(top)":
    // Results showed a 1.0 estimate of −6 dB that 1.1 never plays (fix-2, lead's list C)
    var lim = null;
    try { var LM = ES.engine && ES.engine.limits; lim = LM && exId && typeof LM.hardAny === 'function' ? LM.hardAny(exId, d.id) : null; } catch (e) { lim = null; }
    if (typeof lim === 'number' && isFinite(lim) && d.dir * (x - lim) > 1e-9) { var at = fmtLevel(exId, d, lim); return /\(top\)$/.test(at) ? at : at + ' (top)'; }
    if (d.kind === 'ord') {
      var i = Math.floor(x + 1e-9), top = i > d.max, j = Math.max(d.min, Math.min(d.max, i));
      var lab = d.levels && d.levels[j] != null ? String(d.levels[j]) : String(j);
      return top ? lab + ' (top)' : lab;
    }
    var step = d.step || 0.5, v = Math.round(x / step) * step, hard = d.dir < 0 ? d.min : d.max;
    var past = d.dir < 0 ? v < d.min : v > d.max;
    v = Math.max(Math.min(d.min, d.max), Math.min(Math.max(d.min, d.max), v));
    var t = d.unit === 'dB' ? U.fmtDb(v) : d.unit === 'm' ? U.fmtM(v) : U.fmtNum(v, 1) + (d.unit ? ' ' + d.unit : '');
    return past && v === hard ? t + ' (top)' : t;
  }
  function dialText(exId, id, v) {
    var d = dialDef(exId, id);
    if (v && typeof v === 'object') { if (v.text) return String(v.text); v = v.value != null ? v.value : v.m; }
    if (typeof v !== 'number') return '';
    return (d && d.label ? d.label : id) + ': ' + fmtLevel(exId, d || id, v);
  }
  /** One count for a set's trials (RV P5): multi-answer trials count their answers, partly right ones are marked. */
  function tally(results) {
    var t = { trials: 0, right: 0, partial: 0, answers: 0, answersRight: 0, multi: false, aside: 0 };
    results.forEach(function (r) {
      if (r.aside) { t.aside++; return; }                  // M4: set aside, not scored (plan A7)
      t.trials++;
      var n = Math.max(1, r.slots | 0), got = Math.round((+r.prop || (r.correct ? 1 : 0)) * n);
      if (n > 1) t.multi = true;
      t.answers += n; t.answersRight += r.correct ? n : Math.min(got, n - 1);
      if (r.correct) t.right++; else if (n > 1 && got > 0) t.partial++;
    });
    return t;
  }
  function placeholderCard(text) { return U.el('p', { class: 'card placeholder-note' }, text); }

  ES.ui.fmt = { level: fmtLevel };
  /* FRESH-12 L11: keyboard hints ("keys 1–4", numbered keys, "pick") follow the input really used: a touch device can
     report a fine pointer, so once a finger (or pen) has touched the page this session the hints are for touch. */
  var touched = false;
  try {
    win.document.addEventListener('pointerdown', function (e) {
      if (touched || (e.pointerType !== 'touch' && e.pointerType !== 'pen')) return;
      touched = true; win.document.documentElement.classList.add('touch-used');
    }, true);
  } catch (e) { /* no document (tests) */ }
  /** True on a mouse-and-keyboard device that has not been touched this session. */
  ES.ui.fineInput = function () {
    if (touched) return false;
    try { return !!(win.matchMedia && win.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) { return false; }
  };
  ES.ui.w = { weekRing: weekRing, weekCard: weekCard, weekLine: weekLine, glyphRow: glyphRow, header: header, footer: footer, mark: mark, counts: counts, tally: tally, fmtLevel: fmtLevel,
    sessionsThisWeek: sessionsThisWeek, sessionsToday: sessionsToday, dialText: dialText, placeholderCard: placeholderCard,
    GOOD_RHYTHM: GOOD_RHYTHM };
})(window.ES, window);
