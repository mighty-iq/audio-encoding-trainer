/* Screen 'exercises' — every exercise by name (FRESH-A #4, FRESH-B C1): what it trains in one line, the bet it
   tests, "Play a set" (a one-exercise session in the player's mode; its tutorial first if never played) and "How it
   works". Missions opens its own screen. ES.ui.exerciseHelp(exId, actions) is the one help sheet, also used by Play.
   Reached from Home's index. */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  var ORDER = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation', 'missions'];

  /** How it works: the exercise's own sheet, else its help body in ours, else short text, tips and the bet.
      actions: sheet actions ([] → Close). → Promise of the action value. */
  function help(exId, actions) {
    var info = ES.ui.session.exInfo(exId), X = ES.ex[exId];
    var acts = actions && actions.length ? actions : [{ label: 'Close', kind: 'primary', value: 'close' }];
    if (X && typeof X.openHelp === 'function') {
      var own = null;
      try { own = X.openHelp({ actions: acts }); } catch (e) { own = null; }
      if (own && own.closed) return own.closed;
    }
    if (X && typeof X.helpBody === 'function') {
      return ES.ui.sheet({ title: info.name, cls: 'sheet-help', body: function (b) { try { X.helpBody(b); } catch (e) { b.appendChild(U.el('p', null, info.short || '')); } },
        actions: acts }).closed;
    }
    var tips = info.tips || ((info.tutorial && info.tutorial.steps) || []).filter(function (s) { return s.kind === 'caption' || s.text; }).map(function (s) { return s.text; });
    return ES.ui.sheet({ title: info.name, cls: 'sheet-help', body: function (b) {
      if (info.short) b.appendChild(U.el('p', { class: 'lead' }, info.short));
      if (tips.length) b.appendChild(U.el('ul', { class: 'tips' }, tips.slice(0, 5).map(function (t) { return U.el('li', null, t); })));
      if (info.bet) b.appendChild(U.el('p', { class: 'bet' }, [U.el('strong', null, 'The bet: '), info.bet]));
    }, actions: acts }).closed;
  }

  function setTrials(exId) { var m = ES.engine.dialMeta && ES.engine.dialMeta[exId]; return m && m.setTrials || 20; }
  /** One set of this exercise in the player's mode; a running session is resumed or ended first, on request. */
  function playSet(exId) {
    var S = ES.ui.session, info = S.exInfo(exId);
    function go() {
      ES.ui.sound.unlock();
      S.start({ sets: [{ exId: exId, trials: setTrials(exId), kind: 'normal' }], title: info.name });
    }
    if (!S.active()) { go(); return; }
    ES.ui.sheet({ title: 'A session is running', body: 'Finish it first, or end it now and play ' + info.name + '.', actions: [
      { label: 'Back to the session', value: 'resume' }, { label: 'End it and play', kind: 'primary', value: 'end' }] }).closed.then(function (v) {
      if (v === 'resume') S.resume();
      else if (v === 'end') { S.finish(); go(); }
    });
  }
  function row(exId) {
    var S = ES.ui.session, info = S.exInfo(exId), X = ES.ex[exId], mission = exId === 'missions';
    var ok = mission ? ES.core.router.has('missions') : S.realAvailable() && S.runnable(exId);
    var bet = X && X.card && X.card.bet ? X.card.bet : info.bet;
    return U.el('li', { class: 'card ex-row', 'data-ex-row': exId }, [
      U.el('div', { class: 'ex-head' }, [U.el('h2', { class: 'h-small' }, info.name), info.betNew ? U.el('span', { class: 'chip' }, 'new bet') : null]),
      info.short ? U.el('p', { class: 'ex-short' }, info.short) : null,
      bet ? U.el('p', { class: 'ex-bet hint' }, [U.el('strong', null, 'Bets on: '), bet]) : null,
      U.el('div', { class: 'row-buttons' }, [
        mission ? ES.ui.button('Open missions', { small: true, kind: 'primary', go: 'missions', attrs: { 'data-ex-play': exId } })
          : ES.ui.button('Play a set (' + setTrials(exId) + ' trials)', { small: true, kind: 'primary', disabled: !ok, attrs: { 'data-ex-play': exId }, onClick: function () { playSet(exId); } }),
        ES.ui.button('How it works', { small: true, kind: 'ghost', attrs: { 'data-ex-help': exId }, onClick: function () { help(exId); } })
      ]),
      ok || mission ? null : U.el('p', { class: 'hint' }, 'Plays once the voice exercises are installed (the demo has tones only).'),
      // 1.2 B-06: the offline single file says what it leaves out (ES.data.singleLeftOut; the web version has it all);
      // RV12-claims C12-23: each card names only what its exercise lacks
      leftOut(exId)
    ]);
  }
  function listing(xs) { return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  /** What the offline file leaves out of this exercise (ES.data.singleLeftOut.ex, tools/audio/single_subset.mjs), in one
      line, or null (the web version, or nothing left out here). */
  function leftOut(exId) {
    var L = ES.data && ES.data.singleLeftOut, xs = L && L.ex && Array.isArray(L.ex[exId]) ? L.ex[exId] : null;
    if (!xs || !xs.length) return null;
    // short (the first card a new player reads carries it); About gives the whole note
    return U.el('p', { class: 'hint', 'data-left-out': exId }, 'Web only, not in this file: ' + listing(xs.map(function (w) { return String(w).replace(/\bsynthesi[sz]ed\b/g, 'simulated'); })) + '.');
  }
  /** fix3-ui (FRESH-A M5): every exercise one tap away from the top of the list (Conversation was the 8th card). */
  function jumps(ids) {
    return U.el('nav', { class: 'ex-jump', 'aria-label': 'Jump to an exercise' }, ids.map(function (id) {
      return U.el('a', { href: '#exercises', class: 'chip ex-chip', 'data-ex-jump': id, on: { click: function (e) {
        e.preventDefault();
        var el = document.querySelector('[data-ex-row="' + id + '"]');
        if (!el) return;
        el.scrollIntoView({ block: 'start', behavior: 'auto' });
        var b = el.querySelector('[data-ex-play]'); if (b && U.focus) U.focus(b);
      } } }, ES.ui.session.exInfo(id).name);
    }));
  }
  function mount(root) {
    var ids = ORDER.filter(function (id) { return ES.ex[id]; });
    root.appendChild(U.el('div', { class: 'wrap narrow exercises' }, [
      ES.ui.w.header({ back: true, title: 'Exercises' }),
      U.el('h1', { class: 'h-mid' }, 'Exercises'),
      // FRESH-A L11: no "mode" a new player has not met
      // fixT12 (FRESH-12 M1, L3): fewer words before the first set, and each set says its length on its button
      U.el('p', { class: 'lead' }, 'Each stays at the edge of your hearing; a first set starts with a short tutorial.'),
      jumps(ids),
      U.el('ul', { class: 'ex-list' }, ids.map(row)),
      ES.ui.w.footer()
    ]));
  }

  ES.ui.exerciseHelp = help;
  ES.ui.exercises = { ORDER: ORDER, playSet: playSet };
  if (!ES.ui.screens.exercises) ES.ui.screens.exercises = { mount: mount, unmount: function () {} };
})(window.ES);
