/* ES.ui.trialAudio — the trial view's sound helpers (split out of js/ui/trialview.js on 2026-12-03, 1.0.1):
   render(trial, which) → Promise<buffer>: the stimulus (which = null) or replay `which`, always with the trial's own
   seed; play(buf) → { stop(), ended: Promise<{silent?, stopped?, reason?}> } plays it once; withTimeout(p, ms) and
   renderMs() end a render that hangs (RV L7). Demo trials (meta.demo) are tone mixes made by ES.ui.demo.
   1.1 (m2-items, CONTRACTS-v1.1 §6): after the trial's own render (never a replay's) and before its answer is scored,
   ES.engine.items.annotate(trial, report) writes what the renderer delivered into the trial: each scored slot's level
   offset from the live movement (meta.offsets), the recorded bed and its offset (meta.bed), what each voice drew. */
(function (ES, win) {
  'use strict';

  function isDemo(trial) { return !!(trial && trial.meta && trial.meta.demo); }
  function replay(trial, i) { var r = trial && trial.feedback && trial.feedback.replays && trial.feedback.replays[i]; return r || null; }
  function replaySpec(trial, i) { var r = replay(trial, i); return r ? r.audio : null; }
  function render(trial, which) {
    if (isDemo(trial)) return ES.ui.demo.render(trial, which == null ? null : (replaySpec(trial, which) || {}).only);
    var spec = which == null ? trial.audio : replaySpec(trial, which);
    // The trial's own seed for every replay: "again" is the identical sound, and "target alone" processes the
    // target exactly as in the mix (the renderer keys its random streams by role and clip).
    return Promise.resolve(ES.audio.render(spec, { seed: String(trial.seed) }))
      .then(function (r) { if (which == null) { keep(trial, r && r.report); annotate(trial, r && r.report); } return r && r.buffer ? r.buffer : r; });
  }
  /** Any other sound of the trial (M4: "I didn't catch it" plays question.again.audio): the trial's own seed, so its
      random streams are the stimulus's (the same mix, here with the voice louder). */
  function renderSpec(trial, spec) {
    if (!spec) return Promise.reject(new Error('no sound to play'));
    return Promise.resolve(ES.audio.render(spec, { seed: String(trial.seed) })).then(function (r) { return r && r.buffer ? r.buffer : r; });
  }
  /** 1.2 B9: the stimulus's render report stays on the trial (not enumerable: never stored or copied) for the event
      timeline after the answer (js/ui/eventview.js: delivered word times, events, changes). */
  function keep(trial, report) {
    if (!trial || !report) return;
    try { Object.defineProperty(trial, '_report', { value: report, configurable: true, writable: true, enumerable: false }); } catch (e) { /* frozen */ }
  }
  function annotate(trial, report) {
    var I = ES.engine && ES.engine.items;
    if (!report || !I || typeof I.annotate !== 'function') return;
    try { I.annotate(trial, report); } catch (e) {
      if (win.console) console.error('[trial annotate]', e);
      if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'trial', msg: 'annotate: ' + String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
    }
  }
  /** Wait (briefly) for a running audio context; resolves true when sound can come out. */
  function audioReady(real) {
    var A = real ? ES.audio.ctx : null;
    if (A && typeof A.state === 'function') {
      if (A.state() === 'running') return Promise.resolve(true);
      return Promise.resolve(typeof A.unlock === 'function' ? A.unlock(700) : null).then(function () { return A.state() === 'running'; }, function () { return false; });
    }
    var c = ES.ui.sound.ctx();
    if (!c) return Promise.resolve(false);
    if (c.state === 'running') return Promise.resolve(true);
    try { c.resume(); } catch (e) { /* ignore */ }
    return new Promise(function (res) { setTimeout(function () { res(c.state === 'running'); }, 400); });
  }
  /** Play once. ended resolves {silent:true} when no sound came out (no or suspended context, ok:false, a throw):
      such a play is not a heard trial (RV H2). */
  function play(buf) {
    var real = !!(buf && typeof buf.getChannelData === 'function' && ES.audio && typeof ES.audio.play === 'function');
    var stopped = false, inner = null;
    var ended = audioReady(real).then(function (ok) {
      if (stopped) return { stopped: true };
      if (!ok) return { silent: true, reason: 'suspended' };
      inner = real ? (ES.audio.play(buf) || {}) : ES.ui.sound.play(buf);
      // RV12-play L1: a sound stopped by its Stop key says so (the surprise sample then reads "Stopped.", not as heard)
      return Promise.resolve(inner.ended).then(function (r) {
        if (stopped) return { stopped: true };
        if (real) return { silent: !!(r && r.ok === false), reason: r && r.reason };
        return { silent: !!(r && r.silent) };
      }, function () { return stopped ? { stopped: true } : { silent: true, reason: 'error' }; });
    });
    return { stop: function () { stopped = true; try { if (inner && inner.stop) inner.stop(); } catch (e) { /* ignore */ } }, ended: ended };
  }
  /** A render that hangs ends in the error state (Skip) after 15 s (RV L7; ES_CONFIG.renderTimeoutMs for tests). */
  function renderMs() { var v = ES.CONFIG && +ES.CONFIG.renderTimeoutMs; return v > 0 ? v : 15000; }
  function withTimeout(p, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error('The sound took too long to prepare.')); }, ms);
      p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }

  ES.ui.trialAudio = { isDemo: isDemo, replay: replay, replaySpec: replaySpec, render: render, renderSpec: renderSpec, play: play, renderMs: renderMs, withTimeout: withTimeout, annotate: annotate };
})(window.ES, window);
