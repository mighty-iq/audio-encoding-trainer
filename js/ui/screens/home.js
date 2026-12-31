/* Screen 'home' (1.3: plan S6, S9, X3, X5, C-17; CONTRACTS-v1.3 §2.6 with K5, K28, K29, K32, K34, K35). Two screens on a
   phone, from the top: one card at most that waits for an answer (the update's card, "What do you want most?", a one-time
   offer); tonight's plan as chips with Start, or Resume; My mix; the level in one line with the nearest rung; the week;
   what is the same for everyone; at most two things that are due; the other pages by name.
   - The chips are the plan that Start plays: both ask the planner with the same options (ES.ui.sessionInfo.planOptions).
     A page left open asks again when it is seen again and once more at the tap (K28).
   - Until the first session is finished only the header, the plan, Start and the list show, in no more words than 1.2 had
     there (check 16): the welcome has just said what Earshot is, and a number of calls means nothing yet.
   The parts come from js/ui/mix.js (chips' sheet, the question), js/game/ui-home.js (level, shared plays, gifts), the Lab's
   schedule, Missions and Seek weeks. A part that fails is left out and never blocks Start. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, W = function () { return ES.ui.w; };
  var ROWS = 2;                                       // due things on Home at most (contracts 2.6)
  var INDEX = [
    ['exercises', 'My mix'], ['progress', 'Progress', 'game'], ['map', 'Map'], ['lab', 'Lab'], ['missions', 'Missions'], ['cast', 'Cast'],
    ['daily', 'Daily minute', 'shared'], ['weekly', 'Weekly night out', 'shared'], ['wild', 'Wild Night', 'shared'],
    ['season', 'Seasons', 'game'], ['storm', 'Storm', 'game'], ['pressure', 'Pressure run', 'game'],
    // 1.2.1: while this copy can still be installed from here; Settings has it always
    ['install', 'Earshot as an app', 'install'], ['settings', 'Settings'], ['about', 'About']
  ];

  function X() { return ES.ui.mix; }
  function GH() { return ES.game && ES.game.home; }
  function now() { return Date.now(); }
  function settings() { return ES.core.store.peek('profile').settings || {}; }
  function tried(where, fn) { try { return fn() || null; } catch (e) { if (win.console) console.error('[home ' + where + ']', e); return null; } }
  function again() { var c = ES.core.router.current(); if (c && c.name === 'home') ES.core.router.refresh(); }

  // ---- tonight's plan
  var shown = null;                                   // {box, start, sig} while Home is on screen
  function minutes(p) { return Math.max(1, Math.round(p.seconds / 60)); }
  function firstTime(p) { return p.exercises.some(function (x) { return ES.ui.sessionInfo.needsTutorial(x.ex); }); }
  function chip(x, p, isNew) {
    var more = X().state(x.ex) === 'more', nm = ES.ui.sessionInfo.exInfo(x.ex).name;
    return U.el('li', null, U.el('button', { type: 'button', class: 'plan-chip' + (more ? ' is-more' : ''), 'data-plan-ex': x.ex, 'aria-haspopup': 'dialog',
      on: { click: function () { X().sheet(x.ex, { tonight: true, last: p.exercises.length < 2, onChange: function () { paint(true); setTimeout(function () { focusChip(x.ex); }, 0); } }); } } },
      [U.el('span', { class: 'plan-name' }, nm), isNew ? null : U.el('span', { class: 'plan-n' }, X().noun(x.ex, x.trials))]));
  }
  /** The lines under the chips: what opens the session, what the planner has to say, what was taken out by hand. */
  function lines(p) {
    var out = [], first = p.sets[0], by = {}, name = function (ex) { return ES.ui.sessionInfo.exInfo(ex).name; };
    (p.notes || []).forEach(function (n) { by[n.kind] = n; });
    if (first && first.kind === 'fresh') out.push(U.el('p', { class: 'hint', 'data-opens': 'fresh' }, name(first.exId) + ' opens gently, then shows how much of your level you kept.'));
    else if (first && first.kind === 'overnight') out.push(U.el('p', { class: 'hint', 'data-opens': 'overnight' }, 'First a morning check: the hardest of ' + name(first.exId) + ', again.'));
    if (by['focus-off']) out.push(U.el('p', { class: 'hint', 'data-note': 'focus-off' }, [by['focus-off'].text + ' ', ES.ui.button('Turn on ' + name(by['focus-off'].ex), { small: true, attrs: { 'data-focus-on': '' }, onClick: function () { X().change(by['focus-off'].ex, 'on').then(function () { paint(true); }); } })]));
    // one note at most, the one that explains the most
    var note = by.mix && p.sets.length ? by.mix : by.sleep || by.again || by.stock;
    if (note) out.push(U.el('p', { class: 'hint', 'data-note': note.kind }, note.text));
    tried('skipped', function () {
      var S = ES.ui.session, sk = S.skipped ? S.skipped() : [];
      if (sk.length) out.push(U.el('p', { class: 'hint', 'data-skipped': '' }, ['Not tonight: ' + X().names(sk) + '. ', U.el('button', { type: 'button', class: 'link-btn', 'data-unskip': '', on: { click: function () { sk.forEach(function (ex) { S.skip(ex, false); }); paint(true); } } }, 'Bring back')]));
    });
    return out;
  }
  /** Focus mode with nothing to aim at says so before the session (RV P6). */
  function focusNote() {
    var P = ES.ui.settingsParts, t = settings().mode === 'focus' && P && P.focusTarget ? P.focusTarget() : null;
    if (!t || !t.ok || t.has) return null;
    return U.el('p', { class: 'hint focus-note', 'data-focus-note': '' }, ['Focus has no target yet: ', U.el('a', { href: '#settings' }, 'choose one'), ' or run a Lab check-in. This session trains like Edge.']);
  }
  /** Ask the planner and draw the chips again where the plan changed. force: draw in any case (a tap changed something). */
  function paint(force) {
    if (!shown || !shown.box.isConnected) return null;
    var p = X().plan(), sig = X().signature(p), had = win.document.activeElement, ex = had && shown.box.contains(had) ? had.getAttribute('data-plan-ex') : null;
    if (!force && sig === shown.sig) return p;
    shown.sig = sig;
    U.clear(shown.box);
    if (!p) return p;
    shown.time.textContent = p.sets.length ? 'Tonight · about ' + minutes(p) + ' min' : 'Tonight';
    if (p.exercises.length) shown.box.appendChild(U.el('ul', { class: 'plan-chips', 'aria-label': 'Tonight’s plan' }, p.exercises.map(function (x) { return chip(x, p, shown.isNew); })));
    if (firstTime(p) && p.sets.length) shown.box.appendChild(U.el('p', { class: 'hint', 'data-first-time': '' }, shown.isNew ? 'A little longer the first time.' : 'A little longer tonight: new ones first show you how.'));
    lines(p).concat([focusNote()]).forEach(function (n) { if (n) shown.box.appendChild(n); });
    if (!p.sets.length) shown.box.appendChild(U.el('p', { class: 'plan-none', 'data-plan-none': '' }, 'Nothing in your mix can play here yet. Turn something on in My mix, or play a set by hand there.'));
    shown.start.disabled = !p.sets.length;
    if (ex) focusChip(ex);
    return p;
  }
  /** The keyboard's place after the chips were drawn again: the same exercise, else the first one, else Start. */
  function focusChip(ex) {
    if (!shown || !shown.box.isConnected || ES.ui.sheetOpen()) return;
    var b = shown.box.querySelector('[data-plan-ex="' + ex + '"]') || shown.box.querySelector('[data-plan-ex]') || shown.start;
    try { b.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
  }
  function onSeen() { if (!win.document.hidden && !ES.ui.sheetOpen()) paint(false); }

  function hero(isNew) {
    var sess = ES.ui.session, running = sess.active(), real = sess.realAvailable();
    var time = U.el('p', { class: 'eyebrow mono', 'data-tonight': '' }, 'Tonight'), box = U.el('div', { class: 'plan', 'data-plan-box': '' });
    var start = running ? ES.ui.button('Resume session', { kind: 'primary', wide: true, cls: 'btn-start', attrs: { 'data-start': '', 'data-resume-session': '' }, onClick: function () { ES.ui.sound.unlock(); sess.resume(); } })
      : ES.ui.button('Start session', { kind: 'primary', wide: true, cls: 'btn-start', attrs: { 'data-start': '' }, onClick: function () { ES.ui.sound.unlock(); if (real) paint(false); sess.start(); } });
    shown = running || !real ? null : { box: box, start: start, time: time, sig: null, isNew: isNew };
    return U.el('section', { class: 'home-hero', 'aria-label': 'Tonight' }, [
      U.el('div', { class: 'home-hero-head' }, [time, U.el('h1', { class: 'h-big' }, running ? 'Your session is waiting.' : 'Ready when you are.')]),
      U.el('div', { class: 'home-hero-pic', 'aria-hidden': 'true' }, ES.ui.field(null, { compact: true, labels: false, voices: [
        { id: 'a', role: 'target', az: 28, dist: 2.2 }, { id: 'b', role: 'masker', az: -55, dist: 3.1 },
        { id: 'c', role: 'masker', az: 140, dist: 2.6 }, { id: 'd', role: 'masker', az: 95, dist: 3.6 }] })),
      U.el('div', { class: 'home-hero-body' }, [
        !real ? U.el('p', { class: 'lead' }, 'Demo session: two short sets of tones walk you through the flow. The voice exercises arrive with the audio build.')
          : null,
        shown ? box : null, start,
        // FRESH-B L14, FRESH-A M5: one exercise by name is one tap from the top of Home (K25: one link to My mix)
        real && !isNew ? ES.ui.button('My mix, or play one exercise', { kind: 'ghost', wide: true, cls: 'btn-one', go: 'exercises', attrs: { 'data-one-exercise': '' } }) : null])
    ]);
  }

  // ---- the one card above Tonight (K34)
  function topCard() {
    if (ES.ui.session.active()) return null;
    return tried('update', updateCard) || tried('question', function () { return X().question({ onDone: function (id) { if (id) ES.ui.toast('Saved in My mix'); again(); } }); }) ||
      tried('offer', function () { return GH() && GH().offer(ES.game.core.rec(), now()); }) || tried('surprise', function () { return ES.ui.surprise && ES.ui.surprise.homeCard(); });
  }
  /** S9: what changed for a player who comes from an earlier version, once. */
  function updateCard() {
    var u = typeof ES.game.update13 === 'function' ? ES.game.update13() : null, min;
    if (!u || !X().ready()) return null;
    min = settings().sessionMin || ES.engine.planner.MINUTES.def;
    function seen() { ES.core.store.update('profile', function (r) { r.cards = r.cards || {}; r.cards[u.card] = now(); }); }
    return U.el('section', { class: 'card update-card', 'data-update-card': '', 'aria-labelledby': 'up-h' }, [
      U.el('h2', { class: 'h-small', id: 'up-h' }, 'New in Earshot'),
      U.el('ul', { class: 'up-list' }, [
        U.el('li', null, u.was && u.was !== u.now ? 'Your level counts finer steps now: ' + u.was + ' reads ' + u.now + '. Nothing was lost.' : u.now ? 'Your level is ' + u.now + '. It counts finer steps now, and nothing was lost.' : 'Your level counts finer steps. Nothing was lost.'),
        U.el('li', null, 'Session minutes are real minutes. Yours says ' + min + ' now and holds about as much as before.'),
        U.el('li', null, 'You can say what comes more often and what stays out.')]),
      U.el('div', { class: 'row-buttons' }, [
        ES.ui.button('OK', { small: true, kind: 'primary', attrs: { 'data-update-ok': '' }, onClick: function () { seen(); again(); } }),
        ES.ui.button('Choose my mix', { small: true, attrs: { 'data-update-mix': '' }, onClick: function () { seen(); ES.core.router.go('exercises'); } })])]);
  }

  // ---- rows
  /** One line that opens something: {id, title, text, go | open}. */
  function rowEl(x, attr) {
    var a = { class: 'home-row' + (x.later ? ' is-later' : '') }, kids = [U.el('span', { class: 'row-in' }, [U.el('strong', null, x.title), U.el('span', { class: 'hint' }, x.text)]), U.el('span', { class: 'index-arrow', 'aria-hidden': 'true' }, x.done ? '✓' : '›')];
    a[attr] = x.id;
    if (x.open) { a.type = 'button'; a['aria-haspopup'] = 'dialog'; a.on = { click: x.open }; return U.el('li', null, U.el('button', a, kids)); }
    a.href = '#' + x.go; a['data-go'] = x.go;
    return U.el('li', null, U.el('a', a, kids));
  }
  function sharedCard() {
    var rows = GH() ? GH().shared(now()) : [];
    return rows.length ? U.el('section', { class: 'card home-shared', 'data-home-shared': '', 'aria-labelledby': 'shared-h' }, [
      U.el('h2', { class: 'h-small', id: 'shared-h' }, 'The same for everyone'), U.el('ul', { class: 'home-rows' }, rows.map(function (x) { return rowEl(x, 'data-shared'); }))]) : null;
  }
  function labRow() {
    var L = ES.lab, R = L && L.records, st = R && L.schedule ? R.state() : null;
    if (!st) return null;
    var d = L.schedule(st).due, rc;
    if (!d) { var th = L.schedule.through ? L.schedule.through(st) : null; d = th && th.due; }
    if (!d) { rc = ES.game && ES.game.season && ES.game.season.recheck ? ES.game.season.recheck(ES.game.core.rec(), now()) : null; return rc ? { id: 'lab', go: 'lab', title: 'Lab', text: 'see what stayed with you' } : null; }
    var m = Math.max(1, Math.round(d.minutes));
    return { id: 'lab', go: 'lab', title: 'Lab', text: (d.kind === 'baseline' ? 'measure where you start' : d.kind === 'retention' ? 'see what stayed with you' : d.title.charAt(0).toLowerCase() + d.title.slice(1)) + ', ' + U.plural(m, 'minute') };
  }
  function seekRow() {
    var M = ES.ex.seek, el = M && M.homeCard ? M.homeCard() : null;
    if (!el) return null;
    return { id: 'seek-weeks', title: 'Seek weeks', text: M.weeks.line().replace(/^Seek weeks: /, '').split(' · ')[0], open: function () {
      var c = M.homeCard(), h;
      if (!c) return;
      c.addEventListener('click', function (e) { if (h && e.target.closest('button')) h.close(); }, true);
      h = ES.ui.sheet({ title: 'Seek weeks', cls: 'sheet-due', body: function (b) { b.appendChild(c); } });
    } };
  }
  function missionRow() {
    var M = ES.ex.missions, c = M && M.current ? M.current() : null;
    return c && c.mission && !(c.rec && c.rec.done != null) ? { id: 'mission', go: 'missions', title: 'Mission', text: c.mission.title } : null;
  }
  /** What waits, the most fleeting first; at most ROWS of them, the others stand in the list below. */
  function dueList() {
    var g = tried('due', function () { return GH() && GH().due(ES.game.core.rec(), now()); }) || [];
    var rows = [g.filter(function (x) { return x.id === 'gift'; })[0], tried('lab', labRow), tried('seek', seekRow)].concat(g.filter(function (x) { return x.id !== 'gift'; }), [tried('mission', missionRow)]).filter(Boolean).slice(0, ROWS);
    return rows.length ? U.el('ul', { class: 'card home-rows home-due', 'aria-label': 'Waiting for you' }, rows.map(function (x) { return rowEl(x, 'data-due'); })) : null;
  }
  function week() {
    var w = W(), n, text = null;
    if (typeof w.weekLine === 'function') text = w.weekLine();
    else { n = w.sessionsThisWeek(); text = U.el('span', null, 'This week: ' + U.plural(n, 'session')); }
    return U.el('div', { class: 'home-week', 'data-home-week': '' }, [text, GH() ? ES.ui.button('Weekly plan', { small: true, kind: 'ghost', attrs: { 'data-plan-edit': '' }, onClick: GH().planSheet }) : null]);
  }

  // ---- the other pages
  function listed(it, isNew) {
    if (it[2] === 'shared') return isNew && !!ES.ui.screens[it[0]];      // later they have a card of their own
    if (it[2] === 'game') return !!ES.ui.screens[it[0]];
    if (it[2] !== 'install') return true;
    var I = ES.core.install;
    try { return !!I && !!ES.ui.screens.install && ['prompt', 'ios', 'menu'].indexOf(I.kind(I.env())) >= 0; } catch (e) { return false; }
  }
  function indexItem(it) {
    var why = tried('index', function () { return GH() && GH().indexNote(it[0]); });       // FRESH-12 M9: a page that is not open yet says so
    return U.el('li', null, U.el('a', { href: '#' + it[0], class: 'index-row', 'data-index-link': it[0] }, [U.el('span', { class: 'index-name' }, it[1]),
      why ? U.el('span', { class: 'index-later', 'data-index-desc': it[0] }, [U.el('span', { 'aria-hidden': 'true' }, 'later'), U.el('span', { class: 'sr-only' }, ': ' + why)]) : null]));
  }

  function mount(root) {
    var w = W(), isNew = !X().finished();
    root.appendChild(U.el('div', { class: 'wrap home' + (isNew ? ' is-new' : '') }, [
      w.header(),
      topCard(),
      hero(isNew),
      isNew ? null : U.el('div', { class: 'home-cards' }, [
        tried('level', function () { return GH() && GH().level(ES.game.core.rec(), now()); }), tried('shared', sharedCard), tried('week', week), dueList()]),
      U.el('nav', { class: 'index', 'aria-label': 'All pages' }, U.el('ul', null, INDEX.filter(function (it) { return listed(it, isNew); }).map(indexItem))),
      w.footer()
    ]));
    paint(true);
    win.document.addEventListener('visibilitychange', onSeen);
    win.addEventListener('focus', onSeen);
    if (ES.core.playtest.enabled()) setTimeout(function () { ES.core.playtest.sampleFrames('home', 1200); }, 400);
  }
  function unmount() {
    shown = null;
    win.document.removeEventListener('visibilitychange', onSeen);
    win.removeEventListener('focus', onSeen);
  }

  if (!ES.ui.screens.home) ES.ui.screens.home = { mount: mount, unmount: unmount };
})(window.ES, window);
