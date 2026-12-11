/* Earshot engine — scoring (CONTRACTS §5). response = { picks: [...] } or an array, one pick per slot; a 'locate'
   slot takes {x, y} and counts as found within its radius (+15 % tolerance for the pointer). Returns per-slot
   results, all-slots `correct`, the proportion `prop` (what the learner model uses) and `intrusions` (picks of
   words spoken by another voice).
   1.1 (PLAN-v1.1 A4, A6, A7; CONTRACTS-v1.1 §8): response.mode 'type' with response.typed (one line for the whole
   question, or one string per slot when question.typeLayout is 'each') is scored per keyword by ES.engine.typed
   (each result slot gets `kind`: exact, typo, homophone, number, wrong, other-real-word, hedge — two guesses for one
   word, R15, with `note` "two answers: pick one" and foil 'hedge'); response.notThere = the
   "Not there" key (right on a "not there" trial, a miss on any other); response.again = "I didn't catch it" (a miss
   without a guess: every slot wrong, foil 'again'). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.engine = ES.engine || {};
  var NT = '(not there)';

  function norm(t) { return String(t === undefined || t === null ? '' : t).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function modeOf(trial, response) {
    if (response && (response.mode === 'type' || response.mode === 'tap')) return response.mode;
    return response && response.typed !== undefined && response.typed !== null ? 'type' : 'tap';
  }

  function score(trial, response) {
    var slots = (trial && trial.question && trial.question.slots) || [], mode = modeOf(trial, response);
    var isCatch = slots.length > 0 && slots.every(function (sl) { return sl.answer === NT; });
    // "I didn't catch it": a miss without a guess
    if (response && response.again) {
      return { slots: slots.map(function (sl) { return { picked: null, answer: sl.answer, correct: false, foil: 'again' }; }), correct: false, prop: 0, intrusions: 0, again: true, mode: mode, notThere: false, isCatch: isCatch };
    }
    if (response && response.notThere) {
      return { slots: slots.map(function (sl) { var ok = sl.answer === NT; return { picked: NT, answer: sl.answer, correct: ok, foil: ok ? null : 'notthere' }; }),
        correct: isCatch, prop: isCatch ? 1 : 0, intrusions: 0, mode: mode, notThere: true, isCatch: isCatch };
    }
    if (mode === 'type' && slots.length && slots[0].kind !== 'locate') return scoreTyped(trial, slots, response, isCatch);
    var picks = Array.isArray(response) ? response : (response && response.picks) || [];
    if ((!picks || !picks.length) && response && Array.isArray(response.idx)) {
      picks = response.idx.map(function (j, i) { var sl = slots[i]; return sl && sl.options && j !== null && j !== undefined ? sl.options[j] : null; });
    }
    var out = [], nOk = 0, intr = 0;
    slots.forEach(function (sl, i) {
      var pk = picks[i], ok = false, foil = null;
      if (sl.kind === 'locate') {
        if (pk && typeof pk.x === 'number' && typeof pk.y === 'number') {
          var dx = pk.x - sl.answer.x, dy = pk.y - sl.answer.y;
          ok = Math.sqrt(dx * dx + dy * dy) <= sl.answer.r * 1.15;
        }
        foil = ok ? null : pk ? 'miss' : 'none';
      } else {
        ok = pk !== undefined && pk !== null && norm(pk) === norm(sl.answer);
        if (!ok) {
          foil = pk === undefined || pk === null ? 'none' : 'random';
          if (sl.foils) Object.keys(sl.foils).forEach(function (f) { if (norm(f) === norm(pk)) foil = sl.foils[f]; });
          if (foil === 'masker') intr++;
        }
      }
      if (ok) nOk++;
      out.push({ picked: pk === undefined ? null : pk, answer: sl.answer, correct: ok, foil: foil });
    });
    return { slots: out, correct: slots.length > 0 && nOk === slots.length, prop: slots.length ? nOk / slots.length : 0, intrusions: intr, mode: 'tap', notThere: false, isCatch: isCatch };
  }
  /* Typed answers: per keyword, order free (ES.engine.typed). A typed word that another voice said counts as an
     intrusion ('masker'), as a tapped one does. On a "not there" trial anything typed is a false alarm. */
  function scoreTyped(trial, slots, response, isCatch) {
    var T = ES.engine.typed, q = trial.question || {}, typed = response ? response.typed : '', res;
    if (isCatch) {
      var said = Array.isArray(typed) ? typed.join(' ') : String(typed || '');
      var empty = !T || !T.tokens(said).length;
      return { slots: slots.map(function (sl) { return { picked: empty ? null : said, answer: sl.answer, correct: false, foil: empty ? 'none' : 'absent' }; }),
        correct: false, prop: 0, intrusions: 0, mode: 'type', notThere: false, isCatch: true, typed: said };
    }
    // one line per question ('each': Echo, Conversation) is read with its question; one line for the whole trial with
    // the sentence that was played (its words are harmless extras: R15)
    var each = Array.isArray(typed) || q.typeLayout === 'each', arr = each ? (Array.isArray(typed) ? typed : [typed]) : null;
    // B-01: a mixed question (answers.typedOne) has tapped slots beside the typed one: those read response.picks
    var mixed = !!q.mixed, picks = response && Array.isArray(response.picks) ? response.picks : [];
    var tapOf = function (sl, i) { var pk = picks[i], ok = pk !== undefined && pk !== null && norm(pk) === norm(sl.answer); return { correct: ok, matched: pk === undefined ? null : pk, kind: ok ? 'exact' : 'wrong', tapped: true }; };
    if (!T) res = slots.map(function (sl, i) { return mixed && sl.mode === 'tap' ? tapOf(sl, i) : { correct: false, matched: null, kind: 'wrong' }; });
    else if (each) res = slots.map(function (sl, i) { return mixed && sl.mode === 'tap' ? tapOf(sl, i) : T.typed(arr[i] || '', sl, { question: sl.label }); });
    else res = T.scoreLine(String(typed || ''), slots, { sentence: trial.meta && trial.meta.text });
    var nOk = 0, intr = 0, line = Array.isArray(typed) ? typed.join(' ') : String(typed || ''), tok = T ? T.tokens(line) : [];
    var out = slots.map(function (sl, i) {
      var r = res[i], foil = null, own = each ? String(arr[i] || '') : line;
      if (r.correct) nOk++;
      else if (r.tapped) {
        foil = r.matched === null ? 'none' : 'random';
        if (sl.foils) Object.keys(sl.foils).forEach(function (f) { if (norm(f) === norm(r.matched)) foil = sl.foils[f]; });
        if (foil === 'masker') intr++;
      } else {
        foil = r.kind === 'hedge' ? 'hedge' : tok.length ? 'typed' : 'none';
        // another voice's word typed for this slot: an intrusion, as when tapped (B9; R10 §1); in a line with two
        // guesses (R15) one of them another voice's word
        Object.keys(sl.foils || {}).forEach(function (f) {
          if (sl.foils[f] !== 'masker' || !T || !T.tokens(own).length) return;
          if (T.typed(own, { answer: f }).correct || (r.hedge && r.hedge.some(function (w) { return T.typed(w, { answer: f }).correct; }))) { if (foil !== 'hedge') foil = 'masker'; r.intrusion = true; }
        });
        if (r.intrusion) intr++;
      }
      var o = { picked: r.matched, answer: sl.answer, correct: !!r.correct, foil: foil, kind: r.kind };
      if (r.kind === 'hedge') { o.note = r.note; o.hedge = r.hedge; }
      return o;
    });
    var o2 = { slots: out, correct: slots.length > 0 && nOk === slots.length, prop: slots.length ? nOk / slots.length : 0, intrusions: intr, mode: 'type', notThere: false, isCatch: false, typed: line };
    if (mixed) o2.mixed = true;
    return o2;
  }

  ES.engine.score = score;
  ES.engine.score.typed = function (answer, slot) { var T = ES.engine.typed; return T ? T.typed(answer, slot) : { correct: false, matched: null, kind: 'wrong' }; };
  ES.engine.score.NOT_THERE = NT;
})(typeof window !== 'undefined' ? window : globalThis);
