/* ES.ui.tutorial — the two-minute start (CONTRACTS §11). Plays an exercise's tutorial.steps:
   caption (the next action is always stated; Continue looks ready at once and acts from 0.6 s, an earlier tap is
   kept and acted on then; Enter and Space work on every card; captions that move on by themselves stay ≥ minMs,
   default 3 s), demo (a worked example with the
   answer marked and every foil labelled; it covers each foil type the practice trials use), practice (real
   answers with feedback; the right answer sits in a different key each time). Ends with the Chimera link.
   Screen 'tutorial' params: { exId, set } inside a session, or { exId, resume:true } from a set's Help.
   Exercise hooks (exA request; guarded): ES.ex[id].tutorialTrial(step, stepIndex, rng) builds demo/practice
   trials (it then owns forcing and key positions); ES.ex[id].openHelp() behind "How it works" on the first
   caption. Step fields beyond §11: title, next (button label), notes (foil wording), replayOnMiss (true or
   replay indices). A wrong practice answer offers "Try a new one" (a new trial of the same step, never one whose words
   were shown: the kit remembers a whole run) up to step.tries (default 3) tries; a partly right answer moves on unless
   step.partOk is false (fix3-ui, FRESH-A M4: a near miss shows the format was understood). step.textFor(trial) words a
   step for the trial it drew (Repair's sentences and phrases). Kind 'show' (fix3-ui, FRESH-B H1): the exercise's own
   marked example, ES.ex[id].tutorialShow(step, host) → {done, pause, resume, abort} (Seek: the voice on the path, then off
   it). A step whose sound cannot be prepared twice is passed over with a plain message (RV P1); the set then plays. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var cur = null, LOCK_MS = 600, MAX_FAILS = 2;
  /** FRESH-A L10: "tap" on a touch screen, "click" (and "pick" for answers) with a mouse. */
  function fine() { if (ES.ui.fineInput) return ES.ui.fineInput(); try { return !!(win.matchMedia && win.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) { return false; } }
  function tap() { return fine() ? 'click' : 'tap'; }

  function stepsOf(exId) {
    var info = ES.ui.session.exInfo(exId);
    return (info.tutorial && info.tutorial.steps || []).filter(function (s) { return s && /^(caption|demo|practice|show)$/.test(s.kind); });
  }
  function comfortDials(exId) {
    var defs = (ES.engine.dials || {})[exId] || [], out = {};
    // comfort is a fixed easy level in dial units; null (Strange family dials) means "leave unset", so a
    // tutorial's forced family is the only one set.
    defs.forEach(function (d) { if (d && d.id != null && d.comfort !== null) out[d.id] = d.comfort !== undefined ? d.comfort : d.start; });
    return out;
  }
  function hook(exId) { var X = ES.ex[exId]; return X && typeof X.tutorialTrial === 'function' ? X : null; }
  function makeTrial(exId, step, key, stepIndex) {
    var force = step.force || {};
    var rng = ES.core.rng('tutorial:' + exId + ':' + key);
    if (exId === 'demo') return ES.ui.demo.make(rng, { dials: force.dials, warmup: true });
    var X = hook(exId);
    if (X) {
      var own = X.tutorialTrial(step, stepIndex, rng);
      if (own) { if (own.seed == null) own.seed = rng.seed; if (!own.ex) own.ex = exId; return own; }
    }
    var setting = { dials: Object.assign(comfortDials(exId), force.dials || {}), focus: null, anchor: true, warmup: true };
    var t = ES.engine.items[exId].make(rng, setting, { tutorial: true, force: force.items, mode: 'tutorial' });
    if (t && !t.setting) t.setting = setting;
    if (t && t.seed == null) t.seed = rng.seed;
    if (t && !t.ex) t.ex = exId;
    return t;
  }
  function answerIdx(t) {
    var s = t && t.question && t.question.slots && t.question.slots[0];
    if (!s) return -1;
    return (s.options || []).map(function (o) { return String(o && typeof o === 'object' ? (o.id != null ? o.id : o.value) : o); }).indexOf(String(s.answer));
  }
  function foilTypes(t) {
    var set = {};
    ((t && t.question && t.question.slots) || []).forEach(function (s) { Object.keys(s.foils || {}).forEach(function (k) { set[s.foils[k]] = true; }); });
    return set;
  }
  /** Prepare every step's trial up front: practice answers in new keys, the example covering the practice's foils. */
  function prepare(exId, steps) {
    var usedIdx = [], need = {}, trials = [];
    steps.forEach(function (st, k) {
      if (st.kind !== 'practice') return;
      var t = null;
      for (var tries = 0; tries < (hook(exId) ? 1 : 16); tries++) {
        t = makeTrial(exId, st, k + ':' + tries, k);
        if (usedIdx.indexOf(answerIdx(t)) < 0) break;
      }
      usedIdx.push(answerIdx(t));
      Object.keys(foilTypes(t)).forEach(function (f) { need[f] = true; });
      trials[k] = t;
    });
    steps.forEach(function (st, k) {
      if (st.kind !== 'demo') return;
      var t = null;
      for (var tries = 0; tries < (hook(exId) ? 1 : 24); tries++) {
        t = makeTrial(exId, st, k + ':' + tries, k);
        var have = foilTypes(t);
        if (Object.keys(need).every(function (f) { return have[f]; })) break;
      }
      trials[k] = t;
    });
    return trials;
  }

  function mount(root, params) {
    var exId = params.exId || 'demo', steps = stepsOf(exId), info = ES.ui.session.exInfo(exId), k = 0, trials;
    // fixT12 (FRESH-12 M1): a closing caption flagged end: true is said on the end card, not on a screen of its own
    var endText = steps.length && steps[steps.length - 1].kind === 'caption' && steps[steps.length - 1].end ? steps.pop().text : '';
    try { trials = prepare(exId, steps); } catch (e) {
      if (win.console) console.error('[tutorial]', e);
      steps = steps.filter(function (s) { return s.kind === 'caption'; });
      trials = [];
    }
    var total = steps.length + 1;
    cur = { timer: null, view: null, aborted: false };
    var count = U.el('span', { class: 'mono tut-count' });
    var host = U.el('div', { class: 'tut-host' });
    // fix4-ui (FRESH-C 13): Skip asks first and says what happens; the step on screen waits meanwhile
    var skip = U.el('button', { type: 'button', class: 'btn btn-ghost btn-small', 'data-skip-tutorial': '', 'aria-label': 'Skip the tutorial', on: { click: function () { askSkip(); } } }, 'Skip');
    root.appendChild(U.el('div', { class: 'tut trial' }, [
      U.el('header', { class: 'trial-bar tut-bar' }, [
        // FRESH-C 9: on a phone the step count goes under the title, so the exercise's name is never cut
        U.el('div', { class: 'tb-mid' }, [U.el('div', { class: 'tb-line tut-line' }, [U.el('span', { class: 'tb-title' }, 'How to play: ' + info.name), count])]),
        ES.core.playtest.enabled() ? ES.core.playtest.noteButton(function () { return 'tutorial:' + exId + ':' + (k + 1); }, { cls: 'tb-note' }) : null,
        skip]),
      host]));
    document.documentElement.classList.add('in-trial');
    // A hidden tab stops the sound; coming back plays it again (once: the trial view's pause rule, RV L2).
    cur.onVis = function () { if (!cur || !cur.view) return; if (document.hidden) cur.view.pause(); else cur.view.resume(); };
    document.addEventListener('visibilitychange', cur.onVis);
    // Enter or Space on a card (caption, a passed-over step, "You are ready") presses its button wherever focus is.
    cur.onKey = function (e) {
      if (!cur || cur.aborted || (e.key !== 'Enter' && e.key !== ' ') || (ES.ui.sheetOpen && ES.ui.sheetOpen())) return;
      var a = document.activeElement, btn = host.querySelector('.tut-card [data-continue]');
      if (!btn || (a && a !== btn && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      if (a === btn && !btn.disabled) return;             // the button's own key press
      e.preventDefault();
      if (btn.disabled) { if (cur.early) cur.early(); return; }
      btn.click();
    };
    document.addEventListener('keydown', cur.onKey);

    function clearTimer() { if (cur && cur.timer) { clearTimeout(cur.timer); cur.timer = null; } }
    /** fixT12 (FRESH-12b H1): the step count is a strip of marks, as in a set's bar; "Step 2 of 5" is said to screen
        readers and stays the element's text. */
    function paintCount() {
      var at = Math.min(k + 1, total), strip = U.el('span', { class: 'tut-dots', 'aria-hidden': 'true' });
      for (var i = 1; i <= total; i++) strip.appendChild(U.el('i', { class: i < at ? 'is-done' : i === at ? 'is-now' : null }));
      U.clear(count);
      count.appendChild(U.el('span', { class: 'sr-only' }, 'Step ' + at + ' of ' + total));
      count.appendChild(strip);
    }
    function show() {
      if (!cur || cur.aborted) return;
      clearTimer();
      paintCount();
      if (k >= steps.length) { last(); return; }
      var st = steps[k];
      if (st.kind === 'caption') caption(st);
      else if (st.kind === 'show') runShow(st);
      else runTrial(st, trials[k]);
    }
    function caption(st) {
      var minMs = Math.max(3000, st.minMs | 0), auto = st.then === 'auto', label = st.next || 'Continue', X = ES.ex[exId];
      var nextNote = U.el('p', { class: 'tut-next' }, auto ? 'Next: the following step starts by itself.' : 'Next: ' + tap() + ' ' + label + '.');
      // Ready-looking at once (FRESH-A #2, FRESH-B C5): for its first 0.6 s the button keeps its normal look but takes
      // no click (a tap that lands then, or Enter, is kept and acted on at 0.6 s).
      var early = false, step = k;
      function go() { if (!cur || cur.aborted || k !== step) return; k++; show(); }
      var btn = ES.ui.button(label, { kind: 'primary', wide: true, disabled: !auto, cls: 'is-wait', attrs: { 'data-continue': '' }, onClick: go });
      cur.early = function () { early = true; };
      var howBtn = k === 0 && X && typeof X.openHelp === 'function' ? ES.ui.button('How it works', { kind: 'ghost', small: true, attrs: { 'data-how': '' },
        onClick: function () { try { X.openHelp(); } catch (e) { /* ignore */ } } }) : null;
      U.clear(host);
      host.appendChild(U.el('div', { class: 'tut-card card', 'data-step': 'caption' }, [st.title ? U.el('h2', { class: 'h-small' }, st.title) : null,
        U.el('p', { class: 'tut-text' }, st.text), nextNote, auto ? null : btn, howBtn]));
      var card = host.querySelector('.tut-card');
      if (card) card.addEventListener('pointerup', function (e) {     // a tap on the waiting button (it lets taps through)
        if (!btn.disabled) return;
        var r = btn.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) early = true;
      });
      cur.timer = setTimeout(function () {
        if (auto) { k++; show(); return; }
        btn.disabled = false; btn.classList.remove('is-wait'); cur.early = null;
        if (early) go(); else U.focus(btn);
      }, auto ? minMs : LOCK_MS);
    }
    /** A step whose sound could not be prepared twice: say so and move on (RV P1). */
    function passOver() {
      U.clear(host);
      var btn = ES.ui.button('Continue', { kind: 'primary', wide: true, attrs: { 'data-continue': '' }, onClick: function () { k++; show(); } });
      host.appendChild(U.el('div', { class: 'tut-card card', 'data-step': 'failed' }, [
        U.el('p', { class: 'tut-text' }, 'This step’s sound could not be prepared on this device, so the tutorial moves on.'),
        U.el('p', { class: 'tut-next' }, 'Next: ' + tap() + ' Continue.'), btn]));
      U.focus(btn);
    }
    /** An exercise's own example (kind 'show'): it draws its screen and its Continue; nothing else runs meanwhile. */
    function runShow(st) {
      var X = ES.ex[exId], h = null;
      U.clear(host);
      var slot = U.el('div', { class: 'tut-trial tut-show' });
      host.appendChild(U.el('p', { class: 'tut-caption', 'data-step': 'show' }, st.text || ''));
      host.appendChild(slot);
      try { h = X && typeof X.tutorialShow === 'function' ? X.tutorialShow(st, slot, { next: st.next || 'Continue' }) : null; } catch (e) { if (win.console) console.error('[tutorial show]', e); h = null; }
      if (!h || !h.done) { k++; show(); return; }
      cur.view = h;
      h.done.then(function (out) { if (!cur || cur.aborted || (out && out.aborted)) return; cur.view = null; k++; show(); });
    }
    function runTrial(st, trial, attempt) {
      if (!trial) { k++; show(); return; }
      attempt = attempt || 1;
      U.clear(host);
      var tries = st.tries > 0 ? st.tries : 3, partOk = st.partOk !== false;
      var text = typeof st.textFor === 'function' ? (function () { try { return st.textFor(trial, attempt); } catch (e) { return st.text; } })() : st.text;
      // 1.0.1 (plan A2): the options appear only when the sound has ended, and the hint says so; fixT12 (FRESH-12 M1,
      // FRESH-12b M2): only on the first practice trial of a tutorial without an example, which shows that already
      var firstTrial = steps.slice(0, k).every(function (x) { return x.kind !== 'demo' && x.kind !== 'practice'; }) && attempt === 1;
      var hint = !(firstTrial && st.kind === 'practice') ? null : U.el('span', { class: 'tut-next-inline' },
        'Next: listen; when the sound ends, ' + (fine() ? 'pick' : 'tap') + ' your answer.');
      // a retry says it is a new one (FRESH-B L1): its words have not been on screen
      var cap = U.el('p', { class: 'tut-caption', 'data-step': st.kind }, [attempt > 1 ? 'A new one. ' : '', text || '', hint ? ' ' : '', hint]);
      var slot = U.el('div', { class: 'tut-trial' });
      host.appendChild(cap);
      host.appendChild(slot);
      var label = st.next || 'Continue', practice = st.kind === 'practice';
      function retry(r) { return !!r && !r.correct && attempt < tries && !(partOk && (+r.prop || 0) > 0); }
      // FRESH-12 M10: time to read the step before its sound (its caption at a careful reader's 230 words a minute,
      // 1.5–4 s), and in a practice trial one "Listen again" before answering
      var leadMs = Math.max(1500, Math.min(4000, Math.round(String(text || '').split(/\s+/).filter(Boolean).length / 230 * 60000)));
      var view = ES.ui.trialView.run(slot, { trial: trial, mode: practice ? 'practice' : 'demo', autoNext: false, leadMs: leadMs, listenAgain: practice ? 1 : 0,
        nextLabel: label, answerNote: typeof st.answerNote === 'string' ? st.answerNote : exId === 'demo' ? 'the red voice' : 'the answer',
        score: ES.ui.session.plainScorer(trial), foilWords: st.notes, replaysIfRight: false,
        nextLabelFor: function (r) {
          var again = practice && retry(r), n = trial.question && trial.question.slots ? trial.question.slots.length : 1;
          // fixT12 (FRESH-12b L7): a miss that brings a new item says what lets the player go on
          if (again && !cap.querySelector('[data-tut-rule]')) cap.appendChild(U.el('span', { class: 'tut-rule', 'data-tut-rule': '' },
            partOk && n > 1 ? 'Get one of the ' + (['', 'one', 'two', 'three'][n] || n) + ' right to go on.' : 'Get it right to go on.'));
          return again ? 'Try a new one' : label;
        },
        autoReplays: function (r) { return practice && r && !r.correct && st.replayOnMiss ? (Array.isArray(st.replayOnMiss) ? st.replayOnMiss : [0]) : []; } });
      cur.view = view;
      view.done.then(function (out) {
        if (!cur || cur.aborted || (out && out.aborted)) return;
        if (out && out.skipped) {                          // unplayable: a new trial, at most twice per step (RV P1)
          if (cur.failK !== k) { cur.failK = k; cur.fails = 0; }
          cur.fails++;
          if (cur.fails >= MAX_FAILS) { passOver(); return; }
          runTrial(st, makeTrial(exId, st, k + ':fail:' + cur.fails, k), attempt);
          return;
        }
        if (out && out.voided) {                           // paused twice while it played: the same step, a new trial
          cur.voids = (cur.voids || 0) + 1;
          runTrial(st, makeTrial(exId, st, k + ':void:' + cur.voids, k), attempt);
          return;
        }
        if (practice && out && retry(out.result)) {
          runTrial(st, makeTrial(exId, st, k + ':again:' + attempt, k), attempt + 1);
          return;
        }
        k++; show();
      });
    }
    function last() {
      U.clear(host);
      host.appendChild(U.el('div', { class: 'tut-card card', 'data-step': 'end' }, [
        U.el('p', { class: 'tut-text' }, 'You are ready.'),
        endText ? U.el('p', { 'data-end-text': '' }, endText) : null,
        U.el('p', null, ['Earshot was built by the Chimera community on Discord. Join us: ', ES.core.chimera.linkEl('discord.gg/chmr', { where: 'tutorial', cls: 'chimera-tap' })]),
        ES.ui.button(params.resume ? 'Back to the set' : 'Start the set', { kind: 'primary', wide: true, attrs: { 'data-continue': '' }, onClick: function () { finish(false); } })
      ]));
      U.focus(host.querySelector('[data-step="end"] [data-continue]'));
    }
    function askSkip() {
      if (!cur || cur.aborted || cur.asking) return;
      var s = ES.ui.session, set = !params.resume && s.active() && s.currentSet() && s.currentSet().exId === exId && !s.currentSet().results.length;
      var v = cur.view, paused = false;
      if (v && typeof v.pause === 'function' && (!v.state || v.state() !== 'paused')) { try { v.pause(); paused = true; } catch (e) { paused = false; } }
      cur.asking = true;
      var h = ES.ui.sheet({ title: 'Skip the tutorial?', role: 'alertdialog', cls: 'sheet-skip',
        // fixT12 (FRESH-12b L16): a set that never moves the levels (Wild Night) does not say that its first trial counts
        body: (set ? (s.currentSet().plan && s.currentSet().plan.learn === false ? 'The set starts at once, with no practice.' : 'The set starts at once, with no practice: its first answer counts.')
          : 'You leave the tutorial here.') + ' Help can replay the tutorial at any time.',
        actions: [{ label: 'Back to the tutorial', kind: 'secondary', value: 'back', attrs: { 'data-skip-cancel': '' } },
          { label: 'Skip it', kind: 'primary', value: 'skip', attrs: { 'data-skip-confirm': '' } }] });
      h.closed.then(function (val) {
        if (!cur || cur.aborted) return;
        cur.asking = false;
        if (val === 'skip') { finish(true); return; }
        if (paused && cur.view === v && typeof v.resume === 'function') { try { v.resume(); } catch (e) { /* the step goes on from its own button */ } }
      });
    }
    function finish(skipped) {
      if (!cur || cur.aborted) return;
      clearTimer();
      if (cur.view) cur.view.abort();
      cur.aborted = true;
      ES.core.store.update('profile', function (r) { r.tutorials = r.tutorials || {}; r.tutorials[exId] = true; });
      ES.hooks.emit('tutorial:done', { exId: exId, skipped: !!skipped });
      var s = ES.ui.session;
      if (!params.resume && s.active() && s.currentSet() && s.currentSet().exId === exId && !s.currentSet().results.length) s.afterTutorial();
      else ES.core.router.back();
    }
    // 1.1 plan D1: the exercise's sounds before the first step (ES.ui.packGate; nothing shows when they are in)
    var gate = ES.ui.packGate && exId !== 'demo' ? ES.ui.packGate.run(host, exId, { name: info.name }) : null;
    if (gate) {
      cur.gate = gate;
      gate.done.then(function (r) { if (!cur || cur.aborted || !r || r.aborted) return; cur.gate = null; show(); });
    } else show();
  }
  function unmount() {
    if (cur) {
      cur.aborted = true;
      if (cur.gate) cur.gate.abort();
      if (cur.timer) clearTimeout(cur.timer);
      if (cur.view) cur.view.abort();
      if (cur.onVis) document.removeEventListener('visibilitychange', cur.onVis);
      if (cur.onKey) document.removeEventListener('keydown', cur.onKey);
    }
    cur = null;
    document.documentElement.classList.remove('in-trial');
  }

  if (!ES.ui.screens.tutorial) ES.ui.screens.tutorial = { mount: mount, unmount: unmount, deepLink: false };
  ES.ui.tutorial = { steps: stepsOf, prepare: prepare, needs: function (exId) { return ES.ui.session.needsTutorial(exId); } };
})(window.ES, window);
