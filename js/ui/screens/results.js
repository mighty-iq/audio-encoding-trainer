/* Screen 'results' — between sets, and with params.done after the last one (1.3 plan S1, S2, U5; CONTRACTS-v1.3 §2.6).
   Between sets, from the top: what the set held in everyday words and its staircase (ES.game.held, ES.ui.setTrace), the
   score in small type, the news (at most three lines), one card at most (a plateau, what surprises did, a tip, or "how
   sure"), today's amount for this exercise in one line, and the button that names what comes next. A set with fixed
   settings (weekly, daily minute, yardstick, Wild Night, a pressure run) and one without a level open with their score.
   Session done: one line an exercise with what it held (on a first evening: what was shown), the new rungs, one button;
   the invitation to Chimera shows here only, at a high point, once a day (K19). Minutes are for playtest reports only.
   Hook results:news {el, lines, set, exId, index, entry}: listeners add their lines to `lines` ({kind, text, attrs?});
   `results:interlude` stays for modules. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;

  /** RV11-play P14: minutes are for playtest reports only (plan B1 counts trials, never minutes). */
  function minutes() { return !!(ES.core.playtest && ES.core.playtest.enabled && ES.core.playtest.enabled()); }
  /** One tip between sets (plan A7; flow.end's tip {kind, title, text, n, of}) when one kind of miss led the set; never
      beside a plateau card, which already says what changes. */
  function tipCard(set) {
    var tip = set.entry && set.entry.tip;
    if (!tip || !tip.text || set.partial) return null;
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
    voided: 'It was interrupted too often, so it was passed over. Nothing was counted against you.',
    // fix4-ui (RV11b-code H2b): a trial the app could not make is the app's fault, not the connection's
    error: 'Earshot could not make its sounds (an error in the app, not your connection or device), so it was passed over. Nothing was counted.',
    material: 'This version of Earshot has no sounds for this set yet (not your connection or device), so it was passed over. Nothing was counted.'
  };
  var ENDED = {
    sounds: 'The set ended here because its sounds could not be loaded or prepared (a connection, or this device).',
    voided: 'The set ended here because it was interrupted too often; nothing was counted against you.',
    error: 'The set ended here because Earshot could not make its next sounds (an error in the app, not your connection or device).',
    material: 'The set ended here because this version of Earshot has no more sounds for it (not your connection or device).'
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
  /** Can the next set bring surprises, and is there a stop for them? RV12-recheck N1 (fixT12): its plan does not exist yet,
      so the stop is offered only in a session whose sets have held a surprise plan (never in Path or Free, the daily
      minute, weekly sets or yardsticks). */
  function stopFor(S, set) {
    var SU = ES.ui.surprise, nx = S.sets[set.index + 1] || null;
    if (!SU || set.demo || S.demo || !nx) return null;
    return (S.sets || []).some(function (x) { return !!(x && x.sc && x.sc.set && x.sc.set.ev); }) ? SU.stopControl(nx.exId) : null;
  }
  function surpriseCard(set, entry, stop) {
    var ev = entry && entry.ev && typeof entry.ev === 'object' ? entry.ev : null;
    if (!ES.ui.surprise || set.demo || !(ev && ev.n > 0)) return null;
    var lines = [], t = tally(set) || ev.tags || {}, parts = [], w = nouns(set.exId);
    if (frac(t.during)) parts.push('during them ' + frac(t.during));
    if (frac(t.after)) parts.push('just after them ' + frac(t.after));
    // RV12-claims C12-24: the calls or sentences with one, not the surprises (the news line counts the surprises themselves)
    lines.push(U.el('p', { 'data-surprise-sum': '' }, ev.n + ' ' + w[ev.n === 1 ? 0 : 1] + ' had a surprise.' + (parts.length ? ' Words right: ' + parts.join(', ') + '.' : '') +
      (t.half ? ' A word caught after Say that again or Lean in counts half.' : '')));
    if (ev.moved && ev.moved.dir) lines.push(U.el('p', { class: 'hint', 'data-surprise-moved': '' }, ev.moved.dir > 0 ? 'They were a step stronger this set: you held the voice through the last ones.'
      : 'They were a step gentler this set: ' + (WHY[ev.moved.why] || 'the last ones were hard') + '.'));
    return U.el('section', { class: 'card surprise-res', 'data-surprise-res': '', 'aria-label': 'Surprises' }, lines.concat([
      U.el('div', { class: 'row-buttons' }, [
        ES.ui.breathe ? ES.ui.button('Breathing reset', { small: true, attrs: { 'data-breathe': '' }, onClick: function () { ES.ui.breathe.open(); } }) : null,
        stop
      ])]));
  }
  /** One way on: the primary button names what comes next. */
  function actionsFor(S, set) {
    var nx = S.sets[set.index + 1], name = nx ? nx.plan && nx.plan.title || ES.ui.session.exInfo(nx.exId).name : '';
    return U.el('div', { class: 'actions res-actions' }, [
      nx ? ES.ui.button('End session', { kind: 'secondary', attrs: { 'data-end-session': '' }, onClick: function () { ES.ui.session.finish(); } }) : null,
      ES.ui.button(nx ? 'Next: ' + name : 'Finish session', { kind: 'primary', attrs: { 'data-next-set': '' }, onClick: function () { ES.ui.sound.unlock(); ES.ui.session.next(); } })
    ]);
  }
  /** A set passed over before its first answer: why, and what comes next; the session goes on. */
  function skippedSummary(root, S, set) {
    var info = ES.ui.session.exInfo(set.exId), nx = S.sets[set.index + 1];
    root.appendChild(U.el('div', { class: 'wrap results', 'data-skipped': set.skipped }, [
      U.el('p', { class: 'eyebrow mono' }, 'Set ' + (set.index + 1) + ' of ' + S.sets.length + ' · ' + info.name),
      U.el('h1', { class: 'h-big', 'data-autofocus': '' }, 'Set passed over'),
      U.el('p', { class: 'lead', 'data-skip-reason': '' }, SKIPPED[set.skipped] || SKIPPED.ended),
      nx ? null : U.el('p', { class: 'hint' }, 'That was the last set of this session.'),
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
    if (!up && !back) lines.push('A step moves on after 5 fully right answers in a row, or 8 in 10 over the last 15.');
    var edge = (ES.core.store.peek('profile').settings || {}).mode !== 'edge';
    return U.el('section', { class: 'card path-card', 'data-path': place.last ? 'complete' : 'step' }, [
      U.el('p', { class: 'eyebrow mono' }, place.text),
      U.el('p', null, lines.join(' ')),
      place.last ? U.el('p', { 'data-path-complete': '' }, 'This is the last step of the ' + name + ' path: the path is complete. From here, Edge mode keeps every part of it near your own limit.') : null,
      place.last && edge ? ES.ui.button('Switch to Edge', { small: true, attrs: { 'data-path-edge': '' }, onClick: function (e, b) {
        ES.core.store.update('profile', function (r) { r.settings = r.settings || {}; r.settings.mode = 'edge'; });
        b.disabled = true; ES.ui.toast('Edge mode from the next session');
      } }) : null
    ]);
  }
  function nouns(ex) { return [ES.ui.sessionInfo.noun(ex, 1), ES.ui.sessionInfo.noun(ex, 2)]; }
  function G() { return ES.game || {}; }
  /** What the set held (ES.game.held), or null: a fixed set, a demo, a set without a level. */
  function heldOf(set, entry) {
    if (set.demo || typeof G().held !== 'function') return null;
    try { return G().held(set.exId, set.results, entry || {}); } catch (e) { report('held', e); return null; }
  }
  function report(where, e) { if (win.console) console.error('[results ' + where + ']', e); if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'results', msg: where + ': ' + String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) }); }
  var HEAD = { held: 'Held in this set', found: 'Where this set ended', wide: 'More variety, held at', aim: 'You aimed at' };
  /** The first line of the screen: the step in large type, its unit with it; what stood beside it and last time's step. */
  function heldHead(h) {
    var lab = h.kind === 'wide' && !/Held:/.test(h.line) ? 'More variety, ending at' : HEAD[h.kind], t = h.text.charAt(0).toUpperCase() + h.text.slice(1);
    return [U.el('h1', { class: 'held-head', 'data-autofocus': '', 'data-headline': 'held', 'data-held': h.kind }, [U.el('span', { class: 'held-lab' }, lab), U.el('span', { class: 'sr-only' }, ': '), U.el('span', { class: 'held-val' }, t)]),
      h.secondText ? U.el('p', { class: 'held-more', 'data-held-second': h.second }, (/^(with|over|against|from) /.test(h.secondText) ? '' : 'with ') + h.secondText) : null,
      h.last ? U.el('p', { class: 'hint', 'data-held-last': '' }, h.last.level === h.level ? 'The same as last time.' : 'Last time: ' + h.last.text + '.') : null];
  }
  /** The set's score in one small line, with what was set aside. */
  function scoreText(set, T) {
    var w = nouns(set.exId), n = function (k) { return k + ' ' + w[k === 1 ? 0 : 1]; };
    // answers that count several to a trial are counted one by one, so a set at the edge does not read as half wrong (RV P5)
    return T.multi ? T.answersRight + ' of ' + T.answers + ' answers right; ' + T.right + ' of ' + n(T.trials) + ' fully right.' : T.right + ' of ' + n(T.trials) + ' right.';
  }
  function asideText(T) { return (T.aside === 1 ? '1 answer came' : T.aside + ' answers came') + ' faster than your own quickest ones, so ' + (T.aside === 1 ? 'it was' : 'they were') + ' set aside, not scored.'; }
  /** An aimed set: whether its rung counts now, and how far it still is. */
  function aimLine(set, h) {
    var a = set.entry && set.entry.aim, MK = G().marks;
    if (!a || !h || !MK || typeof MK.ladders !== 'function') return null;
    try {
      var l = MK.ladders(set.exId).filter(function (x) { return x.dial === a.dial; })[0], rg = l && l.rungs.filter(function (x) { return Math.abs(x.at - a.at) < 1e-9; })[0];
      if (!rg) return null;
      return U.el('p', { class: 'hint', 'data-aim-line': rg.shown ? 'shown' : 'open' }, (rg.shown ? 'This rung is yours.'
        : 'Not a rung yet' + (l.nowText ? ': your answers show ' + l.nowText + ' for sure so far.' : ': it needs a few more answers like these.')));
    } catch (e) { report('aim', e); return null; }
  }
  /** Challenge (P7): a set that Hard was asked for and that played Normal says so. */
  function challengeLine(entry) {
    if (!entry || !entry.eased) return null;
    return U.el('p', { class: 'hint', 'data-eased': '' }, 'This set played on Normal, because fewer than half of your last answers at your limit were right. Hard comes back by itself.');
  }
  /** The one card this screen has room for: a plateau, else what surprises did, else a tip, else "how sure". */
  function oneCard(set, entry, stop, sure) {
    if (set.plateau) return plateauCard(set);
    return surpriseCard(set, entry, stop) || tipCard(set) || (sure && G().ui && G().ui.sureTap ? U.el('section', { class: 'card sure-card', 'data-sure-card': '' }, G().ui.sureTap(sure)) : null);
  }
  /** The news: the lines of the game and of the exercise, three at most. */
  var NEWS_MAX = 3;
  function newsOf(S, set) {
    var el = U.el('section', { class: 'news', 'data-slot': 'news' }), p = { el: el, lines: [], sure: null, set: set.plan, exId: set.exId, index: set.index, entry: set.entry || null };
    ES.hooks.emit('results:news', p);
    var lines = p.lines.filter(function (x) { return x && x.text; }).slice(0, NEWS_MAX);
    if (lines.length && G().ui && typeof G().ui.newsBlock === 'function') el.insertBefore(G().ui.newsBlock(lines), el.firstChild);
    return { el: el, sure: p.sure };
  }
  function setSummary(root, S, set) {
    if (set.skipped) { skippedSummary(root, S, set); return; }
    var info = ES.ui.session.exInfo(set.exId), entry = S.log.sets[S.log.sets.length - 1] || {}, h = heldOf(set, set.entry || entry), T = ES.ui.w.tally(set.results);
    var fixed = ES.ui.session.noLearn(set), interlude = U.el('section', { class: 'interlude', 'data-slot': 'interlude' });
    // a fixed set opens with its score, as before: its settings are the same for everyone
    var head = h ? heldHead(h) : [U.el('h1', { class: 'h-big', 'data-autofocus': '', 'data-headline': T.multi ? 'answers' : 'trials' }, T.multi
      ? [U.el('span', { class: 'mono' }, String(T.answersRight)), ' of ', U.el('span', { class: 'mono' }, String(T.answers)), ' answers right']
      : [U.el('span', { class: 'mono' }, String(T.right)), ' of ', U.el('span', { class: 'mono' }, String(T.trials)), ' right'])];
    var news = newsOf(S, set), stop = stopFor(S, set), card = oneCard(set, set.entry || entry, stop, news.sure), w = nouns(set.exId);
    var wrap = U.el('div', { class: 'wrap results' }, [
      U.el('p', { class: 'eyebrow mono' }, 'Set ' + (set.index + 1) + ' of ' + S.sets.length + ' · ' + (set.plan.title || info.name) + (entry.challenge === 'hard' ? ' · Hard' : ''))].concat(head, [
      h && ES.ui.setTrace ? ES.ui.setTrace(h, set.exId) : ES.ui.w.glyphRow(set.results),
      h ? U.el('p', { class: 'score-line', 'data-score': '' }, scoreText(set, T)) : T.multi ? U.el('p', { class: 'hint', 'data-trials-line': '' }, T.right + ' of ' + T.trials + ' ' + w[T.trials === 1 ? 0 : 1] + ' fully right' + (T.partial ? ', ' + T.partial + ' partly right' : '') + '.') : null,
      aimLine(set, h),
      T.aside ? U.el('p', { class: 'hint', 'data-aside-line': '' }, asideText(T)) : null,
      minutes() ? U.el('p', { class: 'facts mono' }, 'Active ' + U.fmtClock(set.activeMs || 0)) : null,
      set.demo ? U.el('p', { class: 'hint' }, 'A demo set: tones stand in until the voices are installed. Nothing here counts toward your levels.') : null,
      set.endReason && ENDED[set.endReason] ? U.el('p', { class: 'lead', 'data-end-reason': set.endReason }, ENDED[set.endReason]) : null,
      set.partial ? U.el('p', { class: 'hint', 'data-partial': '' }, 'You ended it before halfway, so it sets no personal best and does not count as a full set.') : null,
      challengeLine(entry),
      set.evStopped ? U.el('p', { class: 'hint', 'data-ev-stopped': '' }, 'You stopped the surprises: the rest of this session has none.') : null,
      pathCard(set),
      news.el,
      interlude,
      card,
      stop && !(card && card.contains(stop)) ? U.el('div', { class: 'row-buttons stop-row' }, stop) : null,
      // RV11-play P20: a fixed set (daily minute, weekly, yardstick: learn false) never counts toward today's amount
      set.demo || !ES.ui.today || fixed ? null : ES.ui.today.line(set.exId, { now: !!set.reached })
    ]));
    ES.hooks.emit('results:interlude', { el: interlude, set: set.plan, exId: set.exId, index: set.index });
    if (ES.core.playtest.enabled()) wrap.appendChild(ES.core.playtest.ratingEl(set.exId, { set: set.index }));
    wrap.appendChild(actionsFor(S, set));
    root.appendChild(wrap);
    if (ES.core.playtest.enabled()) setTimeout(function () { ES.core.playtest.sampleFrames('results', 1000); }, 300);
    // plan D1: the next set's sounds load now, between sets (no stimulus plays here), so its start rarely waits
    var nx = S.sets[set.index + 1];
    if (nx && !S.demo && ES.ui.packGate) ES.ui.packGate.prefetch(nx).catch(function () { /* the set's own gate retries */ });
  }

  // ---- the end of the session
  /** Is this the player's first session (S2: the evening ends on what was shown)? */
  function firstEver(S) {
    var ss = (ES.core.store.peek('log').sessions || []).filter(function (x) { return x && !x.demo && (typeof x.answered === 'number' ? x.answered > 0 : (x.sets || []).length > 0); });   // 1.0's sessions carry no count
    return !S.demo && ss.length <= 1 && ss.every(function (x) { return x.id === S.id; });
  }
  /** One line an exercise, in the order they were played: what it held (the hardest of its sets on their main dial, a held
      step before one where a set merely ended); on a first evening the rungs shown (ES.game.shown). */
  function exerciseLines(S) {
    var order = [], by = {}, first = firstEver(S);
    S.sets.forEach(function (s) { if (!s.finished) return; if (!by[s.exId]) { by[s.exId] = []; order.push(s.exId); } by[s.exId].push(s); });
    return order.map(function (ex) {
      var name = by[ex].length === 1 && by[ex][0].plan.title || ES.ui.session.exInfo(ex).name, sets = by[ex].filter(function (s) { return !s.skipped; }), t = '';
      if (!sets.length) return { ex: ex, name: name, text: 'passed over' };
      if (first && typeof G().shown === 'function') { try { t = G().shown(ex) || ''; } catch (e) { report('shown', e); } }
      if (t) return { ex: ex, name: name, text: t };
      var best = null, D = ES.engine && ES.engine.dialDef;
      sets.forEach(function (s) {
        var h = heldOf(s, s.entry);
        if (!h) return;
        var d = D ? D(ex, h.dial) : null, dir = d ? d.dir : -1, sure = h.kind !== 'found';
        if (!best || (sure && !best.sure) || (sure === best.sure && h.dial === best.h.dial && dir * (h.level - best.h.level) > 0)) best = { h: h, sure: sure };
      });
      if (best) return { ex: ex, name: name, text: best.h.text };
      var all = [].concat.apply([], sets.map(function (s) { return s.results; })), T = ES.ui.w.tally(all);
      return { ex: ex, name: name, text: T.multi ? T.answersRight + ' of ' + T.answers + ' answers right' : T.right + ' of ' + T.trials + ' right' };
    });
  }
  var RUNGS_MAX = 4;
  /** The session's new rungs and the level (ES.game.news.session), or null. */
  function rungsBlock(S) {
    var N = G().news, o = null;
    try { o = N && typeof N.session === 'function' ? N.session(S.id) : null; } catch (e) { report('session news', e); }
    if (!o || !o.rungs.length) return null;
    var lv = o.level && o.level.to !== o.level.from ? 'Level ' + o.level.from + ' → ' + o.level.to : '', n = o.count || o.rungs.length;
    return U.el('section', { class: 'card done-rungs', 'data-session-rungs': String(n) }, [
      U.el('h2', { class: 'h-small' }, [n === 1 ? 'A new rung' : n + ' new rungs', lv ? U.el('span', { class: 'mono done-level', 'data-session-level': '' }, lv) : null]),
      U.el('ul', null, o.rungs.slice(0, RUNGS_MAX).map(function (r) { return U.el('li', null, [ES.ui.glyph('right'), U.el('span', null, String(r.text || r.words).replace(/\.$/, '') + '.')]); })),
      o.rungs.length > RUNGS_MAX ? U.el('p', { class: 'hint' }, 'The rest are on the Progress page.') : null]);
  }
  /** K19: at a high point the invitation to Chimera shows here, at most once a day. */
  function invite(el) {
    var I = G().news && G().news.invite;
    try { if (I && !I.due()) return; } catch (e) { report('invite', e); }
    ES.core.chimera.takeInto(el);
    if (I && el.childNodes.length) { try { I.note(); } catch (e) { report('invite', e); } }
  }
  function sessionDone(root, S) {
    var total = U.sum(S.sets.map(function (s) { return s.activeMs || 0; })), invites = U.el('div', { class: 'invites' }), news = U.el('section', { class: 'news', 'data-slot': 'news' });
    var today = ES.ui.w.sessionsToday(), played = S.sets.some(function (s) { return s.results.length > 0; });
    root.appendChild(U.el('div', { class: 'wrap results results-done' }, [
      U.el('p', { class: 'eyebrow mono' }, 'Tonight' + (S.demo ? ' · demo' : '')),
      U.el('h1', { class: 'h-big', 'data-autofocus': '' }, 'Session done.'),
      played ? null : U.el('p', { class: 'lead', 'data-empty-session': '' }, 'Nothing was answered in this session, so it is not logged and does not count.'),
      played ? U.el('h2', { class: 'h-small done-title' }, S.sets.every(function (x) { return ES.ui.session.noLearn(x); }) ? 'Your result' : firstEver(S) ? 'What you showed tonight' : 'Your hardest steps tonight') : null,
      played ? U.el('ul', { class: 'set-list done-list' }, exerciseLines(S).map(function (x) { return U.el('li', { 'data-done-ex': x.ex }, [U.el('span', { class: 'done-ex' }, x.name), U.el('span', { class: 'done-held' }, x.text)]); })) : null,
      played ? rungsBlock(S) : null,
      minutes() ? U.el('p', { class: 'facts mono' }, 'Active time ' + U.fmtClock(total)) : null,
      today >= 3 ? U.el('p', { class: 'hint sleep-note' }, 'That is ' + today + ' sessions today. Sleep helps practice settle, so tomorrow is a good time for the next session.') : null,
      news,
      invites,
      U.el('div', { class: 'actions' }, [ES.ui.button('Back to Tonight', { kind: 'primary', attrs: { 'data-home': '' }, onClick: function () { ES.core.router.go('home', {}, { reset: true }); } })])
    ]));
    ES.hooks.emit('results:news', { el: news, lines: [], session: U.copy(S.log), done: true });
    invite(invites);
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
