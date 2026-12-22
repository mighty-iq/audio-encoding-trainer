/* Screen 'probe' — the probe runner (CONTRACTS §0, §11). params {items:[{probe}], kind, i, done:[…]}: one probe
   per mount; Next mounts the following item. Flow: intro (what it measures, how to answer, practice note) → Start
   (inside the tap: audio unlock) → the Lab's sound packs when one is missing (1.1 D1: "Loading sounds…", runner-parts.js)
   → trials: render → play once → answer → next, with no right/wrong feedback (a
   check-in measures; training teaches) → the run is saved → result with its margin, trend state and Next.
   While sound plays nothing on screen changes, toasts wait and store writes wait; ES.ui.inSet holds Chimera
   invitations until the result panel. Fix round 1 (lead rulings H2, M7): a sound that did not play (no audio, a
   suspended or interrupted context, a play that timed out) is never answered, scored or saved: the trial waits behind
   "The sound didn't play — tap to try again", whose tap re-unlocks audio. After a pause (or a hidden tab) the sound is
   replayed at most once per trial; a second pause while it plays voids the trial (never charged) and a new trial at
   the same level follows; after 3 voided trials the run ends unsaved. Renders time out after 15 s (retry). Fits
   360×640 without scrolling. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var RN = L.runner = L.runner || {};
  var cur = null;
  function U() { return ES.core.util; }
  function R() { return L.records; }
  var KIND = { baseline: 'baseline', weekly: 'weekly check-in', retention: 'retention check', extra: 'extra run', through: 'check-in' };

  RN.start = function (items, kind) {
    var list = (items || []).filter(function (it) { return it && L.probes[it.probe]; }).map(function (it) { return { probe: it.probe, second: !!it.second }; });
    if (!list.length) return false;
    return ES.core.router.go('probe', { items: list, kind: kind || 'extra', i: 0, done: [] });
  };
  function settings() { return ES.core.store.peek('profile').settings || {}; }
  function finishedRuns(id) { return id === 'diary' ? R().runsOf([], 'diary', R().diary()).length : R().runsOf(R().all(), id).length; }
  function pauseIcon() {
    var u = U();
    return u.svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', focusable: 'false' },
      [u.svg('rect', { x: 6.5, y: 5, width: 3.6, height: 14, rx: 1 }), u.svg('rect', { x: 13.9, y: 5, width: 3.6, height: 14, rx: 1 })]);
  }
  /** Unexpected errors go to the console as errors; handled sound failures (render timeout) as warnings. Both are kept
      for the playtest report. */
  function report(e, handled) {
    if (root.console) (handled ? console.warn : console.error)('[lab runner]', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: handled ? 'lab-sound' : 'lab', msg: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }

  function mount(rootEl, params) {
    L.ui.css();
    var u = U(), items = params.items || [], i = params.i || 0, kind = params.kind || 'extra', done = params.done || [];
    if (!items.length) { ES.core.router.go('lab', {}, { replace: true }); return; }
    var item = items[i], def = item && L.probes[item.probe];
    var title = u.el('span', { class: 'tb-title' }, def ? def.name : 'Check-in');
    var level = u.el('span', { class: 'tb-level mono' }, items.length > 1 ? 'Part ' + (i + 1) + ' of ' + items.length : '');   // FRESH-B L10
    var dots = u.el('ol', { class: 'dots', 'aria-label': 'Progress' });
    // 1.2 (contract §0): a probe with sudden sounds keeps a stop control in view between trials, never during a sound
    var stopBtn = def && def.events ? ES.ui.button('Stop', { small: true, cls: 'lab-stop', attrs: { 'data-lab-stop': '', 'aria-label': 'Stop this check-in and its sudden sounds' }, onClick: function () { stopEvents(); } }) : null;
    if (stopBtn) stopBtn.style.visibility = 'hidden';
    var bar = u.el('header', { class: 'trial-bar' }, [
      u.el('button', { type: 'button', class: 'tb-btn', 'aria-label': 'Pause', 'data-lab-pause': '', on: { click: function () { openPause(); } } }, pauseIcon()),
      u.el('div', { class: 'tb-mid' }, [u.el('div', { class: 'tb-line' }, [title, level]), dots]),
      stopBtn,
      ES.core.playtest && ES.core.playtest.enabled() ? ES.core.playtest.noteButton(function () { return 'probe:' + (def ? def.id : '') + ':' + (cur && cur.run ? cur.run.i : 0); }, { cls: 'tb-note' }) : null
    ]);
    var host = u.el('div', { class: 'trial-host' });
    rootEl.appendChild(u.el('div', { class: 'trial lab-run', 'data-lab-run': def ? def.id : '' }, [bar, host]));
    cur = { host: host, dots: dots, def: def, items: items, i: i, kind: kind, done: done, run: null, player: null, widget: null, tok: 0, state: 'intro', trial: null, prevInSet: !!ES.ui.inSet, stopBtn: stopBtn };
    cur.onVis = function () { if (root.document.hidden && cur && (cur.state === 'listen' || cur.state === 'loading' || cur.state === 'cue' || cur.state === 'answer')) openPause(); };
    root.document.addEventListener('visibilitychange', cur.onVis);
    ['pointerdown', 'keydown', 'input'].forEach(function (ev) { root.document.addEventListener(ev, onInput, true); });
    if (!def) { summary(); return; }
    var av = def.available();
    if (!av.ok) { notAvailable(av.why); return; }
    intro();
  }

  /** E5: how many never-heard sentences Open sentences has left for this player. */
  function openLeft() {
    var p = L.probes.open, left = p.left(L.ledger.seen(R().all()));
    return left >= p.n ? 'New sentences for you: ' + left + ', about ' + Math.floor(left / p.n) + (Math.floor(left / p.n) === 1 ? ' run.' : ' runs.') + ' Each sentence is heard once.'
      : 'You have heard nearly every sentence this check-in has, so some come back; new ones arrive in a later build.';
  }
  /** RV121 M2: with a sheet open (Pause while the sounds load, or right after an answer) the next step waits for it to
      close, so no sound is heard under it, nor measured. */
  function held(fn) {
    if (!ES.ui.sheetOpen()) return false;
    var me = cur, off = ES.hooks.on('sheet', function (s) {
      if (s.open) return;
      off();
      setTimeout(function () { if (cur && cur === me && cur.state !== 'done') fn(); }, 0);   // after the sheet's own answer
    });
    return true;
  }
  /** setTimeout bound to the current run: it does nothing if another run (or no run) is mounted by then. */
  function later(fn, ms) { var me = cur; setTimeout(function () { if (cur && cur === me && cur.state !== 'done') fn(); }, ms); }
  function panel(children) { var u = U(); U().clear(cur.host); var p = u.el('section', { class: 'card lab-panel' }, children); cur.host.appendChild(p); return p; }
  function paintDots(n, k) {
    var u = U(); u.clear(cur.dots);
    if (n > 30) { cur.dots.appendChild(u.el('li', { class: 'dots-count mono' }, Math.min(k + 1, n) + '/' + n)); return; }
    for (var j = 0; j < n; j++) cur.dots.appendChild(u.el('li', { class: j < k ? 'is-done' : j === k ? 'is-now' : '' }));
  }
  function notAvailable(why) {
    var u = U();
    panel([u.el('h1', { 'data-autofocus': '' }, cur.def.name), u.el('p', null, why || 'This check-in arrives in a later build.'), nextButton()]);
  }
  function intro() {
    var u = U(), def = cur.def, done = finishedRuns(def.id), pr = typeof def.practiceRuns === 'number' ? def.practiceRuns : 1;
    var practice = def.id !== 'diary' && done < pr;   // E5: sentence probes count from their third run
    cur.practice = practice;
    var hp = settings().headphones;
    panel([
      u.el('p', { class: 'eyebrow mono' }, (def.reach || def.distance) + ' · ' + (practice ? 'practice run' : (cur.items[cur.i].second ? 'second run · ' : '') + (KIND[cur.kind] || 'check-in')) + ' · about ' + def.minutes + ' min'),
      u.el('h1', { 'data-autofocus': '' }, def.name),
      u.el('p', { class: 'lead' }, def.short),
      u.el('p', null, [u.el('strong', null, 'How to answer: '), def.answerHow]),
      // FRESH-B L10: one counter on the intro (the bar's "Part 1 of 2"); the practice run is said in words
      u.el('p', { class: 'hint' }, practice ? (pr > 1 ? 'This is the ' + (['first', 'second', 'third'][done] || 'next') + ' of ' + (['', 'one', 'two', 'three'][pr] || pr) + ' practice runs: it gets you used to the task and does not count toward your trend.' : 'This first run is practice: it gets you used to the task and does not count toward your trend.') +
        ' Check-ins, practice included, give no right-or-wrong feedback: just your best answer each time.' : 'No right-or-wrong feedback during check-ins: just your best answer each time.'),
      def.id === 'open' ? u.el('p', { class: 'hint', 'data-lab-left': '' }, openLeft()) : null,
      def.id === 'diary' ? null : u.el('p', { class: 'hint' }, 'Sound: ' + (hp ? 'headphones' : 'speaker') + '. Use the same setup each time; a quiet spot helps.'),
      def.events ? u.el('p', { class: 'hint', 'data-lab-events-note': '' }, 'Sudden sounds come in some trials, never announced. Between trials a Stop button at the top ends the check-in; nothing is saved then.') : null,
      ES.ui.button(def.id === 'diary' ? 'Start the diary' : 'Start', { kind: 'primary', wide: true, attrs: { 'data-lab-start': '' }, onClick: begin }),
      backButton(false)   // FRESH-12 M6: never a dead end
    ]);
    // 1.2: what the probe reads from the record (held-out kinds and places, the dose block, surprise settings)
    cur.ctx = {};
    if (typeof def.context === 'function') { try { cur.ctx = def.context() || {}; } catch (e) { report(e); cur.ctx = {}; } }
    cur.packs = typeof def.packs === 'function' ? def.packs(cur.ctx) : [];
    if (RN.parts && RN.parts.prefetch) RN.parts.prefetch(def, cur.packs);   // 1.1 D1: the Lab's sounds load while the intro is read
  }
  function begin() {
    var def = cur.def, A = ES.audio, me = cur, btn = cur.host.querySelector('[data-lab-start]');
    if (cur.state !== 'intro') return;                           // a second tap on Start
    if (def.id !== 'diary' && A && A.ctx && A.ctx.ensure) { try { A.ctx.ensure(); if (A.ctx.unlock) A.ctx.unlock(); } catch (e) { report(e); } }
    if (btn) btn.disabled = true;
    cur.state = 'packs';                                          // 1.1 D1: the first sound waits for the Lab's packs
    var go = function () { if (cur === me && cur.state === 'packs' && !held(go)) start(); };
    if (RN.parts && RN.parts.sounds) cur.gate = RN.parts.sounds(def, cur.host, go, abort, cur.packs); else go();
  }
  function start() {
    var def = cur.def;
    var form = R().nextForm(def.id), pid = R().pid(), seed = 'lab:' + pid + ':' + def.id + ':' + form + ':' + Date.now().toString(36), hist = {};
    try { hist = R().history(def.id); } catch (e) { report(e); }
    var opts = Object.assign({ prevEst: R().prevEst(def.id), playerSeed: pid, seen: hist.seen, lastHeard: hist.lastHeard, avoid: hist.avoid }, cur.ctx || {});
    try { cur.run = def.make(form, ES.core.rng(seed), opts); }
    catch (e) { report(e); cur.state = 'done'; notAvailable('This check-in could not start: ' + (e && e.message || e)); return; }
    cur.form = form; cur.seed = seed; cur.t0 = Date.now(); cur.hp = !!settings().headphones;
    try { cur.dev = L.ledger.device(); } catch (e) { cur.dev = null; }
    ES.ui.inSet = true;
    root.document.documentElement.classList.add('in-trial');
    if (cur.run.preview) preview(); else loop();
  }

  // ---- sound
  var MAX_VOIDS = 3;
  RN.renderTimeoutMs = 15000;   // L7: a render that hangs falls back to the retry state (tests shorten it)
  function withTimeout(p, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error('the sound took too long to prepare')); }, ms);
      p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  function render(spec, seed) {
    return Promise.resolve(ES.audio.render(spec, { seed: seed })).then(function (r) {
      if (cur && r && r.report && r.report.spatial && spec.spatial && spec.spatial !== 'mono') cur.spatial = r.report.spatial;   // Space: 'hrtf' or the 'ild' head model
      if (cur) cur.report = r && r.report ? r.report : null;   // 1.2: word and event times as delivered (Through scores by them)
      return r && r.buffer ? r.buffer : r;
    });
  }
  function stopVis(on) { if (cur && cur.stopBtn) cur.stopBtn.style.visibility = on ? 'visible' : 'hidden'; }
  /** 1.2: the stop control of a probe with sudden sounds: the sound stops and the run ends unsaved. */
  function stopEvents() {
    if (!cur || cur.state === 'done' || cur.state === 'intro') return;
    stopVis(false);
    endUnsaved('You stopped the check-in, so nothing was saved. Sudden sounds in training are unchanged: Settings › Surprises turns them down or off.', true);
  }
  /** Resolves true when the audio context runs (tries to resume a suspended one first). */
  function running() {
    var c = ES.audio && ES.audio.ctx;
    if (!c || typeof c.state !== 'function') return Promise.resolve(true);
    if (c.state() === 'running') return Promise.resolve(true);
    return Promise.resolve(c.unlock ? c.unlock(800) : null).then(function () { return c.state() === 'running'; }, function () { return false; });
  }
  function play(buf, onEnd) {
    var tok = ++cur.tok, ended = false;
    ES.ui.quiet(true); if (ES.core.store.hold) ES.core.store.hold();
    function end(res) { if (ended) return; ended = true; ES.ui.quiet(false); if (ES.core.store.release) ES.core.store.release(); if (cur && tok === cur.tok) { cur.player = null; onEnd(res || {}); } }
    cur.playAt = Date.now();
    try { cur.player = ES.audio.play(buf) || {}; } catch (e) { report(e); end({ ok: false, reason: 'error' }); return; }
    cur.player._end = end;
    Promise.resolve(cur.player.ended).then(function (r) { end(r && typeof r === 'object' ? r : { ok: true }); }, function () { end({ ok: false, reason: 'error' }); });
  }
  function stopSound() {
    if (!cur || !cur.player) return;
    var p = cur.player; cur.player = null; cur.tok++;
    try { if (p.stop) p.stop(); } catch (e) { /* ignore */ }
    if (p._end) p._end({ stopped: true });
  }
  /** Render and play one spec; the status is set before playback. then() runs only when the sound played to its end. */
  function sound(spec, seed, statusEl, text, then) {
    if (!ES.audio || typeof ES.audio.render !== 'function' || typeof ES.audio.play !== 'function') { noSound(statusEl, 'unavailable'); return; }
    clearRetry(statusEl);
    statusEl.textContent = 'Getting the sound ready…';
    cur.state = 'loading';
    stopVis(false);
    var tok = cur.tok;
    withTimeout(render(spec, seed), RN.renderTimeoutMs).then(function (buf) {
      return running().then(function (ok) { return { buf: buf, ok: ok, report: cur ? cur.report : null }; });
    }).then(function (x) {
      if (!cur || tok !== cur.tok || cur.state !== 'loading') return;
      if (!x.ok) { noSound(statusEl, 'suspended'); stopVis(true); return; }
      statusEl.textContent = text;
      cur.state = 'listen';
      play(x.buf, function (r) {
        if (!cur || cur.state !== 'listen') return;
        if (r.ok === false) { noSound(statusEl, r.reason || 'failed'); stopVis(true); return; }   // never heard: never answered (H2)
        then({ report: x.report });
      });
    }, function (e) {
      report(e, true);
      if (!cur || tok !== cur.tok || cur.state !== 'loading') return;
      cur.state = 'error';
      stopVis(true);
      statusEl.textContent = 'This sound could not be prepared.';
      retryRow(statusEl, 'Try again');
    });
  }
  function clearRetry(statusEl) { var box = statusEl && statusEl.parentNode, old = box && box.querySelector('[data-lab-retry-row]'); if (old) old.parentNode.removeChild(old); }
  function retryRow(statusEl, label) {
    clearRetry(statusEl);
    var row = U().el('div', { class: 'row-buttons', 'data-lab-retry-row': '' }, [
      ES.ui.button(label, { kind: 'primary', attrs: { 'data-lab-retry': '' }, onClick: function () {
        var A = ES.audio;   // inside the tap: wake the audio up again, then play the same, never-heard sound
        if (A && A.ctx) { try { A.ctx.ensure(); if (A.ctx.unlock) A.ctx.unlock(); } catch (e) { report(e); } }
        clearRetry(statusEl); replay();
      } }),
      ES.ui.button('End the check-in', { attrs: { 'data-lab-abort': '' }, onClick: abort })]);
    statusEl.parentNode.insertBefore(row, statusEl.nextSibling);
  }
  /** The sound did not play: the trial waits (no answer panel, nothing recorded). */
  function noSound(statusEl, why) {
    cur.state = 'nosound';
    cur.noSound = (cur.noSound || 0) + 1;
    if (why === 'unavailable') {
      statusEl.textContent = 'Sound is unavailable here, so this check-in cannot run. Nothing was saved.';
      var row = U().el('div', { class: 'row-buttons', 'data-lab-retry-row': '' }, [ES.ui.button('End the check-in', { kind: 'primary', attrs: { 'data-lab-abort': '' }, onClick: abort })]);
      statusEl.parentNode.insertBefore(row, statusEl.nextSibling);
      return;
    }
    statusEl.textContent = 'The sound didn’t play. Check the volume and that no other app is using sound.';
    retryRow(statusEl, 'Tap to try again');
  }

  // ---- stages
  function preview() {
    var u = U(), pv = cur.run.preview, status = u.el('p', { class: 'lab-status', 'aria-live': 'polite' });
    var again = ES.ui.button('Hear the voice again', { attrs: { 'data-lab-preview': '' }, onClick: function () { if (cur.state === 'ready') go(); } });
    var startB = ES.ui.button('Begin', { kind: 'primary', attrs: { 'data-lab-begin': '' }, onClick: function () { if (cur.state === 'ready') { cur.state = 'run'; loop(); } } });
    panel([u.el('h1', null, 'Meet the voice'), u.el('p', null, pv.text + ' Two other voices will talk over it; tap what this one said.'), status, u.el('div', { class: 'lab-preview' }, [again, startB])]);
    again.disabled = startB.disabled = true;
    function go() { again.disabled = startB.disabled = true; sound(pv.audio, cur.seed + ':preview', status, 'Listen: this is your voice…', function () { cur.state = 'ready'; status.textContent = '“' + pv.said + '”'; again.disabled = startB.disabled = false; }); }
    cur.replay = go;
    go();
  }
  function loop() {
    if (!cur || !cur.run || held(loop)) return;
    var t = null;
    try { t = cur.run.next(); } catch (e) { report(e); }
    if (!t) { finish(); return; }
    // the 17:37 UTC ruling (RV12-code H1, H2): a trial with sounds plays only while the settings as they are now allow
    // them (Off, a kind switched off, Soft, the session's stop); otherwise the run ends unsaved
    if (cur.def.events && L.eventsAllowed && !L.eventsAllowed(t)) { endUnsaved('Surprises were stopped, switched off or made gentler since this check-in began, so it ended here and nothing was saved. It opens again with your settings as they are.', true); return; }
    cur.trial = t;
    cur.heardPauses = 0;
    var p = cur.run.progress();
    paintDots(p.n, p.i);
    if (t.ui.kind === 'story' || t.ui.kind === 'diary') {
      if (RN.parts && RN.parts[t.ui.kind]) RN.parts[t.ui.kind](t); else notAvailable('This check-in needs the newest app files: reload the page.');
      return;
    }
    stageTrial(t);
  }
  function stageTrial(t) {
    var u = U(), status = u.el('p', { class: 'lab-status', 'aria-live': 'polite' });
    var onAnswer = function (resp) {
      if (!cur || cur.state !== 'answer') return;
      cur.state = 'saving';
      resp = resp || {};
      resp.rt = rtNow();   // E3: [first input, answer] in ms after the keys opened (null after a pause)
      try { cur.run.record(t, resp); } catch (e) { report(e); }
      status.textContent = 'Next…';
      later(loop, 350);
    };
    var k = t.ui.kind, w = k === 'matrix' ? L.ui.matrixPanel(t.ui.columns, onAnswer) : k === 'keypad' ? L.ui.keypad(t.ui.len || 3, onAnswer)
      : k === 'typed' ? L.ui.typed(onAnswer, { label: t.ui.prompt }) : L.ui.choice(t.ui.options, onAnswer);
    if (cur.widget && cur.widget.destroy) cur.widget.destroy();
    cur.widget = w;
    u.clear(cur.host);
    // Space: the target's name (its call sign) shows before the sound and stays, unchanged, while it plays; the status
    // shares its line (a trial still fits 360×640 with ten rows of keys)
    var cue = null;
    if (t.ui.cue) { status = u.el('span', { class: 'lab-status', 'aria-live': 'polite' }); cue = u.el('div', { class: 'lab-cue', 'data-lab-cue': '' }, [u.el('span', { class: 'hint' }, 'Listen for'), u.el('strong', null, t.ui.cue), status]); }
    var prompt = k === 'matrix' ? null : u.el('p', { class: 'lab-prompt' }, t.ui.prompt);
    cur.host.appendChild(u.el('div', { class: 'lab-stage', 'data-lab-trial': String(t.i), 'data-lab-kind': k }, [cue ? null : status, cue, prompt, w.el]));
    cur.replay = function () { sound(t.audio, t.seed, status, 'Listen…', ready); };
    function ready(x) {
      if (!cur) return;
      if (x && x.report) t.report = x.report;   // 1.2: delivered word and event times for the probe's scoring
      cur.state = 'answer'; cur.openAt = Date.now(); cur.firstAt = 0; cur.rtVoid = false;
      stopVis(true);
      status.textContent = k === 'matrix' ? (t.ui.cue ? '· four words, then Done' : 'One word per column, then Done.') : k === 'typed' ? 'Type it, then Done.' : '';
      if (RN.parts) RN.parts.caption(status, t);
      w.enable();
    }
    if (t.ui.cue) { cur.state = 'cue'; later(function () { if (cur.state === 'cue') cur.replay(); }, 900); }   // the name shows ≥ 0.9 s before the sound
    else cur.replay();
  }
  /** E3: the first tap or key after the answer keys open, from any widget (capture phase, so nothing is missed). */
  function onInput() { if (cur && cur.state === 'answer' && !cur.firstAt) cur.firstAt = Date.now(); }
  function rtNow() {
    if (!cur || !cur.openAt || cur.rtVoid) return null;
    var now = Date.now();
    return [cur.firstAt ? cur.firstAt - cur.openAt : now - cur.openAt, now - cur.openAt];
  }
  function replay() { if (cur && typeof cur.replay === 'function') { stopSound(); cur.replay(); } }

  // ---- end of a run
  function finish() {
    var def = cur.def, fin = cur.run.finish(), now = Date.now(), u = U(), before = L.schedule(R().state(now)).baseline.complete;
    var oldTrend = def.id === 'diary' ? null : R().trend(def.id);
    var saved;
    if (def.id === 'diary') {
      var wk = u.weekKey(cur.t0), items = def.items.map(function (it) { var v = fin.extra.ratings[it.id]; return { id: it.id, v: v >= 1 && v <= 5 ? v : null }; });
      saved = ES.core.store.update('diary', function (d) { d.entries = (d.entries || []).filter(function (e) { return e.week !== wk; }).concat([{ week: wk, at: cur.t0, items: items }]); });
    } else {
      // FRESH-12 H2: a run that measured nothing (Through: the voice was not followed even without a sound) is kept as
      // set aside (aborted), so it is never a practice run, a baseline or a trend point, and closes nothing
      var none = !!fin.unmeasured;
      var rec = { id: u.uid('run'), probe: def.id, form: cur.form, seed: cur.seed, at: cur.t0, end: now, practice: !!cur.practice, kind: cur.kind,
        proc: cur.run.proc || def.proc, est: none ? { m: null, s: null } : fin.est, n: fin.n, unit: def.unit, trials: fin.trials, extra: fin.extra, edge: none ? null : fin.edge || null, hp: cur.hp, aborted: none };
      if (fin.items) rec.items = fin.items;           // E5: the sentences heard, never given again
      if (cur.dev) rec.dev = cur.dev;                 // E3: response times compare within one device
      if (cur.spatial) rec.spatial = cur.spatial;
      saved = R().add(rec);
      if (!none) ES.hooks.emit('lab:run', { probe: def.id, est: fin.est, practice: !!cur.practice, kind: cur.kind });
      // 1.2 C6 (engine composure.js): a measured Through run after a full block of surprise sessions is the block's
      // held-out check; the next block starts
      if (def.id === 'through' && saved && !none && !cur.practice && cur.ctx && cur.ctx.block && cur.ctx.block.due) {
        try { var C = ES.engine && ES.engine.composure, lr = L.learner && L.learner(); if (C && lr) { C.checked(lr); if (lr.save) lr.save(); } } catch (e) { report(e); }
      }
    }
    stopVis(false);
    ES.ui.inSet = cur.prevInSet;
    root.document.documentElement.classList.remove('in-trial');
    cur.state = 'done';
    if (fin.unmeasured) { notMeasured(fin.unmeasured, saved); return; }
    var tr = def.id === 'diary' ? R().trend('diary') : R().trend(def.id), after = L.schedule(R().state(now)).baseline.complete;
    cur.done = cur.done.concat([{ probe: def.id, m: fin.est.m, s: fin.est.s, practice: !!cur.practice }]);
    var value = fin.est.m == null ? 'No items answered' : cap(L.exporter.showRun(def.id, { est: fin.est })), invites = u.el('div', { class: 'invites' });
    var edgeWord = fin.est.m == null || def.id === 'diary' ? '' : fin.edge === 'bottom' ? ' or worse' : fin.edge === 'top' ? ' or better' : '';
    var margin = def.id === 'newplace' ? (fin.est.m != null ? ' ' + L.exporter.rangeText(def.id, { est: fin.est }) : '') : fin.est.s && def.id !== 'diary' && !fin.edge ? ' give or take ' + (def.unit === 'dB' ? U().round(fin.est.s, 1) + '\u00a0dB' : def.id === 'rooms' ? '×' + U().round(Math.pow(2, fin.est.s / 6.02), 1) + ' in distance' : Math.round(fin.est.s) + ' points') : '';
    var line = def.id === 'diary' ? (fin.extra.answered + ' of ' + def.items.length + ' answered; saved for this week.') : cur.practice ? 'Practice run: it got you used to the task and does not count toward your trend.'
      : tr.ok ? 'Trend: ' + (L.stats.VERDICT_TEXT[tr.verdict] || tr.verdict) + '.' : cap(L.stats.VERDICT_TEXT[tr.verdict] || 'Saved') + '.';
    panel([
      u.el('p', { class: 'eyebrow mono' }, def.name + ' · ' + (cur.practice ? 'practice run' : KIND[cur.kind] || 'run') + (saved ? ' · saved' : ' · not saved on this device')),
      u.el('h1', { 'data-autofocus': '' }, [u.el('span', { class: 'mono' }, (edgeWord ? 'about ' : '') + value + edgeWord), margin ? u.el('span', { class: 'hint' }, margin) : null]),
      fin.est.m != null && def.id !== 'diary' ? u.el('p', { 'data-lab-better': '' }, def.id === 'newplace' ? placeLine(fin) : def.id === 'through' ? throughLine(fin.est.m) : betterLine(def, fin.est.m)) : null,
      u.el('p', null, line),
      fin.edge ? u.el('p', { class: 'hint', 'data-lab-edge': fin.edge }, fin.edge === 'top' ? 'You reached the far end of this check-in’s range: your true value may be better still.'
        : 'This run reached the easiest setting this check-in has, so the result is only approximate.') : null,
      ES.core.playtest && ES.core.playtest.enabled() ? ES.core.playtest.ratingEl('probe:' + def.id, {}) : null,
      invites, nextButton()
    ]);
    if (!before && after) ES.core.chimera.invite('milestone', { el: invites, title: 'Baseline complete', detail: 'Your weekly check-ins start in about a week. Compare notes with other listeners.' });
    else if (tr.verdict === 'clear' && (!oldTrend || oldTrend.verdict !== 'clear')) ES.core.chimera.invite('milestone', { el: invites, title: 'A clear gain', detail: def.name + ': ' + L.exporter.showGain(def.id, tr.gain) + ' better than your baseline.' });
  }
  function cap(t) { return String(t).charAt(0).toUpperCase() + String(t).slice(1); }
  /** FRESH-B M4: which way is better, in words, with what this result means where the probe says it plainly. */
  /** FRESH-12 H2: a run that measured nothing: said plainly, with what to try, and only a way back to the Lab. */
  function notMeasured(why, saved) {
    var u = U(), k = why && why.k != null ? why.k : null, n = why && why.n != null ? why.n : null;
    panel([u.el('p', { class: 'eyebrow mono' }, cur.def.name + ' · not measured'), u.el('h1', { 'data-autofocus': '', 'data-lab-unmeasured': why && why.why || 'yes' }, 'Not measured'),
      u.el('p', null, 'Even without a sudden sound, about as many words were right as guessing gives' + (k !== null && n ? ' (' + k + ' of ' + n + ')' : '') +
        ', so this run cannot show what a sudden sound costs you. Nothing was added to your results.'),
      u.el('p', { class: 'hint' }, 'Try a quieter spot, headphones or a little more volume, then start the check again from the Lab.'),
      backButton(true)]);
  }
  /** The way out of a check-in: back to the Lab (primary when it is the only button). */
  function backButton(primary) {
    return ES.ui.button('Back to the Lab', { kind: primary ? 'primary' : null, wide: true, attrs: { 'data-lab-back': '' }, onClick: function () { abort(); } });
  }
  /** FRESH-12 L16: what Through's number is. */
  function throughLine(m) {
    var v = Math.round(Math.abs(m) * 10) / 10;
    return 'Lower is better: ' + (m > 0.05 ? 'with a sudden sound the voice had to be ' + v + '\u00a0dB louder against the other voice to keep up than without one.'
      : m < -0.05 ? 'with a sudden sound the voice could be ' + v + '\u00a0dB quieter against the other voice than without one.' : 'a sudden sound made no difference to how loud the voice had to be.');
  }
  /** New places (RV12-science M5): what the run's verdict means, never a bare gain. */
  function placeLine(fin) {
    var x = fin.extra || {}, v = L.placeVerdict ? L.placeVerdict(fin.est).verdict : 'none';
    return v === 'easier' ? 'This place got easier as you listened: from about ' + Math.round(x.first || 0) + ' % of the words at the first sentence to about ' + Math.round(x.last || 0) + ' % at the last, a rise larger than its likely noise.'
      : 'No change seen in this place over 16 sentences (the likely range includes no change). Your runs in other places, and pooled runs from many players, show how fast a new place eases.';
  }
  function betterLine(def, m) {
    var r = def.reads, v = Math.round(Math.abs(m) * 10) / 10, dir = def.better === -1 ? 'Lower is better' : 'Higher is better';
    if (!r || def.unit !== 'dB') return dir + '.';
    return dir + ': ' + (m > 0.05 ? r.who + ' needed to be ' + v + '\u00a0dB louder than ' + r.vs : m < -0.05 ? r.who + ' could be ' + v + '\u00a0dB quieter than ' + r.vs : r.who + ' could be as loud as ' + r.vs) + '.';
  }
  function nextButton() {
    var u = U(), n = cur.i + 1, nx = cur.items[n], d = nx && L.probes[nx.probe];
    if (d) return ES.ui.button('Next: ' + d.name + ' · ' + d.minutes + ' min', { kind: 'primary', wide: true, attrs: { 'data-lab-next': '' }, onClick: function () {
      ES.core.router.go('probe', { items: cur.items, kind: cur.kind, i: n, done: cur.done }, { replace: true });
    } });
    return u.el('div', { class: 'row-buttons' }, [ES.ui.button(cur.items.length > 1 ? 'Check-in done · back to Lab' : 'Back to Lab', { kind: 'primary', wide: true, attrs: { 'data-lab-back': '' }, onClick: function () { ES.core.router.go('lab', {}, { replace: true }); } })]);
  }
  function summary() { var u = U(); panel([u.el('h1', null, 'Check-in done'), nextButton()]); }

  // ---- pause and abort (M7: one replay per trial after a pause; a second pause while it plays voids the trial)
  function openPause() {
    if (!cur || ES.ui.sheetOpen()) return;
    // FRESH-12 M6: on the intro and after a run the Pause control offers the way back (nothing is playing or open)
    if (cur.state === 'done' || cur.state === 'intro') {
      var intro0 = cur.state === 'intro';
      ES.ui.sheet({ title: intro0 ? 'Not started' : 'Run over', body: intro0 ? 'Nothing has started, so nothing is lost.' : 'This run is over; the screen behind says what was kept.',
        actions: [{ label: 'Back to the Lab', value: 'back', attrs: { 'data-lab-pause-back': '' } }, { label: intro0 ? 'Stay' : 'Close', kind: 'primary', value: 'stay', attrs: { 'data-lab-pause-stay': '' } }] })
        .closed.then(function (v) { if (v === 'back' && cur) abort(); });
      return;
    }
    var wasListening = cur.state === 'listen' || cur.state === 'loading' || cur.state === 'cue';
    var heard = cur.state === 'listen' && !!cur.trial && Date.now() - (cur.playAt || 0) > 500;
    if (wasListening) { stopSound(); cur.state = 'paused'; }
    var again = heard && cur.heardPauses >= 1;
    if (cur.state === 'answer') cur.rtVoid = true;   // E3: a pause makes this answer's time meaningless
    var h = ES.ui.sheet({ title: 'Paused', body: (heard ? (again ? 'This sound was already replayed once, so Resume sets it aside (it does not count) and brings a new one. '
      : 'Resume plays this sound once more from the start; a second pause while it plays sets it aside and brings a new one (it does not count). ') : '') +
      'This run is saved only when it is complete.' + (cur.kind === 'baseline' ? ' If you end it, today’s baseline block stays open: the rest waits on the Lab page.' : ''),
      actions: [{ label: 'End without saving', value: 'end', attrs: { 'data-lab-end': '' } }, { label: 'Resume', kind: 'primary', value: 'resume', attrs: { 'data-lab-resume': '' } }] });
    h.closed.then(function (v) {
      if (!cur) return;
      if (v === 'end') { abort(); return; }
      if (!(wasListening && cur.state === 'paused')) return;
      if (!heard) { replay(); return; }                 // nothing was heard yet: simply play it
      if (again) { voidTrial(); return; }
      cur.heardPauses++;
      replay();
    });
  }
  /** Set the current trial aside without scoring it; the next trial keeps the level with new items. */
  function voidTrial() {
    cur.voids = (cur.voids || 0) + 1;
    if (cur.voids > MAX_VOIDS) { endUnsaved('Too many interruptions in one run, so it is not saved. Try again when you have a few quiet minutes.'); return; }
    if (cur.run && cur.run.redraw) cur.run.redraw();
    loop();
  }
  /** stopped: the player stopped the sudden sounds, so the way out is back to the Lab, never on to the next part
      (FRESH-12 M6, L13); other unsaved ends offer the next part and the way back. */
  function endUnsaved(text, stopped) {
    var u = U(), nx = cur.items[cur.i + 1] && L.probes[cur.items[cur.i + 1].probe];
    stopSound();
    stopVis(false);
    cur.state = 'done';
    ES.ui.inSet = cur.prevInSet;
    root.document.documentElement.classList.remove('in-trial');
    panel([u.el('p', { class: 'eyebrow mono' }, cur.def.name + ' · not saved'), u.el('h1', { 'data-autofocus': '' }, 'Run set aside'), u.el('p', { 'data-lab-unsaved': '' }, text),
      stopped ? backButton(true) : nextButton(), !stopped && nx ? backButton(false) : null]);
  }
  function abort() {
    stopSound();
    if (cur) { cur.state = 'done'; ES.ui.inSet = cur.prevInSet; }
    root.document.documentElement.classList.remove('in-trial');
    ES.core.router.go('lab', {}, { replace: true });
  }
  function unmount() {
    if (!cur) return;
    stopSound();
    if (cur.gate && typeof cur.gate.abort === 'function') cur.gate.abort();   // a pack wait in progress (1.1 D1)
    if (cur.widget && cur.widget.destroy) cur.widget.destroy();
    root.document.removeEventListener('visibilitychange', cur.onVis);
    ['pointerdown', 'keydown', 'input'].forEach(function (ev) { root.document.removeEventListener(ev, onInput, true); });
    if (cur.state !== 'done') ES.ui.inSet = cur.prevInSet;
    root.document.documentElement.classList.remove('in-trial');
    cur = null;
  }
  /** Shared with js/lab/runner-parts.js (the story, question and diary stages). */
  RN._ = { cur: function () { return cur; }, U: U, panel: function (c) { return panel(c); }, paintDots: function (n, k) { paintDots(n, k); }, later: later,
    sound: function (spec, seed, st, text, then) { sound(spec, seed, st, text, then); }, loop: function () { loop(); }, report: report, stopVis: stopVis };
  RN.state = function () { return cur ? { state: cur.state, probe: cur.def && cur.def.id, trial: cur.trial, voids: cur.voids || 0, noSound: cur.noSound || 0,
    heardPauses: cur.heardPauses || 0, answered: cur.run ? cur.run.i : 0 } : null; };
  // the phone's Back pauses a running check-in (its sheet offers to end it); before and after one it leads to the Lab
  ES.ui.screens.probe = { mount: mount, unmount: unmount, deepLink: false, spareBacks: 3,
    onBack: function () { if (!cur || cur.state === 'intro' || cur.state === 'done') return false; openPause(); return true; } };
})(typeof window !== 'undefined' ? window : globalThis);
