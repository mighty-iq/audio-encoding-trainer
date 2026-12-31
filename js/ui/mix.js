/* ES.ui.mix — the screens' side of the player's mix (1.3: plan X1 to X5; CONTRACTS-v1.3 §2.1, §2.5, §2.6 with K5, K25,
   K28 to K34). The rules live in js/engine/mix.js and js/engine/planner.js; this file saves the player's choice and draws
   the parts that Home, My mix (js/ui/screens/exercises.js) and Settings share.
   - SAY[ex]: what an exercise asks of the player, in one short line (the long texts are in its How it works).
   - get(), save(mix); change(ex, state) → Promise<bool>: true once saved. A third More asks which of the two makes room,
     so the tap never ends in a refusal; one of the last two that are on says why it stays.
   - switchEl(ex, {onChange}) → element: Off, On, More as three buttons (Tab stops, aria-pressed: the Settings pattern).
     goalsEl({onChange, skip}) → element: the goals as buttons. Both follow a change made elsewhere: refresh(root).
   - options(more) → what Home and Start hand to the planner (ES.ui.sessionInfo.planOptions). plan() → tonight's plan.
     signature(plan): two plans with the same signature play the same sets.
   - forecastEl() → the next sessions as boxes and one sentence (X4), or null where a forecast says nothing (Free mode).
   - sheet(ex, {tonight, onChange}): one exercise's switch, "Not tonight" and How it works (X3).
   - question({onDone}) → the one question before the second session (X5), or null; asked once, kept in profile.cards. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var SAY = {
    crowd: 'Follow one voice through all the others',
    far: 'Catch words from across a big, echoing room',
    strange: 'Accents, whispers, phones and robot voices',
    repair: 'Fill in the words that noise cut out',
    echo: 'Hear a message once, answer from memory',
    seek: 'Find a faint voice and follow it by ear',
    voices: 'Get to know voices, then tell who speaks',
    conversation: 'Follow a talk and remember who said what'
  };
  var STATES = [['off', 'Off'], ['on', 'On'], ['more', 'More']];
  var ASKED = 'mix.asked', AHEAD = 4;                               // sessions the forecast looks ahead (plan X4)
  var MANY = 6;                                                    // assumption: from so many exercises on, the forecast says that fewer come back sooner

  function M() { return ES.engine && ES.engine.mix; }
  function P() { return ES.engine && ES.engine.planner; }
  function S() { return ES.ui.session; }
  function store() { return ES.core.store; }
  function prof() { return store().peek('profile') || {}; }
  function settings() { return prof().settings || {}; }
  function report(where, e) { if (win.console) console.error('[mix ' + where + ']', e); }
  function name(ex) { return ES.ui.sessionInfo.exInfo(ex).name; }
  function listing(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  function names(ids) { return listing(ids.map(name)); }
  function ready() { return !!(M() && S() && S().realAvailable()); }

  // ---- the choice
  function get() { return M() ? M().of(settings()) : { v: 1, ex: {}, goal: 'all', at: 0 }; }
  function save(mix) { return store().update('profile', function (r) { r.settings = r.settings || {}; r.settings.mix = mix; }); }
  function state(ex) { return M() ? M().state(get(), ex) : 'on'; }
  function change(ex, to) {
    var r = M().set(get(), ex, to, Date.now());
    if (!r.refused) { if (r.mix.at !== get().at) save(r.mix); return Promise.resolve(true); }
    if (r.refused === 'on') {
      ES.ui.toast('At least ' + word(M().MIN_ON) + ' stay on, so that a session can go from one to the other. Turn another one on first.');
      return Promise.resolve(false);
    }
    return ES.ui.sheet({ title: word(M().MAX_MORE, true) + ' at a time', cls: 'sheet-swap', body: names(r.holding) + ' come more often now. Which one makes room for ' + name(ex) + '?',
      actions: r.holding.map(function (h) { return { label: name(h), kind: 'primary', value: h, attrs: { 'data-mix-swap': h } }; }).concat([{ label: 'Leave it as it is', kind: 'ghost', value: '', attrs: { 'data-mix-swap': '' } }]) }).closed.then(function (h) {
      if (!h) return false;
      save(M().set(M().set(get(), h, 'on', Date.now()).mix, ex, 'more', Date.now()).mix);
      return true;
    });
  }
  function word(n, big) { var w = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] || String(n); return big ? w.charAt(0).toUpperCase() + w.slice(1) : w; }

  // ---- the switch and the goals
  function press(box, value) { Array.prototype.forEach.call(box.querySelectorAll('[data-value]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === value)); }); }
  function switchEl(ex, o) {
    o = o || {};
    var box = U.el('div', { class: 'seg mix-seg', role: 'group', 'aria-label': 'How often ' + name(ex) + ' comes', 'data-mix-ex': ex });
    STATES.forEach(function (s) {
      box.appendChild(U.el('button', { type: 'button', class: 'seg-btn', 'data-value': s[0], 'aria-pressed': 'false', on: { click: function () {
        change(ex, s[0]).then(function (ok) { refresh(); if (ok && o.onChange) o.onChange(ex, s[0]); });
      } } }, s[1]));
    });
    press(box, state(ex));
    return box;
  }
  /** The goal that the mix equals, in one line ("Crowd and Conversation come more often."). */
  function goalText(mix) {
    mix = mix || get();
    var more = M().more(mix), off = (ES.engine.exercises || []).filter(function (id) { return M().state(mix, id) === 'off'; });
    return (more.length ? names(more) + (more.length > 1 ? ' come' : ' comes') + ' more often' : off.length ? 'What is on comes in turn' : 'Every exercise comes in turn') + (off.length ? ', ' + names(off) + (off.length > 1 ? ' stay' : ' stays') + ' out.' : '.');
  }
  function goalsEl(o) {
    o = o || {};
    var box = U.el('div', { class: 'goals', role: 'group', 'aria-label': 'What do you want most?', 'data-mix-goals': '' });
    M().GOALS.forEach(function (g) {
      box.appendChild(U.el('button', { type: 'button', class: 'goal', 'data-value': g.id, 'data-mix-goal': g.id, 'aria-pressed': 'false', on: { click: function () {
        save(M().goal(get(), g.id, Date.now()));
        refresh();
        if (o.onChange) o.onChange(g.id);
      } } }, g.name));
    });
    if (o.fresh !== true) press(box, get().goal);                     // the question of the first evening shows no answer yet
    return box;
  }
  /** Every switch, goal row and mix sentence on the page shows the stored mix (a goal moves switches, a switch the goal). */
  function refresh(root) {
    var mix = get(), d = root || win.document;
    Array.prototype.forEach.call(d.querySelectorAll('.mix-seg'), function (b) { press(b, M().state(mix, b.getAttribute('data-mix-ex'))); });
    Array.prototype.forEach.call(d.querySelectorAll('[data-mix-goals]'), function (b) { press(b, mix.goal); });
    Array.prototype.forEach.call(d.querySelectorAll('[data-mix-text]'), function (b) { var t = goalText(mix); if (b.textContent !== t) b.textContent = t; });
  }

  // ---- the plan
  function options(more) { return Object.assign({}, ES.ui.sessionInfo.planOptions(), more || {}); }
  /** Tonight's plan, or null where no real session can run (the demo) or the planner failed. */
  function plan(more) {
    if (!ready() || typeof P().tonight !== 'function') return null;
    try { return P().tonight(options(more)); } catch (e) { report('plan', e); return null; }
  }
  function signature(p) { return p ? JSON.stringify([p.mode, p.sets.map(function (s) { return [s.exId, s.trials, s.kind, !!s.check]; }), (p.notes || []).map(function (n) { return [n.kind, n.ex || '']; })]) : ''; }
  function noun(ex, n) { var w = (M() && M().NOUN[ex]) || ['round', 'rounds']; return n + ' ' + w[n === 1 ? 0 : 1]; }

  // ---- X4: the forecast
  function forecast() {
    if (!ready() || settings().mode === 'free') return null;
    try { return P().forecast(options(), AHEAD); } catch (e) { report('forecast', e); return null; }
  }
  /** What the next sessions say in one sentence. */
  function forecastText(f) {
    var on = M().on(get(), options().available), n = f.sessions.length, times = function (ex) { return f.share[ex] || 0; };
    var more = M().more(get(), on), out = on.filter(function (ex) { return !times(ex); });
    if (more.length) return listing(more.map(function (ex) { return name(ex) + ' in ' + times(ex); })) + ' of the next ' + n + '.' + (out.length && on.length >= MANY ? ' With fewer on, the others come back sooner.' : '');
    if (!out.length) return 'Everything that is on comes at least once.';
    return names(out) + (out.length > 1 ? ' come' : ' comes') + ' after that.' + (on.length >= MANY ? ' With fewer on, each comes back sooner.' : '');
  }
  function forecastEl() {
    var f = forecast();
    if (!f || !f.sessions.some(function (s) { return s.exercises.length; })) return null;
    return U.el('div', { class: 'forecast', 'data-forecast': '' }, [
      U.el('ol', { class: 'fc-list', 'aria-label': 'Your next ' + f.sessions.length + ' sessions' }, f.sessions.map(function (s, i) {
        return U.el('li', { class: 'fc-row', 'data-forecast-i': String(i) }, [U.el('span', { class: 'fc-n mono', 'aria-hidden': 'true' }, i ? ['', '2nd', '3rd'][i] || i + 1 + 'th' : 'Next')].concat(s.exercises.map(function (ex) {
          return U.el('span', { class: 'fc-ex' + (state(ex) === 'more' ? ' is-more' : ''), 'data-fc-ex': ex }, name(ex)); })));
      })),
      U.el('p', { class: 'hint', 'data-forecast-text': '' }, forecastText(f))]);
  }

  // ---- X3: one exercise's sheet
  function canSkip() { return S() && typeof S().skip === 'function'; }
  /** o.tonight: it stands in tonight's plan; o.last: it is the only one there; o.onChange runs after the sheet closed when something changed. */
  function sheet(ex, o) {
    o = o || {};
    var was = M().key(get()), skipped = false, next = null;
    var h = ES.ui.sheet({ title: name(ex), cls: 'sheet-mix', body: function (b) {
      b.appendChild(U.el('p', null, (SAY[ex] || ES.ui.sessionInfo.exInfo(ex).short || '') + '.'));
      b.appendChild(U.el('p', { class: 'mix-ask', id: 'mix-ask' }, 'How often should it come?'));
      b.appendChild(switchEl(ex, {}));
      b.appendChild(U.el('div', { class: 'row-buttons' }, [
        o.tonight && canSkip() && !o.last ? ES.ui.button('Not tonight', { attrs: { 'data-not-tonight': ex }, onClick: function () { S().skip(ex); skipped = true; h.close('skip'); } }) : null,
        ES.ui.button('How it works', { kind: 'ghost', attrs: { 'data-mix-help': ex }, onClick: function () { next = function () { ES.ui.exerciseHelp(ex); }; h.close('help'); } })]));
    }, actions: [{ label: 'Done', kind: 'primary', value: 'done' }], onClose: function () {
      if ((skipped || M().key(get()) !== was) && o.onChange) o.onChange(ex, skipped ? 'skip' : state(ex));
      if (next) setTimeout(next, 0);
    } });
    return h;
  }

  // ---- X5: one question before the second session
  function finished() {
    var W = ES.ui.w, log = store().peek('log') || {};
    return (log.sessions || []).filter(function (s) { return s && !s.demo && W.counts(s); }).length;
  }
  function asked() { return !!(prof().cards || {})[ASKED]; }
  function answered() { store().update('profile', function (r) { r.cards = r.cards || {}; if (!r.cards[ASKED]) r.cards[ASKED] = Date.now(); }); }
  /** Only between the first and the second session, only while the mix is untouched, and never again once answered or skipped. */
  function due() { return ready() && finished() === 1 && !asked() && !get().at; }
  function question(o) {
    if (!due()) return null;
    o = o || {};
    var from = (P().P && P().P.MORE_FROM || 2) + 1;
    return U.el('section', { class: 'card mix-card', 'data-mix-question': '', 'aria-labelledby': 'mix-q' }, [
      U.el('h2', { class: 'h-small', id: 'mix-q' }, 'What do you want most?'),
      U.el('p', { class: 'hint' }, 'It comes more often from your ' + (['', 'first', 'second', 'third', 'fourth', 'fifth'][from] || from + 'th') + ' session on. You can change it any time in My mix.'),
      goalsEl({ fresh: true, onChange: function (id) { answered(); if (o.onDone) o.onDone(id); } }),
      ES.ui.button('Skip', { small: true, kind: 'ghost', attrs: { 'data-mix-skip': '' }, onClick: function () { answered(); if (o.onDone) o.onDone(null); } })]);
  }

  ES.ui.mix = { SAY: SAY, AHEAD: AHEAD, ready: ready, get: get, save: save, state: state, change: change, switchEl: switchEl, goalsEl: goalsEl, goalText: goalText, refresh: refresh, noun: noun, names: names, listing: listing,
    options: options, plan: plan, signature: signature, forecast: forecast, forecastText: forecastText, forecastEl: forecastEl, sheet: sheet, finished: finished, due: due, question: question };
})(window.ES, window);
