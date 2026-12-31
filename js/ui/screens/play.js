/* Screen 'play' — runs the current set of the session (CONTRACTS §11). 'keyword' exercises (and the demo) run
   trial after trial through ES.ui.trialView; 'custom' ones get ES.ex[id].custom(root, api). The chrome is
   hidden: a slim bar with Pause, the exercise and its level, progress dots (progress only, never a score),
   Help, and a playtest Note in test builds. A hidden tab stops the sound and opens the pause sheet.
   1.1: each trial names its condition (ES.ui.trialCue, plan B2), and the listen-only blocks the set's flow asks for
   run between trials (ES.ui.listenBlock, plan B1) before the set goes on or ends.
   1.1 plan D1: before the set's first trial (keyword or custom view) the sounds it reads are loaded
   (ES.ui.packGate: "Loading sounds…" only when a pack is missing), so no stimulus ever waits for a pack. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var cur = null;

  function pauseIcon() {
    return U.svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', focusable: 'false' },
      [U.svg('rect', { x: 6.5, y: 5, width: 3.6, height: 14, rx: 1 }), U.svg('rect', { x: 13.9, y: 5, width: 3.6, height: 14, rx: 1 })]);
  }
  /** The trial on screen (1-based): during its feedback it is the one just answered (RV P14), so the dots, the heading
      and the pause sheet always agree (fix3-ui, FRESH-B L7). */
  /** RV12-recheck N1: can this set hold a surprise? Only when its engine context has a surprise plan (sc.set.ev; the
      one set in five without surprises has one too, at rate 0, so the mark never tells which). Path and Free sets, the
      daily minute, weekly sets, yardsticks and check sets have none, so they show no mark, no stop and no Pause stop. */
  function evPlanned(set) { return !!(set && !set.demo && set.sc && set.sc.set && set.sc.set.ev); }
  function noun(n) { return ES.ui.sessionInfo.noun(cur && cur.set ? cur.set.exId : '', n); }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function onScreen(set) {
    var st = cur && cur.view && typeof cur.view.state === 'function' ? cur.view.state() : '';
    return Math.max(1, Math.min(set.results.length + (/^(feedback|example|done)$/.test(st) ? 0 : 1), set.n));
  }
  function paintDots(ol, set) {
    U.clear(ol);
    var n = set.n, at = onScreen(set), done = at - 1, h1 = cur && cur.h1;   // the screen's heading for screen readers (RV A4)
    if (cur && cur.practice) {                        // a practice board is not a trial of the set (FRESH-B L7)
      ol.setAttribute('aria-label', 'Practice, before ' + noun(1) + ' 1 of ' + n);
      if (h1) h1.textContent = (cur.name || '') + ', practice';
      for (var j = 0; j < Math.min(n, 30); j++) ol.appendChild(U.el('li'));
      return;
    }
    // fixT12 (FRESH-12 L8): a set in which surprises can come says so in the bar, the same for every such set (one set
    // in five has none: the mark never tells which); static, painted between trials; gone after Stop surprises
    var SU = ES.ui.surprise, sp = evPlanned(set) && SU && typeof SU.active === 'function' && SU.active(set.exId) ? (SU.mode() === 'full' ? 'Full' : 'Soft') : '';
    // fixT12 (FRESH-12b M4): a set that plays Storm says so in the bar, like the surprises mark
    var storm = !!(cur && cur.storm), wild = !!(set.plan && set.plan.kind === 'wild');
    ol.setAttribute('aria-label', cap(noun(1)) + ' ' + at + ' of ' + n + (wild ? ', Wild Night' : '') + (storm ? ', Storm' : '') + (sp ? ', surprises on (' + sp + ')' : ''));
    // RV11-a11y M1: the heading carries the trial's condition, as the label above the prompt shows it
    if (h1) h1.textContent = (cur.name || '') + ', ' + noun(1) + ' ' + at + ' of ' + n + (cur.cue ? ': ' + cur.cue.label + (cur.cue.run ? ', ' + cur.cue.run.n + ' of ' + cur.cue.run.len + ' in a row' : '') : '');
    if (n > 30) ol.appendChild(U.el('li', { class: 'dots-count mono' }, at + '/' + n));
    else for (var i = 0; i < n; i++) ol.appendChild(U.el('li', { class: i < done ? 'is-done' : i === done ? 'is-now' : '' }));
    if (wild) ol.appendChild(U.el('li', { class: 'dots-tag mono', 'aria-hidden': 'true', title: set.plan.title || 'Wild Night', 'data-wild-on': '' }, 'Wild Night'));
    if (storm) ol.appendChild(U.el('li', { class: 'dots-tag mono', 'aria-hidden': 'true', title: 'Storm: everything at once; these answers never move your levels', 'data-storm-on': '' }, 'Storm'));
    if (sp) ol.appendChild(U.el('li', { class: 'dots-tag mono', 'aria-hidden': 'true', title: 'Surprises on: ' + sp, 'data-surprises-on': sp }, 'Surprises'));
  }
  /** The level in the bar: the dial's name shortens first, its value only when it alone is too long for the bar,
      and then from its start (FRESH-B C6; css/screens.css .tb-val). The value sits in a <bdi> so its own
      left-to-right order holds inside the right-to-left box that puts the cut at the start. */
  function setLevel(el, text, keepLab) {
    U.clear(el);
    text = String(text || '');
    el.title = text;
    var i = text.lastIndexOf(' · ');
    if (i < 0) el.appendChild(U.el('span', { class: 'tb-val' }, U.el('bdi', null, text)));
    else {
      el.appendChild(U.el('span', { class: 'tb-lab' }, text.slice(0, i + 3)));
      el.appendChild(U.el('span', { class: 'tb-val' }, U.el('bdi', null, text.slice(i + 3))));
    }
    fitLevel(el, keepLab);
  }
  /** fix3-ui (FRESH-A L1, FRESH-B L9): no cut words in the bar. A dial name that does not fit whole steps aside (the
      condition label above the prompt names it); a value that does not fit whole keeps its part after the last comma
      ("+10 dB"), else from its first number ("5 dB apart"). Measured once, before the trial's sound starts; nothing
      changes while it plays. */
  function fitLevel(el, keepLab) {
    var lab = el.querySelector('.tb-lab'), val = el.querySelector('.tb-val'), b = val && val.firstChild;
    function cut(x) { return !!x && x.scrollWidth > x.clientWidth + 1; }
    if (!val || !el.isConnected) return;
    if (lab && !keepLab && (cut(lab) || lab.clientWidth < 12)) lab.style.display = 'none';
    if (cut(val) && b) { var t = b.textContent, j = t.lastIndexOf(', '); if (j > 0) b.textContent = t.slice(j + 2); }
    if (cut(val) && b) { var m = b.textContent.match(/[+\u2212-]?\d[\s\S]*$/); if (m && m.index > 0) b.textContent = m[0]; }   // "5 dB apart"
  }
  function savedChip() {
    var st = ES.core.store.status();
    return st.saved ? null : U.el('span', { class: 'chip chip-warn tb-chip', title: 'Progress is not being saved' }, 'Not saved');
  }

  function mount(root, params) {
    var sess = ES.ui.session;
    if (!sess.active() || !sess.currentSet()) { ES.core.router.go('home', {}, { reset: true }); return; }
    var set = sess.currentSet(), info = sess.exInfo(set.exId);
    ES.ui.inSet = true;
    if (ES.ui.toast && ES.ui.toast.clear) ES.ui.toast.clear();     // RV11-play P11: nothing from Home stays into the set
    ES.core.clock.resume('away');
    document.documentElement.classList.add('in-trial');
    var level = U.el('span', { class: 'tb-level mono' });
    // fixT12 (FRESH-12b L16): a Wild Night stop names its exercise in the bar (the night is a tag under it), so a phone
    // never cuts the title to "Wild Night · A co…" and the level keeps its name
    var wildSet = set.plan.kind === 'wild';
    var dots = U.el('ol', { class: 'dots' }), h1 = U.el('h1', { class: 'sr-only' }), title = U.el('span', { class: 'tb-title' }, wildSet ? info.name : set.plan.title || info.name);
    var bar = U.el('header', { class: 'trial-bar' }, [
      U.el('button', { type: 'button', class: 'tb-btn', 'aria-label': 'Pause', 'data-pause': '', on: { click: openPause } }, pauseIcon()),
      U.el('div', { class: 'tb-mid' }, [U.el('div', { class: 'tb-line' }, [title, level]), dots]),
      savedChip(),
      ES.core.playtest.enabled() ? ES.core.playtest.noteButton(function () { return 'play:' + set.exId + ':' + (set.results.length + 1); }, { cls: 'tb-note' }) : null,
      U.el('button', { type: 'button', class: 'tb-btn tb-help', 'aria-label': 'Help', 'data-help': '', on: { click: function () { openHelp(); } } }, '?')
    ]);
    var host = U.el('div', { class: 'trial-host' });
    root.appendChild(U.el('div', { class: 'trial', 'data-ex': set.exId }, [h1, bar, host]));
    cur = { view: null, aborted: false, host: host, set: set, sheet: null, h1: h1, name: set.plan.title || info.name };
    paintDots(dots, set);
    function onVis() {
      if (!cur || cur.aborted) return;
      if (document.hidden) { if (cur.view) cur.view.pause(); }
      else if (cur.view && typeof cur.view.state === 'function' && cur.view.state() === 'paused') openPause();
    }
    cur.onVis = onVis;
    document.addEventListener('visibilitychange', onVis);

    var me = cur;
    function held(fn) { return ES.ui.afterSheet(fn, function () { return cur === me && !me.aborted; }); }   // no sound under Pause or Help

    var packsOk = false;
    if (info.view === 'custom' && typeof info.custom === 'function') {
      withPacks(function custom() {
        if (!cur || cur.aborted || held(custom)) return;
        if (!set.results.length && !set.introShown && ruleOf(set)) { intro(set, custom); return; }
        runCustom(host, set, info);
      });
      return;
    }
    loop();

    /** The set's sounds, once per mount, before anything plays (plan D1); a failure offers Try again or Skip. */
    function withPacks(then) {
      if (packsOk || !ES.ui.packGate) { packsOk = true; then(); return; }
      var g = ES.ui.packGate.run(host, set, { name: set.plan.title || info.name, onSkip: function () { if (cur && !cur.aborted) sess.endSetEarly({ reason: 'sounds' }); },
        onPresent: function () { sess.usePresent(); } });
      cur.gate = g;
      g.done.then(function (r) {
        if (cur) cur.gate = null;
        if (!cur || cur.aborted || !r || r.aborted || r.skipped) return;
        packsOk = true;
        then();
      });
    }
    function loop() {
      if (!cur || cur.aborted || !sess.active()) return;
      var s = sess.currentSet();
      if (s !== set) return;
      if (!packsOk) { withPacks(loop); return; }
      if (held(loop)) return;
      if (listenNow(set)) return;                                  // a listen-only block is due (after its trials)
      if (set.results.length >= set.n) { sess.finishSet(); return; }
      cur.view = null; cur.cue = null;                             // the trial before has ended: the next one is on screen
      paintDots(dots, set);
      if (!set.results.length && !set.introShown && introOf(set)) { intro(set, loop); return; }
      var trial = null, err = null;
      try { trial = sess.makeTrial(); } catch (e) { err = e; reportErr(e); }
      if (!trial && !err) { sess.finishSet(); return; }          // the engine says the set is complete
      // RV11b-code H2b: the engine tags its errors (flow.errorKind: 'code' a fault in the app, 'material' nothing in this
      // build for the trial), and the set's end says which
      var ek = err && ES.engine && ES.engine.flow && typeof ES.engine.flow.errorKind === 'function' ? ES.engine.flow.errorKind(err) : null;
      if (!trial) { if (sess.replaceTrial(null, 'generator: ' + (err && err.message || err), ek)) setTimeout(loop, 0); return; }
      var place = trial.meta && trial.meta.decision ? ES.ui.sessionInfo.pathPlace(set.exId, trial.meta.decision.path) : null;
      if (place) {                                   // Path mode shows its stage and step (RV P4)
        title.textContent = place.stage;
        var lv = sess.levelText(trial), j = lv.lastIndexOf(' · ');
        setLevel(level, 'Path step ' + place.pos + ' of ' + place.of + ' · ' + (j >= 0 ? lv.slice(j + 3) : lv), true);   // the step is not a dial name: it stays
      } else setLevel(level, sess.levelText(trial));
      root.querySelector('.trial').setAttribute('data-index', String(set.results.length));
      // the condition's name, before the sound and static during it; Path's stage is already the title (plan B2)
      var cue = ES.ui.trialCue ? ES.ui.trialCue.of(trial, set.lastCond === undefined ? null : set.lastCond) : null;
      if (cue && place && cue.label === place.stage) cue = null;
      set.lastCond = cue ? cue.label : null;
      cur.cue = cue; cur.storm = !!(trial.meta && trial.meta.storm); paintDots(dots, set);
      var view = ES.ui.trialView.run(host, { trial: trial, mode: 'set', score: sess.scorer(trial), cue: cue,
        onResult: function (result, resp, prepared) { sess.record(prepared || trial, result, resp); },
        // 1.2 B7: the stop control between trials whenever surprises can come in this set (never during a sound);
        // fixT12 (FRESH-12b M3): on screen at once, also while a replay plays; a tap stops that replay, and nothing
        // in this trial plays its surprise again (trialview: dropEvents)
        between: function () {
          if (set.demo || !ES.ui.surprise || !evPlanned(set)) return null;
          return ES.ui.surprise.stopControl(set.exId, { onStop: function () {
            var v = cur && cur.view;
            if (!v) return;
            try { if (typeof v.state === 'function' && /^(feedback|example)$/.test(v.state()) && typeof v.pause === 'function') v.pause(); } catch (e) { reportErr(e); }
            try { if (typeof v.dropEvents === 'function') v.dropEvents(); } catch (e) { reportErr(e); }
          } });
        },
        // 1.3 K20: after a right answer the next trial is drawn and its sound made while the player reads "Right"
        onWait: function () { var t = null; try { t = sess.drawAhead(); } catch (e) { reportErr(e); } if (t && ES.ui.trialView.early) ES.ui.trialView.early(t); },
        onTense: function (v, t) { sess.tense(t, v); } });
      cur.view = view;
      view.done.then(function (out) {
        if (!cur || cur.aborted || (out && out.aborted)) return;
        // A trial that could not play, or was interrupted twice, is replaced by a new one (never charged).
        if (out && (out.skipped || out.voided) && !sess.replaceTrial(trial, out.voided ? 'voided' : out.error)) return;
        loop();
      });
    }
    /** A listen-only block the set's flow asks for (plan B1): run it, then go on. False when none is due. */
    function listenNow(s) {
      var F = ES.engine && ES.engine.flow;
      if (!s.sc || !ES.ui.listenBlock || !F || typeof F.listen !== 'function') return false;
      if (typeof F.listenDue === 'function' ? !F.listenDue(s.sc) : !(s.lastOut && s.lastOut.listen)) return false;
      var blk = null;
      try { blk = F.listen(s.sc); } catch (e) { reportErr(e); }
      if (!blk) return false;
      // nothing playable came back (the build had no new item): count none and go on, no screen to tap through
      if (!(blk.items || []).some(function (x) { return x && x.audio; })) { ES.ui.listenBlock.count(s, blk, 0); return false; }
      setLevel(level, blk.label || 'Listen only');
      var view = ES.ui.listenBlock.run(host, { set: s, blk: blk });
      cur.view = view;
      view.done.then(function (out) { if (!cur || cur.aborted || (out && out.aborted)) return; loop(); });
      return true;
    }
    /** U4: back after two weeks or more away from the app, each exercise says its rule once more before its first trial
        (ES.ui.sessionInfo.ruleDue). */
    function ruleOf(s) {
      if (s.ruleDue === undefined) s.ruleDue = !s.demo && ES.ui.sessionInfo.ruleDue(s.exId, sess.state());
      return s.ruleDue ? { eyebrow: 'How ' + info.name + ' goes', lines: [ES.ui.sessionInfo.RULES[s.exId]], seen: null, rule: true } : null;
    }
    /** What to say before a set starts: the rule after a long time away, an overnight check or fresh-ears set (plan.text), and the set's answer format
        (1.1 M4: a "Type it" round; six choices the first time). */
    function introOf(s) {
      var p = s.plan || {}, out = ruleOf(s), rule = !!out;
      if (p.text && !rule) out = { eyebrow: p.kind === 'fresh' ? 'A gentle start' : p.kind === 'overnight' ? 'Morning check' : 'This set', lines: [p.text], seen: null };
      else if (p.text) out.lines.push(p.text);
      var a = ES.ui.answerBox && ES.ui.answerBox.intro ? ES.ui.answerBox.intro(s.exId, p.answer, s.sc && s.sc.answer) : null;
      if (a) { out = out || { eyebrow: a.eyebrow, lines: [], seen: null }; out.lines.push(a.text); out.seen = a.seen; out.answer = p.answer.mode === 'type' ? 'type' : 'six'; }
      return out;
    }
    /** Say what this set is before it starts (static; no sound yet). */
    function intro(s, then) {
      var it = introOf(s);
      U.clear(host);
      host.appendChild(U.el('div', { class: 'tut-card card set-intro', 'data-set-intro': it.answer || '', 'data-rule': it.rule ? s.exId : null }, [
        U.el('p', { class: 'eyebrow mono' }, it.eyebrow)].concat(it.lines.map(function (t, i) { return U.el('p', { class: i ? 'set-intro-more' : 'tut-text' }, t); }), [
        U.el('p', { class: 'tut-next' }, 'Next: tap Start, then listen.'),
        ES.ui.button('Start', { kind: 'primary', wide: true, attrs: { 'data-intro-start': '' }, onClick: function () { s.introShown = true; if (it.seen) it.seen(); then(); } })
      ])));
    }
    function reportErr(e) {
      if (win.console) console.error('[play]', e);
      if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'play', msg: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
    }
    function runCustom(host2, s, inf) {
      var api = { engine: ES.engine, audio: ES.audio, ui: ES.ui, set: { index: s.index, n: s.n, exId: s.exId, plan: s.plan, answered: s.results.length },
        done: function (result) { if (cur && !cur.aborted) sess.finishSet(result || {}); },
        rate: function () { return ratingSheet(s.exId, s.index); },
        /** Record an answered trial; the view's own flow (if it drives ES.engine.flow) already updated the learner. */
        record: function (trial, result, response) { if (cur && !cur.aborted) sess.record(trial, result, response, { learned: true }); paintDots(dots, s); },
        level: function (text) { setLevel(level, text == null ? '' : String(text)); },
        progress: function () { if (cur) cur.practice = false; paintDots(dots, s); },
        /** A practice board or scene before the set's trials (Seek): the bar, the heading and Pause say practice. */
        practice: function (on) { if (cur) { cur.practice = !!on; paintDots(dots, s); } },
        flow: function (sc) { s.sc = sc || null; } };
      try {
        var h = inf.custom(host2, api);
        if (h && typeof h.pause === 'function' && typeof h.resume === 'function') cur.view = h;   // Pause, Help, hidden tab, unmount
      } catch (e) {
        reportErr(e);
        U.clear(host2);
        host2.appendChild(U.el('div', { class: 'card' }, [U.el('p', null, 'This exercise could not start.'),
          ES.ui.button('End the set', { kind: 'primary', onClick: function () { sess.endSetEarly(); } })]));
      }
    }
  }
  function ratingSheet(exId, setIndex) {
    if (!ES.core.playtest.enabled()) return Promise.resolve(null);
    var h = ES.ui.sheet({ title: 'Quick rating', body: function (b) {
      b.appendChild(ES.core.playtest.ratingEl(exId, { set: setIndex, onDone: function (v) { h.close(v); } }));
    } });
    return h.closed;
  }
  function openPause() {
    if (!cur || ES.ui.sheetOpen()) return;
    // the trial on screen: during its feedback it is the one just answered (RV P14)
    var set = cur.set, n = set.n, i = onScreen(set);
    if (cur.view) cur.view.pause();
    ES.core.clock.pause('menu');
    // RV12-play M6, FRESH-12 M5 (fixE12): the stop is in Pause too, the control a startled player reaches for at once
    var SU = ES.ui.surprise, canStop = !set.demo && !set.evStopped && evPlanned(set) && !!(SU && typeof SU.active === 'function' && SU.active(set.exId));
    var h = ES.ui.sheet({ title: 'Paused', cls: 'sheet-pause', body: function (b) {
      b.appendChild(U.el('p', null, cur.view && cur.view.isListen ? 'Sentences to listen to, after ' + noun(1) + ' ' + set.results.length + ' of ' + n +
        '. What you heard so far counts; nothing is lost while you pause.' : cur.practice ? 'A practice board: it does not count. Nothing is lost while you pause.'
        : cap(noun(1)) + ' ' + i + ' of ' + n + ' in this set. Nothing is lost while you pause.'));
      if (canStop) b.appendChild(U.el('p', { class: 'hint', 'data-pause-stop-note': '' }, 'Stop surprises ends them for the rest of this session; this ' + noun(1) + ' goes on without the surprise.'));
    }, actions: [
      canStop ? { label: 'Stop surprises', value: 'stop-surprises', attrs: { 'data-pause-stop-surprises': '' } } : null,
      { label: 'End set', value: 'end', attrs: { 'data-end-set': '' } },
      { label: 'Help', value: 'help' },
      { label: 'Resume', kind: 'primary', value: 'resume', attrs: { 'data-resume': '' } }
    ].filter(Boolean) });
    h.closed.then(function (v) {
      ES.core.clock.resume('menu');
      if (!cur) return;
      if (v === 'end') { cur.aborted = true; if (cur.view && typeof cur.view.abort === 'function') cur.view.abort(); ES.ui.session.endSetEarly(); return; }
      if (v === 'help') { openHelp(true); return; }
      if (v === 'stop-surprises') {
        SU.stopNow();
        // the trial on screen goes on without its sound where the view can drop it (trialview: dropEvents)
        if (cur.view && typeof cur.view.dropEvents === 'function') { try { cur.view.dropEvents(); } catch (e) { if (win.console) console.error('[play]', e); } }
      }
      if (cur.view) cur.view.resume();
    });
  }
  function openHelp(fromPause) {
    if (!cur || ES.ui.sheetOpen()) return;
    var set = cur.set, info = ES.ui.session.exInfo(set.exId), X = ES.ex[set.exId];
    if (cur.view) cur.view.pause();
    ES.core.clock.pause('menu');
    var hasTut = !!(info.tutorial && info.tutorial.steps && info.tutorial.steps.length);
    var acts = [hasTut ? { label: 'Replay the tutorial', value: 'tutorial' } : null,
      { label: fromPause ? 'Resume' : 'Back to the set', kind: 'primary', value: 'resume' }].filter(Boolean);
    function after(v) {
      ES.core.clock.resume('menu');
      if (!cur) return;
      if (v === 'tutorial') { ES.core.router.go('tutorial', { exId: set.exId, resume: true }); return; }
      if (cur.view) cur.view.resume();
    }
    ES.ui.exerciseHelp(set.exId, acts).then(after);        // the exercise's own "How it works", with our actions
  }
  function unmount() {
    if (cur) {
      cur.aborted = true;
      if (cur.gate) cur.gate.abort();
      if (cur.view && typeof cur.view.abort === 'function') cur.view.abort();
      document.removeEventListener('visibilitychange', cur.onVis);
      // Left mid-set (Back, Help → tutorial): the set waits; invitations may show again and the clock rests.
      var s = ES.ui.session.currentSet();
      if (ES.ui.session.active() && s && !s.finished) { ES.ui.inSet = false; ES.core.clock.pause('away'); }
    }
    cur = null;
    ES.ui.quiet(false);
    document.documentElement.classList.remove('in-trial');
  }

  // the phone's Back pauses a set, as the Pause button does; the sheet offers End set (js/core/backkey.js)
  if (!ES.ui.screens.play) ES.ui.screens.play = { mount: mount, unmount: unmount, deepLink: false, spareBacks: 3, onBack: function () { if (!cur) return false; openPause(); return true; } };
})(window.ES, window);
