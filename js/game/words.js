/* ES.game.words — a level of a dial in everyday words with the unit behind it (Earshot 1.3; CONTRACTS-v1.3 §2.7). Pure;
   loads in Node. The one place the game's texts take a level from, generated from the engine's dial definitions, so every
   number in a text is the number that plays.
   - plain(ex, dial, x, dials): the level inside a sentence ("the two voices 6 dB apart, either one louder").
   - level(ex, dial, x, dials): the same as a short line of its own ("the two voices equally loud, 0 dB", "8 m away"): the
     held line, rungs, Aim.
   - atLeast(ex, dial, x): a shown rung as one line ("at least 8 m away", "with the two voices 3 dB apart"): the list at the
     end of the first evening (S2). "At least" stands where the larger number is the harder one.
   - rung(ex, dial, at): {name, text}: a rung's short name and what it means in one sentence.
   - noun(ex, n): what the player answers in an exercise ("call", "sentences"), from the mix's list (ES.engine.mix.NOUN).
   dials: the other dials of the setting, where they change what the level means (Crowd's loudness gap with one other voice
   is a difference either way; with more voices it is the voice you follow against the others: plan 1.1 A1, ruling R4). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.game = ES.game || {};
  var NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  var NOUN = { crowd: ['call', 'calls'], far: ['sentence', 'sentences'], strange: ['sentence', 'sentences'], repair: ['sentence', 'sentences'], echo: ['message', 'messages'],
    seek: ['board', 'boards'], voices: ['voice', 'voices'], conversation: ['talk', 'talks'] };

  function K() { return ES.game.core; }
  function E() { return ES.engine || {}; }
  function cap(t) { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); }
  function mag(x) { return K().num(Math.abs(Math.round(x * 2) / 2), 1); }
  /** One sound against another: "speech 6 dB above the noise", "speech as loud as the noise". */
  function against(what, other, db) { return zero(db) ? what + ' as loud as ' + other : what + ' ' + mag(db) + ' dB ' + (db > 0 ? 'above ' : 'below ') + other; }
  function zero(db) { return Math.round(db * 2) === 0; }
  function speechVsNoise(db) { return db < 0 && !zero(db) ? 'noise ' + mag(db) + ' dB above the speech' : against('speech', 'the noise', db); }
  /** What lies behind an unusual voice: ", babble 10 dB below", ", noise just as loud". */
  function behind(what, snr) { return snr === null || snr === undefined ? ' in quiet' : ', ' + what + (snr === 0 ? ' just as loud' : ' ' + mag(snr) + ' dB ' + (snr > 0 ? 'below' : 'above')); }
  function phraseOf(ex, dial) { return function (o) { return typeof E().dialPhrase === 'function' ? E().dialPhrase(ex, dial, o.i === null ? Math.round(o.x * 2) / 2 : o.i, o.dials) : o.t; }; }
  function pick(list) { return function (o) { return list[o.i]; }; }
  function noise(o) { return speechVsNoise(o.x); }

  var ONE = ['a voice of the other sex', 'a voice of the same sex', 'a voice of the same sex and similar pitch', 'a near-twin voice'];
  var MANY = ['voices of the other sex', 'voices of the same sex', 'voices of the same sex and similar pitch', 'near-twin voices'];
  var MIXED = ['mixed voices'].concat(MANY.slice(1));
  var LINE = ['a clear phone line', 'a phone line with light hiss', 'a thin phone line', 'a thinner phone line', 'a crackly phone line', 'a bad phone line',
    'a bad phone line, talking a little fast', 'a bad phone line, talking fast'];
  var FILL = ['loud noise in the gaps', 'noise in the gaps', 'soft noise in the gaps', 'silent gaps', 'a word that fades out', 'a word that fades out and a second one lost',
    'two words lost and babble behind'];
  var LOST = ['lost in loud noise', 'lost in noise', 'lost in soft noise', 'lost in silence', 'that fades out', 'that fades out while a second one is lost',
    'that fades out while a second one is lost, with babble behind'];

  /* Per dial: p(o) = the level inside a sentence (o: x the level, i its step on a ladder of levels, v that step's value, t the
     engine's own label, dials the other dials); say = the rung's sentence ({p}, or a function); lead = the word before it in
     a line of its own ('at least ' where the larger number is the harder one); s(t, o) = its form in such a line. */
  var T = {
    // one other voice: the size of the difference, either voice the louder one; two or three others: about the level of the
    // voice you follow against them (they sit ±4 dB around it). The engine's own phrase.
    'crowd.tmr': { p: phraseOf('crowd', 'tmr'), say: 'You follow one voice with {p}', lead: 'with ', s: function (t) {
      return t.replace(', either one louder', '').replace('the voice you follow about', 'about').replace('the voices about level', 'about as loud as the others'); } },
    'crowd.talkers': { p: function (o) { return o.t; }, say: function (o) { return 'You follow one voice while ' + (o.i === 0 ? 'one other talks' : NUM[o.i + 1] + ' others talk') + ' over it'; }, lead: 'at least ' },
    'crowd.similar': { p: function (o) { return (o.dials && Math.round(+o.dials.talkers || 0) > 0 ? MANY : ONE)[o.i]; }, say: 'You follow one voice against {p}', lead: 'against ' },
    'crowd.space': { p: function (o) { return o.t === 'same place' ? 'the voices in the same place' : 'the voices ' + o.t + ' apart'; }, say: 'You follow one voice with {p}', lead: 'with ' },
    'far.dist': { p: function (o) { return 'the voice ' + o.t + ' away'; }, say: 'You catch the words with {p}', lead: 'at least ', s: function (t) { return t.replace('the voice ', ''); } },
    'far.rt60': { p: function (o) { return o.t + ' of echo'; }, say: 'You catch the words through {p}', lead: 'at least ' },
    'far.noise': { p: noise, say: 'You catch the words with {p}', lead: 'with ' },
    'strange.accent': { p: function (o) { return K().phrase(o.t) + behind('babble', o.v.snr); }, say: 'You understand {p}' },
    'strange.fast': { p: function (o) { return 'speech at ' + (/ on /.test(o.t) ? o.t.replace(' on ', ' speed on ') : o.t + ' speed'); }, say: 'You understand {p}', lead: 'at least ', cut: 'speech at ' },
    'strange.whisper': { p: function (o) { return 'a whisper' + (o.v && o.v.room ? ' in a room' : '') + behind('noise', o.v && typeof o.v === 'object' ? o.v.snr : o.v); }, say: 'You understand {p}' },
    'strange.phone': { p: pick(LINE), say: 'You understand a voice over {p}', lead: 'over ' },
    'strange.muffled': { p: function (o) { return 'speech muffled to ' + o.t.split(' in ')[0] + (typeof o.v === 'object' ? behind('babble', o.v.snr) : ''); }, say: 'You understand {p}' },
    'strange.vocoded': { p: function (o) { return 'a robot voice with ' + o.t.split(' in ')[0] + (typeof o.v === 'object' ? behind('babble', o.v.snr) : ''); }, say: 'You understand {p}' },
    'strange.uneven': { p: function (o) { return K().phrase(o.t).replace(' (stress test)', '') + behind('babble', o.v.snr); }, say: 'You understand {p}' },
    'repair.gap': { p: function (o) { return o.v === 1 ? 'a whole word lost' : o.t + ' of a word lost'; }, say: function (o) { return o.v === 1 ? 'You repair a word that is lost whole' : 'You repair a word with ' + o.t + ' of it lost'; }, lead: 'at least ', full: 'a whole word' },
    'repair.context': { p: function (o) { return o.t; }, say: 'You repair a lost word with {p}', lead: 'with ' },
    'repair.gate': { p: function (o) { return o.i === 0 ? 'the whole sentence' : o.t.replace(' kept', '') + ' of the sentence kept'; }, say: 'You repair a lost word with {p}', lead: 'with ' },
    'repair.fill': { p: pick(FILL), say: function (o) { return 'You repair a word ' + LOST[o.i]; }, lead: 'with ' },
    'echo.snr': { p: noise, say: 'You keep a message heard with {p}', lead: 'with ' },
    'echo.details': { p: function (o) { return NUM[o.v] + ' details'; }, say: 'You keep {p} from one message', lead: 'at least ' },
    'echo.rate': { p: function (o) { return o.t === 'normal' ? 'normal speed' : o.t + ' speed'; }, say: 'You keep a message spoken at {p}', lead: 'at least ' },
    'echo.delay': { p: function (o) { return o.t + ' before the questions'; }, say: 'You keep a message for {p}', lead: 'at least ' },
    'seek.snr': { p: function (o) { return against('the voice', 'the noise', o.x) + ' up close'; }, say: function (o) { return 'You find and name ' + against('a voice', 'the noise', o.x) + ' up close'; }, lead: 'with ' },
    // Trace's own level (Seek's main game): the voice on the path against the crowd
    'seek.ceil': { p: function (o) { return against('the voice', 'the crowd', o.x); }, say: function (o) { return 'You finish Trace boards with ' + against('the voice', 'the crowd', o.x) + ' on the path'; }, lead: 'with ' },
    'seek.decoys': { p: function (o) { return o.i === 0 ? 'no decoy voice' : o.t.replace('decoy', 'decoy voice'); }, say: 'You find the right voice among {p}', lead: 'at least ' },
    'seek.size': { p: function (o) { return 'a ' + o.t + ' target'; }, say: 'You find a voice with {p}', lead: 'with ' },
    'seek.gap': { p: function (o) { return 'a call every ' + o.t; }, say: function (o) { return 'You find a voice that calls every ' + o.t; }, lead: 'with ' },
    'voices.cast': { p: function (o) { return o.t + ' to choose from'; }, say: 'You tell who is talking with {p}', lead: 'at least ' },
    'voices.similar': { p: pick(MIXED), say: 'You tell {p} apart', lead: 'with ' },
    'voices.snr': { p: noise, say: 'You tell who is talking with {p}', lead: 'with ' },
    'voices.length': { p: function (o) { return o.t; }, say: 'You tell who is talking from {p}', lead: 'from ' },
    'conversation.snr': { p: function (o) { return against('speech', 'the party', o.x); }, say: 'You follow a talk with {p}', lead: 'with ' },
    'conversation.talkers': { p: function (o) { return NUM[o.v] + ' people talking'; }, say: function (o) { return 'You follow a talk of ' + NUM[o.v] + ' people'; }, lead: 'with ' },
    'conversation.overlap': { p: phraseOf('conversation', 'overlap'), say: 'You follow a talk with {p}', lead: 'with ' },
    'conversation.similar': { p: pick(MIXED), say: 'You tell who said what among {p}', lead: 'with ' }
  };
  // live voices (every exercise that has them): a condition of a set, never a rung
  function live(o, d) { return o.i === 0 ? (d.live === 'swell' ? 'a steady loudness' : 'a steady pace') : (d.live === 'swell' ? 'loudness moving by ' : 'a pace uneven by ') + o.t.replace(/ \(.*\)$/, ''); }

  /** The level's parts, or null for a dial or a level this build does not know. */
  function parts(ex, dial, x, dials) {
    if (typeof x !== 'number' || !isFinite(x)) return null;
    if (ex === 'seek' && dial === 'ceil') return { x: x, i: null, v: x, t: '', dials: null, d: null };
    var d = K().dialDef(ex, dial);
    if (!d) return null;
    var i = d.kind === 'ord' ? Math.max(d.min, Math.min(d.max, Math.floor(x + 1e-9))) : null;
    return { x: x, i: i, v: i !== null && d.values ? d.values[i] : x, t: i !== null && d.levels ? String(d.levels[i]) : K().levelText(ex, d, x), dials: dials || null, d: d };
  }
  function plainOf(ex, dial, o) { var row = T[ex + '.' + dial]; return row ? row.p(o) : o.d && o.d.live ? live(o, o.d) : o.t; }
  /** A level in plain words for the middle of a sentence. */
  function plain(ex, dial, x, dials) { var o = parts(ex, dial, x, dials); return o ? plainOf(ex, dial, o) : ''; }
  /** A level as a short line of its own, the unit behind the words: "the two voices equally loud, 0 dB", "8 m away". */
  function level(ex, dial, x, dials) {
    var o = parts(ex, dial, x, dials), row = T[ex + '.' + dial];
    if (!o) return '';
    var t = plainOf(ex, dial, o);
    if (row && row.s) t = row.s(t, o);
    return o.i === null && zero(x) ? t + ', 0 dB' : t;
  }
  /** A shown rung as one line: "at least 8 m away", "with the two voices 3 dB apart". */
  function atLeast(ex, dial, x) {
    var row = T[ex + '.' + dial] || {}, t = level(ex, dial, x, ex === 'crowd' ? { talkers: 0 } : null);
    if (!t || (row.full && t.indexOf(row.full) === 0)) return t;
    return (row.lead || '') + (row.cut ? t.replace(row.cut, '') : t);
  }
  /** A rung's own words: {name, text}. A rung is defined with the other dials at their easy start (Crowd: one other voice). */
  function rung(ex, dial, at) {
    var o = parts(ex, dial, at, ex === 'crowd' ? { talkers: 0 } : null), row = T[ex + '.' + dial];
    if (!o) return { name: '', text: '' };
    var p = plainOf(ex, dial, o), say = row && row.say, s = typeof say === 'function' ? say(o) : String(say || '{p}').replace('{p}', p);
    return { name: cap(level(ex, dial, at, o.dials)), text: cap(s) + ', about 7 times in 10.' };
  }
  /** What the player answers in an exercise, in the right number. */
  function noun(ex, n) { var M = E().mix && E().mix.NOUN, w = (M && M[ex]) || NOUN[ex] || ['set', 'sets']; return n === 1 ? w[0] : w[1]; }

  ES.game.words = { NUM: NUM, cap: cap, plain: plain, level: level, atLeast: atLeast, rung: rung, noun: noun, speechVsNoise: speechVsNoise, against: against };
})(typeof window !== 'undefined' ? window : globalThis);
