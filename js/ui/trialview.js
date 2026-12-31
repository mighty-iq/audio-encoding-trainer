/* ES.ui.trialView.run(host, cfg) — one closed-set trial (PLAN §6 trial anatomy):
   field picture → the sound, rendered first and played once → answer panel → feedback (✓/✕ with words, which
   voice a wrong pick came from) → replays (target alone, then the mix) → Next. A right answer moves on by
   itself RIGHT_MS after it (after a replay that played by itself, 1.3 plan P5a), a touch or a key holds it; a wrong
   one waits for Next. Nothing on screen changes while sound plays: the status
   line is set before playback, toasts wait (ES.ui.quiet) and store writes wait (store.hold).
   1.0.1, plan A2 core (M0.4): hear first, then choose. The answer options stay out of sight, their space kept,
   until the trial's sound has ended (and for Echo's question.delayMs after it); replays never hide them again.
   1.0.1, plan A5 (M0.5): after every miss the first replay marked showText (the same mix) plays by itself while the
   words are on screen (the review's words line, else feedback.text on a line of its own), the words first by
   WORDS_LEAD_MS; Next stays available and stops it. A trial without such a replay keeps the 1.0 behaviour.
   1.1, plan B2: cfg.cue (ES.ui.trialCue.of) names the trial's condition above the prompt, static while the sound
   plays; a new condition is on screen for LEAD_MS before the sound starts (state 'cue').
   cfg = { trial, mode:'set'|'practice'|'demo', score(trial, resp)→result, onResult?(result, resp), autoNext,
           autoMs, nextLabel, nextLabelFor?(result), answerNote ('' for none), foilWords?, autoReplays?(result)→[idx], cue?,
           replaysIfRight? (false: no replay keys after a fully right answer),
           between?(result, trial)→element|null (1.2: shown at the end of the feedback, between trials),
           onTense?(value 1–3, trial) (1.2 C3: the one-tap tension label after an event trial),
           onWait?() (1.3 K20: after a right answer that goes on by itself; the shell draws the next trial meanwhile) }
   → { done: Promise<{result, response, trial}|{skipped}|{aborted}>, pause(), resume(), abort(), state() }
   Optional exercise hooks (requests from exA; all guarded): ES.ex[id].prepare(trial) → trial at the start;
   trial.prime = {text, ms} shows the words for ≥ 1 s before playback (static during it); ES.ex[id].review(trial,
   result) → {text, words, auto:[replay index]} replaces the generic lines and plays those replays in order.
   early(trial) (1.3 K20): prepares a trial that run() will get next and starts its sound's render, so the next voice
   does not wait for it. Nothing plays and nothing shows.
   Sound helpers (render with the trial's seed, play once, time-outs): js/ui/trialaudio.js.
   1.1 M4 (CONTRACTS-v1.1 §8): the answer area is ES.ui.answerBox — typed lines (question.mode 'type'), "Tap instead",
   "Not there" and "I didn't catch it" (the same mix with the voice louder plays once, state 'again', then the answer
   as after a miss); tutorials and demos get plain keys. A fast tap the set's flow sets aside (result.aside) still shows
   right or wrong, with "That was fast — did you hear it?" when result.aside.say (once a session, the session decides). */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, TA = ES.ui.trialAudio;
  var FOIL_WORDS = { masker: 'said by another voice', neighbour: 'sounds alike', context: 'fits the context', random: 'not in the sound' };
  // Words first, then the same mix: a written word came about 1 s before each degraded word in Sohoglu & Davis
  // (2016), and text any time before word onset helped equally (Sohoglu et al. 2014; docs/research R2 §3.3).
  var WORDS_LEAD_MS = 1000;
  // After a fully right answer the next trial comes after this long (plan P5a: a third of a session went to feedback and
  // replays, R22 §2.3). Before 1.3: 2 to 5 s, by the words on screen.
  var RIGHT_MS = 900, STAY_HINTS = 3, stayHints = 0;
  var isDemo = TA.isDemo, replaySpec = TA.replaySpec;
  var ahead = typeof WeakMap === 'function' ? new WeakMap() : null;       // trial → {trial, buf}: drawn during the wait

  function hold() { if (ES.core.store && ES.core.store.hold) ES.core.store.hold(); }
  function release() { if (ES.core.store && ES.core.store.release) ES.core.store.release(); }
  function report(e) {
    if (win.console) console.error('[trial]', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'trial', msg: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }

  function prepared(trial) {
    var X = trial && ES.ex[trial.ex];
    if (X && typeof X.prepare === 'function') { try { trial = X.prepare(trial) || trial; } catch (e) { report(e); } }
    return trial;
  }
  function early(trial) {
    if (!trial || !ahead || ahead.has(trial)) return;
    var t = prepared(trial), p = null;
    try { p = TA.render(t, null); } catch (e) { return; }
    p.then(null, function () { /* run() renders it again and says what went wrong */ });
    ahead.set(trial, { trial: t, buf: p });
  }

  /** Take the surprises (and the talkers' reaction) out of every sound of a trial; a sound made ahead is made again. */
  function stripEvents(trial) {
    var specs = [trial.audio, trial.question && trial.question.again && trial.question.again.audio];
    Object.keys(trial.coping || {}).forEach(function (k) { specs.push(trial.coping[k] && trial.coping[k].audio); });
    ((trial.feedback && trial.feedback.replays) || []).forEach(function (r) { specs.push(r && r.audio); });
    specs.forEach(function (a) { if (a && typeof a === 'object') { delete a.events; delete a.react; } });
    if (ahead) ahead.delete(trial);
    try { Object.defineProperty(trial, '_evDropped', { value: true, configurable: true, writable: true, enumerable: false }); } catch (e) { /* frozen */ }
  }

  function run(host, cfg) {
    var pre = ahead && cfg.trial ? ahead.get(cfg.trial) : null, trial = pre ? pre.trial : prepared(cfg.trial), X = trial && ES.ex[trial.ex];
    if (pre) ahead.delete(cfg.trial);
    var mode = cfg.mode || 'set', q = trial.question || { slots: [] }, words = Object.assign({}, FOIL_WORDS, cfg.foilWords || {});
    var primed = false, primeT = null, holdT = null, needsHold = false, needsReveal = false, listenPauses = 0, replayTok = 0, voided = false;
    // Echo: question.delayMs keeps the options out of sight for a delay after the sound too (seeing them would cue
    // what to listen for); the status stays a neutral "Hold it in mind…". A demo example shows them at once.
    var delayMs = Math.max(0, Math.min(30000, +(q.delayMs) || 0)), delayLeft = delayMs > 0 && mode !== 'demo';   // Echo waits up to 20 s (B5)
    var state = 'loading', player = null, playTok = 0, panel, result = null, resp = null, autoT = null, aborted = false;
    var needsReplay = false, cache = {}, t0 = 0, resolveDone, nextBtn = null, keyBound = false, wordsEl = null;
    var cue = cfg.cue || null, cueAt = Date.now(), cueT = null, CUE_MS = ES.ui.trialCue ? ES.ui.trialCue.LEAD_MS : 1000;
    // fixT12 (FRESH-12 M10; tutorials): cfg.leadMs, the time from the trial's start before its sound may begin (to read
    // the step first); cfg.listenAgain, how many times "Listen again" may replay the sound before answering
    var leadAt = cueAt + Math.max(0, Math.min(10000, +cfg.leadMs || 0)), againLeft = Math.max(0, cfg.listenAgain | 0);
    var done = new Promise(function (r) { resolveDone = r; });

    U.clear(host);
    var svg = ES.ui.field(null, trial.picture || { voices: [] });
    var prompt = U.el('p', { class: 'trial-prompt' }, cfg.prompt || q.prompt || '');
    var primeEl = U.el('p', { class: 'trial-prime', hidden: true });
    // RV A2: the visible status ("Listen…") is not announced, so speech output never masks the sound; a separate
    // live region carries what a screen reader needs: when to answer, the verdict and the feedback, problems.
    var status = U.el('p', { class: 'trial-status' });
    var live = U.el('p', { class: 'sr-only trial-live', 'aria-live': 'polite', role: 'status' });
    var fb = U.el('div', { class: 'trial-feedback' });
    var answerBox = U.el('div', { class: 'trial-answer' });
    var actions = U.el('div', { class: 'trial-actions' });
    // 1.2: between the keys and Next, after the answer only: the tension tap (C3) and the stop control (B7)
    var afterEl = U.el('div', { class: 'trial-after', 'data-trial-after': '' });
    var body = U.el('div', { class: 'trial-body', 'data-state': 'loading', 'data-mode': mode }, [
      U.el('div', { class: 'trial-field' }, svg), U.el('div', { class: 'trial-text' }, [cue && ES.ui.trialCue ? ES.ui.trialCue.el(cue) : null, primeEl, prompt, status, fb, live]),
      answerBox, afterEl, actions]);
    host.appendChild(body);
    watchTiny(body.firstChild);
    panel = ES.ui.answerBox ? ES.ui.answerBox(trial, onAnswer, { plain: mode !== 'set', onAgain: onAgain, onPick: onPick, onCope: onCope }) : ES.ui.answerPanel(q.slots, onAnswer, { enabled: false, onPick: onPick });
    answerBox.appendChild(panel.el);
    // Hear first, then choose (M0.4): hidden (visibility), not removed, so nothing moves when the options appear.
    answerBox.classList.add('is-held');

    function setState(s, text) { state = s; body.setAttribute('data-state', s); if (text != null) status.textContent = text; }
    function showOptions() { answerBox.classList.remove('is-held'); }
    function get(which) {
      if (which != null && !isDemo(trial) && replaySpec(trial, which) === trial.audio) which = null;  // replaying the stimulus itself
      var k = which == null ? 'main' : 'r' + which;
      if (!cache[k]) {
        var first = which == null && pre ? pre.buf.then(null, function () { return TA.render(trial, null); }) : TA.render(trial, which);
        if (which == null) pre = null;                          // once: a pause or a dropped surprise renders it again
        cache[k] = TA.withTimeout(first, TA.renderMs());
      }
      return cache[k];
    }
    function playBuf(buf, onEnd) {
      var tok = ++playTok, ended = false;
      ES.ui.quiet(true); hold();
      function end(r) {
        if (ended) return;
        ended = true;
        ES.ui.quiet(false); release();
        if (tok === playTok) { player = null; onEnd(r || {}); }
      }
      try { player = TA.play(buf); } catch (e) { report(e); end({ silent: true }); return; }
      player._end = end;
      player.ended.then(end, function () { end({ silent: true }); });
    }
    function stopPlayer() {
      if (!player) return;
      var p = player;
      player = null; playTok++;
      try { p.stop(); } catch (e) { /* ignore */ }
      if (p._end) p._end({ stopped: true });
    }
    function cancelAuto() { if (autoT) { clearTimeout(autoT); autoT = null; } }

    var loadTok = 0;
    function load(text) {
      var tok = ++loadTok;
      setState('loading', text);
      get(null).then(function (buf) {
        if (aborted || tok !== loadTok || state !== 'loading') return;
        if (trial.prime && trial.prime.text && !primed) showPrime(buf); else listen(buf);
      }, function (err) { if (tok === loadTok) fail(err); });
    }
    function showPrime(buf) {
      primed = true;
      primeEl.textContent = trial.prime.text;
      primeEl.hidden = false;
      setState('prime', 'Read the words, then listen…');
      primeT = setTimeout(function () { primeT = null; if (!aborted && state === 'prime') listen(buf); }, Math.max(1000, trial.prime.ms | 0));
    }
    function start() { load('Getting the sound ready…'); }
    function listen(buf) {
      // a new condition: its name has been on screen for CUE_MS before the sound starts (plan B2)
      var wait = Math.max(cue && cue.isNew && state !== 'cue' ? cueAt + CUE_MS - Date.now() : 0, leadAt - Date.now());
      if (wait > 30) { setState('cue', 'Get ready…'); cueT = setTimeout(function () { cueT = null; if (!aborted && state === 'cue') listen(buf); }, wait); return; }
      if (ES.ui.trialCue && ES.ui.trialCue.clearCaption) ES.ui.trialCue.clearCaption(prompt);
      setState('listen', mode === 'demo' ? 'Listen to the example…' : 'Listen…');
      playBuf(buf, function (r) {
        if (aborted || state !== 'listen' || r.stopped) return;
        if (r.silent) { noSound(buf); return; }
        if (ES.ui.trialCue && ES.ui.trialCue.caption) ES.ui.trialCue.caption(prompt, trial);
        if (mode === 'demo') { showExample(r); return; }
        if (delayLeft) { holdAnswer(r); return; }
        openAnswer(r);
      });
    }
    /** No sound came through: nothing is shown as heard, nothing is scored; a tap unlocks audio and plays again. */
    function noSound(buf) {
      setState('nosound', 'The sound didn’t play. Tap to try again.');
      live.textContent = 'The sound didn’t play. Use the button Play the sound again.';
      U.clear(actions);
      actions.appendChild(ES.ui.button('Play the sound again', { kind: 'primary', attrs: { 'data-retry': '' }, onClick: function () {
        ES.ui.sound.unlock();
        try { if (ES.audio && ES.audio.ctx && typeof ES.audio.ctx.unlock === 'function') ES.audio.ctx.unlock(); } catch (e) { /* ignore */ }
        U.clear(actions);
        listen(buf);
      } }));
    }
    function holdAnswer(r) {
      setState('hold', 'Hold it in mind…');
      holdT = setTimeout(function () { holdT = null; if (aborted || state !== 'hold') return; delayLeft = false; openAnswer(r); }, delayMs);
    }
    /** fix3-ui (FRESH-A M3, L10): what the answer line says: the number keys on a desktop, then the picks.
        fixT12 (FRESH-12b H1, L2): before the first pick the labelled rows and the prompt say what to pick, so a touch
        screen shows no line, and a desktop only how the keys work; typed lines keep their line. */
    function answerLine(picks) {
      var many = q.slots.length > 1, typed = !!(panel.typed && panel.typed());
      if (!picks) {
        if (typed) return many ? 'Your answers, one per row:' : 'Your answer:';
        return fine() ? 'Keys 1–' + Math.min(9, maxOpts()) + (many ? ', top row first.' : '.') : '';
      }
      return (many ? 'Your answers: ' : 'Your answer: ') + picks.map(function (x) { return x == null ? '…' : x; }).join(' · ');
    }
    function fine() { if (ES.ui.fineInput) return ES.ui.fineInput(); try { return !!(win.matchMedia && win.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) { return false; } }
    function maxOpts() { return Math.max.apply(null, q.slots.map(function (s) { return (s.options || []).length || 1; }).concat([1])); }
    function onPick(picks) { if (state === 'answer') status.textContent = answerLine(picks); }
    function openAnswer(r) {
      r = r || {};
      // 1.2 A4 retro-cue: who to report is named only now, with the keys (question.retro.prompt)
      if (q.retro && q.retro.prompt && mode === 'set') { prompt.textContent = String(q.retro.prompt); prompt.setAttribute('data-retro', ''); }
      setState('answer', answerLine(null));
      // RV11-a11y M1: the condition's name is said with the answers (never during the sound)
      live.textContent = (cue ? 'Condition: ' + cue.label + (cue.run ? ', ' + cue.run.n + ' of ' + cue.run.len + ' in a row' : '') + '. ' : '') +
        (q.retro && q.retro.prompt && mode === 'set' ? q.retro.prompt + ' ' : q.prompt ? q.prompt + ' ' : '') + (q.slots.length > 1 ? 'Answer now: ' + q.slots.length + ' answers.' : 'Answer now.');
      showOptions();
      panel.enable();
      t0 = Date.now();
      panel.focusFirst();
      (trial.feedback && trial.feedback.replays || []).forEach(function (x, i) { get(i).catch(function () { /* replay shows its own error */ }); });
      if (againLeft > 0 && mode !== 'set') listenAgainKey();
    }
    /** FRESH-12 M10: "Listen again" before answering (tutorial practice): the same sound once more while the keys wait;
        nothing else on screen changes while it plays. */
    function listenAgainKey() {
      U.clear(actions);
      actions.appendChild(ES.ui.button('Listen again', { kind: 'secondary', cls: 'replay', attrs: { 'data-listen-again': '' }, onClick: function () {
        if (state !== 'answer' || againLeft <= 0) return;
        againLeft--;
        U.clear(actions);
        panel.disable();
        setState('relisten', 'Listen again…');
        get(null).then(function (buf) {
          if (aborted || state !== 'relisten') return;
          playBuf(buf, function () { if (aborted || state !== 'relisten') return; setState('answer', answerLine(null)); panel.enable(); panel.focusFirst(); });
        }, function (e) { report(e); if (!aborted && state === 'relisten') { setState('answer', answerLine(null)); panel.enable(); } });
      } }));
    }
    function fail(err) {
      report(err);
      if (aborted) return;
      setState('error', 'This sound could not be prepared.');
      live.textContent = 'This sound could not be prepared. Use the button Skip this one.';
      U.clear(actions);
      actions.appendChild(ES.ui.button('Skip this one', { kind: 'primary', attrs: { 'data-skip': '' }, onClick: function () { finish({ skipped: true, error: String(err && err.message || err) }); } }));
    }
    function onAnswer(response, later) {
      resp = response;
      resp.ms = Date.now() - t0;
      try { result = cfg.score(trial, resp); } catch (e) { report(e); result = ES.ui.demo.score(trial, resp); }
      if (!result || !result.slots) result = ES.ui.demo.score(trial, resp);
      if (typeof cfg.onResult === 'function') { try { cfg.onResult(result, resp, trial); } catch (e) { report(e); } }
      if (!later) reveal();
    }
    function reveal() { panel.mark(result); showFeedback(); }
    /** "I didn't catch it" (plan A7): scored at once as a miss without a guess; the same mix with the voice louder
        (question.again.audio, the trial's own seed) plays once, then the answer and the words as after any miss. */
    function onAgain(response) {
      onAnswer(response, true);
      setState('again', 'A little louder…');
      var a = trial.question && trial.question.again, tok = ++loadTok;
      TA.withTimeout(TA.renderSpec(trial, a && a.audio), TA.renderMs()).then(function (buf) {
        if (aborted || tok !== loadTok || state !== 'again') return;
        playBuf(buf, function (r) { if (!aborted && state === 'again' && !(r && r.stopped)) reveal(); });
      }, function (e) { report(e); if (!aborted && state === 'again') reveal(); });
    }
    /** 1.2 C1: "Say that again" / "Lean in" (trial.coping[kind].audio, the trial's own seed): played once while the keys
        wait (state 'cope'; nothing else moves), then the answer goes on. */
    function onCope(kind, done) {
      var c = trial.coping && trial.coping[kind];
      if (!c || !c.audio || state !== 'answer') { done(); return; }
      var tok = ++loadTok, back = function () { if (!aborted && state === 'cope') setState('answer', answerLine(null)); done(); };
      // RV12-claims C12-16, RV12-play M5: the status says what plays (the whole trial again, without the surprise, or
      // with the voice louder from the surprise on)
      setState('cope', kind === 'again' ? 'Again, without the surprise…' : 'Again, the voice louder after the surprise…');
      TA.withTimeout(TA.renderSpec(trial, c.audio), TA.renderMs()).then(function (buf) {
        if (aborted || tok !== loadTok || state !== 'cope') { done(); return; }
        playBuf(buf, back);
      }, function (e) { report(e); back(); });
    }
    function slotLine(s, r) {
      if (r.correct) return null;
      var picked = r.picked == null ? 'nothing' : '“' + r.picked + '”';
      var why = r.foil && words[r.foil] && r.foil !== 'random' ? ' (' + words[r.foil] + ')' : '';
      var lead = q.slots.length > 1 ? (/[?]$/.test(s.label) ? s.label + ' You picked ' : s.label + ': you picked ') : 'you picked ';
      return lead + picked + why + ', it was “' + r.answer + '”.';
    }
    function fbText() { return trial.feedback && trial.feedback.text ? String(trial.feedback.text) : ''; }
    /** M0.5: the first replay marked showText — the same mix, heard again with its words on screen. */
    function withWordsIdx() {
      var reps = trial.feedback && trial.feedback.replays || [];
      for (var i = 0; i < reps.length; i++) if (reps[i] && reps[i].showText && reps[i].audio) return i;
      return -1;
    }
    /** The words on screen for a replay marked showText (static, set before that replay starts): the review's words
        line, else feedback.text on a line of its own, unless the feedback text already says it word for word. */
    function showWords() {
      var said = fbText(), line = fb.querySelector('.fb-text');
      if (wordsEl || !said) return;
      wordsEl = line && line.textContent.indexOf(said) >= 0 ? line : fb.appendChild(U.el('p', { class: 'fb-words' }, said));
      wordsEl.setAttribute('data-words', '');
    }
    function showFeedback() {
      setState('feedback', '');
      U.clear(fb);
      U.clear(afterEl);
      wordsEl = null;
      var ok = !!result.correct, partly = !ok && result.prop > 0;
      var m4 = ES.ui.answerBox && ES.ui.answerBox.feedback ? ES.ui.answerBox.feedback(trial, result) : null;   // M4 answers
      fb.appendChild(U.el('p', { class: 'fb-head ' + (ok ? 'is-right' : 'is-wrong') }, [
        // FRESH-12 L5: a partly right answer gets the grey half mark of the set's row, never the ✕ of a miss
        ES.ui.glyph(ok ? 'right' : partly && !(m4 && m4.head) ? 'partial' : 'wrong'), U.el('strong', null, m4 && m4.head ? m4.head : ok ? 'Right' : partly ? 'Partly right' : 'Not quite')]));
      var rv = null;
      if (X && typeof X.review === 'function') { try { rv = X.review(trial, result); } catch (e) { report(e); } }
      if (m4 && rv) rv = { words: result.isCatch ? null : rv.words, auto: rv.auto };   // its lines would read Not there or no guess as a pick
      // A miss with a with-words replay: the words get a line of their own, so the generic text leaves them out.
      var ww = ok ? -1 : withWordsIdx(), said = fbText(), apart = ww >= 0 && !(rv && rv.words), lines = [];
      if (!m4 && result.mode !== 'type') q.slots.forEach(function (s, i) { var l = slotLine(s, result.slots[i] || {}); if (l) lines.push(l); });
      if (m4) lines.push(m4.text);
      var detail = rv && rv.text ? String(rv.text) : lines.join(' ') + (said && !apart && !(m4 && result.isCatch) ? (lines.length ? ' ' : '') + said : '');
      if (detail) fb.appendChild(U.el('p', { class: 'fb-text' }, detail.charAt(0).toUpperCase() + detail.slice(1)));
      if (rv && rv.words) { wordsEl = fb.appendChild(U.el('p', { class: 'fb-words' }, String(rv.words))); wordsEl.setAttribute('data-words', ''); }
      if (result.aside && result.aside.say) fb.appendChild(U.el('p', { class: 'fb-aside', 'data-aside': '' }, 'That was fast — did you hear it? This one is set aside, not scored.'));
      if (ww >= 0) showWords();
      // 1.2 B9, C2, C3 (js/ui/eventview.js): the event timeline with words during and after scored apart, one tip that
      // names the cue, the notice line, the optional tension tap; all after the sound
      var EVV = ES.ui.eventView, nl = '';
      if (EVV && mode === 'set') {
        try {
          var sx = EVV.strip(trial, result), tp = sx ? EVV.tip(trial) : '';
          // RV12-play H4: the layout makes room for it, and the surprise's block (the tension tap, the stop control)
          // comes before the marked keys, in the page's order too (focus and reading follow it)
          if (sx) { fb.appendChild(sx); body.classList.add('has-ev'); if (afterEl.parentNode === body) body.insertBefore(afterEl, answerBox); }
          if (sx && EVV.settle) EVV.settle(sx);       // its labels' rows from their real widths, before it is painted
          if (tp) fb.appendChild(U.el('p', { class: 'hint ev-tip', 'data-ev-tip': '' }, tp));
          nl = EVV.noticeLine(trial, resp);
          if (nl) fb.appendChild(U.el('p', { class: 'ev-notice', 'data-ev-notice': '' }, nl));
          var te = EVV.tense(trial, function (v) { if (typeof cfg.onTense === 'function') cfg.onTense(v, trial); });
          if (te) afterEl.appendChild(te);
        } catch (e) { report(e); }
      }
      // 1.2 B7: what the session shows between trials (the stop control while surprises can come); static, and on
      // screen at once, a replay playing or not (fixT12, FRESH-12b M3)
      if (typeof cfg.between === 'function') { try { var bx = cfg.between(result, trial); if (bx) afterEl.appendChild(bx); } catch (e) { report(e); } }
      // RV A2, RV11-a11y M5/L1/L4: a short verdict is read out (and a typed answer's counts); the details stay on screen
      // to read on demand, so speech never runs into the with-words replay
      var head = m4 && m4.head ? m4.head : ok ? 'Right' : partly ? 'Partly right' : 'Not quite', sum = panel.summary ? panel.summary(result) : '';
      live.textContent = head + '.' + (sum ? ' ' + sum : '') + (nl ? ' ' + nl : '') + (!ok && wordsEl ? ' The words are on screen.' : '');
      buildActions(result);
      bindKeys();
      var auto = [].concat(rv && rv.auto || [], typeof cfg.autoReplays === 'function' ? cfg.autoReplays(result) || [] : [])
        .filter(function (x, i, a) { return typeof x === 'number' && replaySpec(trial, x) && a.indexOf(x) === i; });
      if (ww >= 0 && auto.indexOf(ww) < 0) auto.unshift(ww);     // the exercise's own order stays when it lists it
      // FRESH-12 L6: an event trial's timeline and tip are its lesson, so after one the set waits for Next
      var evHold = body.classList.contains('has-ev');
      // K20: the next trial is drawn and rendered now, beside a replay that plays by itself (as the listen-only blocks do)
      if (ok && mode === 'set' && cfg.autoNext !== false && !waitForMe() && !evHold && typeof cfg.onWait === 'function') {
        setTimeout(function () { if (!aborted && state === 'feedback') { try { cfg.onWait(); } catch (e) { report(e); } } }, auto.length ? 500 : 0);
      }
      playSeq(auto, ww >= 0 ? null : rv && rv.words ? 'Again, with the words…' : 'Listen again…', function () {
        if (ok && mode === 'set' && cfg.autoNext !== false && !waitForMe() && !evHold) {
          autoT = setTimeout(next, cfg.autoMs || (result.aside && result.aside.say ? readMs() : RIGHT_MS)); holdOnTouch();
          if (!cfg.autoMs && stayHints < STAY_HINTS) { stayHints++; status.textContent = fine() ? 'Next one in a moment. A click or a key keeps this one.' : 'Next one in a moment. A tap keeps this one.'; }
        }
        else if (nextBtn) U.focus(nextBtn);
      });
    }
    /** A right answer whose feedback says something to read (an answer set aside as too fast) stays as long as its words
        take: about 1.2 s plus 0.22 s a word, 2–5 s (fix3-ui: FRESH-A L9, RV11-a11y M5). A tap or key on the trial holds
        it until Next; Settings › "Wait for me after each answer" turns the moving on off. */
    function readMs() { var w = String(fb.textContent || '').split(/\s+/).filter(Boolean).length; return Math.max(2000, Math.min(5000, 1200 + 220 * w)); }
    function waitForMe() { try { var p = ES.core.store.peek('profile'); return !!(p && p.settings && p.settings.waitNext); } catch (e) { return false; } }
    function holdOnTouch() {
      function hold(e) {
        win.document.removeEventListener('pointerdown', hold, true); win.document.removeEventListener('keydown', hold, true);
        if (!autoT || (e && e.target && e.target.closest && e.target.closest('[data-next]'))) return;
        cancelAuto(); status.textContent = fine() ? 'It waits for you now. Next or Enter goes on.' : 'It waits for you now. Tap Next to go on.';
        if (nextBtn) U.focus(nextBtn);
      }
      win.document.addEventListener('pointerdown', hold, true); win.document.addEventListener('keydown', hold, true);
    }
    /** Play replays in order after feedback; Next stays enabled and stops them. text: one status for the run (1.0
        trials), or null: each replay's label, and a with-words replay that comes first waits WORDS_LEAD_MS. */
    function playSeq(list, text, then) {
      if (!list.length) { then(); return; }
      var i = 0;
      setReplays(false);
      body.setAttribute('data-playing', 'auto');
      (function step() {
        if (aborted || state !== 'feedback') return;
        if (i >= list.length) { body.removeAttribute('data-playing'); status.textContent = ''; setReplays(true); then(); return; }
        var first = i === 0, idx = list[i++], tok = replayTok, r = TA.replay(trial, idx) || {};
        if (r.showText) showWords();
        // fixT12 (FRESH-12b L6): in a set, the line says that Next does not wait for the replay
        status.textContent = (text || (r.label ? r.label + '…' : 'Listen again…')) + (mode === 'set' ? ' Next skips it.' : '');
        function go() {
          if (aborted || state !== 'feedback' || tok !== replayTok) return;
          get(idx).then(function (buf) { if (!aborted && state === 'feedback' && tok === replayTok) playBuf(buf, step); }, function (e) { report(e); step(); });
        }
        if (text == null && first && r.showText && wordsEl) setTimeout(go, WORDS_LEAD_MS); else go();
      })();
    }
    function showExample(r) {
      setState('example', '');
      showOptions();
      var res = { slots: q.slots.map(function (s) { return { picked: null, answer: String(s.answer), correct: false }; }) };
      panel.mark(res);
      panel.annotate(q.slots.map(function (s) {
        var n = {};
        Object.keys(s.foils || {}).forEach(function (k) { n[k] = words[s.foils[k]] || ''; });
        n[String(s.answer)] = typeof cfg.answerNote === 'string' ? cfg.answerNote : 'the answer';   // '' : the ✓ alone (FRESH-12b M2)
        return n;
      }));
      U.clear(fb);
      wordsEl = null;
      fb.appendChild(U.el('p', { class: 'fb-head is-right' }, [ES.ui.glyph('right'), U.el('strong', null, 'The right answer has a ✓')]));   // FRESH-A L2
      if (trial.feedback && trial.feedback.text) fb.appendChild(U.el('p', { class: 'fb-text' }, trial.feedback.text));
      buildActions();
      bindKeys();
    }
    /** Replay keys: the first two replays, and the with-words one in place of the second when it comes later. */
    function buildActions(res) {
      U.clear(actions);
      var reps = trial.feedback && trial.feedback.replays || [], ww = withWordsIdx();
      // fixT12 (FRESH-12b H1): a tutorial's practice trial answered fully right goes on with Continue alone
      if (cfg.replaysIfRight === false && res && res.correct) reps = [];
      (ww >= 2 ? [0, ww] : [0, 1]).forEach(function (i) {
        var r = reps[i];
        if (r) actions.appendChild(ES.ui.button(r.label, { kind: 'secondary', cls: 'replay', attrs: { 'data-replay': String(i) }, onClick: function () { replay(i); } }));
      });
      var label = typeof cfg.nextLabelFor === 'function' && res ? cfg.nextLabelFor(res) : cfg.nextLabel || 'Next';
      nextBtn = ES.ui.button(label || 'Next', { kind: 'primary', cls: 'next', attrs: { 'data-next': '' }, onClick: next });
      actions.appendChild(nextBtn);
    }
    function setReplays(on) { Array.prototype.forEach.call(actions.querySelectorAll('.replay'), function (b) { b.disabled = !on; }); }
    function replay(i) {
      if (state !== 'feedback' && state !== 'example') return;
      cancelAuto();
      if ((TA.replay(trial, i) || {}).showText) showWords();   // a tapped with-words replay shows the words too
      setReplays(false);
      body.setAttribute('data-playing', 'replay');
      var tok = replayTok;
      get(i).then(function (buf) {
        if (aborted || tok !== replayTok) return;            // paused while it was rendering: it never starts (RV L1)
        playBuf(buf, function (r) {
          body.removeAttribute('data-playing'); setReplays(true);
          if (r && r.silent) ES.ui.toast('No sound came through. Check the volume, then try again.');
          else if (!r || !r.stopped) {                // after a replay one Enter goes on (FRESH-A #7)
            var a = win.document.activeElement;
            if (nextBtn && (!a || a === win.document.body || (a.classList && a.classList.contains('replay')))) U.focus(nextBtn);
          }
        });
      }, function (e) { report(e); body.removeAttribute('data-playing'); setReplays(true); ES.ui.toast('That replay could not be prepared.'); });
    }
    function onKey(e) {
      if (e.defaultPrevented || (state !== 'feedback' && state !== 'example')) return;   // the Enter that answered a typed line stops there
      if (ES.ui.sheetOpen && ES.ui.sheetOpen()) return;
      var a = win.document.activeElement;
      // a disabled control (a replay button while it plays) does not take Enter: Enter goes on
      var control = a && !a.disabled && (a.tagName === 'BUTTON' || a.tagName === 'A' || a.tagName === 'TEXTAREA');
      if (e.key === 'Enter' && !control) { e.preventDefault(); next(); }
    }
    function bindKeys() { if (!keyBound) { win.document.addEventListener('keydown', onKey); keyBound = true; } }
    function unbindKeys() { if (keyBound) { win.document.removeEventListener('keydown', onKey); keyBound = false; } }
    function finish(out) {
      if (state === 'done') return;
      cancelAuto(); stopPlayer(); unbindKeys();
      if (primeT) { clearTimeout(primeT); primeT = null; }
      state = 'done';
      resolveDone(out);
    }
    function next() {
      if (state !== 'feedback' && state !== 'example') return;
      finish({ result: result, response: resp, trial: trial });
    }

    start();
    var handle = {
      done: done,
      state: function () { return state; },
      /** Pause: stop the sound. A pause while the stimulus plays allows one replay of it on resume; a second such
          pause voids the trial (RV M7): resume then ends it as {voided:true} and the set draws a new one; nothing is
          charged. A replay that is still rendering never starts under the pause (RV L1). */
      pause: function () {
        cancelAuto();
        replayTok++;
        if (primeT) { clearTimeout(primeT); primeT = null; }
        if (state === 'hold') { if (holdT) { clearTimeout(holdT); holdT = null; } needsHold = true; setState('paused', 'Paused'); return; }
        if (state === 'again') { loadTok++; stopPlayer(); needsReveal = true; setState('paused', 'Paused'); return; }   // the miss is already counted
        if (state === 'relisten') { stopPlayer(); setState('answer', answerLine(null)); panel.enable(); return; }      // the keys are back
        if (state === 'listen') { listenPauses++; if (listenPauses >= 2) voided = true; }
        if (cueT) { clearTimeout(cueT); cueT = null; }
        if (state === 'listen' || state === 'loading' || state === 'prime' || state === 'cue') { loadTok++; stopPlayer(); needsReplay = true; setState('paused', 'Paused'); }
        else if ((state === 'feedback' || state === 'example') && (player || body.hasAttribute('data-playing'))) {   // a replay: stop it
          stopPlayer();
          body.removeAttribute('data-playing');
          status.textContent = '';
          setReplays(true);
        }
      },
      resume: function () {
        if (aborted) return;
        if (voided) { finish({ voided: true }); return; }
        if (needsHold) { needsHold = false; holdAnswer({}); return; }
        if (needsReveal) { needsReveal = false; reveal(); return; }
        if (!needsReplay) return;
        needsReplay = false;
        load('Listen again…');
      },
      voided: function () { return voided; },
      /** RV12-play M6, FRESH-12 M5 (fixE12, requests 2026-12-17 18:53 UTC): Pause › "Stop surprises" — the trial goes on
          without its sound: every audio spec of the trial (the stimulus, "I didn't catch it", the coping replays and the
          feedback replays) loses its events and the talkers' reaction, the render cache is dropped so the resume renders
          it again, and the feedback draws no timeline for a sound that did not play (trial._evDropped). */
      dropEvents: function () {
        stripEvents(trial);
        cache = {}; pre = null;
        return true;
      },
      /** When the answers opened (ms since the epoch; 0 before): the start of the response time (M4, plan A7). */
      answerAt: function () { return t0; },
      abort: function () {
        if (aborted) return;
        aborted = true;
        cancelAuto(); stopPlayer(); unbindKeys();
        if (primeT) { clearTimeout(primeT); primeT = null; }
        if (holdT) { clearTimeout(holdT); holdT = null; }
        if (cueT) { clearTimeout(cueT); cueT = null; }
        panel.destroy();
        state = 'done';
        resolveDone({ aborted: true });
      },
      trial: trial
    };
    ES.ui.trialView.current = handle;     // the running trial (tests and playtest reports read it)
    return handle;
  }
  /* fix4-ui (FRESH-C 8): on a short phone the answer panel squeezes the field to a thumbnail, where its words (ring
     distances, voice labels, "you") would be a few pixels tall: below TINY_PX they step aside (the condition line and the
     bar say the same). One observer, watching the field of the trial on screen. */
  var tinyRO = null, TINY_PX = 160;
  function watchTiny(el) {
    if (!el || !win.ResizeObserver) return;
    if (!tinyRO) tinyRO = new win.ResizeObserver(function (en) { en.forEach(function (e) { var r = e.contentRect; e.target.classList.toggle('is-tiny', Math.min(r.width, r.height) < TINY_PX); }); });
    tinyRO.disconnect();
    tinyRO.observe(el);
  }

  ES.ui.trialView = { run: run, early: early, stripEvents: stripEvents, RIGHT_MS: RIGHT_MS, renderAudio: TA.render, FOIL_WORDS: FOIL_WORDS, WORDS_LEAD_MS: WORDS_LEAD_MS,
    supports: { delay: true, prime: true, review: true, afterSound: true, withWords: true, type: true, notThere: true, again: true, aside: true } };
})(window.ES, window);
