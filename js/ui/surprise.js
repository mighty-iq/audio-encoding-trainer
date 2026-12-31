/* ES.ui.surprise — the shell side of the 1.2 surprise layer (PLAN-v1.2 B7–B9, C1–C3; CONTRACTS-v1.2 §0, §2.4; research
   docs/research/v1.2/R19-calm-under-stress.md §6, §8 and R18-sudden-events.md §5, §8.8).
   - Settings: profile.settings.surprise (store v3: off for everyone until the player opts in) and settings.changes;
     save() stamps `at` on every change, so a two-tab merge keeps the player's latest choice.
   - Families (B7: a surprise family opens after a confirmed level there): ES.engine.events.open(learner) says which
     are ready; the first day one is, the shell records settings.surprise.unlocked[family] and Home shows a one-time
     card (profile.cards['surprise:<family>']).
   - The stop control (R19 §6.4 rule 3) sits between trials whenever surprises can come, never during a sound: one tap
     stops them for the rest of the session (ES.ui.session.pauseEvents), logs the time in settings.surprise.stops (a
     safety signal the engine's ladder steps down on) and offers Settings for more.
   - The sample (B7; R18 §5.1 (3)): one event at a mode's cap, rendered from the engine's sample spec.
   - Test builds (ES.TEST_BUILD; lead, 2026-12-10): every family counts as open from the first launch, so the owner can
     switch surprises on and hear them in Crowd within minutes; release builds keep the engine's rule.
   Texts: confident and accurate, no treatment claims (R19 §6.5); numbers come from the engine's own table
   (ES.engine.events.P), so every number on screen matches the code. No health questions; nothing is stored about why
   a player leaves surprises off. MIT licence. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;

  // CONTRACTS-v1.2 §2.4 kinds (laughs follow the cheer switch: events.js P.SWITCH), in the player's words
  var KINDS = [
    ['siren', 'Sirens', 'An ambulance or police car going by, or switched on nearby. Never an air-raid or civil-defence wail.'],
    ['horn', 'Car horns', 'A short tap or a long blast.'],
    ['alarm', 'Alarm beeps', 'Beeping from an alarm or a machine.'],
    ['impact', 'Dishes and doors', 'A tray of dishes hitting the floor, a door banging shut.'],
    ['cheer', 'Cheers and laughter', 'A table bursting out cheering or laughing.'],
    ['shout', 'Raised voices', 'Someone calling across the room, such as “Over here!”. Never a scream.'],
    ['callout', 'Names called out', 'A call sign called from elsewhere in the room.'],
    ['jump', 'The room gets louder', 'The noise steps up for a few seconds.']
  ];
  // A2 scene changes (for everyone; per-kind opt-outs)
  var CHANGES = [
    ['swell', 'The crowd swells', 'The talk around the voice rises for a moment, then settles.'],
    ['join', 'Someone joins in', 'Another voice starts talking partway through.'],
    ['walk', 'Someone walks past', 'A voice moves across the room. With headphones only.']
  ];
  var FAMILIES = { crowd: 'Crowd, Conversation and Repair', far: 'Far' };
  var FAMILY_EX = { crowd: ['crowd', 'conversation', 'repair'], far: ['far'] };

  function E() { return ES.engine || {}; }
  function EV() { var v = E().events; return v && v.P ? v : null; }
  function store() { return ES.core.store; }
  function get() {
    var s = ((store().peek('profile') || {}).settings || {}).surprise;
    return s && typeof s === 'object' ? s : { mode: 'off', at: 0, kinds: {}, myCall: '', sampleAt: 0, briefedAt: 0, unlocked: {}, stops: [] };
  }
  function changes() { var c = ((store().peek('profile') || {}).settings || {}).changes; return c && typeof c === 'object' ? c : {}; }
  function mode() { var m = get().mode; return m === 'soft' || m === 'full' ? m : 'off'; }
  function on() { return mode() !== 'off'; }
  /** Change surprise settings (patch: mode, kinds {k: bool}, myCall, sampleAt, briefedAt); `at` marks the player's change. */
  function save(patch, stamp) {
    return store().update('profile', function (r) {
      r.settings = r.settings || {};
      var s = r.settings.surprise = r.settings.surprise || {};
      Object.keys(patch).forEach(function (k) {
        if (k === 'kinds') { s.kinds = s.kinds || {}; Object.keys(patch.kinds).forEach(function (x) { s.kinds[x] = !!patch.kinds[x]; }); }
        else s[k] = patch[k];
      });
      if (stamp !== false) s.at = Date.now();
    });
  }
  function saveChange(id, onOff) { return store().update('profile', function (r) { r.settings = r.settings || {}; r.settings.changes = r.settings.changes || {}; r.settings.changes[id] = !!onOff; }); }

  // ---- numbers for the texts, from the engine's table (fallbacks only where the engine is absent: the demo)
  function nums() {
    // engine12 (requests 2026-12-10 22:56): P.CAP {soft, full} caps every drawn level, in dB re speech; a rung's own
    // range (LADDER[r].db) applies before the cap
    var V = EV(), P = V ? V.P : null, L = P && P.LADDER, soft = P ? P.SOFT_MAX : 2, C = (P && P.CAP) || {};
    var top = L ? L[L.length - 1] : null, mn = function (a, b) { return a == null ? b : b == null ? a : Math.min(a, b); };
    return {
      softDb: mn(L && L[soft] && L[soft].db ? L[soft].db[1] : null, typeof C.soft === 'number' ? C.soft : null),
      fullDb: mn(top && top.db ? top.db[1] : null, typeof C.full === 'number' ? C.full : null),
      rates: P && P.RATES ? P.RATES.map(function (x) { return Math.round(x * 100); }) : null,
      none: P && P.NONE ? Math.round(1 / P.NONE) : null
    };
  }
  function words(n) { return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n); }
  function pct(list) { return list.slice(0, -1).map(function (x) { return x + ' %'; }).join(', ') + ' or ' + list[list.length - 1] + ' %'; }
  /** One line per mode, with the engine's numbers. */
  function modeText(m) {
    var n = nums();
    if (m === 'soft') return 'Gentler surprises (with headphones, from the side), never over the words that count' + (n.softDb != null ? ', at most ' + n.softDb + ' dB louder than the voice' : '') + '. A good place to start.';
    // (RV12-claims C12-04: two surprises in one trial never fit the trials as they are, so the text no longer says so)
    if (m === 'full') return 'The whole ladder as you hold the voice: sudden, from its third step sometimes over the words that count' + (n.fullDb != null ? ', up to ' + n.fullDb + ' dB louder than the voice' : '') + '.';
    return 'No surprises. Everything else in Earshot trains as before.';
  }
  function howOften() {
    var n = nums();
    var first = EV() && EV().P.FIRST ? EV().P.FIRST : 0, after = first === 2 ? ' after the first two' : first ? ' after the first ' + first : '';
    return n.rates ? 'In a surprise set, about ' + pct(n.rates) + ' of the trials' + after + ' carry one (a gentler one where a trial is already at your limit)' + (n.none ? '; one set in ' + words(n.none) + ' has none' : '') + '. You never know exactly when.'
      : 'Some trials of a set carry one; some sets have none. You never know exactly when.';
  }
  // R19 §6.4 rule 6 and §6.5: the one plain line, and what the mode is (a bet, measured in the Lab)
  var WHO = 'If sudden loud sounds are hard for you, after a war, an accident or a loud injury, or with hyperacusis, misophonia or tinnitus, leave this off. Earshot trains everything else without it.';
  // RV12-claims C12-19: one Through run is a rough reading, so the check "tests" the bet (the runs build the trend)
  var BET = 'Our bet: practising with surprises helps you find a voice again faster in real ones. Through, a short Lab check, tests that with sounds you never train with.';
  // R19 §8.1: the briefing, read once: about 60 words with its headings, so a careful reader (230 words a minute) is
  // through in under 20 seconds (RV12-code L2, FRESH-12 M11); the reappraisal line (the jolt as readiness) stays
  var BRIEFING = [
    ['What happens', 'Something loud cuts in while the voice talks. The sentence goes on.'],
    ['The jolt', 'A jolt is normal, even after weeks: your body getting ready. Use it to listen harder.'],
    ['The plan', 'Find the voice again by its pitch and tone, then the words.'],
    ['Stopping', '“Stop surprises”, between trials or in Pause, ends them for the session; Off in Settings, for good.']
  ];

  // ---- families
  function learner() { return E().learner || null; }
  function today() { return new Date().toDateString(); }
  /** Families open now (the engine's word), recording the day each first opened. → [{id, name, day}] */
  function testOpen() { return !!ES.TEST_BUILD; }
  var TEST_LINE = 'Test build: surprises are open from the start. A release build opens them in Crowd, Conversation and Repair after three training days in one of the three that is on in your mix, and in Far after three in Far, once a week has passed since your first session.';
  function families() {
    var V = EV(), lr = learner(), ids = [];
    if (testOpen()) ids = Object.keys(FAMILIES);
    else if (V && typeof V.open === 'function' && lr) { try { ids = V.open(lr) || []; } catch (e) { ids = []; } }
    var s = get(), un = s.unlocked || {}, fresh = ids.filter(function (f) { return !un[f]; });
    if (fresh.length) {
      var d = today();
      store().update('profile', function (r) { var sp = r.settings.surprise; sp.unlocked = sp.unlocked || {}; fresh.forEach(function (f) { if (!sp.unlocked[f]) sp.unlocked[f] = d; }); });
      un = get().unlocked || {};
    }
    return Object.keys(un).filter(function (f) { return FAMILIES[f]; }).map(function (f) { return { id: f, name: FAMILIES[f], day: un[f] }; });
  }
  /** What a family still needs before surprises come there (the engine's ready()): days, the most training days of one of its
      exercises; head, that exercise's name; names, its exercises that are on in the player's mix (1.3 X6: any of them opens it). */
  function pending() {
    if (testOpen()) { families(); return []; }
    var V = EV(), lr = learner(), open = {};
    families().forEach(function (f) { open[f.id] = 1; });
    return Object.keys(FAMILIES).filter(function (f) { return !open[f]; }).map(function (f) {
      var r = null;
      try { r = V && lr && typeof V.ready === 'function' ? V.ready(lr, f) : null; } catch (e) { r = null; }
      var X = ES.ui.mix, on = FAMILY_EX[f].filter(function (ex) { return !X || X.state(ex) !== 'off'; }), nm = function (ex) { return ES.ui.sessionInfo.exInfo(ex).name; };
      return { id: f, name: FAMILIES[f], days: r && typeof r.days === 'number' ? r.days : null, week: !!(r && r.week), head: r && r.head ? nm(r.head) : null, names: on.map(nm) };
    });
  }
  function familyOf(exId) { var V = EV(); return V && typeof V.familyOf === 'function' ? V.familyOf(exId) : (exId === 'far' ? 'far' : FAMILY_EX.crowd.indexOf(exId) >= 0 ? 'crowd' : null); }
  /** Can surprises come in this exercise's sets now (mode on, its family open, not paused this session)? */
  function active(exId) {
    if (!on()) return false;
    var f = familyOf(exId);
    if (!f || !(get().unlocked || {})[f]) return false;
    return !(ES.ui.session && typeof ES.ui.session.eventsOff === 'function' && ES.ui.session.eventsOff());
  }

  // ---- the one-time Home card (B7)
  function cardKey(f) { return 'surprise:' + f; }
  function homeCard() {
    if (!ES.ui.session || !ES.ui.session.realAvailable || !ES.ui.session.realAvailable()) return null;
    var cards = (store().peek('profile') || {}).cards || {}, fam = null;
    try { fam = families().filter(function (f) { return !cards[cardKey(f.id)]; })[0] || null; } catch (e) { fam = null; }
    if (!fam) return null;
    function seen() { store().update('profile', function (r) { r.cards = r.cards || {}; if (!r.cards[cardKey(fam.id)]) r.cards[cardKey(fam.id)] = Date.now(); }); }
    var card = U.el('section', { class: 'card surprise-card', 'data-surprise-card': fam.id, 'aria-labelledby': 'surprise-card-h' });
    function close() { seen(); if (card.parentNode) card.parentNode.removeChild(card); }
    var first = !on();
    card.appendChild(U.el('p', { class: 'eyebrow mono' }, first ? 'New · opt-in' : 'Surprises'));
    card.appendChild(U.el('h2', { class: 'h-small', id: 'surprise-card-h' }, first ? 'Surprises are ready in ' + fam.name : 'Surprises now also come in ' + fam.name));
    card.appendChild(U.el('p', { class: 'hint' }, first ? 'Practise keeping hold of the voice when something loud happens: a siren going by, a horn, dishes, a name called out. Off until you choose.'
      : 'Your ' + (mode() === 'soft' ? 'Soft' : 'Full') + ' setting applies there too. Change it any time in Settings.'));
    card.appendChild(U.el('div', { class: 'row-buttons' }, first ? [
      ES.ui.button('See how it works', { small: true, kind: 'primary', attrs: { 'data-surprise-open': '' }, onClick: function () { seen(); ES.core.router.go('surprises'); } }),
      ES.ui.button('Not now', { small: true, kind: 'ghost', attrs: { 'data-surprise-later': '' }, onClick: close })
    ] : [ES.ui.button('OK', { small: true, attrs: { 'data-surprise-ok': '' }, onClick: close })]));
    return card;
  }

  /** fixT12 (FRESH-12b L12): the opt-in's last step names every open family, so none of their Home cards comes after it. */
  function familiesSeen() {
    var fs = []; try { fs = families(); } catch (e) { fs = []; }
    if (!fs.length) return;
    store().update('profile', function (r) { r.cards = r.cards || {}; fs.forEach(function (f) { if (!r.cards[cardKey(f.id)]) r.cards[cardKey(f.id)] = Date.now(); }); });
  }

  // ---- the stop control (between trials only) and the session's pause
  /** The flow.start option for the session's sets: surprises off once the player stopped them this session. */
  function forFlow() { return ES.ui.session && typeof ES.ui.session.eventsOff === 'function' && ES.ui.session.eventsOff() ? { mode: 'off' } : undefined; }
  function stopNow() {
    // the session ends the current set's event plan (the engine's stop(sc)) and starts later sets with surprises off
    if (ES.ui.session && typeof ES.ui.session.pauseEvents === 'function') ES.ui.session.pauseEvents();
    store().update('profile', function (r) { var sp = r.settings.surprise; sp.stops = (sp.stops || []).concat([Date.now()]).slice(-20); });
    ES.hooks.emit('surprise:stop', { at: Date.now() });
  }
  // RV12-play M2: the stop says so in place (no toast: one covered Next and lasted into the next trial's sound), with a
  // plain link to the surprise settings beside it
  function stoppedLine() {
    return U.el('p', { class: 'hint surprise-stopped', role: 'status', 'data-surprise-stopped': '' }, ['Surprises are off for the rest of this session. ',
      U.el('a', { href: '#surprises', 'data-surprise-settings': '', on: { click: function (e) { e.preventDefault(); ES.core.router.go('surprises'); } } }, 'Surprise settings')]);
  }
  /** The control itself: a plain button, static (it never moves or flashes). After a stop, the set it was used in keeps
      the line that says the surprises are stopped until it ends (DECISIONS 2026-12-17 17:37 UTC, RV12-code H1/H2). */
  function stopControl(exId, opts) {
    var cs = ES.ui.session && typeof ES.ui.session.currentSet === 'function' ? ES.ui.session.currentSet() : null;
    if (cs && cs.evStopped && cs.exId === exId) return U.el('div', { class: 'surprise-stop-row' }, [stoppedLine()]);
    if (!active(exId)) return null;
    opts = opts || {};
    var b = ES.ui.button('Stop surprises', { small: true, kind: 'secondary', cls: 'surprise-stop', attrs: { 'data-surprise-stop': '', 'aria-describedby': 'surprise-stop-h' }, onClick: function () {
      stopNow();
      var box = b.parentNode;
      var line = stoppedLine();
      if (box) box.replaceChild(line, b);
      // RV12-play L2: the focus goes to the line that says so, not to the page
      line.setAttribute('tabindex', '-1'); try { line.focus(); } catch (e) { /* not focusable here */ }
      if (typeof opts.onStop === 'function') opts.onStop();
    } });
    return U.el('div', { class: 'surprise-stop-row' }, [b, U.el('span', { class: 'sr-only', id: 'surprise-stop-h' }, 'Ends the surprises for the rest of this session; the next ones start a step gentler.')]);
  }

  /** RV12-play H3: one line for the kinds step when the switches (with this player's held-out kind) leave the gentlest
      steps without a kind, from the engine's ladder; '' otherwise. */
  function kindsNote(kinds, m) {
    var V = EV();
    if (!V) return '';
    var P = V.P, k = kinds || get().kinds || {}, mm = m === 'soft' || m === 'full' ? m : mode(), lr = learner(), ps = lr && lr.state ? lr.state.seed : null, H = E().heldout;
    var ok = function (x) { return k[(P.SWITCH && P.SWITCH[x]) || x] !== false && P.HELD.indexOf(x) < 0 && !(ps && H && H.kindHeld(ps, x)); };
    var cap = mm === 'soft' ? P.SOFT_MAX : P.LADDER.length - 1, lo = 0;
    for (var g = 1; g <= cap && !lo; g++) if (P.LADDER[g].kinds.some(ok)) lo = g;
    if (!lo) return mm === 'soft' ? 'With these off, Soft has no surprise left: switch on sirens, cheers and laughter, car horns or dishes and doors, or choose Full.' : 'With every kind off, no surprise comes.';
    if (lo > 1) return 'With these off, surprises start at the ' + ['', 'first', 'second', 'third', 'fourth', 'fifth'][lo] + ' step: no gentler kind is left on.';
    return '';
  }

  // ---- the sample (B7)
  var playing = null;
  function stopSample() { if (playing) { try { playing.stop(); } catch (e) { /* ignore */ } playing = null; } }
  /** Render and play one event at the cap of `m` ('full' | 'soft'). → Promise<{ok, silent?, why?}>; stopSample() ends it. */
  function sample(m, opts) {
    stopSample();
    var V = EV(), spec = null;
    try { spec = V && typeof V.sample === 'function' ? V.sample({ mode: m === 'soft' ? 'soft' : 'full', seed: 'sample:' + (m || 'full'), kinds: opts && opts.kinds ? opts.kinds : get().kinds }) : null; } catch (e) { spec = null; }
    if (!spec || !spec.audio || !ES.audio || typeof ES.audio.render !== 'function') return Promise.resolve({ ok: false, why: 'no-sample' });
    if (ES.ui.sound && ES.ui.sound.unlock) ES.ui.sound.unlock();
    var T = ES.ui.trialAudio, handle = { stopped: false, stop: function () { handle.stopped = true; if (handle.inner) handle.inner.stop(); } };
    playing = handle;
    return Promise.resolve(ES.audio.render(spec.audio, { seed: String(spec.seed || 'sample') })).then(function (r) {
      var buf = r && r.buffer ? r.buffer : r;
      if (handle.stopped) return { ok: false, why: 'stopped' };
      handle.inner = T.play(buf);
      return handle.inner.ended.then(function (x) {
        if (playing === handle) playing = null;
        if (x && x.silent) return { ok: false, silent: true, why: 'silent' };
        if (x && x.stopped) return { ok: false, why: 'stopped' };
        save({ sampleAt: Date.now() }, false);
        return { ok: true, kind: spec.kind || null };
      });
    }).catch(function (e) { if (playing === handle) playing = null; return { ok: false, why: String(e && e.message || e) }; });
  }

  /** The 16 call signs a player can pick as "your call sign" (C2; Crowd's call signs: data vocab.names). */
  function callSigns() { var V = (ES.data && ES.data.vocab) || {}; return (V.names || []).slice(); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  ES.ui.surprise = { KINDS: KINDS, CHANGES: CHANGES, FAMILIES: FAMILIES, BRIEFING: BRIEFING, WHO: WHO, BET: BET, get: get, changes: changes, mode: mode, on: on, familiesSeen: familiesSeen,
    save: save, saveChange: saveChange, nums: nums, modeText: modeText, howOften: howOften, families: families, pending: pending, familyOf: familyOf,
    active: active, homeCard: homeCard, forFlow: forFlow, stopNow: stopNow, stopControl: stopControl, stoppedLine: stoppedLine, kindsNote: kindsNote, sample: sample, stopSample: stopSample,
    callSigns: callSigns, cap: cap, testOpen: testOpen, TEST_LINE: TEST_LINE };
})(window.ES, window);
