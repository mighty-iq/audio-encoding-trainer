/* Screen 'progress' — what you have shown (1.3 plan S4, S5, S7; CONTRACTS-v1.3 §2.4, §2.6): the level in one line with the
   rule behind a tap, then one exercise at a time: its ladders (each rung a step: shown, next, still ahead), "Aim at it"
   for the next one, every rung with its own Aim behind a tap, "Hear the difference" where the player has clearly moved,
   and the levels over time folded. Below, folded: milestones, yardsticks, composure (1.2 C4) and the weekly nights.
   Values come from js/game/marks.js, held.js and words.js; the charts (js/game/ui.js levelChart) show the engine's estimate
   after each session's last set of an exercise, never on one chart with Lab results: only the Lab says what carried over.
   Params: {ex} opens on that exercise. Folded parts are built when they open. */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  function low(t) { t = String(t || ''); return /^[A-Z][a-z]/.test(t) || /^A /.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function report(where, e) { if (win.console) console.error('[progress ' + where + ']', e); if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'progress', msg: where + ': ' + String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) }); }
  function name(ex) { return G.venues.exName(ex); }

  function logRec() { try { return ES.core.store.peek('log'); } catch (e) { return { sessions: [] }; } }
  /** A folded part, built when it first opens. build() → element or null. */
  function fold(title, attr, build, open) {
    var box = el('div', { class: 'g-fold-body' }), made = false, d = el('details', { class: 'g-fold' }, [el('summary', null, title), box]);
    d.setAttribute(attr, '');
    function make() { if (made) return; made = true; try { var x = build(); if (x) box.appendChild(x); } catch (e) { report(attr, e); } }
    d.addEventListener('toggle', function () { if (d.open) make(); });
    if (open) { d.open = true; make(); }
    return d;
  }

  // ---- the level
  function levelBlock(r) {
    var lv = G.marks.level(r), old = G.marks.oldMarks(r), w = ES.ui.w;
    return el('section', { class: 'g-levelhead', 'data-level-card': lv.level }, [
      el('h1', { class: 'g-level' }, [el('span', { class: 'g-level-lab' }, 'Your level'), ' ', el('span', { class: 'g-level-num' }, String(lv.level))]),
      el('p', { class: 'g-level-say' }, lv.level ? 'You have shown ' + U().plural(lv.level, 'rung') + ' so far.' + (w && w.weekLine ? ' ' + w.weekLine() : '') : 'A rung is a step you have shown you can hear. Your first ones come within a few sets.'),
      fold('How this is counted', 'data-level-rule', function () {
        return el('div', null, [el('p', { class: 'g-note' }, G.marks.ruleText()),
          el('p', { class: 'g-note' }, 'It says what you have shown in the exercises. What carries over to sounds you never trained is for the Lab’s check-ins to show.'),
          // RV11b-C8: a record from a test build of 1.1 keeps its earlier marks, which this level does not count
          old ? el('p', { class: 'g-note', 'data-old-marks': old }, U().plural(old, 'entry', 'entries') + ' from a test build of 1.1 ' + (old === 1 ? 'stays' : 'stay') + ' in your record and ' + (old === 1 ? 'counts' : 'count') + ' toward nothing.') : null]);
      })]);
  }

  // ---- one exercise
  /** The ladders of an exercise as this screen shows them; Seek's Trace, whose rungs are its levels, comes first. */
  function laddersOf(ex, r) {
    var L = G.marks.ladders(ex, r);
    if (ex !== 'seek') return L;
    var got = {}, next = null;
    G.marks.tally(r).forEach(function (x) { if (x.kind === 'trace') got[x.at] = x.c; });
    var rungs = G.marks.TRACE.map(function (at) {
      var t = G.words.rung('seek', 'ceil', at), o = { id: 'ceil@' + at, at: at, name: t.name, words: t.name, text: t.text, shown: got[at] || 0 };
      if (!o.shown && !next) next = o;
      return o;
    });
    return [{ dial: 'ceil', label: 'Trace', rungs: rungs, next: next, playable: true, noAim: true }].concat(L);
  }
  function top(l) { var t = null; l.rungs.forEach(function (x) { if (x.shown) t = x; }); return t; }
  function shownN(l) { return l.rungs.filter(function (x) { return x.shown; }).length; }
  function steps(l) {
    var n = l.rungs.length;
    return el('span', { class: 'g-steps', 'aria-hidden': 'true' }, l.rungs.map(function (x, i) {
      return el('i', { class: x.shown ? 'is-on' : x === l.next ? 'is-next' : '', style: 'height:' + Math.round(8 + 18 * (n > 1 ? i / (n - 1) : 1)) + 'px' });
    }));
  }
  function canAim(ex, l, at) { return l.noAim ? { ok: false, why: 'seek' } : G.marks.aimAt(ex, l.dial, at); }
  function aim(ex, l, at) {
    var X = ES.ui.exercises;
    if (X && typeof X.aim === 'function') { X.aim(ex, l.dial, at); return; }
    var a = canAim(ex, l, at);
    if (!a.ok || !a.set) { ES.ui.toast(G.marks.whyText(a.why)); return; }
    G.ui.startPlan({ sets: [a.set] });
  }
  function aimButton(ex, l, rg, label) {
    return ES.ui.button(label, { small: true, attrs: { 'data-aim': ex + '.' + l.dial + '@' + rg.at, 'aria-label': 'Aim at ' + low(rg.words) + ' in ' + name(ex) }, onClick: function () { aim(ex, l, rg.at); } });
  }
  function ladderRow(ex, l) {
    var t = top(l), n = shownN(l), nx = l.next, a = nx ? canAim(ex, l, nx.at) : null;
    return el('li', { class: 'g-ladder', 'data-ladder': ex + '.' + l.dial, 'data-shown': String(n) }, [
      el('button', { type: 'button', class: 'g-ladder-top', 'aria-label': l.label + ': ' + n + ' of ' + l.rungs.length + ' rungs shown. See every rung.', on: { click: function () { rungSheet(ex, l); } } }, [
        el('span', { class: 'g-vname' }, l.label), el('span', { class: 'g-ladder-n' }, n + ' of ' + l.rungs.length), steps(l)]),
      el('div', { class: 'g-ladder-say' }, [
        el('p', null, [t ? el('span', { class: 'g-ladder-got' }, cap(G.words.atLeast(ex, l.dial, t.at))) : null,
          nx ? el('span', { class: 'g-ladder-next' }, 'Next: ' + low(nx.words)) : el('span', { class: 'g-ladder-next' }, 'Every rung shown')]),
        a && a.ok ? aimButton(ex, l, nx, 'Aim at it') : null])]);
  }
  /** Every rung of a ladder: when it was shown, or Aim where a set can be aimed at it, and why not where it cannot. */
  function rungSheet(ex, l) {
    var h = ES.ui.sheet({ title: name(ex) + ' · ' + l.label, cls: 'sheet-rungs', body: function (b) {
      var why = {}, list = el('ul', { class: 'g-also', 'data-rungs': ex + '.' + l.dial }), any = false;
      l.rungs.forEach(function (rg) {
        var a = rg.shown ? null : canAim(ex, l, rg.at), btn = null;
        if (a && a.ok) { any = true; btn = ES.ui.button('Aim', { small: true, attrs: { 'data-aim': ex + '.' + l.dial + '@' + rg.at, 'aria-label': 'Aim at ' + low(rg.words) }, onClick: function () { h.close('aim'); aim(ex, l, rg.at); } }); }
        else if (a) why[a.why] = 1;
        list.appendChild(el('li', { class: rg.shown ? 'is-shown' : '' }, [el('span', { class: 'g-vname' }, cap(rg.words)), btn || el('span', { class: 'g-vval' }, rg.shown ? '✓ ' + G.ui.dateText(rg.shown) : a.why === 'hard' ? 'later' : '')]));
      });
      b.appendChild(list);
      if (any) b.appendChild(el('p', { class: 'g-note' }, 'Aim plays one set at exactly that step. It trains like any other set, and the rung counts by the same rule.'));
      Object.keys(why).forEach(function (w) { b.appendChild(el('p', { class: 'g-note', 'data-aim-why': w }, G.marks.whyText(w))); });
    }, actions: [{ label: 'Close', kind: 'primary', value: 'close' }] });
    return h;
  }

  // ---- S5: hear the difference
  var playing = null;
  function stopSound() { if (playing) { var p = playing; playing = null; try { p.stop(); } catch (e) { /* ended */ } } }
  /** One sentence at both settings (the same words: the same seed), or null when the build has no such pair. */
  function pairOf(ex, c) {
    var F = ES.engine && ES.engine.flow, hp = G.core.headphones();
    if (!F || typeof F.example !== 'function') return null;
    for (var i = 0; i < 4; i++) {
      var o = { seed: 'difference:' + ex + ':' + G.marks.dayKey(G.core.now()) + ':' + i, headphones: hp };
      var a = F.example(ex, Object.assign({ dials: c.first.dials }, o)), b = F.example(ex, Object.assign({ dials: c.now.dials }, o));
      if (a && b && a.text && a.text === b.text) return { first: a, now: b, text: a.text };
    }
    return null;
  }
  function differenceBlock(ex, r) {
    var c = null, pair = null, TA = ES.ui.trialAudio, tok = 0;
    try { c = G.contrast(ex, { rec: r }); pair = c && TA ? pairOf(ex, c) : null; } catch (e) { report('difference', e); }
    if (!pair) return null;
    var status = el('p', { class: 'g-note', role: 'status', 'data-difference-status': '' }, 'One sentence, twice: at your first level and at the hardest rung you have shown.'), btns = [];
    function lock(on) { btns.forEach(function (b) { b.disabled = on; }); }
    function play(which) {
      var my = ++tok, x = pair[which];
      ES.ui.sound.unlock(); stopSound(); lock(true); status.textContent = 'Getting the sound ready…';
      var P = ES.engine.packs, L = ES.core.loader, names = P && P.packsOf ? P.packsOf([{ audio: x.audio }]) : [];
      Promise.resolve(L && names.length ? L.ensure(names) : null).then(function () { return TA.renderSpec({ seed: x.seed }, x.audio); }).then(function (buf) {
        if (my !== tok || !status.isConnected) return;
        status.textContent = which === 'first' ? 'Playing your first level…' : 'Playing your level now…';
        playing = TA.play(buf);
        return playing.ended.then(function (q) {
          if (my !== tok) return;
          playing = null; lock(false);
          status.textContent = q && q.silent ? 'No sound came through. Check the volume, then try again.' : 'It said: “' + pair.text + '”';
        });
      }).catch(function (e) { report('difference sound', e); if (my === tok) { lock(false); status.textContent = 'This sound could not be loaded. Check the connection, then try again.'; } });
    }
    btns = [['first', 'First'], ['now', 'Now']].map(function (x) {
      return ES.ui.button([el('span', { class: 'g-diff-lab' }, x[1]), el('span', { class: 'g-diff-val' }, cap(c[x[0]].text))], { attrs: { 'data-difference': x[0], 'aria-label': 'Play ' + x[1].toLowerCase() + ': ' + c[x[0]].text }, onClick: function () { play(x[0]); } });
    });
    return el('section', { class: 'card g-diff', 'data-difference-card': ex }, [el('h3', { class: 'h-small' }, 'Hear the difference'), el('div', { class: 'g-diff-row' }, btns), status]);
  }

  // ---- over time
  function charts(ex) {
    var byCk = G.milestones.series(logRec())[ex] || {}, out = [], hpNote = null;
    Object.keys(byCk).sort(function (a, b) { return a.length - b.length; }).forEach(function (ck) {
      var hp = ck.indexOf('@hp') > 0, dials = byCk[ck];
      (ES.engine.dials[ex] || []).forEach(function (d) {
        var pts = dials[d.id];
        if (!pts || pts.length < 2) return;
        var best = G.milestones.bestOf(ex, d.id, pts), last = pts[pts.length - 1];          // null: too few answers behind it (C-15)
        out.push(G.ui.levelChart({ ex: ex, dial: d.id, points: pts, title: d.label + (hp ? ' (headphones)' : ''),
          sub: 'Now ' + G.core.levelText(ex, d, last.y) + (typeof best === 'number' ? ' · best ' + G.core.levelText(ex, d, best) : '') + ' · ' + pts.length + ' sessions' }));
      });
      if (hp) hpNote = el('p', { class: 'g-note' }, 'With headphones, Crowd keeps its own levels: voices from different directions make it easier.');
    });
    var t = ex === 'seek' ? G.marks.traceMeter() : null, f = function (x) { return G.core.num(x, 2) + '\u00a0m'; }, tr = t ? el('p', { class: 'g-note', 'data-trace-meter': '' },
      'Trace: ' + (t.recent !== null ? 'on average ' + f(t.recent) + ' from the path on your last ' + U().plural(t.recentN, 'board') : U().plural(t.boards, 'board') + ' so far') +
      (t.yardN >= 2 ? '; yardstick boards: first ' + f(t.yardFirst) + ', now ' + f(t.yardNow) : '') + '. The voice is at ' + G.core.fmtDb(t.ceil) + ' on the path now. Closer is better.') : null;
    if (!out.length) return el('div', null, [tr, el('p', { class: 'g-note', 'data-progress-empty': '' }, 'Your levels appear here after two sessions with ' + name(ex) + '.')]);
    return el('div', { 'data-progress-ex': ex }, [tr, el('p', { class: 'g-note' }, 'The level where about 7 in 10 of your answers go right, session by session. Higher is harder; the shade shows how sure the app is.'), el('div', { class: 'g-charts' }, out), hpNote]);
  }
  /** The dials of an exercise nobody has touched yet stay in one line: seven ladders of Strange voices would fill the screen. */
  function exPanel(ex, r) {
    var L = laddersOf(ex, r), n = L.reduce(function (a, l) { return a + shownN(l); }, 0);
    return el('section', { class: 'g-exp', 'data-progress-panel': ex, 'aria-label': name(ex) }, [
      el('h2', { class: 'g-sec' }, [name(ex), el('span', { class: 'g-exp-n' }, U().plural(n, 'rung'))]),
      el('ul', { class: 'g-ladders' }, L.map(function (l) { return ladderRow(ex, l); })),
      differenceBlock(ex, r),
      fold('Over time', 'data-over-time', function () { return charts(ex); })]);
  }

  // ---- everything else
  function rowList(list, attr) {
    var row = function (m) { return el('li', null, [el('span', null, [el('span', { class: 'g-vname' }, m.name), m.text ? el('span', { class: 'g-vdesc' }, m.text) : null]), el('span', { class: 'g-vval' }, G.ui.dateText(m.at))]); };
    var a = { class: 'g-also' }; a[attr] = String(list.length);
    var ul = el('ul', a, list.slice(0, 8).map(row)), kids = [ul];
    if (list.length > 8) {
      var more = el('button', { type: 'button', class: 'g-link', 'data-more-milestones': '' }, 'Show all ' + list.length);
      more.addEventListener('click', function () { list.slice(8).forEach(function (m) { ul.appendChild(row(m)); }); more.parentNode.removeChild(more); });
      kids.push(el('p', { class: 'g-note' }, more));
    }
    return el('div', null, kids);
  }
  /** Milestones that no ladder shows: venues mastered, whole lines of venues, cast voices known, what 1.0 counted. */
  function milestones(r) {
    var mk = r.marks || {}, on = {};
    G.marks.families().forEach(function (ex) { G.marks.ladders(ex, r).forEach(function (l) { l.rungs.forEach(function (x) { on[x.id] = 1; }); }); });
    return G.marks.confirmed(r).filter(function (m) { return m.kind !== 'rung' && m.kind !== 'trace'; })
      .concat(G.milestones.reachedList().filter(function (m) { return !on[m.id] && !(mk['r:' + m.id] && mk['r:' + m.id].c); })).sort(function (a, b) { return b.at - a.at; });
  }
  function yardBlock() {
    var hs = G.yardstick.history(G.core.rec()).filter(function (h) { return h.runs.length; });
    if (!hs.length) return null;
    return el('div', null, [el('p', { class: 'g-note' }, 'The same fixed setting about every two weeks, each time with new words, the results side by side. The Lab’s check-ins measure what carries over.'),
      el('ul', { class: 'g-also' }, hs.map(function (h) {
        var byTier = {}; h.runs.forEach(function (x) { (byTier[x.tier] = byTier[x.tier] || []).push(x); });
        return Object.keys(byTier).map(function (t) {
          var runs = byTier[t];
          return el('li', { 'data-yard': h.ex + ':' + t }, [el('span', null, [el('span', { class: 'g-vname' }, h.name), el('span', { class: 'g-vdesc' }, h.setting(+t))]),
            el('span', { class: 'g-vval' }, runs.map(function (x) { return x.k + '/' + x.n; }).join(' → '))]);
        });
      }))]);
  }
  /** 1.2 C4: composure — surprises weathered (by kind), words through surprises beside the normal, the baseline and the
      last stretch against it, composure marks (windows and pressure runs passed). Totals only; it
      never counts days in a row. Shown once surprises are on or a surprise was weathered (a Wild Night has them too). */
  function compBlock() {
    var CP = G.composure, PR = G.pressure;
    if (!CP) return null;
    var sm = CP.summary(G.core.rec(), PR ? PR.rec() : null), st = PR ? PR.status() : { on: false };
    if (!sm.ev && !st.on) return null;
    var P = CP.P, kids = [];
    var kinds = Object.keys(sm.evk).sort(function (a, b) { return sm.evk[b] - sm.evk[a]; }).map(function (k) { return CP.kindWords(k, sm.evk[k]); });
    kids.push(el('p', { 'data-comp-ev': String(sm.ev) }, [el('strong', { class: 'g-mono' }, String(sm.ev)), ' ' + (sm.ev === 1 ? 'surprise' : 'surprises') + ' weathered' + (kinds.length ? ': ' + kinds.join(', ') + '.' : '.')]));
    if (sm.through.n) kids.push(el('p', { 'data-comp-through': '' }, CP.throughText(sm.through.c, sm.through.n, sm.normal.right, sm.normal.n).replace('Through surprises you caught', 'Through surprises you have caught, in all,')));
    var pts = function (x) { return Math.round(Math.abs(x) * 100); };
    // fixL12 (requests 2026-12-17 20:12 UTC; RV12-science M6): composure compares at the same surprise step
    if (!sm.base) kids.push(el('p', { class: 'g-note', 'data-comp-base': 'pending' }, 'Your start for composure marks: the first ' + P.baseN + ' words through surprises at each step of the surprise ladder' + (sm.through.n ? ' (' + sm.toBase + ' to go at your current step)' : '') +
      '. Each word is compared with how it would have gone without the surprise, so your difficulty does not matter here.'));
    else {
      var w = sm.wins.filter(function (x) { return x && typeof x.g === 'number'; }).slice(-1)[0];
      kids.push(el('p', { class: 'g-note', 'data-comp-base': 'set' }, (w ? 'Over your last ' + P.winN + ' words, surprises cost you ' + pts(w.g) + ' points of accuracy ' + (w.g >= 0 ? 'less' : 'more') + ' than when you first met them at the same steps (give or take ' + pts((P.band || 1.645) * w.se) + '). ' : '') +
        'The next look comes after ' + sm.toWindow + ' more words. A composure mark needs two looks, one right after the other, that clearly beat your start.'));
    }
    if (sm.marks.length) kids.push(el('ul', { class: 'g-also', 'data-comp-marks': String(sm.marks.length) }, sm.marks.slice().reverse().slice(0, 12).map(function (m) {
      return el('li', null, [el('span', null, [el('span', { class: 'g-vname' }, m.name), el('span', { class: 'g-vdesc' }, m.text)]), el('span', { class: 'g-vval' }, G.ui.dateText(m.at))]);
    })));
    else kids.push(el('p', { class: 'g-note', 'data-comp-marks': '0' }, 'No composure marks yet. A counted pressure run that reaches your target is one; so is beating your start twice, one look right after the other.'));
    if (st.on) kids.push(el('p', { class: 'g-note' }, ['Pressure runs: ' + st.runs + ' counted, ' + st.passes + ' passed. ', el('a', { href: '#pressure', class: 'g-link', 'data-go': 'pressure' }, 'Pressure run')]));
    var pool = st.on && G.season.pool ? G.season.pool(G.core.rec(), G.core.now()) : null;
    if (pool) kids.push(el('p', { class: 'g-note', 'data-comp-pool': '' }, pool.text));
    kids.push(el('p', { class: 'g-note' }, 'Composure marks describe your training. Whether it carries over to surprises you never trained is for the Lab’s Through check to show.'));
    return el('div', { 'data-progress-comp': '' }, kids);
  }
  function weeklyBlock() {
    var rec = G.core.rec(), weeks = Object.keys(rec.weekly || {}).filter(G.weekly.validWeek).sort().reverse().slice(0, 8);
    if (!weeks.length) return null;
    return el('div', null, [el('ul', { class: 'g-hist' }, weeks.map(function (w) {
      var r = G.weekly.result(w, rec);
      return el('li', null, [el('a', { href: '#weekly', 'data-go': 'weekly', 'data-params': JSON.stringify({ week: w }), class: 'g-mono' }, w),
        el('span', null, r.stops.map(function (s) { return s.marks ? G.weekly.glyphs(s.marks) : '·'; }).join('  ')), el('span', { class: 'g-mono' }, r.right + '/' + r.n)]);
    }))]);
  }


  function elseBlock(r) {
    var ms = milestones(r), kids = [];
    if (ms.length) kids.push(fold('Milestones (' + ms.length + ')', 'data-fold-milestones', function () { return rowList(ms, 'data-milestones'); }));
    [['Yardsticks', 'data-fold-yard', yardBlock], ['Composure', 'data-fold-comp', compBlock], ['Weekly nights', 'data-fold-weekly', weeklyBlock]].forEach(function (x) {
      var made = null;
      try { made = x[2](); } catch (e) { report(x[1], e); }
      if (made) kids.push(fold(x[0], x[1], function () { return made; }));
    });
    return kids.length ? el('section', { class: 'g-else' }, [el('h2', { class: 'g-sec' }, 'Everything else')].concat(kids)) : null;
  }

  /** The exercises played so far, in the app's order; the one trained last opens. */
  function started(r) {
    var st = r.start || {}, by = G.marks.level(r).byFamily;
    return G.marks.families().filter(function (ex) { return st[ex] || by[ex]; });
  }
  function mount(root, params) {
    var r = G.core.rec(), list = started(r), last = function (ex) { return ((r.start || {})[ex] || {}).last || 0; };
    var now = params && list.indexOf(params.ex) >= 0 ? params.ex : list.slice().sort(function (a, b) { return last(b) - last(a); })[0], host = el('div', { class: 'g-exp-host' }), chips = [];
    function show(ex) {
      stopSound(); now = ex;
      chips.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-progress-chip') === ex ? 'true' : 'false'); });
      U().clear(host); host.appendChild(exPanel(ex, r));
    }
    chips = list.map(function (ex) { return el('button', { type: 'button', class: 'chip g-chip', 'data-progress-chip': ex, on: { click: function () { if (now !== ex) show(ex); } } }, name(ex)); });
    root.appendChild(el('div', { class: 'wrap g-wrap g-progress' }, [
      ES.ui.w.header({ back: true, title: 'Progress' }),
      levelBlock(r),
      list.length ? el('div', { class: 'g-chips', role: 'group', 'aria-label': 'Exercise' }, chips)
        : el('div', { class: 'g-empty', 'data-progress-empty': '' }, el('p', null, 'Play a set and its ladders appear here: how far, how loud, how many voices.')),
      host,
      elseBlock(r),
      ES.ui.w.footer()
    ]));
    if (now) show(now);
    if (ES.core.playtest && ES.core.playtest.enabled()) setTimeout(function () { ES.core.playtest.sampleFrames('progress', 1000); }, 400);
  }

  ES.ui.screens.progress = { mount: mount, unmount: stopSound };
})(window.ES, window);
