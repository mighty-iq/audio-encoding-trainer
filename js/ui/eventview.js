/* ES.ui.eventView — what an event trial shows after its sound (PLAN-v1.2 B9, C1–C3; CONTRACTS-v1.2 §2.2, §2.4; R18 §8.8,
   R19 §4, §8.3–§8.4). Nothing here is on screen while a sound plays: the trial view adds these to its feedback.
   - strip(trial, result): the event timeline (B9): the trial's span of target speech, each event's span and kind as a
     band (scene changes lighter), the scored words placed at their delivered times with right or wrong, and a caption
     that scores words during and words after apart ("During the horn: 0 of 1 right · after it: 1 of 1"). Times come
     from the render report the trial view keeps (trial._report: report.parts[i].words, after any talker pause) and the
     engine's tags (meta.tags, meta.scoredAt, meta.ev.list with delivered times).
   - tip(trial): one tip that names the cue to find the voice again: its pitch and timbre first, then where it is, then
     what it was saying (R18 §8.8).
   - noticeLine(trial, response): C2 — the player's own call sign called from elsewhere: noticed, missed, or a tap when
     it was not called.
   - tense(trial, onPick): C3 — a one-tap tension label (1 calm, 2 a little tense, 3 very tense) on sampled trials;
     skippable, never blocks Next.
   Static elements only (no animation). MIT licence. */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  var KIND = { siren: 'siren', horn: 'horn', alarm: 'alarm', impact: 'crash', cheer: 'cheer', laugh: 'laughter', shout: 'shout', callout: 'name called',
    jump: 'room got louder', swell: 'crowd swelled', join: 'someone joined', walk: 'someone walked past', bark: 'bark', bell: 'bell', chirp: 'chirp' };
  var THE = { siren: 'the siren', horn: 'the horn', alarm: 'the alarm', impact: 'the crash', cheer: 'the cheer', laugh: 'the laughter', shout: 'the shout',
    callout: 'the call', jump: 'the jump in noise', swell: 'the swell', join: 'the new voice', walk: 'the passing voice' };
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function meta(trial) { return (trial && trial.meta) || {}; }
  function evList(trial) { var ev = meta(trial).ev; return ev && Array.isArray(ev.list) ? ev.list.filter(function (e) { return e && num(e.at); }) : []; }
  function isEvent(trial) { return evList(trial).length > 0; }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  /** Delivered target words: [{w, t0, t1, part, k}] from the report (else the plan's word times when the engine has them). */
  function targetWords(trial) {
    var rep = trial && trial._report, parts = (trial && trial.audio && trial.audio.parts) || [], out = [];
    parts.forEach(function (p, i) {
      if (!p || p.role !== 'target') return;
      var ws = rep && rep.parts && rep.parts[i] && rep.parts[i].words;
      (Array.isArray(ws) ? ws : []).forEach(function (w, k) { if (w && num(w.t0) && num(w.t1)) out.push({ w: String(w.w || ''), t0: +w.t0, t1: +w.t1, part: i, k: k }); });
    });
    return out.sort(function (a, b) { return a.t0 - b.t0; });
  }
  /** The scene changes the renderer delivered (A2), lighter bands on the strip. */
  function changes(trial) {
    var rep = trial && trial._report, cs = rep && Array.isArray(rep.changes) ? rep.changes : [];
    return cs.filter(function (c) { return c && num(c.at) && !(c.kind === 'walk' && c.ignored); }).map(function (c) { return { kind: c.kind, at: +c.at, end: +c.at + (num(c.dur) ? +c.dur : 0.4), change: true }; });
  }
  function spans(trial) {
    return evList(trial).map(function (e) { return { kind: e.kind, at: +e.at, end: num(e.end) && e.end > e.at ? +e.end : +e.at + 0.4, own: !!e.own }; }).concat(changes(trial));
  }
  /** Per scored slot: its words (delivered), its tag and whether it was right. */
  function slotsOf(trial, result, words) {
    var m = meta(trial), sa = m.scoredAt || [], tags = m.tags || [], rs = (result && result.slots) || [];
    return sa.map(function (pws, i) {
      var ws = [];
      (pws || []).forEach(function (pw) { (pw[1] || []).forEach(function (k) { var w = words.filter(function (x) { return x.part === pw[0] && x.k === k; })[0]; if (w) ws.push(w); }); });
      return { words: ws, tag: tags[i] || 'clear', right: !!(rs[i] && rs[i].correct) };
    }).filter(function (s) { return s.words.length; });
  }
  function counts(slots) {
    var o = { during: [0, 0], after: [0, 0], clear: [0, 0] };
    slots.forEach(function (s) { var c = o[s.tag] || o.clear; c[1]++; if (s.right) c[0]++; });
    return o;
  }
  /** "During the horn: 0 of 1 right · after it: 1 of 1 · clear: 2 of 2". */
  function caption(sp, cnt) {
    var evs = sp.filter(function (s) { return !s.change; }), name = evs.length === 1 ? THE[evs[0].kind] || 'it' : evs.length ? 'the surprises' : sp.length === 1 ? THE[sp[0].kind] || 'the change' : 'the changes';
    var parts = [];
    if (cnt.during[1]) parts.push('During ' + name + ': ' + cnt.during[0] + ' of ' + cnt.during[1] + ' right');
    if (cnt.after[1]) parts.push((parts.length ? 'after' : 'After') + ' ' + (cnt.during[1] ? 'it' : name) + ': ' + cnt.after[0] + ' of ' + cnt.after[1]);
    if (cnt.clear[1]) parts.push((parts.length ? 'clear' : 'Clear of ' + name) + ': ' + cnt.clear[0] + ' of ' + cnt.clear[1]);
    return parts.join(' · ') + (parts.length ? '.' : '');
  }
  /** B9: the timeline strip, or null for a trial without an event or a change. */
  function strip(trial, result) {
    var sp = spans(trial), words = targetWords(trial);
    if (!sp.length || !words.length) return null;
    var slots = slotsOf(trial, result, words);
    var t0 = Math.min(words[0].t0, Math.min.apply(null, sp.map(function (s) { return s.at; }))) - 0.15;
    var t1 = Math.max(words[words.length - 1].t1, Math.max.apply(null, sp.map(function (s) { return s.end; }))) + 0.15;
    var len = Math.max(0.5, t1 - t0), x = function (t) { return U.round(Math.max(0, Math.min(100, (t - t0) / len * 100)), 2); };
    var track = U.el('div', { class: 'ev-track', 'aria-hidden': 'true' });
    sp.forEach(function (s) {
      track.appendChild(U.el('span', { class: 'ev-band' + (s.change ? ' is-change' : ''), 'data-kind': s.kind, style: 'left:' + x(s.at) + '%;width:' + Math.max(1.5, x(s.end) - x(s.at)) + '%' },
        U.el('span', { class: 'ev-band-label' }, KIND[s.kind] || s.kind)));
    });
    var scored = {};
    slots.forEach(function (s) { s.words.forEach(function (w) { scored[w.part + ':' + w.k] = s; }); });
    words.forEach(function (w) {
      var s = scored[w.part + ':' + w.k];
      track.appendChild(U.el('span', { class: 'ev-word' + (s ? (s.right ? ' is-right' : ' is-wrong') : ''), style: 'left:' + x((w.t0 + w.t1) / 2) + '%' },
        s ? U.el('span', { class: 'ev-word-label' }, w.w.replace(/[^\w'’-]/g, '') + (s.right ? ' ✓' : ' ✕')) : null));
    });
    var cnt = counts(slots), cap0 = caption(sp, cnt);
    var aria = sp.map(function (s) { return (KIND[s.kind] || s.kind) + ' from ' + U.round(s.at, 1) + ' to ' + U.round(s.end, 1) + ' seconds'; }).join('; ') + '. ' + cap0;
    return U.el('figure', { class: 'ev-strip', 'data-ev-strip': '', role: 'group', 'aria-label': 'Timeline of the trial: ' + aria }, [
      track, U.el('figcaption', { class: 'hint ev-cap', 'data-ev-cap': '' }, cap0)]);
  }

  // ---- the tip (R18 §8.8: the voice's pitch and timbre, then place, then what it was about)
  function placeOf(trial) {
    var vs = (trial && trial.picture && trial.picture.voices) || [], t = vs.filter(function (v) { return v && v.role === 'target'; })[0];
    if (!t || !num(t.az)) return '';
    var a = ((t.az % 360) + 540) % 360 - 180;
    if (Math.abs(a) <= 20) return 'in front of you';
    if (Math.abs(a) >= 160) return 'behind you';
    return (Math.abs(a) < 70 ? 'front ' : Math.abs(a) > 110 ? 'behind, to the ' : 'to the ') + (a > 0 ? 'right' : 'left');
  }
  function who(trial) { var m = meta(trial), n = m.callSign || m.callsign || m.targetName || ''; return n ? cap(n) : 'the voice'; }
  function tip(trial) {
    if (!isEvent(trial) && !changes(trial).length) return '';
    var w = who(trial), where = placeOf(trial);
    return 'To find ' + w + ' again: the voice first (pitch, timbre), then where' + (where ? ' (' + where + ')' : '') + ', then the words.';
  }

  // ---- C2: notice, then return
  function noticeLine(trial, response) {
    var q = (trial && trial.question) || {}, m = meta(trial);
    if (!q.notice) return '';
    var own = !!(m.ev && m.ev.own), tapped = !!(response && response.notice);
    var call = evList(trial).filter(function (e) { return e.own || (e.kind === 'callout' && e.how === 'own'); })[0];
    var name = ES.ui.surprise ? ES.ui.surprise.cap(ES.ui.surprise.get().myCall || '') : '';
    if (own && tapped) return 'You heard your name' + (name ? ', ' + name : '') + ' and went back to the voice. Noticed.';
    if (own) return 'Your call sign' + (name ? ', ' + name + ',' : '') + ' was called' + (call ? ' at ' + U.round(call.at, 1) + ' s' : '') + '. Noticing it scores: tap “I heard my name” next time.';
    if (tapped) return 'Your name was not called this time.';
    return '';
  }

  // ---- C3: the one-tap tension label
  var TENSE = [[1, 'Calm'], [2, 'A little tense'], [3, 'Very tense']];
  function tense(trial, onPick) {
    var q = (trial && trial.question) || {};
    if (!q.tense) return null;
    var box = U.el('div', { class: 'ev-tense', role: 'group', 'aria-label': 'How tense was that? Optional', 'data-ev-tense': '' });
    var head = U.el('span', { class: 'ev-tense-q', 'aria-hidden': 'true' }, 'How tense?');
    var row = box;
    TENSE.forEach(function (t) {
      row.appendChild(U.el('button', { type: 'button', class: 'btn btn-secondary btn-small', 'data-tense': String(t[0]), on: { click: function () {
        var v = t[0];
        try { if (typeof onPick === 'function') onPick(v); } catch (e) { /* the label is optional */ }
        U.clear(box);
        box.appendChild(U.el('p', { class: 'hint', role: 'status', 'data-tense-done': '' }, 'Noted: ' + t[1].toLowerCase() + '.'));
      } } }, t[1]));
    });
    box.insertBefore(head, box.firstChild);
    return box;
  }

  ES.ui.eventView = { strip: strip, tip: tip, noticeLine: noticeLine, tense: tense, isEvent: isEvent, targetWords: targetWords, spans: spans, slotsOf: slotsOf,
    caption: caption, placeOf: placeOf, KIND: KIND, TENSE: TENSE };
})(window.ES);
