/* Earshot — Conversation (exercise view; CONTRACTS §11, CONTRACTS-v1.1 §10; PLAN-v1.1 D7; brief docs/dev/briefs/m6-conv.md).
   Two or three people talk at a party, one after another; after the whole exchange the player answers a question
   about what was said and says who said it (Voice 1 = whoever speaks first), or, at the typed top step, types the
   answers to two questions. The shell's Play screen runs it from the engine's TrialSpecs
   (js/engine/items/conversation.js); this module supplies the copy (Home, Exercises, Help), the two-minute tutorial,
   strategy cards and the presentation hooks: prepare(trial) → a neutral prompt while the sound plays (the questions
   come with the options, after the sound: A2), one typed line per question; review(trial, result) → what a wrong pick
   was (said, but no answer to this question; a sound-alike; another voice), the conversation's words line by line,
   and after a miss the conversation again with its words (A5). Bet: following a conversation, switching attention
   between talkers as turns change — under-tested as training (docs/research/R3 §5, §14 item 10). Shared helpers:
   ES.ex._kit (js/ex/strategies.js), used inside functions only. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  function K() { return ES.ex._kit; }
  function q(w) { return '“' + w + '”'; }

  var M = {
    id: 'conversation', name: 'Conversation',
    short: 'Follow two or three people talking at a party, then say what was said and who said it.',
    card: { trains: 'Follow a conversation at a party: who is talking, and what they said.',
      bet: 'following a conversation, switching from voice to voice (a new bet)' },
    bet: 'Following a conversation: switching your attention from voice to voice as the turns change, and keeping track of who said what. In a lab study, when the voice to follow moved to another place between turns, listeners recalled about 10 points fewer words; whether practice lowers that cost has not been tested.',
    betNew: true,
    view: 'keyword', feedback: 'standard',
    strategies: ['conversation.switch', 'conversation.tag', 'conversation.thread'],
    tips: [
      'Voice 1 is whoever speaks first. As each voice starts, give it a label: higher or lower, quicker or slower, where it sits.',
      'Follow the thread, not only the words: who asked, who answered, what was decided.',
      'When the next voice starts early, keep listening to the end of the turn before: the last words of a turn are the easiest to lose under the next one.'
    ],
    helpData: function () {
      return {
        goal: 'Two or three people talk at a party, one after another. Listen to the whole conversation. Then answer a question about what was said and say who said it: Voice 1 is whoever speaks first. At the top step you type your answers to the questions instead.',
        dials: {
          snr: 'How loud the voices are against the party around them. Below 0 dB the party is louder than the voices. The party is mixed fresh for every conversation: a babble of other talkers, a synthetic noise and, on about half the conversations, a stretch of a real party or café recording.',
          talkers: 'Two voices or three.',
          overlap: 'How the turns follow each other: from clear pauses to replies that start before the last voice has finished, by up to half a second.',
          similar: 'How alike the voices sound: women and men, then all women or all men, then two same-sex voices close in pitch (with two voices only).',
          swell: 'Every voice rises and falls in loudness while it talks, up to this many dB between its loudest and quietest moments, with the same average. Joins after your first week, once your level has held for two training days (or sooner, when a plateau calls for it).',
          pace: 'Every voice speeds up and slows down while it talks, by up to this much. Joins like Loudness moves.'
        },
        why: 'At a party you rarely hear one voice alone: people take turns, interrupt and overlap, and following them means moving your attention from voice to voice. In a lab study, when the voice to follow moved to another place between turns, listeners recalled about 10 points fewer words and answered 7 to 9 points fewer questions about what was said (Lin & Carlile 2015). Whether practice lowers that cost has not been tested; that is the bet here. Sometimes you join a conversation at its second turn or leave before its last one, the way you do at a party; Voice 1 is always whoever speaks first in what you heard.'
      };
    }
  };

  /* On short screens the questions, the verdict and the conversation's words need the field's height: in feedback the
     picture (static, illustrative here) steps aside, and the words keep one line per turn. */
  function css() {
    var doc = root.document;
    if (!doc || !doc.head || doc.getElementById('es-conv-css')) return;
    var st = doc.createElement('style');
    st.id = 'es-conv-css';
    var B = '.trial-body:has(.f-voice[data-id^="conv-"])', FB = B + '[data-state="feedback"]';
    // typing with a phone keyboard open: each line carries its question, so the "Your answers:" status and the empty
    // actions row step aside, and the shell's text row (which shrinks when the window is short) keeps the condition and
    // the prompt clear of the first line
    st.textContent = B + ' .fb-words, ' + B + ' .fb-text { white-space: pre-line; } .trial-body.is-typing:has(.f-voice[data-id^="conv-"]) .trial-status, .trial-body.is-typing:has(.f-voice[data-id^="conv-"]) .trial-actions:empty { display: none; } ' +
      '@media (max-height: 760px) and (orientation: portrait) { ' + FB + ' .trial-field { display: none; } ' + FB + ' .trial-text { align-self: end; } } ' +
      '@media (max-height: 720px) { ' + B + ' .answer { gap: 6px; } ' + B + ' .key { min-height: 44px; padding-top: 4px; padding-bottom: 4px; } }';
    doc.head.appendChild(st);
  }

  /* ---- presentation hooks ---- */
  M.prepare = function (t) {
    if (!t || t._conv || t.ex !== 'conversation') return t;
    t._conv = true;
    css();
    var qq = t.question || (t.question = {}), typed = qq.mode === 'type', two = (qq.slots || []).length > 1;
    // typed: one line per question, labelled with it (as Echo); scoring reads typeLayout too (ES.engine.score)
    if (typed && two) qq.typeLayout = 'each';
    // one line at 360 px, so a phone keyboard leaves the prompt clear of the first typed line
    qq.prompt = typed ? (two ? 'Listen, then type both answers.' : 'Listen, then type the answer.') : 'Listen to the whole conversation.';
    // the words one turn a line wherever they show (the example's text, the with-words replay)
    if (t.feedback && t.feedback.text) t.feedback.text = wordsOf(t);
    // FRESH-A L12: the talkers' dots stand clear of each other on the map (the picture only; they talk from one place)
    var vs = ((t.picture && t.picture.voices) || []).filter(function (v) { return v && /^conv-v/.test(v.id); });
    if (vs.length > 1) vs.forEach(function (v, i) { v.az = Math.round((i - (vs.length - 1) / 2) * (vs.length === 2 ? 60 : 36)); v.dist = Math.max(+v.dist || 0, 1.5); });
    return t;
  };
  /** The conversation's words, one turn a line ("Voice 1: …"). */
  function wordsOf(t) { return String((t.meta && t.meta.text) || (t.feedback && t.feedback.text) || '').replace(/ (Voice [123]: )/g, '\n$1'); }
  /** Feedback lines for what the marked keys cannot say: a word that was said but answers no question asked here, a
      sound-alike, the other voice; the words line by line; after a miss the conversation again with its words. */
  M.review = function (t, result) {
    if (!t || !result || !result.slots) return null;
    var slots = (t.question && t.question.slots) || [], lines = [], gist = slots[0] || {}, whoI = -1;
    slots.forEach(function (s, i) { if (s.ask === 'who') whoI = i; });
    var who = whoI >= 0 ? slots[whoI].answer : null, typed = result.mode === 'type';
    result.slots.forEach(function (r, i) {
      var s = slots[i] || {};
      if (!r || r.correct || r.picked == null || typed || lines.length >= 2) return;
      if (s.ask === 'who') lines.push(s.answer + ' said ' + q(gist.answer) + ', not ' + r.picked + '.');
      else if (r.foil === 'context') lines.push(q(r.picked) + ' was said too, but it does not answer “' + s.label + '”.');
      else if (r.foil === 'neighbour' && (!K().alike || K().alike(r.picked, r.answer))) lines.push(q(r.picked) + ' sounds like ' + q(r.answer) + '.');
    });
    if (result.correct) lines.push(who ? who + ' said ' + q(gist.answer) + '.' : slots.length > 1 ? 'You caught both.' : 'You caught it.');
    else if (!lines.length) lines.push(typed ? 'The answers were ' + slots.map(function (s) { return q(s.answer); }).join(' and ') + '.' : 'The right answers are marked.');
    return { text: lines.join(' '), words: wordsOf(t), auto: result.correct ? [] : [0] };
  };
  M.helpBody = function (el) { addCards(); return K().helpBody(M, el); };
  M.openHelp = function (opts) { addCards(); return K().openHelp(M, opts); };
  M.tutorialTrial = function (step, i, rng) { return K().tutorialTrial(M, step, i, rng); };

  /* ---- two-minute tutorial: an example, then one practice conversation (the shortest ones, a woman and a man, heard
     from the start), so a hearing player meets the first scored conversation within two minutes even after a miss
     (fix3-ui, FRESH-A M5: two practice conversations and 350 words took over two). Dials in dial units: talkers 0 = two
     voices, overlap 0 = clear pauses, similar 0 = women and men. items.role: whose word is asked (Voice 1 or 2);
     answerAt: the key of the right answer. ---- */
  function steps() {
    var easy = { talkers: 0, overlap: 0, similar: 0 };
    return [
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'People talk at a party, one after another. Listen to the whole conversation, then answer a question about it and say who said it. Voice 1 is whoever speaks first.' },
      { kind: 'demo', force: { dials: Object.assign({ snr: 18 }, easy), items: { role: 0, example: true } },
        notes: { neighbour: 'sounds like the answer', context: 'said, but not the answer', random: 'not said', talker: 'the other voice' },
        text: 'An example first: the conversation, then the answers marked.' },
      { kind: 'practice', tries: 2, force: { dials: Object.assign({ snr: 16 }, easy), items: { role: 1 }, answerAt: [2] },
        text: 'Your turn. Listen to the end, then answer both questions.' },
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'From here the party, the turns and the voices adapt to you, always near your limit. After a miss you hear the conversation again with its words.' }
    ];
  }
  M.tutorial = {};
  Object.defineProperty(M.tutorial, 'steps', { get: steps, enumerable: true });

  /* ---- strategy cards (plateau breaker), from the notes: R3 §5 (Lin & Carlile 2015, full text: a location switch
     between turns cut word recall by about 10.7 points and comprehension by 7–9; attention builds while a voice stays
     the same), R3 §6 (most missing sounds restored in everyday sentences, reported in a review; Echo's card says the
     same). ---- */
  var CARDS = [
    { id: 'conversation.switch', ex: 'conversation', dial: 'overlap', title: 'Be ready for the switch',
      text: 'Every new turn is a switch of voice, and switching costs: in one lab study, when the voice to follow moved to another place between turns, listeners recalled about 10 points fewer words and answered fewer questions about what was said.',
      tryIt: 'Next set: as each turn ends, get ready for the next voice before it starts.' },
    { id: 'conversation.tag', ex: 'conversation', dial: 'similar', title: 'Tag each voice',
      text: 'With voices that sound alike, who said what is the hard part. A label made the moment a voice starts (higher or lower, quicker or slower) gives each word somewhere to land.',
      tryIt: 'Next set: name each voice to yourself as it starts (Voice 1, Voice 2) and tie its key word to that name.' },
    { id: 'conversation.thread', ex: 'conversation', dial: 'snr', title: 'Follow the thread',
      text: 'A conversation helps itself: a question is followed by its answer, and the topic carries from turn to turn. The rest of a sentence can repair a word the party covered: in studies reported in a review, listeners restored most missing sounds in everyday sentences.',
      tryIt: 'Next set: keep track of what the talk is about, and use it when a word goes under.' }
  ];
  function addCards() {
    var S = ES.ex.strategies;
    if (!S) return false;
    if (typeof S.add === 'function') { S.add(CARDS); return true; }
    if (!Array.isArray(S.cards)) return false;
    CARDS.forEach(function (c) { if (!S.cards.some(function (x) { return x.id === c.id; })) S.cards.push(c); });
    return true;
  }
  M.cards = CARDS;
  if (!addCards() && ES.hooks && typeof ES.hooks.on === 'function') ES.hooks.on('app:ready', addCards);

  // Night out venues that use this exercise: read from the game's map (ES.game.venues), else this list.
  var VENUES = ['party', 'bar', 'restaurant'];
  Object.defineProperty(M, 'venues', { enumerable: true, get: function () { var k = K(); return k ? k.venuesOf(M.id, VENUES) : VENUES.slice(); } });

  ES.ex.conversation = M;
})(typeof window !== 'undefined' ? window : globalThis);
