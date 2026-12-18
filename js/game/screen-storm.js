/* Screen 'storm' — the Storm mode's entry (1.2; PLAN-v1.2 E2; R20 §5.3): what Storm does, when it is the right mode
   (one line), which exercises it changes for this player now (past their first stage of variety; the others play as
   Edge), and the switch: make Storm the mode (remembering the mode it replaces) or go back to it. Opt-in; never the
   default. Writes the mode on a tap only. */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function link(go, label, params) { return el('a', { href: '#' + go, class: 'g-link', 'data-go': go, 'data-params': params ? JSON.stringify(params) : null }, label); }
  var NAMES = { edge: 'Edge', path: 'Path', variety: 'Variety', focus: 'Focus', free: 'Free', storm: 'Storm' };
  function modeName(m) { return NAMES[m] || 'Edge'; }
  function currentMode() { try { return ((ES.core.store.peek('profile') || {}).settings || {}).mode || 'edge'; } catch (e) { return 'edge'; } }

  function mount(root) {
    var S = G.storm, list = S.ready(), on = S.isOn(), n = list.filter(function (x) { return x.ready; }).length, kids = [];
    kids.push(ES.ui.w.header({ back: true, title: 'Storm' }));
    kids.push(el('p', { class: 'eyebrow mono' }, 'Storm · a mode you choose'));
    kids.push(el('h1', { class: 'h-mid' }, 'Storm'));
    kids.push(el('p', { class: 'g-when', 'data-storm-when': '' }, S.STORM.when));
    kids.push(el('p', { class: 'g-sub' }, S.STORM.what));
    kids.push(el('p', { class: 'g-note' }, S.STORM.keeps + ' Lab check-ins measure what carries over.'));
    kids.push(el('h2', { class: 'g-sec' }, 'Where Storm plays for you now'));
    // FRESH-12 M9: each exercise says what it still needs (its first week of training, or its first stage of variety)
    kids.push(el('ul', { class: 'g-storm-list', 'data-storm-ready': String(n) }, list.map(function (x) {
      return el('li', { 'data-storm-ex': x.ex, class: x.ready ? 'is-ready' : '' }, [el('span', { class: 'g-storm-name' }, x.name),
        el('span', { class: 'g-storm-state', 'data-storm-why': x.why || '' }, x.ready ? 'Storm' : x.why === 'week' ? 'as Edge: in its first week' : 'as Edge: first stage of variety')]);
    })));
    if (S.testOpen && S.testOpen()) kids.push(el('p', { class: 'g-note', 'data-storm-test': '' }, 'Test build: Storm is open in every exercise from the start. A release build opens each one after its first week of training, once past its first stage of variety.'));
    else kids.push(el('p', { class: 'g-note' }, 'An exercise opens for Storm after its first week of training, once it is past its first stage of variety; until then a Storm session plays it as Edge.'));
    if (!n) kids.push(el('p', { class: 'g-note', 'data-storm-none': '' }, 'No exercise is there yet, so a Storm session would play as Edge. Keep training: each exercise opens for Storm on its own.'));
    var mode = currentMode();
    kids.push(el('p', { class: 'g-storm-mode', 'data-storm-mode': mode }, 'Your mode now: ' + modeName(mode) + (mode === 'edge' ? ' (the default)' : '') + '.'));
    var row = el('div', { class: 'g-actions' });
    if (!on) row.appendChild(ES.ui.button('Make Storm my mode', { kind: n ? 'primary' : 'secondary', wide: true, disabled: G.ui.sessionRunning(), attrs: { 'data-storm-on': '' }, onClick: function () {
      S.set(true); ES.ui.toast('Storm is your mode now. Back to ' + modeName(S.previous()) + ' any time, here or in Settings.'); remount(root);
    } }));
    else row.appendChild(ES.ui.button('Back to ' + modeName(S.previous()), { kind: 'primary', wide: true, disabled: G.ui.sessionRunning(), attrs: { 'data-storm-off': '' }, onClick: function () {
      var m = S.set(false); ES.ui.toast('Mode: ' + modeName(m)); remount(root);
    } }));
    var one = ES.ui.session && ES.ui.session.supports && ES.ui.session.supports.mode;
    if (one && !on) row.appendChild(ES.ui.button('One Storm session', { wide: true, disabled: G.ui.sessionRunning() || !n, attrs: { 'data-storm-once': '' }, onClick: function () {
      if (G.ui.sessionRunning()) return;
      try { if (ES.ui.sound && ES.ui.sound.unlock) ES.ui.sound.unlock(); } catch (e) { /* the next tap */ }
      // FRESH-12b M4: one Storm session plays only the exercises Storm changes now (never another one's how-to)
      ES.ui.session.start({ mode: 'storm', kind: 'storm', title: 'Storm', only: S.ready().filter(function (x) { return x.ready; }).map(function (x) { return x.ex; }) });
    } }));
    kids.push(row);
    if (G.ui.sessionRunning()) kids.push(el('p', { class: 'g-note' }, 'A session is running: the mode changes once it ends.'));
    kids.push(el('p', { class: 'g-note' }, ['Every mode, with when each is right: ', link('settings', 'Settings'), '. After your first week there is also ', link('wild', 'Wild Night'), ', the same stops for everyone that week.']));
    kids.push(ES.ui.w.footer());
    root.appendChild(el('div', { class: 'wrap narrow g-wrap g-storm' }, kids));
  }
  function remount(root) { U().clear(root); mount(root); }

  ES.ui.screens.storm = { mount: mount, unmount: function () {} };
})(window.ES, window);
