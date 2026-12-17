/* ES.lab.ui (1.2) — the Lab's new screen parts (PLAN-v1.2 F1–F4; §5 Interface: a recovery meter in dB with its band):
   - recoverySection(): "Finding the voice again" on the Lab overview: the Through check's plan (its own due card, paced
     by the surprise dose blocks), the recovery meter from training (after surprises; after scene changes), the change
     since the first two weeks, the first surprise of a session apart, and accuracy by time since the event with each
     bin pulled toward its expectation (per-player shrinkage). A number is said only when its likely range clears zero
     (R19 §5.3); before that, how many words after surprises are in.
   - throughDue(): the Through card for Home and the overview. report12(id, s): notes for Through, New places and Story
     through surprises on their report screens.
   Nothing here moves: the bars are drawn once per render. Every number comes from ES.lab.recovery / ES.lab.records.
   MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var W = L.ui = L.ui || {};
  function U() { return ES.core.util; }
  function db(x) { return U().fmtDb ? U().fmtDb(x) : (Math.round(x * 10) / 10) + ' dB'; }
  function dbAbs(x) { return (Math.round(Math.abs(x) * 10) / 10) + ' dB'; }
  function pct(x) { return x == null ? '–' : Math.round(100 * x) + ' %'; }

  /** The Through plan as a card (due) or a line (next); null when the check is not open. */
  W.throughDue = function (state) {
    var u = U(), t = null;
    try { t = L.schedule.through(state || L.records.state()); } catch (e) { t = null; }
    if (!t) return null;
    if (t.due) {
      var d = t.due;
      return u.el('section', { class: 'card lab-due', 'data-lab-due': 'through' }, [
        u.el('p', { class: 'eyebrow mono' }, d.title + ' · about ' + Math.round(d.minutes) + ' min'),
        u.el('ul', { class: 'lab-items' }, d.items.map(function (it, k) {
          return u.el('li', { 'data-lab-due-item': 'through:' + k }, [u.el('span', { class: 'lab-item-name' }, 'Through'),
            u.el('span', { class: 'lab-item-meta' }, (it.role === 'practice' ? 'practice · ' : 'measured run · ') + it.minutes + ' min')]);
        })),
        u.el('p', { class: 'hint' }, d.note + ' Never required; training goes on either way.'),
        ES.ui.button('Start the Through check', { kind: 'primary', wide: true, attrs: { 'data-lab-start-through': '' }, onClick: function () {
          if (ES.ui.sound && ES.ui.sound.unlock) { try { ES.ui.sound.unlock(); } catch (e) { /* ignore */ } }
          L.runner.start(d.items, 'through');
        } })]);
    }
    return t.next ? u.el('p', { class: 'hint', 'data-lab-through-next': '' }, t.next.text) : null;
  };

  function curveEl(curve) {
    var u = U(), rows = (curve || []).filter(function (c) { return c && c.n; });
    if (!rows.length) return null;
    var NAME = { during: 'during', clear: 'no surprise near' };
    return u.el('div', { class: 'lab-curve', role: 'table', 'aria-label': 'Words caught by time after a surprise', 'data-lab-curve': '' }, [
      u.el('div', { class: 'lab-curve-row lab-curve-head', role: 'row' }, [u.el('span', { role: 'columnheader' }, 'Time after'), u.el('span', { role: 'columnheader' }, 'Caught'),
        u.el('span', { role: 'columnheader', class: 'num' }, 'Words')])].concat(rows.map(function (c) {
      var acc = c.shrunk != null ? c.shrunk : c.acc, exp = c.exp;
      return u.el('div', { class: 'lab-curve-row', role: 'row', 'data-bin': String(c.bin) }, [
        u.el('span', { role: 'cell' }, NAME[c.bin] || String(c.bin).replace(/–\s*s$/, '+ s')),
        u.el('span', { role: 'cell', class: 'lab-curve-bar' }, [
          u.el('span', { class: 'lab-curve-fill', style: { width: Math.round(100 * Math.max(0, Math.min(1, acc || 0))) + '%' } }),
          exp != null ? u.el('span', { class: 'lab-curve-exp', style: { left: Math.round(100 * Math.max(0, Math.min(1, exp))) + '%' }, title: 'expected ' + pct(exp) }) : null,
          u.el('span', { class: 'lab-curve-val mono' }, pct(acc) + (exp != null ? ' · expected ' + pct(exp) : ''))]),
        u.el('span', { role: 'cell', class: 'num mono' }, String(c.n))]);
    })));
  }
  /** "K of N right, where your plan expected about E without one": the honest counts behind the meter (RV12-science H1). */
  function countText(c) {
    if (!c || !c.n) return null;
    return c.k + ' of ' + c.n + ' right, where your plan expected about ' + Math.round(c.exp) + ' without one';
  }
  function meterCard(m, title, what) {
    var u = U();
    if (!m || !m.events) return null;
    var now = m.now, show = now && now.show, kids = [], cnt = now ? countText(now.counts) : null;
    kids.push(u.el('p', { class: 'eyebrow mono' }, title));
    if (m.engine === false) kids.push(u.el('p', { class: 'hint' }, 'This build cannot estimate it yet.'));
    else if (show) {
      kids.push(u.el('p', { class: 'lab-meter-val' }, [u.el('span', { class: 'lab-big mono', 'data-lab-meter-value': m.source }, db(now.costDb)),
        u.el('span', { class: 'hint' }, 'recovery cost · likely range ' + db(now.lo) + ' to ' + db(now.hi))]));
      kids.push(u.el('p', null, 'Words right after ' + what + ' were as hard as if the voice were about ' + dbAbs(now.costDb) + (now.costDb >= 0 ? ' quieter' : ' louder') + ' than without one: ' + (cnt || 'from ' + U().plural(now.n, 'word')) + '.'));
    } else {
      kids.push(u.el('p', { class: 'lab-meter-val' }, [u.el('span', { class: 'lab-big mono', 'data-lab-meter-value': m.source }, 'measuring')]));
      kids.push(u.el('p', { 'data-lab-meter-counts': '' }, (m.words ? (cnt ? 'Words that started just after ' + what + ', over ' + U().plural(m.events, 'trial') + ': ' + cnt + '.' : U().plural(m.words, 'word') + ' started just after ' + what + ' so far, over ' + U().plural(m.events, 'trial') + '.')
        : 'No word has started just after ' + what + ' yet, over ' + U().plural(m.events, 'trial') + '.') + ' A number shows once its likely range clears zero.' +
        (m.source === 'events' ? ' Most of these words come from gentler surprises, which end just before a word that counts.' : '')));
    }
    // the change in plain words: d > 0 = the cost shrank; ranges are said as "smaller" or "larger" by so many dB
    var c = m.change, num = function (x) { return (Math.round(Math.abs(x) * 10) / 10) + '\u00a0dB'; };
    var range = function (lo, hi) { return lo >= 0 ? num(lo) + ' to ' + num(hi) + ' smaller' : hi <= 0 ? num(-hi) + ' to ' + num(-lo) + ' larger' : 'from ' + num(-lo) + ' larger to ' + num(hi) + ' smaller'; };
    if (c && c.verdict === 'smaller') kids.push(u.el('p', { 'data-lab-meter-change': 'smaller' }, [ES.ui.glyph ? ES.ui.glyph('right') : null, ' Smaller than in your first two weeks by ' + dbAbs(c.d) + ' (likely ' + range(c.lo, c.hi) + ').']));
    else if (c && c.verdict === 'larger') kids.push(u.el('p', { 'data-lab-meter-change': 'larger' }, 'Larger than in your first two weeks by ' + dbAbs(c.d) + ' (likely ' + range(c.lo, c.hi) + '). Tiredness, a new setup or harder surprises can do this; it is a reading, not a verdict on you.'));
    else if (c && c.verdict === 'unclear') kids.push(u.el('p', { class: 'hint', 'data-lab-meter-change': 'unclear' }, (c.lo > 0 || c.hi < 0
      ? 'Possibly ' + (c.lo > 0 ? 'smaller' : 'larger') + ' than in your first two weeks (likely ' + range(c.lo, c.hi) + '); a change counts once it holds on the careful side two weeks running.'
      : 'No clear change since your first two weeks (likely ' + range(c.lo, c.hi) + ').')));
    else if (c && c.verdict === 'pooled') {
      // RV12-science H1: one player's words are counted honestly; the change itself is read from pooled files
      var f1 = m.first && countText(m.first.counts), f2 = m.latest && countText(m.latest.counts);
      kids.push(u.el('p', { class: 'hint', 'data-lab-meter-change': 'pooled' }, (f1 && f2 ? 'Your first two weeks: ' + f1 + '. Your latest two weeks: ' + f2 + '. ' : '') +
        'Pooled files from many players show how this cost changes, and yours joins them when you export (Lab › Export); ' + (c.why ? c.why.charAt(0).toLowerCase() + c.why.slice(1) : '')));
    }
    else if (show) kids.push(u.el('p', { class: 'hint', 'data-lab-meter-change': 'early' }, (c && c.why) || 'The change since your first two weeks is compared once both periods hold words after surprises.'));
    if (m.firstEvent && m.firstEvent.show && m.source === 'events') kids.push(u.el('p', { class: 'hint' }, 'The first surprise of a session: ' + db(m.firstEvent.costDb) + ' (likely range ' + db(m.firstEvent.lo) + ' to ' + db(m.firstEvent.hi) + '), shown apart: it is usually the largest.'));
    var cv = curveEl(m.curve);
    if (cv) kids.push(u.el('details', { class: 'lab-details' }, [u.el('summary', null, 'Words caught by time after ' + what), cv,
      u.el('p', { class: 'hint' }, 'Each bar is pulled a little toward what your plan expected (about ten words’ worth), so a bin with few words does not swing. The mark shows the expectation.')]));
    return u.el('div', { class: 'card lab-meter', 'data-lab-meter': m.source }, kids);
  }

  /** The overview section, or null when there is nothing to show (Surprises off, no scene changes yet, no Through runs). */
  W.recoverySection = function (state) {
    var u = U(), R = L.recovery, ev = null, ch = null, st = state || L.records.state(), s = L.surprise ? L.surprise() : { on: false };
    try { var rows = R ? R.rows() : []; ev = R ? R.meter(rows, { source: 'events' }) : null; ch = R ? R.meter(rows, { source: 'changes' }) : null; } catch (e) { ev = ch = null; }
    var hasThrough = (st.runs || []).some(function (r) { return r && r.probe === 'through'; });
    var due = W.throughDue(st), evCard = meterCard(ev, 'After surprises · in training', 'a surprise'), chCard = meterCard(ch, 'After the scene changes · in training', 'a change in the scene');
    if (!due && !evCard && !chCard && !hasThrough && !s.on) return null;
    return u.el('section', { class: 'lab-sec', 'aria-labelledby': 'lab-rec', 'data-lab-recovery': '' }, [
      u.el('h2', { class: 'h-small', id: 'lab-rec' }, 'Finding the voice again'),
      due, evCard, chCard,
      !s.on && !evCard ? u.el('p', { class: 'hint', 'data-lab-surprises-off': '' }, 'Surprises are off. Switch them on in Settings › Surprises to add sudden sounds to training, the Through check-in and a recovery meter for them.') : null,
      u.el('p', { class: 'hint' }, 'The meter compares each word after a surprise with what you catch without one, at the same setting. The Through check-in uses sounds you never train with, so it tests whether finding the voice again carries over.')]);
  };

  /** Report notes for the 1.2 probes (null for the others). */
  W.report12 = function (id, s) {
    var u = U(), notes = [], last = s && s.last, x = last && last.extra;
    if (id === 'through') {
      if (x && typeof x.ev === 'number') notes.push('Latest run: with a sudden sound you followed the voice at ' + db(x.ev) + ', without one at ' + db(x.none) + ' (the voice against the other voice); the result is the difference.' +
        (typeof x.beforeEv === 'number' && typeof x.beforeNone === 'number' ? ' Words said before the sound: ' + pct(x.beforeEv) + ' caught, against ' + pct(x.beforeNone) + ' in the same places without one.' : ''));
      var late = (s.runs || []).filter(function (r) { return r.extra && r.extra.block && (r.extra.block.n || r.extra.block.k); })[0];
      if (late && (s.runs || []).indexOf(late) < 3) notes.push('Part of your baseline came after sessions with surprises had started, so it may already include some of their effect.');
      notes.push('Its sudden sounds (a bark, a bell, a phone-like chirp, and for some players one more kind) never come in training, half of its sentences have one, and none is announced: the rate and the sounds differ from training on purpose, so expecting them cannot pass for the skill. Each sound ends just before the word it precedes, so the words that count are never under it.');
      notes.push('One run is a rough reading. The runs after each block of days with surprises build your trend, and pooled files from many players show the average change.');
      var m = null;
      try { m = L.recovery.now({ source: 'events' }); } catch (e) { m = null; }
      var card = meterCard(m, 'After surprises · in training', 'a surprise');
      return u.el('div', null, [u.el('section', { class: 'lab-sec', 'data-lab-report12': id }, [u.el('h2', { class: 'h-small' }, 'About this check-in'), u.el('ul', { class: 'plain' }, notes.map(function (n) { return u.el('li', null, n); }))]),
        card ? u.el('section', { class: 'lab-sec' }, [u.el('h2', { class: 'h-small' }, 'The same skill in training'), card]) : null]);
    }
    if (id === 'newplace') {
      var rows = (s && s.runs) || [];
      if (!rows.length) return null;
      return u.el('section', { class: 'lab-sec', 'data-lab-report12': id }, [u.el('h2', { class: 'h-small' }, 'Your new places'),
        u.el('table', { class: 'lab-table' }, [u.el('thead', null, u.el('tr', null, ['Place', 'First → last', 'Change (likely range)'].map(function (h) { return u.el('th', { scope: 'col' }, h); }))),
          u.el('tbody', null, rows.map(function (r) {
            var e = r.extra || {}, p = (L.places(L.heldSeed()) || []).filter(function (q) { return q.id === e.place; })[0];
            return u.el('tr', null, [u.el('td', null, p ? p.label : (e.kind || 'a place')), u.el('td', { class: 'num' }, Math.round(e.first || 0) + ' → ' + Math.round(e.last || 0) + ' %'),
              // RV12-science M5: a verdict under the claim rule or "no change seen", always with the likely range
              u.el('td', { class: 'num', 'data-lab-place-verdict': L.placeVerdict ? L.placeVerdict(r.est).verdict : 'none' }, L.exporter.showRun('newplace', r) + ' (' + L.exporter.rangeText('newplace', r).replace(/^likely /, '') + ')')]);
          }))]),
        u.el('p', { class: 'hint' }, 'Each check uses a different place your training keeps aside for it, so every place is new when you meet it. A change counts once its careful side clears zero; until then the table says no change seen and gives the likely range. Different players keep different places aside, which lets pooled data tell a hard place from an untrained one.')]);
    }
    if (id === 'storyev') {
      var v = s && s.trend ? s.trend.verdict : 'none';
      return u.el('section', { class: 'lab-sec', 'data-lab-report12': id }, [u.el('h2', { class: 'h-small' }, 'A no-harm check'),
        u.el('p', null, v === 'lower' ? 'Below your baseline: tiredness or a hard week can do this; if it repeats, Soft surprises or fewer kinds may suit you better (Settings › Surprises).'
          : s && s.trend && s.trend.ok ? 'No harm seen: taking in a passage with sudden sounds has not dropped below your start.' : 'Its first run sets your starting point; the next ones show whether that holds.'),
        u.el('p', { class: 'hint' }, 'In one study, 60 adults heard a lecture with a remark cutting in about every 11 seconds and understood it as well as without (85 % against 83 % right): with a whole passage people bounce back fast. So this check is not where gains show; it checks that surprise training costs nothing here.')]);
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
