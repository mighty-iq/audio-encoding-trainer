/* ES.ui.listenBlock — listen-only blocks inside a set (plan B1; m1-engine's request 2026-12-03 16:18 UTC).
   When the set's flow says a block is due (flow.answer → listen: true; ES.engine.flow.listenDue), the Play screen
   asks the flow for it (flow.listen(sc) → {id, items:[{text, audio, voice, cond, seed}], n, label}) and runs it here:
   new items of the same talkers and conditions play one after another with their words on screen while the player
   rests. Nothing to answer, nothing scored. Next (or End set) stops it early; the items heard to the end are counted
   with flow.heard(sc, blk, played) toward today's amount, exactly once, before the set goes on or ends. Each item's
   words appear first and stay as they are while it plays (WORDS_MS ahead); the next item is rendered while one
   plays. Sound and screen follow the set's rules: store writes and toasts wait while an item plays.
   run(host, {set, blk, onDone}) → { done: Promise<{played, stopped}>, pause(), resume(), abort(), state() } */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, TA = ES.ui.trialAudio, WORDS_MS = 600, GAP_MS = 400, START_MS = 700;

  function report(e) {
    if (win.console) console.error('[listen]', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'listen', msg: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }
  function hold() { if (ES.core.store && ES.core.store.hold) ES.core.store.hold(); }
  function release() { if (ES.core.store && ES.core.store.release) ES.core.store.release(); }

  /** Count the items heard toward today's amount (once per block) and save, between items, never during one. */
  function count(set, blk, played) {
    var F = ES.engine && ES.engine.flow, n = 0;
    if (!set || !set.sc || !F || typeof F.heard !== 'function') return 0;
    try { n = F.heard(set.sc, blk, played) || 0; } catch (e) { report(e); }
    var L = ES.engine.learner;
    if (L && typeof L.save === 'function') { try { L.save(); } catch (e) { report(e); } }
    set.heard = (set.heard || 0) + n;
    if (ES.ui.session && typeof ES.ui.session.persist === 'function') ES.ui.session.persist();
    return n;
  }

  function run(host, cfg) {
    var set = cfg.set, blk = cfg.blk || { items: [] }, items = (blk.items || []).filter(function (x) { return x && x.audio; });
    var state = 'intro', i = 0, played = 0, player = null, playTok = 0, timer = null, counted = false, resolveDone, cache = {};
    var done = new Promise(function (r) { resolveDone = r; });
    U.clear(host);
    var words = U.el('p', { class: 'listen-words', 'data-listen-words': '' });
    var status = U.el('p', { class: 'listen-status mono', 'data-listen-status': '' }, 'Starting in a moment…');
    var live = U.el('p', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
    // RV11-play P15: before the end the button skips the rest of the block (what was heard counts); then it is Next
    var next = ES.ui.button('Skip the rest', { kind: 'primary', wide: true, attrs: { 'data-listen-next': '' }, onClick: function () { stop(true); } });
    var card = U.el('section', { class: 'card listen-card', 'data-listen': '', 'data-state': state }, [
      U.el('p', { class: 'eyebrow mono' }, (blk.label || 'Listen only') + ' · ' + U.plural(items.length, 'sentence')),
      U.el('h2', { class: 'h-small' }, 'Rest and listen'),
      U.el('p', { class: 'hint' }, 'New sentences from the voices and conditions you just practised, with their words. Nothing to answer: just listen. You can skip the rest at any time; the sentences you heard to the end still count.'),
      words, status, live, next]);
    host.appendChild(U.el('div', { class: 'listen-host' }, card));
    U.focus(next);

    function setState(s, text) { state = s; card.setAttribute('data-state', s); if (text != null) status.textContent = text; }
    function render(k) {
      if (!cache[k]) {
        var it = items[k];
        cache[k] = TA.withTimeout(Promise.resolve(ES.audio.render(it.audio, { seed: String(it.seed != null ? it.seed : blk.id + ':' + k) }))
          .then(function (r) { return r && r.buffer ? r.buffer : r; }), TA.renderMs());
        cache[k].catch(function () { /* the item is skipped when its turn comes */ });
      }
      return cache[k];
    }
    function step() {
      if (state === 'done' || state === 'paused') return;
      if (i >= items.length) { finishAll(); return; }
      var k = i, it = items[k];
      setState('loading', 'Getting sentence ' + (k + 1) + ' of ' + items.length + ' ready…');
      render(k).then(function (buf) {
        if (state !== 'loading' || i !== k) return;
        words.textContent = it.text || '';                          // the words first, static while the sound plays
        setState('words', 'Sentence ' + (k + 1) + ' of ' + items.length);
        timer = setTimeout(function () { timer = null; if (state === 'words' && i === k) play(buf, k); }, WORDS_MS);
        if (k + 1 < items.length) render(k + 1);
      }, function (e) { report(e); if (state === 'loading' && i === k) { i++; step(); } });
    }
    function play(buf, k) {
      var tok = ++playTok;
      setState('playing');
      ES.ui.quiet(true); hold();
      var ended = false;
      function end(r) {
        if (ended) return;
        ended = true;
        ES.ui.quiet(false); release();
        if (tok !== playTok) return;
        player = null;
        if (r && r.stopped) return;
        if (!(r && r.silent)) played++;                              // heard to the end
        i = k + 1;
        if (state === 'playing') { setState('gap'); timer = setTimeout(function () { timer = null; if (state === 'gap') step(); }, GAP_MS); }
      }
      try { player = TA.play(buf); } catch (e) { report(e); end({ silent: true }); return; }
      player._end = end;
      player.ended.then(end, function () { end({ silent: true }); });
    }
    function stopSound() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!player) return;
      var p = player;
      player = null; playTok++;
      try { p.stop(); } catch (e) { /* ignore */ }
      if (p._end) p._end({ stopped: true });
    }
    function settle(stopped) {
      if (!counted) { counted = true; count(set, blk, played); }
      return { played: played, stopped: !!stopped, n: items.length };
    }
    function finishAll() {
      setState('end', 'Done: ' + played + ' of ' + items.length + ' heard. Next when you are ready.');
      words.textContent = ''; next.textContent = 'Next';
      live.textContent = 'Listening done. Use Next to go on.';
      settle(false);
      U.focus(next);
    }
    function stop(byNext) {
      if (state === 'done') return;
      var wasEnd = state === 'end';
      stopSound();
      var out = settle(byNext && !wasEnd);
      setState('done');
      resolveDone(out);
    }
    if (items.length) timer = setTimeout(function () { timer = null; if (state === 'intro') step(); }, START_MS);
    else finishAll();

    var handle = {
      done: done,
      state: function () { return state; },
      /** Pause (sheet, hidden tab): the item playing stops and plays again from its start on resume (not counted). */
      pause: function () {
        if (state === 'done' || state === 'end' || state === 'paused') return;
        stopSound();
        setState('paused', 'Paused');
      },
      resume: function () {
        if (state !== 'paused') return;
        state = 'resumed';
        step();
      },
      /** Leaving the set (End set, Back): what was heard is counted first, then the block is gone. */
      abort: function () {
        if (state === 'done') return;
        stopSound();
        var out = settle(true);
        setState('done');
        out.aborted = true;
        resolveDone(out);
      },
      isListen: true
    };
    ES.ui.listenBlock.current = handle;
    return handle;
  }

  ES.ui.listenBlock = { run: run, count: count, WORDS_MS: WORDS_MS };
})(window.ES, window);
