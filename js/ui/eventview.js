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
  // a trial whose surprise was dropped from Pause (trialview dropEvents) shows no timeline for a sound that did not play
  function evList(trial) { var ev = meta(trial).ev; return ev && Array.isArray(ev.list) && !(trial && trial._evDropped) ? ev.list.filter(function (e) { return e && num(e.at); }) : []; }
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
  /** A scored word's label on the strip (FRESH-12 M3): the word the voice said, with ✓ when you caught it (as the grid
      marks the right answer) and "missed" when you did not — never the grid's ✕, which marks a wrong pick. */
  function wordLabel(w, right) { return w.replace(/[^\w'’-]/g, '') + (right ? ' ✓' : ' · missed'); }
  /** Two label rows: a label that would run into the one before it on the first row goes to the second (widths
      estimated for the narrowest strip, 320 px, at 12 px type); labels near an end are held inside the strip. */
  function labelRows(items) {
    var PX = 320, end = [-1e9, -1e9], rows = [];
    items.forEach(function (it) {
      var half = ((it.text.length * 7.2 + 10) / PX * 100) / 2, lo = it.x - half, r = lo >= end[0] ? 0 : lo >= end[1] ? 1 : (end[0] <= end[1] ? 0 : 1);
      end[r] = it.x + half;
      rows.push(r);
    });
    return rows;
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
        U.el('span', { class: 'ev-band-label' + (x(s.at) > 65 ? ' is-end' : '') }, KIND[s.kind] || s.kind)));   // a late band's name ends at its right edge
    });
    var scored = {};
    slots.forEach(function (s) { s.words.forEach(function (w) { scored[w.part + ':' + w.k] = s; }); });
    var labelled = words.filter(function (w) { return scored[w.part + ':' + w.k]; }).map(function (w) {
      var s = scored[w.part + ':' + w.k];
      return { w: w, text: wordLabel(w.w, s.right), x: x((w.t0 + w.t1) / 2) };
    });
    var rows = labelRows(labelled), rowOf = {};
    labelled.forEach(function (it, i) { rowOf[it.w.part + ':' + it.w.k] = rows[i]; });
    if (rows.some(function (r) { return r === 1; })) track.classList.add('has-row2');
    words.forEach(function (w) {
      var s = scored[w.part + ':' + w.k], px = x((w.t0 + w.t1) / 2);
      var lab = s ? U.el('span', { class: 'ev-word-label' + (rowOf[w.part + ':' + w.k] ? ' is-row2' : '') + (px < 12 ? ' is-start' : px > 88 ? ' is-end' : '') }, wordLabel(w.w, s.right)) : null;
      track.appendChild(U.el('span', { class: 'ev-word' + (s ? (s.right ? ' is-right' : ' is-wrong') : ''), style: 'left:' + px + '%' }, lab));
    });
    var cnt = counts(slots), cap0 = caption(sp, cnt);
    // RV12-play L4: the group's name gives the spans; the visible caption is its content, read once
    var aria = sp.map(function (s) { return (KIND[s.kind] || s.kind) + ' from ' + U.round(s.at, 1) + ' to ' + U.round(s.end, 1) + ' seconds'; }).join('; ');
    return U.el('figure', { class: 'ev-strip', 'data-ev-strip': '', role: 'group', 'aria-label': 'Timeline of this sound: ' + aria }, [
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
  /** Voices in different places only with headphones (a 3D mix); on speakers every voice comes from one place, so the
      tip names the voice alone (RV12-claims C12-18; R18 §8.3: mark the target by voice). */
  function spatial(trial) { var s = trial && trial.audio && trial.audio.spatial; return !!s && s !== 'mono'; }
  function tip(trial) {
    if (!isEvent(trial) && !changes(trial).length) return '';
    var w = who(trial);
    // fixT12 (FRESH-12b L10): plain words for pitch and timbre
    if (!spatial(trial)) return 'Find ' + w + ' again by its pitch and tone, then the words.';
    var where = placeOf(trial);
    return 'Find ' + w + ' again by its pitch and tone, then where' + (where ? ' (' + where + ')' : '') + ', then the words.';
  }

  // ---- C2: notice (optional and unscored: DECISIONS 2026-12-17 17:37 UTC, RV12-claims C12-05)
  function noticeLine(trial, response) {
    var q = (trial && trial.question) || {}, m = meta(trial);
    if (!q.notice) return '';
    var own = !!(m.ev && m.ev.own), tapped = !!(response && response.notice);
    var call = evList(trial).filter(function (e) { return e.own || (e.kind === 'callout' && e.how === 'own'); })[0];
    var name = ES.ui.surprise ? ES.ui.surprise.cap(ES.ui.surprise.get().myCall || '') : '';
    // C12-25: the tap is what is known (a return to the voice is not measured); one short line (RV12-play H4)
    if (own && tapped) return 'You heard your name' + (name ? ', ' + name : '') + '. Noticed.';
    if (own) return 'Missed your call sign' + (name ? ', ' + name : '') + (call ? ', at ' + U.round(call.at, 1) + ' s.' : m.ev && m.ev.named && m.ev.named !== 'callout' ? ': a voice said it.' : '.');
    if (tapped) return 'Your name was not called this time.';
    return '';
  }

  // ---- C3: the one-tap tension label
  // [value, name, the key's short label under "How tense?"] (one row on a 360-px phone: RV12-play H4)
  var TENSE = [[1, 'Calm', 'Calm'], [2, 'A little tense', 'A little'], [3, 'Very tense', 'Very']];
  function tense(trial, onPick) {
    var q = (trial && trial.question) || {};
    if (!q.tense) return null;
    var box = U.el('div', { class: 'ev-tense', role: 'group', 'aria-label': 'How tense was that? Optional', 'data-ev-tense': '' });
    var head = U.el('span', { class: 'ev-tense-q', 'aria-hidden': 'true' }, 'How tense?');
    var row = box;
    TENSE.forEach(function (t) {
      row.appendChild(U.el('button', { type: 'button', class: 'btn btn-secondary btn-small', 'data-tense': String(t[0]), 'aria-label': t[1], on: { click: function () {
        var v = t[0], body = box.closest ? box.closest('.trial-body') : null;
        try { if (typeof onPick === 'function') onPick(v); } catch (e) { /* the label is optional */ }
        U.clear(box);
        var done = U.el('p', { class: 'hint', role: 'status', tabindex: '-1', 'data-tense-done': '' }, 'Noted: ' + t[1].toLowerCase() + '.');
        box.appendChild(done);
        // RV12-play L2: the pressed key is gone, so the focus goes on to Next (else to the note), never to the page
        var nx = body ? body.querySelector('[data-next]') : null;
        U.focus(nx || done);
      } } }, t[2]));
    });
    box.insertBefore(head, box.firstChild);
    return box;
  }

  /** Once the strip is on the page (before it is painted: the caller runs this right after inserting it), the labels
      take the second row only where they really meet (the first guess, labelRows, plans for the narrowest strip). */
  function settle(fig) {
    var labs = fig && fig.querySelectorAll ? Array.prototype.slice.call(fig.querySelectorAll('.ev-word-label')) : [];
    if (labs.length < 2) return;
    labs.forEach(function (l) { l.classList.remove('is-row2'); });
    var track = fig.querySelector('.ev-track'), end = [-1e9, -1e9], any = false;
    labs.map(function (l) { return { l: l, r: l.getBoundingClientRect() }; }).sort(function (a, b) { return a.r.left - b.r.left; }).forEach(function (x) {
      var row = x.r.left >= end[0] + 6 ? 0 : 1;
      if (row) { x.l.classList.add('is-row2'); any = true; }
      end[row] = x.r.right;
    });
    if (track) track.classList.toggle('has-row2', any);
  }

  ES.ui.eventView = { strip: strip, settle: settle, tip: tip, noticeLine: noticeLine, tense: tense, isEvent: isEvent, targetWords: targetWords, spans: spans, slotsOf: slotsOf,
    caption: caption, placeOf: placeOf, KIND: KIND, TENSE: TENSE };
})(window.ES);
