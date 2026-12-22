/* Screen 'home' — "Tonight": start (or resume) a session, the weekly ring, the next venue, the index of the
   rest of the app, and the permanent Chimera link. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, W = function () { return ES.ui.w; };
  var INDEX = [
    ['exercises', 'Exercises', '{n} by name: play a set of one, or see how it works'],
    ['map', 'Map', 'The night out: venues that open as your ear grows'],
    ['lab', 'Lab', 'Check-ins that measure what carries over'],
    ['cast', 'Cast', 'The voices you have met'],
    ['missions', 'Missions', 'One real-world listening task a week'],
    ['progress', 'Progress', 'Your levels over time, in dB and metres'],
    // game 1.1 (C8, C4; requests 2026-12-03 19:19 UTC): shown when the game registers the screen
    ['daily', 'Daily minute', 'One minute, the same for everyone today', 'game'],
    ['season', 'Seasons', 'Six-week chapters with a goal you pick', 'game'],
    // game 1.2 (E1, C5, E2; requests 2026-12-10 23:20 UTC): shown when the game registers the screen
    ['wild', 'Wild Night', 'Everything you have met, mixed all night; the same stops for everyone this week', 'game'],
    ['pressure', 'Pressure run', 'One counted surprise set a day, at a target you pick', 'game'],
    ['storm', 'Storm', 'Everything at once, when you want it', 'game'],
    // 1.2.1: while this copy can still be installed from here; Settings has it always
    ['install', 'Earshot as an app', 'Install it: its own icon, and no internet needed', 'install'],
    ['settings', 'Settings', 'Mode, session length, sound, data'],
    ['about', 'About', 'What Earshot is, licences and credits']
  ];

  function venueTeaser() {
    var V = ES.game && ES.game.venues;
    if (V && typeof V.next === 'function') {
      try {
        var nx = V.next();
        if (nx && nx.name) return U.el('section', { class: 'card venue' }, [U.el('p', { class: 'eyebrow mono' }, 'Next venue'),
          U.el('h2', { class: 'h-small' }, nx.name), nx.text ? U.el('p', { class: 'hint' }, nx.text) : null]);
      } catch (e) { /* fall back to the teaser */ }
    }
    return U.el('section', { class: 'card venue' }, [U.el('p', { class: 'eyebrow mono' }, 'Coming up'),
      U.el('h2', { class: 'h-small' }, 'A night out, venue by venue'),
      U.el('p', { class: 'hint' }, 'Café, restaurant, bar, house party and more open as your ear grows. The map arrives in a later build.')]);
  }
  /** Focus mode with nothing to aim at says so before the session (RV P6). */
  function focusNote() {
    var st = (ES.core.store.peek('profile').settings || {}), P = ES.ui.settingsParts;
    if (st.mode !== 'focus' || !P || typeof P.focusTarget !== 'function' || !ES.ui.session.realAvailable()) return null;
    var t = P.focusTarget();
    if (!t.ok || t.has) return null;
    return U.el('p', { class: 'hint focus-note', 'data-focus-note': '' }, ['Focus has no target yet: ', U.el('a', { href: '#settings' }, 'choose one'),
      ' or run a Lab check-in. This session trains like Edge.']);
  }
  function startButton() {
    var sess = ES.ui.session;
    if (sess.active()) {
      return ES.ui.button('Resume session', { kind: 'primary', wide: true, cls: 'btn-start', attrs: { 'data-start': '', 'data-resume-session': '' }, onClick: function () {
        ES.ui.sound.unlock();
        sess.resume();
      } });
    }
    return ES.ui.button('Start session', { kind: 'primary', wide: true, cls: 'btn-start', attrs: { 'data-start': '' }, onClick: function () {
      ES.ui.sound.unlock();
      sess.start();
    } });
  }
  function lead() {
    if (!ES.ui.session.realAvailable()) return 'Demo session: two short sets of tone trials walk you through the flow. The voice exercises arrive with the audio build.';
    var min = (ES.core.store.peek('profile').settings || {}).sessionMin || 15;
    return 'About ' + min + ' minutes of short mixed sets, each at the edge of your hearing.';
  }

  /** Today's amount for the exercises trained today (plan B1), once anything was trained today. */
  function todayCard() {
    if (!ES.ui.today || !ES.ui.session.realAvailable()) return null;
    try { var ex = ES.ui.today.trainedToday(); return ex.length ? ES.ui.today.card(ex, { title: 'Today so far', lead: false }) : null; }
    catch (e) { if (win.console) console.error('[home today]', e); return null; }
  }
  /** Cards other modules offer for Tonight (element or null each): the Lab's check-in, the game's welcome-back,
      overnight check or weekly challenge, this week's mission, Seek weeks (plan D8: this week's Seek and a Seek sitting,
      only for players who opted in). They never block Start. */
  function moduleCards() {
    var out = [], G = ES.game;
    // the game may offer several cards as an array (homeCards); else one element, which may be a group of cards
    var game = G && typeof G.homeCards === 'function' ? G.homeCards : G && G.homeCard;
    // 1.2 B7: the one-time card when a surprise family opens (js/ui/surprise.js)
    [ES.lab && ES.lab.homeCard, game, ES.ex.missions && ES.ex.missions.homeCard, ES.ex.seek && ES.ex.seek.homeCard, ES.ui.surprise && ES.ui.surprise.homeCard].forEach(function (fn) {
      if (typeof fn !== 'function') return;
      try {
        var el = fn();
        (Array.isArray(el) ? el : [el]).forEach(function (x) { if (x && x.nodeType === 1) out.push(x); });
      } catch (e) { if (win.console) console.error('[home card]', e); }
    });
    return out;
  }
  // "All eight by name, and Missions": the Exercises screen's own list, as this build has it (FRESH-12 L4: Missions is
  // listed there but is not an exercise)
  var COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function exCount() {
    var L = ES.ui.exercises && ES.ui.exercises.ORDER, ids = L ? L.filter(function (id) { return ES.ex[id]; }) : [], n = ids.filter(function (id) { return id !== 'missions'; }).length;
    return n ? 'All ' + (COUNT[n] || String(n)) + (ids.indexOf('missions') >= 0 ? ' and Missions' : '') : 'Every exercise';
  }
  /** FRESH-12 M9: a game page that is not open yet says on its row when and why (ES.game.home.indexNote). */
  function rowDesc(it) {
    var G = ES.game, note = it[3] === 'game' && G && G.home && typeof G.home.indexNote === 'function' ? G.home.indexNote(it[0]) : '';
    return note || it[2].replace('{n}', exCount());
  }
  /** A game page once the game has registered it; Install while this is the web version in a browser. */
  function listed(it) {
    if (it[3] === 'game') return !!ES.ui.screens[it[0]];
    if (it[3] !== 'install') return true;
    var I = ES.core.install;
    try { return !!I && !!ES.ui.screens.install && ['prompt', 'ios', 'menu'].indexOf(I.kind(I.env())) >= 0; } catch (e) { return false; }
  }
  function mount(root) {
    var w = W();
    var today = w.sessionsToday();
    root.appendChild(U.el('div', { class: 'wrap home' }, [
      w.header(),
      U.el('div', { class: 'home-hero' }, [
        U.el('div', { class: 'home-hero-text' }, [
          U.el('p', { class: 'eyebrow mono' }, 'Tonight'),
          U.el('h1', { class: 'h-big' }, ES.ui.session.active() ? 'Your session is waiting.' : 'Ready when you are.'),
          U.el('p', { class: 'lead' }, lead()),
          today >= 3 ? U.el('p', { class: 'hint sleep-note' }, 'That is ' + today + ' sessions today. Sleep helps practice settle, so tomorrow is a good time for the next session.') : null,
          focusNote(),
          startButton(),
          // FRESH-B L14, FRESH-A M5: one exercise by name is one tap from the top of Home (Exercises sat 1.6 screens down)
          ES.ui.session.realAvailable() ? ES.ui.button('Play one exercise', { kind: 'ghost', wide: true, cls: 'btn-one', go: 'exercises', attrs: { 'data-one-exercise': '' } }) : null
        ]),
        U.el('div', { class: 'home-hero-pic', 'aria-hidden': 'true' }, ES.ui.field(null, { compact: true, labels: false, voices: [
          { id: 'a', role: 'target', az: 28, dist: 2.2 }, { id: 'b', role: 'masker', az: -55, dist: 3.1 },
          { id: 'c', role: 'masker', az: 140, dist: 2.6 }, { id: 'd', role: 'masker', az: 95, dist: 3.6 }] }))
      ]),
      U.el('div', { class: 'home-cards' }, [todayCard(), w.weekCard()].concat(moduleCards(), [venueTeaser()])),
      U.el('nav', { class: 'index', 'aria-label': 'Sections' }, U.el('ul', null, INDEX.filter(listed).map(function (it) {
        var later = !ES.ui.screens[it[0]] && ES.ui.placeholders[it[0]];
        return U.el('li', null, U.el('a', { href: '#' + it[0], class: 'index-row', 'data-index-link': it[0] }, [
          U.el('span', { class: 'index-name' }, it[1]), U.el('span', { class: 'index-desc', 'data-index-desc': it[0] }, rowDesc(it)),
          later ? U.el('span', { class: 'chip' }, 'later build') : U.el('span', { class: 'index-arrow', 'aria-hidden': 'true' }, '›')]));
      }))),
      w.footer()
    ]));
    if (ES.core.playtest.enabled()) setTimeout(function () { ES.core.playtest.sampleFrames('home', 1200); }, 400);
  }

  if (!ES.ui.screens.home) ES.ui.screens.home = { mount: mount, unmount: function () {} };
})(window.ES, window);
