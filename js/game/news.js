/* ES.game.news — what is new after a set, ready to show (CONTRACTS-v1.3 §2.4, K15): at most LINES lines, the most telling
   first; and the high points that carry an invitation to Chimera (K19). Reads the raw news record.js keeps per set
   (record.newsFor); loads in Node.
   - news(index, sid) → {lines: [{kind, text, go?: {name, params, label}}], sure}. Order: a fixed set's own result (weekly,
     daily, yardstick, Wild Night, pressure run, morning check), new rungs with the level, a venue mastered, a venue
     opened, a line complete, a first, a composure mark, a new voice, the season, a venue's best. What the set held stands
     above the news (held.js) and is not said again. go is left out while a session runs: a link would strand it (FRESH-B D3).
   - news.session(sid) → {rungs: [{ex, id, name, words, text}], level: {from, to} | null, opened: [{id, name}]}: the session's
     new rungs, the hardest of each dial, for its last screen.
   - news.high(raw) → {title, text} | null: a high point of the set; record.js raises it on the `milestone` hook. Personal
     bests come through the shell's own `pb` hook.
   - news.invite.due(now) / .note(now): at most one invitation a day (record game.inv: when the last one showed). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var LINES = 3, NAMED = 2;

  function G() { return ES.game; }
  function K() { return ES.game.core; }
  function low(t) { t = String(t || ''); return t.charAt(0).toLowerCase() + t.slice(1); }
  function end(t) { t = String(t || '').trim(); return !t || /[.!?]$/.test(t) ? t : t + '.'; }
  function ticks(m) { return String(m || '').replace(/1/g, '✓').replace(/0/g, '✕'); }
  function running() { var S = ES.ui && ES.ui.session; try { return !!(S && typeof S.active === 'function' && S.active()); } catch (e) { return false; } }
  function isRung(m) { return m.kind === 'rung' || m.kind === 'trace'; }

  /** A rung inside a sentence: "8 m away", "“Across the room” (5 m away)". */
  function rungName(m) { return m.own ? '“' + m.name + '” (' + low(m.words) + ')' : low(m.words || m.name); }
  /** The hardest new rung of each dial, in the order they came. */
  function hardest(marks) {
    var by = {}, order = [];
    marks.filter(isRung).forEach(function (m) { var k = m.ex + '.' + m.dial; if (!by[k]) order.push(k); by[k] = m; });   // marks.check lists a dial's rungs easiest first
    return order.map(function (k) { return by[k]; });
  }
  function rungLine(marks, level) {
    var list = marks.filter(isRung), top = hardest(marks), lv = level && level.to !== level.from ? ' Level ' + level.from + ' → ' + level.to + '.' : '';
    if (!list.length) return '';
    var said = top.slice(0, NAMED).map(rungName).join('; ');
    if (list.length === 1) return 'New rung: ' + said + '.' + lv;
    return list.length + ' new rungs, up to: ' + said + (top.length > NAMED ? '; and more in Progress' : '') + '.' + lv;
  }

  function linesOf(n, live) {
    var out = [];
    function add(kind, text, name, params, label) {
      if (!text) return;
      var x = { kind: kind, text: end(text) };
      if (name && !live) x.go = { name: name, params: params || {}, label: label };
      out.push(x);
    }
    var w = n.weekly, d = n.daily, wn = n.wild;
    if (w) {
      if (w.practice) add('weekly', 'Weekly practice run: ' + ticks(w.marks) + '. Your card for the week stays as it was.');
      else add('weekly', 'Weekly Night Out, stop ' + (w.stop + 1) + ' of 4: ' + ticks(w.marks) + (w.complete ? '. Your card is ready' + (live ? ': it shows on the Weekly page after this session' : '') : ''),
        w.complete ? 'weekly' : null, { week: w.week }, 'See your card');
    }
    if (d) add('daily', (d.practice ? 'Daily minute, practice run: ' : 'Daily minute: ') + ticks(d.marks) + (d.ghost && d.ghost.text ? '. ' + d.ghost.text : ''));
    if (n.yard) add('yard', n.yard.text);
    if (wn) {
      if (wn.practice) add('wild', 'Wild Night, practice run: ' + ticks(wn.marks) + '. Your card for the week stays as it was.');
      else add('wild', 'Wild Night, stop ' + (wn.stop + 1) + ' of ' + (wn.stops || 3) + ': ' + ticks(wn.marks) + (wn.complete ? '. Your card is ready' + (live ? ': it shows on the Wild Night page after this session' : '') : ''),
        wn.complete ? 'wild' : null, { week: wn.week }, 'See your card');
    }
    if (n.pressure) add('pressure', n.pressure.text, 'pressure', {}, 'Your runs');
    (n.returns || []).forEach(function (r) { add('back', r.title + ': ' + r.text); });
    var marks = n.marks || [];
    add('rung', rungLine(marks, n.level), 'progress', {}, 'Your rungs');
    marks.filter(function (m) { return !isRung(m); }).forEach(function (m) { add('mastery', m.text, m.venue ? 'venue' : null, { id: m.venue }, 'See the venue'); });
    (n.opened || []).forEach(function (o) { add('open', o.text, 'venue', { id: o.id }, 'See ' + o.name); });
    (n.milestones || []).forEach(function (m) { add(m.kind === 'line' ? 'line' : 'cast', m.name + '. ' + m.text); });
    (n.firsts || []).forEach(function (f) { add('first', f.text); });
    var c = n.comp ? n.comp.lines : [];
    ['cmark', 'block'].forEach(function (k) { c.forEach(function (l) { if (l.kind === k) add(k, l.text, l.go || null, {}, 'Open the Lab'); }); });
    (n.lines || []).forEach(function (l) { add(l.kind, l.text); });
    (n.venueBest || []).forEach(function (b) { add('best', b.text); });
    c.forEach(function (l) { if (l.kind !== 'cmark' && l.kind !== 'block') add(l.kind, l.text); });
    return out;
  }
  function raw(index, sid) { return G().record ? G().record.newsFor(index, sid) : null; }
  function news(index, sid) {
    var n = raw(index, sid);
    return n ? { lines: linesOf(n, running()).slice(0, LINES), sure: n.sure || null } : { lines: [], sure: null };
  }

  /** The news of a whole session (sid: the running one by default). */
  function session(sid) {
    var S = ES.ui && ES.ui.session && ES.ui.session.state ? ES.ui.session.state() : null, all = [], lv = null, opened = [];
    sid = sid || (S && S.id) || 'x';
    var N = G().record ? G().record._news : {};
    Object.keys(N).filter(function (k) { return k.slice(0, k.lastIndexOf(':')) === String(sid); }).sort(function (a, b) { return +a.slice(a.lastIndexOf(':') + 1) - +b.slice(b.lastIndexOf(':') + 1); }).forEach(function (k) {
      var n = N[k];
      all = all.concat(n.marks || []);
      (n.opened || []).forEach(function (o) { opened.push({ id: o.id, name: o.name }); });
      if (n.level) lv = { from: lv ? lv.from : n.level.from, to: n.level.to };
    });
    var pick = hardest(all).concat(all.filter(function (m) { return !isRung(m); }));
    return { rungs: pick.map(function (m) { return { ex: m.ex, id: m.id, name: m.name, words: m.words || m.name, text: m.text }; }), count: all.length, level: lv, opened: opened };
  }

  /** The set's high point (K19): a rung with a name of its own, a level that passed a multiple of 10, a line of venues
      complete, the first Wild Night card. */
  function high(n) {
    if (!n) return null;
    var own = (n.marks || []).filter(function (m) { return m.own; }), lv = n.level, ten = lv ? Math.floor(lv.to / 10) * 10 : 0, line = (n.milestones || []).filter(function (m) { return m.kind === 'line'; })[0];
    var at = lv ? ' Earshot level ' + lv.to + '.' : '';
    if (own.length) { var m = own[own.length - 1]; return { title: 'New rung: ' + m.name, text: end(m.text) + at }; }
    if (lv && lv.to > lv.from && ten > lv.from) return { title: 'Earshot level ' + ten, text: 'You have shown ' + lv.to + ' rungs so far.' };
    if (line) return { title: line.name, text: line.text };
    if (n.wild && n.wild.complete && !n.wild.practice && n.wild.firstCard) {
      var r = G().wild.result(n.wild.week);
      return { title: 'Your first Wild Night card', text: r.right + ' of ' + r.n + ' right' + (r.events ? ', ' + G().composure.weatheredText(r.events) : '') + '.' };
    }
    return null;
  }
  var invite = {
    due: function (now) { var t = K().rec().inv; return !(typeof t === 'number' && t > 0) || G().marks.dayKey(t) !== G().marks.dayKey(now === undefined ? K().now() : now); },
    note: function (now) { K().update(function (r) { r.inv = now === undefined ? K().now() : now; }); }
  };

  news.LINES = LINES; news.lines = linesOf; news.session = session; news.high = high; news.invite = invite; news.rungLine = rungLine;
  ES.game.news = news;
})(typeof window !== 'undefined' ? window : globalThis);
