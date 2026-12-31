/* Screen 'exercises', "My mix" (1.3: plan X1, X2, X4; CONTRACTS-v1.3 §2.6 with K25, K34): what comes often, what comes
   and what stays out, then every exercise by name (FRESH-A #4, FRESH-B C1). From the top: the goals, the next sessions as
   boxes, one row an exercise with its switch, its rungs, "Play a set" (a one-exercise session in the player's mode; its
   tutorial first if never played) and "How it works" (what it trains, its bet, and what the offline file leaves out of
   it). Missions, which no plan holds, has its own screen (Home's list). The shared parts are in js/ui/mix.js.
   ES.ui.exerciseHelp(exId, actions) is the one help sheet, also used by Play. ES.ui.exercises.aim(ex, dial, at) starts a
   set at exactly one rung (S4), from Home and from Progress. */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  var ORDER = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation'];

  /** How it works: the exercise's own sheet, else its help body in ours, else short text, tips and the bet.
      actions: sheet actions ([] → Close). → Promise of the action value. */
  function help(exId, actions) {
    var info = ES.ui.session.exInfo(exId), X = ES.ex[exId];
    var acts = actions && actions.length ? actions : [{ label: 'Close', kind: 'primary', value: 'close' }];
    if (X && typeof X.openHelp === 'function') {
      var own = null;
      try { own = X.openHelp({ actions: acts }); } catch (e) { own = null; }
      if (own && own.closed) { var lo = leftOut(exId); if (lo && own.body) own.body.appendChild(lo); return own.closed; }
    }
    if (X && typeof X.helpBody === 'function') {
      return ES.ui.sheet({ title: info.name, cls: 'sheet-help', body: function (b) { try { X.helpBody(b); } catch (e) { b.appendChild(U.el('p', null, info.short || '')); } var lo = leftOut(exId); if (lo) b.appendChild(lo); },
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
  /** Start these sets as a session of their own; a running session is resumed or ended first, on request. */
  function startSets(exId, sets) {
    var S = ES.ui.session, info = S.exInfo(exId);
    function go() {
      ES.ui.sound.unlock();
      S.start({ sets: sets, title: info.name });
    }
    if (!S.active()) { go(); return; }
    ES.ui.sheet({ title: 'A session is running', body: 'Finish it first, or end it now and play ' + info.name + '.', actions: [
      { label: 'Back to the session', value: 'resume' }, { label: 'End it and play', kind: 'primary', value: 'end' }] }).closed.then(function (v) {
      if (v === 'resume') S.resume();
      else if (v === 'end') { S.finish(); go(); }
    });
  }
  /** One set of this exercise in the player's mode. */
  function playSet(exId) { startSets(exId, [{ exId: exId, trials: setTrials(exId), kind: 'normal' }]); }
  /** S4: a set at exactly this rung. The planner has the last word, asked again at the tap. → true when it starts. */
  function aim(exId, dial, at) {
    var MK = ES.game && ES.game.marks, a = MK && MK.aimAt ? MK.aimAt(exId, dial, at) : { ok: false };
    if (!a.ok || !a.set) { ES.ui.toast((MK && MK.whyText && MK.whyText(a.why)) || 'This rung cannot be played here.'); return false; }
    startSets(exId, [a.set]);
    return true;
  }
  function rungs(exId) { try { return ES.game.marks.level().byFamily[exId] || 0; } catch (e) { return 0; } }
  function row(exId) {
    var S = ES.ui.session, X = ES.ui.mix, info = S.exInfo(exId), real = S.realAvailable(), ok = real && S.runnable(exId), n = rungs(exId);
    return U.el('li', { class: 'ex-row', 'data-ex-row': exId }, [
      U.el('div', { class: 'ex-head' }, [U.el('h2', { class: 'h-small', id: 'ex-h-' + exId }, info.name),
        U.el('span', { class: 'ex-facts' }, X.noun(exId, setTrials(exId)) + ' a set' + (n ? ' · ' + U.plural(n, 'rung') : ''))]),
      U.el('p', { class: 'ex-say' }, X.SAY[exId] || info.short),
      U.el('div', { class: 'ex-acts' }, [
        real ? X.switchEl(exId, { onChange: repaint }) : null,
        ES.ui.button('Play a set', { small: true, disabled: !ok, attrs: { 'data-ex-play': exId, 'aria-describedby': 'ex-h-' + exId }, onClick: function () { playSet(exId); } }),
        ES.ui.button('How it works', { small: true, kind: 'ghost', attrs: { 'data-ex-help': exId, 'aria-describedby': 'ex-h-' + exId }, onClick: function () { help(exId); } })
      ])
    ]);
  }
  function listing(xs) { return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  /** What the offline file leaves out of this exercise (ES.data.singleLeftOut.ex, tools/audio/single_subset.mjs), in one
      line, or null (the web version, or nothing left out here). */
  function leftOut(exId) {
    var L = ES.data && ES.data.singleLeftOut, xs = L && L.ex && Array.isArray(L.ex[exId]) ? L.ex[exId] : null;
    if (!xs || !xs.length) return null;
    // short; About gives the whole note
    return U.el('p', { class: 'hint', 'data-left-out': exId }, 'Web only, not in this file: ' + listing(xs.map(function (w) { return String(w).replace(/\bsynthesi[sz]ed\b/g, 'simulated'); })) + '.');
  }
  // ---- the part above the rows: goals and the next sessions, drawn again after every change
  var top = null;
  function repaint() {
    if (!top || !top.isConnected) return;
    var X = ES.ui.mix, st = ES.core.store.peek('profile').settings || {};
    U.clear(top);
    if (st.mode === 'free') {
      top.appendChild(U.el('p', { class: 'hint', 'data-mix-free': '' }, ['Free mode plays only the exercise you picked. Your mix counts in every other mode: ', U.el('a', { href: '#settings' }, 'Settings'), '.']));
      return;
    }
    if (!X.finished()) return;                       // before the first session there is no rhythm to look ahead with
    var f = X.forecastEl();
    if (f) { top.appendChild(U.el('h2', { class: 'h-small' }, 'Your next sessions')); top.appendChild(f); }
  }
  function mount(root) {
    var ids = ORDER.filter(function (id) { return ES.ex[id]; }), X = ES.ui.mix, real = ES.ui.session.realAvailable();
    root.appendChild(U.el('div', { class: 'wrap narrow exercises' }, [
      ES.ui.w.header({ back: true, title: 'My mix' }),
      U.el('h1', { class: 'h-mid' }, real ? 'What do you want most?' : 'Exercises'),
      real ? X.goalsEl({ onChange: repaint }) : U.el('p', { class: 'lead' }, 'These play once the voice exercises are installed. The demo has tones only.'),
      real ? U.el('p', { class: 'hint mix-text', role: 'status', 'data-mix-text': '' }, X.goalText()) : null,
      top = U.el('div', { class: 'mix-top' }),
      U.el('ul', { class: 'ex-list', 'aria-label': 'Exercises' }, ids.map(row)),
      ES.ui.w.footer()
    ]));
    repaint();
  }

  ES.ui.exerciseHelp = help;
  ES.ui.exercises = { ORDER: ORDER, playSet: playSet, aim: aim };
  if (!ES.ui.screens.exercises) ES.ui.screens.exercises = { mount: mount, unmount: function () { top = null; } };
})(window.ES);
