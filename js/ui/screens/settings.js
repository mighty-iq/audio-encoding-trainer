/* Screen 'settings' — mode (with when each is right), Challenge (1.3 P7), the way to My mix, session length, answering by tapping (1.1 M4), sound (volume setup, headphones),
   theme, nickname, Earshot as an app (js/ui/screens/install.js), playtest, and the data section (js/ui/screens/settings-data.js). */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  // the words follow CONTRACTS-v1.3 §2.7: no dial, trial or stage on a screen; Edge is explained where it is chosen
  var MODES = [
    ['edge', 'Edge', 'Keeps you at the edge of what you can hear: one thing at a time gets as hard as you can manage, the rest stays easy to follow.', 'Right for almost everyone.'],
    // RV11b-code H2b (fix4-engine): an exercise without Path steps (Conversation) plays as in Edge in Path mode too
    ['path', 'Path', 'Venues in order: one difficulty at a time, then mixed. Conversation has no Path and plays as in Edge.', 'Right for beginners, for clear goals, or when mixing feels confusing.'],
    ['variety', 'Variety', 'A new voice, room or kind of speech almost every time.', 'Right when you stopped getting better, or when you do well and want more kinds of listening.'],
    ['focus', 'Focus', 'Your hardest situation leads about every other day.', 'Right when one situation bothers you most.'],
    ['free', 'Free', 'You pick one exercise and set how loud, how far or how many voices yourself.', 'Right when you want to explore.'],
    // 1.2 E2 (game12, requests 2026-12-10 23:20 UTC): Storm, opt-in; the engine plays it only past an exercise's first variety stage
    // RV12-claims C12-29 (places switch in Crowd, Far, Strange voices and Repair), RV12-play M3 (each exercise after its week)
    ['storm', 'Storm', 'Everything at once, mixed at random: the crowd swells, voices join, and in Crowd, Far, Strange voices and Repair the place changes. Each exercise joins after its first week, once it mixes its difficulties; until then it plays as in Edge. Never moves your levels.', 'Right when the normal sets feel settled.']
  ];
  var HARD_IN = ['edge', 'variety', 'focus'];          // the modes that Hard has a say in (K21)

  /** K11: the lengths and the default come from the planner, the one place that knows them. */
  function minutesOf() { var P = ES.engine && ES.engine.planner; return (P && P.MINUTES) || { def: 20, choices: [20] }; }
  function prof() { return ES.core.store.peek('profile'); }
  function setSetting(k, v) { ES.core.store.update('profile', function (r) { r.settings = r.settings || {}; r.settings[k] = v; }); }
  function applyTheme() { if (ES.app && ES.app.applyTheme) ES.app.applyTheme(); }
  function section(title, children, id) {
    return U.el('section', { class: 'set-sec', 'aria-labelledby': 'sec-' + id }, [U.el('h2', { class: 'h-small', id: 'sec-' + id }, title)].concat(children));
  }
  /** A row of choices as toggle buttons (aria-pressed): each is a Tab stop and Enter or Space picks it (RV A6). */
  function seg(name, items, value, onPick) {
    var box = U.el('div', { class: 'seg', role: 'group', 'aria-label': name });
    items.forEach(function (it) {
      var b = U.el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(it[0] === value), 'data-value': String(it[0]),
        on: { click: function () {
          Array.prototype.forEach.call(box.children, function (c) { c.setAttribute('aria-pressed', String(c === b)); });
          onPick(it[0]);
        } } }, it[1]);
      box.appendChild(b);
    });
    return box;
  }
  function toggle(label, hint, on, onChange, opts) {
    opts = opts || {};
    var input = U.el('input', { type: 'checkbox', class: 'switch', role: 'switch', 'aria-checked': String(!!on), disabled: opts.disabled ? true : null, 'data-setting': opts.key || null });
    input.checked = !!on;
    input.addEventListener('change', function () { input.setAttribute('aria-checked', String(input.checked)); onChange(input.checked); });
    return U.el('label', { class: 'row-toggle' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, label), hint ? U.el('span', { class: 'hint' }, hint) : null]), input]);
  }
  function modeList(current) {
    var engine = !!(ES.engine.controller && ES.engine.controller.next);
    var list = U.el('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Progression mode' });
    MODES.forEach(function (m) {
      var id = 'mode-' + m[0];
      var input = U.el('input', { type: 'radio', name: 'mode', id: id, value: m[0], 'data-mode': m[0] });
      input.checked = m[0] === current;
      input.addEventListener('change', function () { if (input.checked) { setSetting('mode', m[0]); showFree(m[0]); } });
      list.appendChild(U.el('label', { class: 'mode', for: id }, [input, U.el('span', { class: 'mode-text' }, [
        U.el('strong', null, m[1] + (m[0] === 'edge' ? ' · default' : '')), U.el('span', null, m[2]), U.el('span', { class: 'hint' }, m[3])])]));
    });
    // the Free picker sits under the list while Free is the mode (RV C06); Focus shows what it aims at (RV P6)
    var pick = ES.ui.settingsFree ? U.el('div', { 'data-free-slot': '' }) : null, aim = U.el('div', { 'data-focus-slot': '' });
    function showFree(on) {
      if (pick) { U.clear(pick); if (on === 'free') pick.appendChild(ES.ui.settingsFree.el()); }
      U.clear(aim); if (on === 'focus') { var r = focusRow(); if (r) aim.appendChild(r); }
    }
    showFree(current);
    return [list, pick, aim, engine ? null : U.el('p', { class: 'hint' }, 'Modes take effect once the training engine is installed; the demo ignores them.')];
  }
  /** Focus mode's target (the Lab's check-in behind it) with a chooser; without one Focus trains like Edge (RV P6). */
  function focusTarget() {
    var L = ES.lab, c = null;
    try { c = L && typeof L.context === 'function' ? L.context() : null; } catch (e) { c = null; }
    var R = L && L.records, pick = R && typeof R.focus === 'function' ? R.focus() : null;
    return { has: !!(c && c.weakest), probe: c && c.weakest || null, name: c && c.weakest && L.probes[c.weakest] ? L.probes[c.weakest].name : '', pick: !!pick, ok: !!(R && L.probes) };
  }
  function focusRow() {
    var t = focusTarget();
    if (!t.ok) return null;
    var text = t.has ? t.name + (t.pick ? ' (your pick)' : ' (furthest below our starting guesses)')
      : 'No target yet: choose one, or run a Lab check-in. Until then Focus trains like Edge.';
    var off = focusOff();
    return U.el('div', { class: 'row focus-aim', 'data-focus-aim': t.has ? 'set' : 'none' }, [
      U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Focus aims at'), U.el('span', { class: 'hint' }, text),
        off ? U.el('span', { class: 'hint', 'data-focus-off': off }, ES.ui.sessionInfo.exInfo(off).name + ' is Off in your mix. Until it is on, Focus trains like Edge.') : null]),
      off ? ES.ui.button('Turn on ' + ES.ui.sessionInfo.exInfo(off).name, { small: true, attrs: { 'data-focus-on': off }, onClick: function () { ES.ui.mix.change(off, 'on').then(function () { ES.core.router.refresh(); }); } }) : null,
      ES.ui.button('Choose', { small: true, attrs: { 'data-focus-choose': '' }, onClick: chooseFocus })]);
  }
  /** K44: the exercise behind Focus's target when it is Off in the mix, else null. */
  function focusOff() {
    try {
      var o = ES.ui.sessionInfo.planOptions(), t = ES.engine.controller.targetOf(o.lab, o.headphones);
      return t && ES.engine.mix.state(o.mix, t.ex) === 'off' ? t.ex : null;
    } catch (e) { return null; }
  }
  function chooseFocus() {
    var L = ES.lab, R = L.records, cur = R.focus() || '';
    var opts = [{ id: '', label: 'Automatic: the check-in where you sit furthest below our starting guess' }].concat((L.probeOrder || Object.keys(L.probes))
      .filter(function (id) { return id !== 'diary' && L.probes[id]; }).map(function (id) { return { id: id, label: L.probes[id].name + (L.probes[id].short ? ' — ' + L.probes[id].short : '') }; }));
    ES.ui.sheet({ title: 'Which situation bothers you most?', body: function (b) {
      b.appendChild(U.el('p', { class: 'hint' }, 'In Focus mode the exercise behind this check-in leads about every other day.'));
      opts.forEach(function (o) {
        var inp = U.el('input', { type: 'radio', name: 'focus-aim', value: o.id, 'data-focus-opt': o.id || 'auto' });
        inp.checked = cur === o.id;
        inp.addEventListener('change', function () { if (inp.checked) { R.setFocus(o.id || null); ES.ui.toast('Focus saved'); } });
        b.appendChild(U.el('label', { class: 'mode' }, [inp, U.el('span', { class: 'mode-text' }, o.label)]));
      });
    }, actions: [{ label: 'Done', kind: 'primary' }], onClose: function () { var c = ES.core.router.current(); if (c && c.name === 'settings') ES.core.router.refresh(); } });
  }
  /** P7: Normal or Hard, with the engine's own numbers. Hard has no say in Path, Free and Storm (K21). */
  function challengeRow(s) {
    var C = ES.engine && ES.engine.challenge, T = ES.engine && ES.engine.model;
    if (!C || !C.HARD) return null;
    var pct = function (x) { return Math.round(x * 100) + ' %'; };
    var normal = T && typeof T.target === 'number' ? T.target : 0.72;
    return U.el('div', { class: 'row row-tall' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Challenge'),
      U.el('span', { class: 'hint', 'data-challenge-text': '' }, 'How often you get it right at your limit. Normal: about ' + pct(normal) + '. Hard: about ' + pct(C.HARD.target) + ', with fewer easy ones in between. When fewer than half go right, the next set plays Normal and says so.'),
      U.el('span', { class: 'hint' }, 'Hard works in ' + listing(HARD_IN.map(function (id) { return MODES.filter(function (m) { return m[0] === id; })[0][1]; })) + '.')]),
      seg('Challenge', [['normal', 'Normal'], ['hard', 'Hard']], s.challenge === 'hard' ? 'hard' : 'normal', function (v) {
        ES.core.store.update('profile', function (r) { r.settings = r.settings || {}; if (v === 'hard') r.settings.challenge = 'hard'; else delete r.settings.challenge; }); })]);
  }
  function listing(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  /** The way to the mix, with what it says now. */
  function mixRow() {
    var X = ES.ui.mix;
    if (!X || !X.ready()) return null;
    return U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'My mix'), U.el('span', { class: 'hint', 'data-mix-text': '' }, X.goalText())]),
      ES.ui.button('Open', { small: true, go: 'exercises', attrs: { 'data-open-mix': '' } })]);
  }
  function headphones(s) {
    var r = s.hpCheck && s.hpCheck.result;
    var status = r === 'pass' ? 'Checked: headphones detected.' : r === 'manual' ? 'You said you wear headphones (check skipped).'
      : r === 'fail' ? 'Checked: the headphone check did not pass (a speaker or mono output?).' : 'Not checked yet.';
    var line = U.el('p', { class: 'hint', 'data-hp-status': '' }, status);
    return [
      U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Headphone check'), line]),
        ES.ui.button('Check', { small: true, attrs: { 'data-hpcheck': '' }, onClick: function () {
          var chk = (ES.lab && ES.lab.hpcheck) || (ES.audio && ES.audio.hpcheck);
          if (chk && typeof chk.open === 'function') {
            var h = chk.open();
            if (h && h.closed) h.closed.then(function () { var c = ES.core.router.current(); if (c && c.name === 'settings') ES.core.router.refresh(); });
            return;
          }
          ES.ui.sheet({ title: 'Headphone check', body: 'The headphone check is not available in this view. Everything works on a phone speaker except voices from the side, which wait for headphones.', actions: [{ label: 'OK', kind: 'primary' }] });
        } })]),
      toggle('I am wearing headphones', 'Skips the check and brings voices from the side. Turn it off when you use a speaker.', !!s.headphones, function (on) {
        ES.core.store.update('profile', function (r) { r.settings.headphones = on; r.settings.hpCheck = on ? { at: Date.now(), result: 'manual' } : null; });
        line.textContent = on ? 'You said you wear headphones (check skipped).' : 'Not checked yet.';
      }, { key: 'headphones' })
    ];
  }

  var offSaved = null;
  /** "Saved for the developer" once the playtest report reached the artifact's database (test builds). */
  function dbLine() {
    var pt = ES.core.playtest, line = U.el('p', { class: 'hint db-status', 'data-db-status': '' });
    function paint() { var st = pt.db ? pt.db.status() : null; line.textContent = st && st.lastOk ? 'Saved for the developer' : ''; line.hidden = !(st && st.lastOk); }
    paint();
    if (offSaved) offSaved();
    offSaved = ES.hooks.on('playtest:saved', paint);
    return line;
  }
  /** "Voices from your life" (exB): recordings of people you know, on this device only. */
  /** 1.2 B7: Settings › Surprises (the opt-in and its settings, and the scene-change opt-outs) in one row. */
  function surpriseRow() {
    var SU = ES.ui.surprise;
    if (!SU || !ES.core.router.has('surprises')) return null;
    var s = SU.get(), m = SU.mode(), k = SU.KINDS.filter(function (x) { return !(s.kinds && s.kinds[x[0]] === false); }).length;
    var ch = SU.CHANGES.filter(function (x) { return SU.changes()[x[0]] !== false; }).length;
    var text = (m === 'off' ? 'Off · a listening game with surprises, opt-in.' : (m === 'soft' ? 'Soft' : 'Full') + ' · ' + k + ' of ' + SU.KINDS.length + ' kinds' + (s.myCall ? ' · call sign ' + SU.cap(s.myCall) : '') + '.') +
      ' Scene changes: ' + (ch === SU.CHANGES.length ? 'all on.' : ch + ' of ' + SU.CHANGES.length + ' on.');
    return section('Surprises', [U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Surprises and scene changes'),
      U.el('span', { class: 'hint', 'data-surprise-summary': '' }, text)]), ES.ui.button('Open', { small: true, go: 'surprises', attrs: { 'data-open-surprises': '' } })])], 'surprises');
  }
  /** 1.2.1: the permanent way to installing Earshot on the phone (and to its saved sounds and new versions). */
  function appRow() {
    if (!ES.core.install || !ES.core.router.has('install')) return null;
    return section('App', [U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Earshot as an app'),
      U.el('span', { class: 'hint', 'data-app-summary': '' }, ES.core.install.summary())]), ES.ui.button('Open', { small: true, go: 'install', attrs: { 'data-open-app': '' } })])], 'app');
  }
  // the line follows the browser and the worker while Settings is open
  ES.hooks.on('pwa', function () {
    var n = document.querySelector('[data-app-summary]'), t = n && ES.core.install.summary();
    if (n && n.textContent !== t) n.textContent = t;
  });
  function ownVoices() {
    if (!ES.core.router.has('voices-own')) return [];
    return [U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Voices from your life'),
      U.el('span', { class: 'hint' }, 'Record or import voices of people you know. They stay on this device and are never exported.')]),
      ES.ui.button('Open', { small: true, go: 'voices-own', attrs: { 'data-own-voices': '' } })])];
  }
  function mount(root) {
    var p = prof(), s = p.settings || {};
    var nick = U.el('input', { type: 'text', class: 'text-input', maxlength: '40', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Nickname', placeholder: 'optional' });
    nick.value = p.nickname || '';
    nick.addEventListener('change', function () { var v = nick.value.trim().slice(0, 40); ES.core.store.update('profile', function (r) { r.nickname = v; }); ES.ui.toast('Nickname saved'); });
    var pt = ES.core.playtest;
    root.appendChild(U.el('div', { class: 'wrap settings' }, [
      ES.ui.w.header({ back: true, title: 'Settings', settings: false }),
      U.el('h1', { class: 'sr-only' }, 'Settings'),
      section('Training', [
        mixRow(),
        U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Session length'), U.el('span', { class: 'hint' }, 'Real minutes, with the answers and replays in between.')]),
          seg('Session length', minutesOf().choices.map(function (n) { return [n, n + ' min']; }), s.sessionMin || minutesOf().def, function (v) { setSetting('sessionMin', v); })]),
        challengeRow(s),
        U.el('strong', { class: 'set-label' }, 'Mode')
      ].concat(modeList(s.mode || 'edge'), [
        // 1.1 M4 (plan A4): typed rounds keep their field; this adds a "Tap instead" link to them
        toggle('Answer by tapping', 'Rounds that ask you to type what you heard get a Tap instead link, to pick from the options. A typed answer can’t be guessed from a list; turn this on if typing is hard for you.',
          !!s.answerTap, function (on) { setSetting('answerTap', on); }, { key: 'answerTap' }),
        // fix3-ui (RV11-a11y M5, FRESH-A L9): no moving on by itself after a right answer; for screen readers and slow reading
        toggle('Wait for me after each answer', 'After a right answer the next one starts only when you tap Next. Handy with a screen reader, or to read the feedback at your pace.',
          !!s.waitNext, function (on) { setSetting('waitNext', on); }, { key: 'waitNext' })
      ]), 'training'),
      surpriseRow(),
      section('Sound', [
        U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Comfortable level'),
          U.el('span', { class: 'hint' }, s.volumeSet ? 'Set on ' + U.dayKey(s.volumeSet) + '. Everything except Seek’s live search plays at this level.' : 'Not set yet. Takes 20 seconds.')]),
          ES.ui.button('Set level', { small: true, go: 'volume' })])
      ].concat(headphones(s), ownVoices()), 'sound'),
      section('Display', [
        U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Theme')]),
          seg('Theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], s.theme || 'system', function (v) { setSetting('theme', v); applyTheme(); })]),
        U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Nickname'), U.el('span', { class: 'hint' }, 'Shown on result cards you share and kept in backups; pool files include it only if you tick it.')]), nick])
      ], 'display'),
      appRow(),
      section('Playtest', [
        toggle('Playtest mode', ES.TEST_BUILD ? 'On in this test build: ratings after each set, a Note button on every screen.' : 'Ratings after each set and a Note button on every screen.',
          pt.enabled(), function (on) { setSetting('playtest', on); if (on) pt.mountFloating(); else if (!ES.TEST_BUILD) pt.unmountFloating(); }, { disabled: ES.TEST_BUILD, key: 'playtest' }),
        dbLine(),
        U.el('div', { class: 'row-buttons' }, [ES.ui.button('Copy playtest report', { small: true, attrs: { 'data-copy-report': '' }, onClick: function () { pt.copyReport(); } }),
          ES.ui.button('Show report text', { small: true, kind: 'ghost', onClick: function () { ES.ui.copyBox(pt.reportText(), { title: 'Playtest report', hint: 'Select all and copy, then paste it in the chat.' }); } })])
      ], 'playtest'),
      ES.ui.settingsData ? ES.ui.settingsData.section() : null,
      U.el('p', { class: 'center' }, U.el('a', { href: '#about', class: 'head-link' }, 'About Earshot, licences and credits')),
      ES.ui.w.footer()
    ]));
  }

  ES.ui.settingsParts = { section: section, seg: seg, toggle: toggle, MODES: MODES, focusTarget: focusTarget };
  if (!ES.ui.screens.settings) ES.ui.screens.settings = { mount: mount, unmount: function () { if (offSaved) { offSaved(); offSaved = null; } } };
})(window.ES, window);
