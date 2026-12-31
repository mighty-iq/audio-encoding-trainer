/* Earshot — Repair (exercise view; CONTRACTS §11). One word of a sentence is lost under a burst of noise or a gap,
   and the rest may be chopped up; tap the word that was there. Dials: gap (share of the word lost), context
   (sentence predictability), gate (how much of the sentence survives), fill (noise-filled gaps let hearing
   restore the word, ~9 points in Benard & Başkent 2013; silence is hardest: R3 §6). The engine builds the trials
   (js/engine/items/repair.js); this module supplies the copy, tutorial, strategy cards and hooks:
   prepare(trial) → prompt, picture, replays (the broken sentence again with its words, first: the shell plays it
   after every miss, 1.0.1 plan A5; then the whole sentence); review(trial, result) → the sentence with the lost
   word marked, why a foil was tempting (fits the sentence / sounds alike), a note when the clue came after the gap
   (context after the gap helped more: Tinnemore 2025, R3 §6; only for items with words after the gap, none in the
   1.0 material, where every lost word is the last: texts about later clues follow hasLaterWords(), C9), and after a
   miss the whole sentence then the broken one again with its words (auto; the feedback that trained listeners in
   Benard & Başkent 2013). 1.1 (plan B5, D9; js/engine/dials.js fill levels 4–6): past silence the lost word fades
   out into the gap (12 dB), then a second word is lost too (meta.lost2: both bracketed, only the first lost word of
   the item is asked), then babble plays behind the sentence. Helpers: ES.ex._kit (js/ex/strategies.js). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  function K() { return ES.ex._kit; }

  var M = {
    id: 'repair', name: 'Repair',
    short: 'Rebuild words lost under bursts of noise.',
    card: {},   // trains and bet: below (they follow the items the player gets: phrases on the first day, then sentences)
    betNew: false,
    view: 'keyword', feedback: 'standard',
    strategies: ['repair.wait', 'repair.fill', 'repair.glimpse'],
    helpData: function () {
      var full = sentences();
      return {
        goal: full ? 'One word in each sentence is lost under a burst of noise or a gap. Hold the whole sentence in mind, then tap the word that was there.'
          : 'A voice says a name, a word and a number, and the word is lost under a burst of noise or a gap. Listen to the whole phrase, then tap the word that was there.' + laterNote(),
        dials: {
          gap: 'How much of the lost word is covered.',
          // R14 (fix3-items): a sentence frame narrows the gap to a kind of thing; every option of four fits it. RV11b-C2:
          // since fix4-items' publish (a26c86e, S11b-04) the six-option step adds the frame's own two unshipped endings
          // (vocab.sixExtra: same class in strong frames, rhymes in little-context ones), so every option fits there too
          context: full ? 'How much the rest of the sentence narrows the gap: to a kind of thing (strong), or hardly at all (little). Every option fits the sentence, also at the six-option step; the sound decides which word it was.' : false,   // no context in call-sign phrases
          gate: 'The whole ' + (full ? 'sentence' : 'phrase') + ' switches on and off; less of it is kept.',
          fill: 'Noise lets your hearing fill in; silence makes the cuts obvious. Past silence the voice fades out into the gap (by 12 dB), then a second word is lost too (only one of them is asked), then babble plays behind the sentence (speech 6 dB above it).'
        },
        why: (full ? 'Holding a sentence in mind and repairing it from context is a general listening strategy, and listening' : 'Listening') +
          ' in the gaps of a fluctuating noise improves quickly with practice. In one study, practice with one kind of gap (silent or noise-filled) carried over to the other and lasted about three months.'
      };
    }
  };

  /** fn() in the pack phase the player's next Repair items come from: on a new player's first day only the packs
      staged 'first' are drawn from, and they hold Repair's call-sign phrases but none of its sentences (those are in the
      'repair' pack: js/engine/packs.js phase, data/packs.js), so the first day plays phrases and later days sentences
      (fix4-ui, FRESH-C 3: the texts were worked out outside the phase and spoke of sentences on the first day). */
  function inPhase(fn) {
    var E = ES.engine || {}, P = E.packs, X = E.items && E.items.data, ph = null;
    try { ph = P && typeof P.phase === 'function' ? P.phase(E.learner) : null; } catch (e) { ph = null; }
    return X && typeof X.using === 'function' ? X.using(ph, fn) : fn();
  }
  /** True when the player's next Repair items are sentences (with context); false while they are call-sign phrases
      (a new player's first day, or a build without sentences). */
  function sentences() {
    var A = ES.engine && ES.engine.items && ES.engine.items.adapt;
    if (!A || typeof A.voicesWith !== 'function' || typeof A.repairItems !== 'function') return true;
    try { return inPhase(function () { return A.voicesWith(A.repairItems()).length > 0; }); } catch (e) { return true; }
  }
  /** Whether the build has sentences at all (any phase): then phrase mode is only the first day's. */
  function laterSentences() {
    var A = ES.engine && ES.engine.items && ES.engine.items.adapt, X = ES.engine && ES.engine.items && ES.engine.items.data;
    var all = function () { return !!(A && A.voicesWith(A.repairItems()).length > 0); };
    try { return X && typeof X.using === 'function' ? X.using(null, all) : all(); } catch (e) { return false; }
  }
  /** In phrase mode, when sentences come later: one sentence saying so (the first day's phrases are not all of Repair). */
  function laterNote() { return !sentences() && laterSentences() ? ' From your next day of training, whole sentences take their place.' : ''; }
  // Bet line and tips follow the build: the context half needs sentences (call-sign phrases carry no context).
  Object.defineProperty(M, 'bet', { enumerable: true, get: function () {
    return sentences() ? 'A general strategy, hold the sentence and then repair it, plus listening in the gaps.'
      : 'Listening in the gaps: catching a word through bursts of noise and cuts.';
  } });
  Object.defineProperty(M, 'tips', { enumerable: true, get: function () {
    var t = [
      'When noise fills a gap, your hearing tends to fill in the missing sound. Trust what the sound ' + (sentences() ? 'and the sentence suggest together.' : 'suggests.'),
      'Chopped-up speech keeps its rhythm. Follow its beat through the cuts.'
    ];
    if (sentences() && later()) t.unshift('Wait for the end: the words after a gap can repair it, sometimes better than the words before it.');
    else if (sentences()) t.unshift('Hold the sentence in mind: it narrows the lost word down to a kind of thing, and the sound decides which.');
    return t;
  } });
  M.hasSentences = sentences;
  /** True when the build has lost words with words after them (a clue after the gap); false for the 1.0 material,
      where the lost word is always the sentence's last (R0 C4). Texts about later clues appear only then (C9). */
  function later() {
    var G = ES.engine && ES.engine.items && ES.engine.items.repair;
    try { return !!(G && typeof G.hasLaterWords === 'function' && inPhase(function () { return G.hasLaterWords(); })); } catch (e) { return false; }
  }
  M.hasLaterWords = later;
  // Home and map card (1.0.1, C9): in the 1.0 material the lost word is always the last one, so the clue comes before
  // it; "before and after" only once the build has lost words with words after them.
  Object.defineProperty(M.card, 'trains', { enumerable: true, get: function () {
    if (!sentences()) return 'Words vanish under bursts of noise. Catch them through the gaps' + (laterSentences() ? '; whole sentences to rebuild them from come from your next day of training.' : '.');
    return 'Words vanish under bursts of noise. Rebuild them from what came before' + (later() ? ' and after.' : '.');   // as the guide's card
  } });
  // fix4-ui (FRESH-C 3): the card's bet names what the player meets now (call-sign phrases carry no sentence to hold)
  Object.defineProperty(M.card, 'bet', { enumerable: true, get: function () {
    return sentences() ? 'a general strategy: hold the sentence, then repair it' : 'listening in the gaps (whole sentences to repair from your next day of training)';
  } });

  function lostWord(t) { var m = t.meta || {}; return m.items && m.items[0] ? String(m.items[0]) : null; }
  /** The second lost word (fill levels 5–6), {index, word} in meta.text, or null. */
  function lost2(t) { var l = t.meta && t.meta.lost2; return l && typeof l.index === 'number' ? l : null; }
  function bracket(x) { return x.replace(/^([^A-Za-z0-9']*)(.*?)([^A-Za-z0-9']*)$/, '$1[$2]$3'); }
  /** "she poured the milk into a [cup]": the generator's version when it gives one, else built from meta.text. */
  function marked(t) {
    var f = t.feedback && t.feedback.text, m = t.meta || {};
    if (m.text) {   // the sentence as written in the data (capitals, full stop), the lost word in brackets
      var w = String(m.text).split(/\s+/), key = lostWord(t), at = -1, best = 1e9;
      var clean = function (x) { return x.toLowerCase().replace(/[^a-z0-9']/g, ''); };
      if (key) w.forEach(function (x, i) {
        if (clean(x) !== key.toLowerCase()) return;
        var dd = typeof m.key === 'number' ? Math.abs(i - m.key) : w.length - i;
        if (dd < best) { best = dd; at = i; }
      });
      else if (typeof m.key === 'number') at = m.key;
      var l2 = lost2(t), at2 = -1, best2 = 1e9;
      if (l2 && l2.word) w.forEach(function (x, i) {                              // the second lost word, nearest its index
        if (i === at || clean(x) !== String(l2.word).toLowerCase()) return;
        var dd = Math.abs(i - l2.index);
        if (dd < best2) { best2 = dd; at2 = i; }
      });
      if (at >= 0 && at < w.length) {
        w[at] = bracket(w[at]);
        if (at2 >= 0) w[at2] = bracket(w[at2]);                                  // both lost words (fill levels 5–6)
        return sentence(w.join(' '));
      }
    }
    if (f && f.indexOf('[') >= 0) return sentence(f);   // the generator's version
    return m.text ? sentence(m.text) : null;
  }
  /** A capital first letter and closing punctuation, like the words shown in the other exercises (P17). */
  function sentence(s) {
    s = String(s).trim();
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return /[.!?]["”’)\]]*$/.test(s) && !/\]$/.test(s) ? s : s + '.';
  }
  /** A call-sign phrase ("Ruby, pan, seven."), the first day's items: no sentence, no context (fix4-ui: a sentence with
      little context is still a sentence, and its texts say so). */
  function isPhrase(t) { var m = t.meta || {}; return (m.relaxed || []).some(function (r) { return /call-sign/.test(r); }); }
  /** Whether the rest of the utterance carries a clue (a real sentence with some context, not a call-sign phrase). */
  function hasContext(t) {
    var m = t.meta || {};
    if ((m.relaxed || []).some(function (r) { return /call-sign/.test(r); })) return false;
    return m.pred === 'hi' || m.pred === 'mid';
  }
  /** Whether the clue came after the gap (the lost word sits in the first half of the sentence). */
  function clueAfter(t) {
    var m = t.meta || {};
    if (!hasContext(t)) return false;
    if (m.ctx) return m.ctx === 'after';
    return typeof m.keyPos === 'number' ? m.keyPos < 0.5 : false;
  }

  /** "Repaired: 60 % of the word lost, some context." (real units from the trial's dials) */
  function levelLine(t) {
    var k = K(), s = (t.setting && t.setting.dials) || {}, g = k.dialOf('repair', 'gap'), c = k.dialOf('repair', 'context');
    var parts = [];
    var f = k.dialOf('repair', 'fill');
    if (g && s.gap != null) parts.push(k.fmt(g, s.gap) + ' of the word lost');
    if (c && s.context != null && !isPhrase(t)) parts.push(k.fmt(c, s.context));   // a call-sign phrase has none (FRESH-B M1)
    if (f && s.fill != null && Math.round(s.fill) >= 4) parts.push(k.fmt(f, s.fill));          // fading out, 2 words lost, babble
    return 'Repaired' + (parts.length ? ': ' + parts.join(', ') : '') + '.';
  }
  M.prepare = function (t) {
    var k = K();
    if (!t || !k || t._exA || t.ex !== 'repair') return t;
    t._exA = true;
    var l2 = lost2(t), key = t.meta && typeof t.meta.key === 'number' ? t.meta.key : null;
    var v = K().verb(t);                       // 'type' at Repair's typed top step (1.1 M4)
    if (t.question) t.question.prompt = l2 && key !== null ? 'Two words are lost. Hold the whole sentence, then ' + v + ' the ' + (l2.index < key ? 'second' : 'first') + ' of them.'
      : hasContext(t) ? 'One word is lost. Hold the whole sentence, then ' + v + ' the word that was there.'
        : 'One word is lost. ' + K().cap(v) + ' the word that was there.';
    t.picture = { voices: [{ id: 'v0', role: 'target', az: 0, dist: 1, label: '' }], maxDist: 2.4, compact: false,
      title: 'One voice ahead of you; one of its words is lost' };
    t.feedback = t.feedback || {};
    var whole = k.findReplay(t, /whole|clear/i);
    // 1.0.1 (plan A5): 1.0's "Again with the gap" is the with-words replay (the same sound, the words on screen)
    t.feedback.replays = k.withWords(t, [{ label: isPhrase(t) ? 'The whole phrase' : 'The whole sentence', audio: whole ? whole.audio : k.audioClean(t.audio) }]);
    return t;
  };
  M.review = function (t, result) {
    var k = K();
    if (!k || !result || !result.slots) return null;
    var lines = [];
    result.slots.forEach(function (x, i) { if (x && !x.correct) lines.push(k.missLine(t, i, x, null)); });
    if (!result.correct && clueAfter(t)) lines.push('The clue came after the gap: wait for the end before you choose.');
    if (result.correct) lines.push(levelLine(t));
    // after a miss: the whole sentence (replay 1), then the broken one with its words (replay 0), as in Benard &
    // Başkent 2013; the with-words replay is in the list, so the shell need not add it
    return { text: lines.map(k.cap).join(' '), words: marked(t), auto: result.correct ? [] : [1, 0] };
  };
  M.helpBody = function (el) { return K().helpBody(M, el); };
  M.openHelp = function (opts) { return K().openHelp(M, opts); };
  M.tutorialTrial = function (step, i, rng) { return K().tutorialTrial(M, step, i, rng); };

  /* ---- two-minute tutorial; every dial forced (level indices): gap 0 → 2 → 3, context 0 → 0 → 1 ---- */
  function lv(id, i, fallback) {
    var k = K(), d = k && k.dialOf('repair', id);
    return d && d.levels && d.levels[i] != null ? String(d.levels[i]) : fallback;
  }
  /** The third practice with little context, at the context level the build really has (its sentences come with
      strong or little context, sometimes some): the caption and the feedback line then name the same level. */
  function weakClueStep() {
    var A = ES.engine && ES.engine.items && ES.engine.items.adapt, has = {};
    try { A.repairItems().forEach(function (it) { if (A.voicesWith([it]).length) has[it.pred] = 1; }); } catch (e) { has.lo = 1; }
    var phrase = function (t) { return isPhrase(t) ? 'A name, a word and a number give no clue to each other: listen for the word itself.' : null; };
    if (has.lo) return { kind: 'practice', force: { dials: { gap: 1, context: 2, gate: 0, fill: 0 }, answerAt: [0] },
      textFor: function (t) { return phrase(t) || 'Now the sentence says little about the word: listen for the word itself.'; } };
    if (has.mid) return { kind: 'practice', force: { dials: { gap: 1, context: 1, gate: 0, fill: 0 }, answerAt: [0] },
      textFor: function (t) { return phrase(t) || 'The sentence narrows it less now: listen closely for the word itself.'; } };
    return { kind: 'practice', force: { dials: { gap: 3, context: 0, gate: 0, fill: 0 }, answerAt: [0] },
      text: 'Now ' + lv('gap', 3, '75 %') + ' of the word is lost.' };
  }
  /** What the step's item is: a sentence or a call-sign phrase (the first sounds of a build may hold only phrases). */
  function what(t) { return isPhrase(t) ? 'phrase' : 'sentence'; }
  function steps() {
    if (!sentences()) return phraseSteps();
    var v = K() ? K().verb() : 'tap';
    return [
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'In each sentence one word is lost under a burst of noise. Hold the whole sentence in mind, then ' + v + ' the word that was there.' },
      { kind: 'demo', force: { dials: { gap: 0, context: 0, gate: 0, fill: 0 } },
        notes: { context: 'fits too, but not the sound', neighbour: 'sounds alike', random: 'doesn’t fit here' },
        textFor: function (t) { return 'An example first: ' + lv('gap', 0, '30 %') + ' of the word is covered.' + (hasContext(t) ? ' The sentence narrows it down to a few words; the sound decides which.' : ''); } },
      { kind: 'practice', force: { dials: { gap: 0, context: 0, gate: 0, fill: 0 }, answerAt: [1] },
        textFor: function (t) { return 'Your turn. Listen to the whole ' + what(t) + ' first.'; } },
      { kind: 'practice', force: { dials: { gap: 2, context: 0, gate: 0, fill: 0 }, answerAt: [3] },
        text: 'More of the word is lost now: ' + lv('gap', 2, '60 %') + '.' },
      weakClueStep(),
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'From here the gaps and the clues adapt to your answers, always near your limit. After each answer you can hear it whole.' }
    ];
  }
  /** While the build has only call-sign phrases ("Tyler, drum, eight."), the tutorial talks about phrases and gaps. */
  function phraseSteps() {
    return [
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'A voice says a name, a word and a number. One word is lost under a burst of noise. Listen to the whole phrase, then ' + (K() ? K().verb() : 'tap') + ' the word that was there.' },
      { kind: 'demo', force: { dials: { gap: 0, context: 0, gate: 0, fill: 0 } },
        notes: { context: 'fits, but was not said', neighbour: 'sounds alike', random: 'doesn’t fit here' },
        text: 'An example first: ' + lv('gap', 0, '30 %') + ' of the word is covered.' },
      { kind: 'practice', force: { dials: { gap: 0, context: 0, gate: 0, fill: 0 }, answerAt: [1] },
        text: 'Your turn. Listen to the whole phrase first.' },
      { kind: 'practice', force: { dials: { gap: 2, context: 0, gate: 0, fill: 0 }, answerAt: [3] },
        text: 'More of the word is lost now: ' + lv('gap', 2, '60 %') + '.' },
      { kind: 'practice', force: { dials: { gap: 3, context: 0, gate: 0, fill: 1 }, answerAt: [0] },
        text: 'Now ' + lv('gap', 3, '75 %') + ' is lost, under softer noise.' },
      { kind: 'caption', minMs: 3500, then: 'tap',
        text: 'From here the gaps adapt to your answers, always near your limit. After each answer you can hear it whole.' + (laterSentences() ? ' From your next day of training, whole sentences take the place of these phrases.' : '') }
    ];
  }
  M.tutorial = {};
  Object.defineProperty(M.tutorial, 'steps', { get: steps, enumerable: true });

  // Night out venues that use this exercise: read from the game's map (ES.game.venues), else this list.
  var VENUES = ['cafe', 'bar', 'party', 'club', 'phone'];
  Object.defineProperty(M, 'venues', { enumerable: true, get: function () { var k = K(); return k ? k.venuesOf(M.id, VENUES) : VENUES.slice(); } });

  ES.ex.repair = M;
})(typeof window !== 'undefined' ? window : globalThis);
