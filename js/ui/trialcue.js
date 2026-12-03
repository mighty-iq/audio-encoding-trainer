/* ES.ui.trialCue — the condition label of a trial (plan B2; CONTRACTS-v1.1 §6 `setting.cond`).
   The condition's name ("Same-sex voice", "Loudness moves · 6 dB", "An uneven talker") sits above the prompt from the
   moment the trial appears and stays as it is while the sound plays. Inside a run of one condition it says where the
   trial is in the run ("3 of 6 in a row", from meta.decision.run), and a short review of a mastered level says
   "review" (plan B3). When the condition differs from the set's previous trial the label is marked new and the sound
   waits until it has been on screen for LEAD_MS: a named label restored learning when conditions were mixed, a
   preview of the stimulus did not (Zhang 2008; docs/research/v1.1/R11). Live voices (plan D9) reach the player only
   through this label and the dial phrases; nothing about them moves on screen. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, LEAD_MS = 1000;

  /** The cue for a trial, or null when it names no condition. prev: the label of the set's previous trial (null for
      the first). → {label, id, run:{n, len}|null, review, isNew, text, aria} */
  function of(trial, prev) {
    var s = trial && trial.setting, c = s && s.cond;
    if (!c || !c.label) return null;
    var label = String(c.label), d = trial.meta && trial.meta.decision, r = d && d.run;
    // blocked runs last the whole set (len 99) and random ones a single trial: only real runs show their place
    var run = r && r.len > 1 && r.len < 99 && r.n >= 1 && r.n <= r.len ? { n: r.n | 0, len: r.len | 0 } : null;
    var review = !!(s.review || (r && r.review)), isNew = prev !== label;
    var tail = (review ? ' · review' : '') + (run ? ' · ' + run.n + ' of ' + run.len + ' in a row' : '');
    return { label: label, id: c.id || '', run: run, review: review, isNew: isNew, text: label + tail,
      aria: 'Condition: ' + label + (review ? ', a review' : '') + (run ? ', trial ' + run.n + ' of ' + run.len + ' in a row' : '') + (isNew ? ', new' : '') };
  }
  /** The label's element (static: built once per trial, before its sound). */
  function el(cue) {
    var tail = (cue.review ? ' · review' : '') + (cue.run ? ' · ' + cue.run.n + ' of ' + cue.run.len + ' in a row' : '');
    var p = U.el('p', { class: 'trial-cond' + (cue.isNew ? ' is-new' : ''), 'data-cond': cue.id, 'aria-label': cue.aria }, [
      cue.isNew ? U.el('span', { class: 'cond-new' }, 'New') : null,
      U.el('span', { class: 'cond-name' }, cue.label),
      tail ? U.el('span', { class: 'cond-run' }, tail) : null]);
    if (cue.run) p.setAttribute('data-run', cue.run.n + '/' + cue.run.len);
    return p;
  }

  /** Testing aid for agents that cannot hear (test builds only, `?captions=1`): after the sound, a line under the
      prompt says what the target said (moved here from js/ui/trialview.js, 2026-12-03). */
  function caption(prompt, trial) {
    var on = false;
    try { on = !!ES.TEST_BUILD && (!!(ES.CONFIG && ES.CONFIG.captions) || /[?&]captions=1(&|$)/.test(String(win.location.search))); } catch (e) { on = false; }
    if (!on || !prompt.parentNode) return;
    clearCaption(prompt);
    var m = trial.meta || {}, said = m.text || (m.items && m.items.length ? m.items.join(' · ') : '(no text for this trial)');
    if (m.catch) said = '(nobody: a “not there” trial)';
    var who = '';
    try {
      var vid = m.voices && m.voices.length === 1 ? m.voices[0] : null, vo = vid && ES.data && ES.data.voices && ES.data.voices[vid];
      if (vid) who = ' · voice: ' + ((vo && vo.cast && vo.cast.name) || vid);
    } catch (e) { who = ''; }
    prompt.parentNode.appendChild(U.el('p', { class: 'trial-caption', 'data-caption': '' }, 'Test aid · said: ' + said + who));
  }
  function clearCaption(prompt) {
    try { var old = prompt.parentNode && prompt.parentNode.querySelectorAll('.trial-caption'); for (var i = 0; old && i < old.length; i++) old[i].parentNode.removeChild(old[i]); } catch (e) { /* ignore */ }
  }

  ES.ui.trialCue = { of: of, el: el, LEAD_MS: LEAD_MS, caption: caption, clearCaption: clearCaption };
})(window.ES, window);
