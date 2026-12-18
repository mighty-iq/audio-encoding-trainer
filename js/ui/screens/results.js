/* Screen 'results' — between sets: the set summary, today's amount per exercise (plan B1: "Today's amount reached",
   never minutes), plateau news (one card a session, B4), Chimera invitations, playtest ratings; and, with
   params.done, the session summary. Invitations only appear here, never in a set. The 1.0 exposure interludes are
   retired (1.1: listen-only blocks run inside the sets); the `results:interlude` slot stays for modules. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;

  /** RV11-play P13: the level line names what the set played (each trained dial's level on its last trial, the dials
      trained most first), not the learner's end estimate, which can name a step the set never played. */
  function levelLine(set, entry) {
    if (set.demo) {
      var last = set.results[set.results.length - 1];
      return last && last.level != null ? 'Ended at: ' + ES.ui.demo.levelText(last.level) : '';
    }
    var defs = (ES.engine.dials || {})[set.exId] || [], n = {}, lastOf = {}, parts = [];
    set.results.forEach(function (r) { if (!r || r.aside || !r.focus || r.level == null || typeof r.level !== 'number') return; n[r.focus] = (n[r.focus] || 0) + 1; lastOf[r.focus] = r.level; });
    Object.keys(n).filter(function (k) { return defs.some(function (d) { return d && d.id === k; }); }).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 3)
      .forEach(function (k) { var t = ES.ui.w.dialText(set.exId, k, lastOf[k]); if (t) parts.push(t); });
    if (!parts.length) {   // no trial named a dial (custom views): the set's end, as before
      var end = entry && entry.end || {};
      Object.keys(end).slice(0, 3).forEach(function (k) { var t = defs.some(function (d) { return d && d.id === k; }) ? ES.ui.w.dialText(set.exId, k, end[k]) : ''; if (t) parts.push(t); });
    }
    return parts.length ? 'Played: ' + parts.join(' · ') : '';
  }
  /** RV11-play P14: minutes are for playtest reports only (plan B1 counts trials, never minutes). */
  function minutes() { return !!(ES.core.playtest && ES.core.playtest.enabled && ES.core.playtest.enabled()); }
  /** One tip between sets (plan A7; flow.end's tip {kind, title, text, n, of}) when one kind of miss led the set; never
      beside a plateau card, which already says what changes. */
  function tipCard(set) {
    var tip = set.entry && set.entry.tip;
    if (!tip || !tip.text || set.plateau || set.partial) return null;
    return U.el('section', { class: 'card tip-card', 'data-tip': tip.kind || '' }, [
      U.el('p', { class: 'eyebrow mono' }, 'A tip from this set'),
      tip.title ? U.el('h2', { class: 'h-small' }, tip.title) : null,
      U.el('p', null, tip.text)]);
  }
  /** Plateau news: the reason, what changes next, and a strategy card when the breaker is a strategy. */
  function plateauCard(set) {
    var pl = set.plateau, br = pl.breaker || {}, card = null;
    if (br.kind === 'strategy' && ES.ex.strategies && typeof ES.ex.strategies.pick === 'function') {
      var seen = Object.keys(ES.core.store.peek('profile').cards || {});
      try { card = ES.ex.strategies.pick(set.exId, { dial: br.dial, seen: seen }); } catch (e) { card = null; }
      if (card && card.id) ES.core.store.update('profile', function (r) { r.cards = r.cards || {}; if (!r.cards[card.id]) r.cards[card.id] = Date.now(); });
    }
    return U.el('section', { class: 'card plateau' }, [U.el('h2', { class: 'h-small' }, 'A plateau, and what changes next'),
      pl.reason ? U.el('p', null, pl.reason) : null,
      br.text && !card ? U.el('p', { 'data-plateau-next': '' }, br.text) : null,          // the text says what changes (RV P8)
      card ? U.el('div', { class: 'strategy' }, [U.el('strong', null, card.title || 'A strategy to try'), card.text ? U.el('p', null, card.text) : null,
        card.tryIt ? U.el('p', { class: 'hint' }, [U.el('strong', null, 'Try it: '), card.tryIt]) : null]) : null]);
  }
  // Why a set ended without its trials (RV P7, P16): said on the screen, not only in a toast.
  var SKIPPED = {
    ended: 'You ended it before the first answer, so nothing was counted.',
    sounds: 'Its sounds could not be loaded or prepared (a connection, or this device), so it was passed over. Nothing was counted.',
    voided: 'Its trials were interrupted too often, so it was passed over. Nothing was counted against you.',
    // fix4-ui (RV11b-code H2b): a trial the app could not make is the app's fault, not the connection's
    error: 'Earshot could not make its trials (an error in the app, not your connection or device), so it was passed over. Nothing was counted.',
    material: 'This version of Earshot has no sounds for this set yet (not your connection or device), so it was passed over. Nothing was counted.'
  };
  var ENDED = {
    sounds: 'The set ended here because its sounds could not be loaded or prepared (a connection, or this device).',
    voided: 'The set ended here because its trials were interrupted too often; nothing was counted against you.',
    error: 'The set ended here because Earshot could not make its next trials (an error in the app, not your connection or device).',
    material: 'The set ended here because this version of Earshot has no sounds for its next trials (not your connection or device).'
  };
  /** 1.2 (B7, B9, C3; between sets only): after a set with surprises, what they did to the words (the set record's ev:
      words during them, in the seconds after, away from them, scored apart), why the surprises moved a step at this
      set's start, the optional breathing reset, and the stop control while surprises can come in the next set. */
  var WHY = { stop: 'you used Stop', tense: 'your last taps said very tense', misses: 'they were costing many words', left: 'a surprise set was left early' };
  function frac(p) {
    if (!Array.isArray(p) || !p[1]) return null;
    var k = Math.floor(p[0] + 1e-9);
    return k + (p[0] - k > 0.25 ? '½' : '') + ' of ' + p[1];
  }
  /** FRESH-12 M8: the words during and just after the surprises, counted as the composure line under this card counts
      them (js/game/composure.js noteTrial): a word caught after Say that again or Lean in counts half, and fast answers
      set aside, "not there" trials and trials a memory could answer are left out; so the two lines agree. → {during,
      after, half} | null without the counts (the set record's own tally is then used, every word in full). */
  function tally(set) {
    var t = { during: [0, 0], after: [0, 0], half: false }, any = false;
    (set.results || []).forEach(function (r) {
      if (!r || !r.ev || !r.tags || r.aside || r.notThere || r.memoryPossible) return;
      any = true;
      var h = r.act ? 0.5 : 1;
      ['during', 'after'].forEach(function (k) { var c = r.tags[k] || [0, 0]; t[k][0] += (c[0] | 0) * h; t[k][1] += c[1] | 0; if (h < 1 && c[0] > 0) t.half = true; });
    });
    return any ? t : null;
  }
  function surpriseCard(S, set, entry) {
    var SU = ES.ui.surprise;
    if (!SU || set.demo || S.demo) return null;
    var ev = entry && entry.ev && typeof entry.ev === 'object' ? entry.ev : null, nx = S.sets[set.index + 1] || null;
    // RV12-recheck N1 (fixT12): the next set's plan does not exist yet, so the stop is offered only in a session whose
    // sets have held a surprise plan (never in Path or Free, the daily minute, weekly sets or yardsticks)
    var planned = (S.sets || []).some(function (x) { return !!(x && x.sc && x.sc.set && x.sc.set.ev); });
    var stop = nx && planned ? SU.stopControl(nx.exId) : null, had = !!(ev && ev.n > 0);
    if (!had && !stop) return null;
    var lines = [];
    if (had) {
      var t = tally(set) || ev.tags || {}, parts = [];
      if (frac(t.during)) parts.push('during them ' + frac(t.during));
      if (frac(t.after)) parts.push('just after them ' + frac(t.after));
      // RV12-claims C12-24: trials, not surprises (the news line counts the surprises themselves)
      lines.push(U.el('p', { 'data-surprise-sum': '' }, 'Trials with a surprise: ' + ev.n + '.' + (parts.length ? ' Words right: ' + parts.join(' · ') + '.' : '') +
        (t.half ? ' A word caught after Say that again or Lean in counts half.' : '')));
      if (ev.moved && ev.moved.dir) lines.push(U.el('p', { class: 'hint', 'data-surprise-moved': '' }, ev.moved.dir > 0 ? 'They were a step stronger this set: you held the voice through the last ones.'
        : 'They were a step gentler this set: ' + (WHY[ev.moved.why] || 'the last ones were hard') + '.'));
    }
    if (set.evStopped) lines.push(U.el('p', { class: 'hint' }, 'You stopped the surprises: the rest of this session has none.'));
    return U.el('section', { class: 'card surprise-res', 'data-surprise-res': '', 'aria-label': 'Surprises' }, lines.concat([
      U.el('div', { class: 'row-buttons' }, [
        ES.ui.breathe ? ES.ui.button('Breathing reset', { small: true, attrs: { 'data-breathe': '' }, onClick: function () { ES.ui.breathe.open(); } }) : null,
        stop
      ])]));
  }
  function actionsFor(S, set) {
    var last = set.index + 1 >= S.sets.length;
    return U.el('div', { class: 'actions' }, [
      last ? null : ES.ui.button('End session', { kind: 'secondary', attrs: { 'data-end-session': '' }, onClick: function () { ES.ui.session.finish(); } }),
      ES.ui.button(last ? 'Finish session' : 'Next set', { kind: 'primary', attrs: { 'data-next-set': '' }, onClick: function () { ES.ui.sound.unlock(); ES.ui.session.next(); } })
    ]);
  }
  /** A set passed over before its first answer: why, and what comes next; the session goes on. */
  function skippedSummary(root, S, set) {
    var info = ES.ui.session.exInfo(set.exId), nx = S.sets[set.index + 1];
    root.appendChild(U.el('div', { class: 'wrap results', 'data-skipped': set.skipped }, [
      U.el('p', { class: 'eyebrow mono' }, 'Set ' + (set.index + 1) + ' of ' + S.sets.length + ' · ' + info.name),
      U.el('h1', { class: 'h-big', 'data-autofocus': '' }, 'Set passed over'),
      U.el('p', { class: 'lead', 'data-skip-reason': '' }, SKIPPED[set.skipped] || SKIPPED.ended),
      nx ? U.el('p', { class: 'hint' }, 'Next: ' + ES.ui.session.exInfo(nx.exId).name + '.') : U.el('p', { class: 'hint' }, 'That was the last set of this session.'),
      actionsFor(S, set)
    ]));
  }
  /** Path mode (RV P4): where the set left the path, its moves (on, or one step back with no penalty), and at the
      last step that the path is complete, with Edge offered. Never "mastered". */
  function pathCard(set) {
    var place = set.pathAt ? ES.ui.sessionInfo.pathPlace(set.exId, set.pathAt) : null;
    if (!place) return null;
    var name = ES.ui.session.exInfo(set.exId).name, moves = set.pathMoves || [], up = moves.filter(function (m) { return m.advanced; }).length;
    var back = moves.filter(function (m) { return m.back; }).length, lines = [];
    if (up) lines.push(up === 1 ? 'You moved on a step.' : 'You moved on ' + up + ' steps.');
    if (back) lines.push('The path went back a step to firm it up. No penalty: you move on again from there.');
    if (!up && !back) lines.push('A step moves on after 5 fully right trials in a row, or 8 in 10 over the last 15.');
    var edge = (ES.core.store.peek('profile').settings || {}).mode !== 'edge';
    return U.el('section', { class: 'card path-card', 'data-path': place.last ? 'complete' : 'step' }, [
      U.el('p', { class: 'eyebrow mono' }, place.text),
      U.el('p', null, lines.join(' ')),
      place.last ? U.el('p', { 'data-path-complete': '' }, 'This is the last step of the ' + name + ' path: the path is complete. From here, Edge mode keeps every dial at your own edge.') : null,
      place.last && edge ? ES.ui.button('Switch to Edge', { small: true, attrs: { 'data-path-edge': '' }, onClick: function (e, b) {
        ES.core.store.update('profile', function (r) { r.settings = r.settings || {}; r.settings.mode = 'edge'; });
        b.disabled = true; ES.ui.toast('Edge mode from the next session');
      } }) : null
    ]);
  }
  /** The exercises of this session's plan (the planner's 'plan' note, else the session's sets). */
  function planned(S) {
    var note = (S.notes || []).filter(function (n) { return n && n.kind === 'plan' && Array.isArray(n.exercises); })[0];
    return note ? note.exercises.map(function (x) { return x.ex; }) : S.sets.map(function (x) { return x.exId; });
  }
  function notesOf(S) { return (S.notes || []).filter(function (n) { return n && n.kind !== 'plan' && n.text; }); }
  function setSummary(root, S, set) {
    if (set.skipped) { skippedSummary(root, S, set); return; }
    var info = ES.ui.session.exInfo(set.exId), entry = S.log.sets[S.log.sets.length - 1] || {};
    var T = ES.ui.w.tally(set.results);
    // multi-answer sets count their answers, so a set at the edge does not read as half wrong (RV P5)
    var head = T.multi ? [U.el('span', { class: 'mono' }, String(T.answersRight)), ' of ', U.el('span', { class: 'mono' }, String(T.answers)), ' answers right']
      : [U.el('span', { class: 'mono' }, String(T.right)), ' of ', U.el('span', { class: 'mono' }, String(T.trials)), ' right'];
    var interlude = U.el('section', { class: 'interlude', 'data-slot': 'interlude' });
    var news = U.el('section', { class: 'news', 'data-slot': 'news' });
    var invites = U.el('div', { class: 'invites' });
    var wrap = U.el('div', { class: 'wrap results' }, [
      U.el('p', { class: 'eyebrow mono' }, 'Set ' + (set.index + 1) + ' of ' + S.sets.length + ' · ' + info.name),
      U.el('h1', { class: 'h-big', 'data-autofocus': '', 'data-headline': T.multi ? 'answers' : 'trials' }, head),
      T.multi ? U.el('p', { class: 'hint', 'data-trials-line': '' }, (T.right + ' of ' + T.trials + ' trials fully right' + (T.partial ? ', ' + T.partial + ' partly right' : '') + '.').replace(/ of 1 trials /, ' of 1 trial ')) : null,
      ES.ui.w.glyphRow(set.results),
      T.aside ? U.el('p', { class: 'hint', 'data-aside-line': '' }, (T.aside === 1 ? '1 answer came' : T.aside + ' answers came') + ' faster than your own quickest answers, so ' + (T.aside === 1 ? 'it was' : 'they were') + ' set aside, not scored.') : null,
      levelLine(set, entry) || minutes() ? U.el('p', { class: 'facts mono' }, [minutes() ? 'Active ' + U.fmtClock(set.activeMs || 0) : '', minutes() && levelLine(set, entry) ? ' · ' : '', levelLine(set, entry)]) : null,
      set.demo ? U.el('p', { class: 'hint' }, 'A demo set: tone trials stand in until the voice exercises are installed. Nothing here counts toward your levels.') : null,
      set.endReason && ENDED[set.endReason] ? U.el('p', { class: 'lead', 'data-end-reason': set.endReason }, ENDED[set.endReason]) : null,
      set.partial ? U.el('p', { class: 'hint', 'data-partial': '' }, 'Ended early, so this set is logged as partial: it sets no personal best and does not count as a completed set.') : null,
      set.reached ? ES.ui.today.reachedLine(set.exId) : null,
      set.index === 0 && notesOf(S).length ? U.el('div', { class: 'plan-notes' }, notesOf(S).map(function (n) { return U.el('p', { class: 'hint' }, n.text); })) : null,
      pathCard(set),
      // RV11-play P20: a fixed set (daily minute, weekly, yardstick: learn false) never counts toward today's amount
      set.demo || !ES.ui.today || ES.ui.session.noLearn(set) ? null : ES.ui.today.card(planned(S), { lead: set.index === 0 ? undefined : false }),
      interlude,
      set.plateau ? plateauCard(set) : null,
      tipCard(set),
      surpriseCard(S, set, entry),
      news,
      invites
    ]);
    ES.hooks.emit('results:news', { el: news, set: set.plan, exId: set.exId, index: set.index, entry: set.entry || null });
    ES.hooks.emit('results:interlude', { el: interlude, set: set.plan, exId: set.exId, index: set.index });
    if (ES.core.playtest.enabled()) wrap.appendChild(ES.core.playtest.ratingEl(set.exId, { set: set.index }));
    wrap.appendChild(actionsFor(S, set));
    root.appendChild(wrap);
    ES.core.chimera.takeInto(invites);
    if (ES.core.playtest.enabled()) setTimeout(function () { ES.core.playtest.sampleFrames('results', 1000); }, 300);
    // plan D1: the next set's sounds load now, between sets (no stimulus plays here), so its start rarely waits
    var nx = S.sets[set.index + 1];
    if (nx && !S.demo && ES.ui.packGate) ES.ui.packGate.prefetch(nx).catch(function () { /* the set's own gate retries */ });
  }
  function sessionDone(root, S) {
    var total = U.sum(S.sets.map(function (s) { return s.activeMs || 0; }));
    var invites = U.el('div', { class: 'invites' });
    var news = U.el('section', { class: 'news', 'data-slot': 'news' }), after = U.el('section', { class: 'after', 'data-slot': 'done' });
    var today = ES.ui.w.sessionsToday(), played = S.sets.some(function (s) { return s.results.length > 0; });
    root.appendChild(U.el('div', { class: 'wrap results results-done' }, [
      U.el('p', { class: 'eyebrow mono' }, 'Tonight' + (S.demo ? ' · demo' : '')),
      U.el('h1', { class: 'h-big', 'data-autofocus': '' }, 'Session done.'),
      played ? null : U.el('p', { class: 'lead', 'data-empty-session': '' }, 'Nothing was answered in this session, so it is not logged and does not count.'),
      U.el('ul', { class: 'set-list' }, S.sets.filter(function (s) { return s.finished; }).map(function (s) {
        var T = ES.ui.w.tally(s.results), score = T.multi ? T.answersRight + '/' + T.answers + ' answers' : T.right + '/' + T.trials + ' right';
        return U.el('li', null, [U.el('span', null, ES.ui.session.exInfo(s.exId).name),
          U.el('span', { class: 'mono' }, s.skipped ? 'passed over' : score + (minutes() ? ' · ' + U.fmtClock(s.activeMs || 0) : ''))]);
      })),
      minutes() ? U.el('p', { class: 'facts mono' }, 'Active time ' + U.fmtClock(total)) : null,
      S.demo || S.sets.every(function (x) { return ES.ui.session.noLearn(x); }) ? null : ES.ui.today.card(planned(S), { lead: false }),
      ES.ui.w.weekCard(),
      today >= 3 ? U.el('p', { class: 'hint sleep-note' }, 'That is ' + today + ' sessions today. Sleep helps practice settle, so tomorrow is a good time for the next session.') : null,
      news,
      after,
      invites,
      U.el('div', { class: 'actions' }, [ES.ui.button('Back to Tonight', { kind: 'primary', attrs: { 'data-home': '' }, onClick: function () { ES.core.router.go('home', {}, { reset: true }); } })])
    ]));
    ES.hooks.emit('results:news', { el: news, session: U.copy(S.log), done: true });
    ES.hooks.emit('results:done', { el: after, session: U.copy(S.log) });     // e.g. the Lab's check-in after training
    ES.core.chimera.takeInto(invites);
  }
  function mount(root, params) {
    var S = ES.ui.session.state();
    if (!S) { ES.core.router.go('home', {}, { reset: true }); return; }
    if (params.done || S.done) { sessionDone(root, S); return; }
    var set = S.sets[params.set != null ? params.set : S.setIndex];
    if (!set) { ES.core.router.go('home', {}, { reset: true }); return; }
    setSummary(root, S, set);
  }

  if (!ES.ui.screens.results) ES.ui.screens.results = { mount: mount, unmount: function () {}, deepLink: false };
})(window.ES, window);
