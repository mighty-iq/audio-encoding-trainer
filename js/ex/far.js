/* Earshot — Far (exercise view; CONTRACTS §11). Someone in a room says two sentences: the first lets you hear
   the room (room adaptation acts within ~0.5–3 s: R3 §10), then you tap two words of the second. Distance, echo
   (rt60) and room noise adapt; rooms change as accuracy holds (multi-room practice carried to untrained rooms
   while one room did not: Vlahou 2019, R3 §10). The engine builds the trials (js/engine/items/far.js); this
   module supplies the copy, tutorial, strategy cards and hooks: prepare(trial) → prompt, picture (the room as an
   outline drawn from the ruled room sizes, CONTRACTS §12, the talker at its labelled distance), replays (the phrase
   again from the real distance with its words, first: 1.0.1 plan A5; then up close); review(trial, result) → the
   phrase, what the distance did (direct sound −6 dB per doubling against the room's echo), and after a miss the
   with-words replay (auto; up close stays a button). Helpers: ES.ex._kit. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  function K() { return ES.ex._kit; }

  var M = {
    id: 'far', name: 'Far',
    short: 'Catch words across echoing rooms, halls and stations.',
    card: { trains: 'Catch words across echoing rooms, halls and stations. Distance and echo grow with you; rooms change so the skill can carry over.',
      bet: 'adapting to rooms, trained across many rooms' },
    bet: 'Room adaptation, trained across many rooms so that it can carry over to rooms you have never heard.',
    betNew: false,
    view: 'keyword', feedback: 'standard',
    strategies: ['far.tune-in', 'far.starts', 'far.closer'],
    tips: [
      'The first phrase is there so you can hear the room: listeners adjust to a room within about half a second to three seconds, most of all with headphones.',
      'Echo blurs the ends of words more than their starts. Hold on to the first sound and the vowel of each word.',
      'Each doubling of distance makes the direct sound 6 dB weaker against the room’s echo, so the same voice gets harder fast.'
    ],
    helpData: function () {
      return {
        goal: 'Someone in a room says two phrases. The first lets you hear the room; then tap what you heard in the second.',
        dials: {
          // fix-2 task 3: a measured room counts at the distance step it delivers (js/engine/items/far.js acoustics)
          dist: 'How far away the talker stands. Each doubling of distance makes the direct sound 6 dB weaker against the room’s echo. Some rooms are recordings of real rooms, which can be clearer (or murkier) than our simulated room of that size at the same distance: there your level counts the distance that sounds as clear in the simulated room.',
          rt60: 'How long the room rings after a sound: about 0.35 s in an office, 0.6 s in a cafeteria, 2.5 to 3 s in a very echoey hall.',
          // 1.2 A3 (RV12-claims C12-08): a place holds for a run of trials and then switches (scene.js: the switch chance
          // starts at 1/8 and rises as changes stop costing words); C11-03: a recording joins about 45 % of places
          // (js/engine/items/beds.js SHARE 0.45), at 10–30 % of the mix
          noise: 'How loud the voice is against the room’s noise, from a quiet room to noise louder than the voice. The background is a place that holds for a run of trials and then changes, more often as changes stop costing you words: a babble of other talkers, a synthetic noise (steady, rippling or speech played backwards) and, in about half of the places, a stretch of a real recording at 10 to 30 % of it, its tone tilted a little.',
          // D9 live voices (R13): in Far only the talker's direct sound moves, as when someone turns away or steps back
          swell: 'The talker’s direct sound rises and falls while they speak, as when someone turns away or steps back, up to this many dB between the loudest and quietest moments, with the same average. Joins after your first week, once your level has held for two training days (or sooner, when a plateau calls for it).'
        },
        why: 'Ears adjust to a room within seconds, but to that room. In one study, practice spread over three rooms carried over to rooms never trained. So Far keeps changing rooms as you improve, and the Lab checks you in rooms you never trained in.'
      };
    }
  };

  var SIZE_WORD = { small: 'a small room', medium: 'a medium room', large: 'a large room', hall: 'a hall' };
  function room(t) { return (t.audio && t.audio.room) || (t.meta && t.meta.room) || (t.picture && t.picture.room) || null; }
  function distOf(t) {
    var r = room(t), v = ((t.picture && t.picture.voices) || []).filter(function (x) { return x.role === 'target'; })[0];
    if (r && typeof r.dist === 'number') return r.dist;
    if (v && typeof v.dist === 'number') return v.dist;
    var x = K() && K().value(t, 'far', 'dist');
    return typeof x === 'number' ? x : 2;
  }
  function hasCue(t) { return ((t.audio && t.audio.parts) || []).some(function (p) { return p.role === 'cue'; }); }
  function fmtM(x) { return ES.core && ES.core.util ? ES.core.util.fmtM(x) : x + ' m'; }
  /** What the slots ask for: "two words", "the word and the number", "the word". */
  function asked(t) {
    var L = K().slotsOf(t).map(function (s) { return String(s.label || '').toLowerCase(); });
    if (L.length === 2 && /^first/.test(L[0]) && /^second/.test(L[1])) return 'two words';
    if (!L.length || L.some(function (x) { return !x; })) return L.length > 1 ? 'the words' : 'the word';
    return 'the ' + L.join(' and the ');
  }
  function drrDrop(dist) { return Math.round(20 * Math.log(Math.max(1, dist)) / Math.LN10); }
  /** Seconds of echo for the words: "0.35 s", "0.6 s", "3.4 s" (a measured room's time has three decimals). */
  function fmtS(x) { x = +x; return x > 0 ? (x < 1 ? String(Math.round(x * 100) / 100) : x.toFixed(1)) + ' s' : ''; }
  /** fix4-ui (RV11b-C1): what this trial delivered, from meta.acoustics.drrDb (the direct-to-echo ratio the renderer
      used: a synthetic room's from its critical distance, a measured room's from its own response; js/engine/items/
      far.js acoustics): the voice louder than its echo, about as loud, or the echo louder by N dB ("much louder" only
      from 6 dB). The relative fact (6 dB weaker per doubling of distance against 1 m) holds in every room. */
  function echoLine(t, dist, r) {
    var ac = (t.meta && t.meta.acoustics) || {}, drr = typeof ac.drrDb === 'number' && isFinite(ac.drrDb) ? ac.drrDb : null;
    var rt = fmtS(r.rt60 || ac.rt60), rel = 'its direct sound is ' + drrDrop(dist) + ' dB weaker against the echo than at 1 m';
    var tail = ' (' + rel + (rt ? '; this room’s echo lasts ' + rt : '') + ').', at = 'At ' + fmtM(dist) + ' ';
    var n = drr === null ? 0 : Math.round(Math.abs(drr));
    if (drr === null) return at + rel + (rt ? ' (this room’s echo lasts ' + rt + ').' : '.');
    if (drr <= -6) return at + 'the echo is much louder than the voice itself, by about ' + n + ' dB' + tail;
    if (drr <= -1.5) return at + 'the echo is about ' + n + ' dB louder than the voice itself' + tail;
    if (drr < 1.5) return at + 'the echo is about as loud as the voice itself' + tail;
    return at + 'the voice is still about ' + n + ' dB louder than its echo' + tail;
  }
  M.echoLine = echoLine;

  // The field's outer ring radius in viewBox units (js/core/field.js R = 86) and how far below "you" the back wall
  // must sit to clear the "you" label (baseline 15 units below the dot, ~8 units tall).
  var FIELD_R = 86, CLEAR = 20, DOT = 9;   // DOT: the talker's dot (r 7) plus a margin, kept inside the far wall
  function maxDistOf(box, dist) { return Math.max(dist * 1.1, box.far * 0.9); }
  /** Room outline whose back wall stays clear of the "you" label at the field's ring scale: you stand deeper in the
      room when it has space; when the talker stands near the far wall the outline is drawn a little deeper behind you
      (at most ~22 %, a 5 m room with the talker at 4 m; rings and the talker keep their true distances). */
  function layout(size, dist) {
    var k = K(), box = k.roomBox(size, dist), nice = ES.ui && ES.ui.field && ES.ui.field.niceRings;
    if (typeof nice !== 'function') return box;
    for (var i = 0; i < 6; i++) {
      var perUnit = nice(maxDistOf(box, dist)).outer / FIELD_R, need = CLEAR * perUnit, ahead = DOT * perUnit;
      if (box.back >= need - 1e-6 && box.far - dist >= ahead - 1e-6) break;
      box = k.roomBox(size, dist, need, ahead);
    }
    return box;
  }
  function picture(t) {
    var k = K(), base = k.clone(t.picture) || { voices: [] }, r = room(t) || {}, dist = distOf(t);
    var tv = (base.voices || []).filter(function (v) { return v.role === 'target'; })[0] || { id: 'v0', role: 'target', az: 0 };
    tv = k.clone(tv);
    tv.dist = dist;
    tv.label = fmtM(dist);
    var box = layout(r.size, dist);
    return { voices: [tv], room: { w: box.w, d: box.d, cx: box.cx, cy: box.cy }, maxDist: maxDistOf(box, dist),
      title: 'A talker ' + fmtM(dist) + ' ahead in ' + (SIZE_WORD[r.size] || 'a room') + (r.rt60 ? ' with ' + fmtS(r.rt60) + ' of echo' : '') };
  }
  M.prepare = function (t) {
    var k = K();
    if (!t || !k || t._exA || t.ex !== 'far') return t;
    t._exA = true;
    var v = k.verb(t);                         // 'type' in a typed round (1.1 M4)
    if (t.question) t.question.prompt = hasCue(t) ? 'Listen to the room, then ' + v + ' ' + asked(t) + ' from the second phrase.' : k.cap(v) + ' ' + asked(t) + ' from the phrase.';
    t.picture = picture(t);
    t.feedback = t.feedback || {};
    // 1.0.1 (plan A5): the with-words replay is 1.0's "Again from N m" (the same sound), now with the words on screen
    // 1.1 M4 (plan A6): a "not there" trial has no phrase to hear up close; its question and picture stay as usual
    var near = k.findReplay(t, /close|near|1 m/i), none = !!(t.meta && t.meta.catch);
    t.feedback.replays = k.withWords(t, none ? [] : [{ label: 'Up close', audio: near ? near.audio : k.audioNear(t.audio) }]);
    return t;
  };
  /** Feedback: the phrase (shown before any replay), a line per wrong word, what the distance did, and after a
      miss the phrase again from where it was said, with its words (auto). Returns {text, words, auto}. */
  M.review = function (t, result) {
    var k = K();
    if (!k || !result || !result.slots) return null;
    var lines = [], dist = distOf(t), r = room(t) || {};
    result.slots.forEach(function (x, i) { if (x && !x.correct) lines.push(k.missLine(t, i, x, null)); });
    if (!result.correct && dist >= 2) lines.push(echoLine(t, dist, r));
    if (result.correct) lines.push('Heard from ' + fmtM(dist) + ' in ' + (SIZE_WORD[r.size] || 'a room') + (r.rt60 ? ', its echo lasting ' + fmtS(r.rt60) + '.' : '.'));
    var words = (t.meta && t.meta.text) || null;
    return { text: lines.map(k.cap).join(' '), words: words, auto: result.correct ? [] : [0] };
  };
  M.helpBody = function (el) { return K().helpBody(M, el); };
  M.openHelp = function (opts) { return K().openHelp(M, opts); };
  /** The second phrase alone, in its room and noise: the tutorial's with-words replay after a miss (about half the
      wait of the whole sound; fix3-ui, FRESH-A M4). */
  function noCue(a) {
    var k = K(), b = k.clone(a) || {}, t = (b.parts || []).filter(function (p) { return p.role !== 'cue'; });
    if (!t.length || t.length === (b.parts || []).length) return a;
    var shift = Math.max(0, Math.min.apply(null, t.map(function (p) { return p.at || 0; })) - 0.35);
    b.parts = t.map(function (p) { p.at = k.round((p.at || 0) - shift, 3); return p; });
    if (typeof b.dur === 'number') b.dur = k.round(Math.max(1, b.dur - shift), 2);
    return b;
  }
  M.tutorialTrial = function (step, i, rng) {
    var t = K().tutorialTrial(M, step, i, rng), r0 = t && t.feedback && t.feedback.replays && t.feedback.replays[0];
    if (r0 && r0.showText && step && step.kind === 'practice') t.feedback.replays[0] = Object.assign({}, r0, { audio: noCue(t.audio) });
    return t;
  };

  /* ---- two-minute tutorial. Ordinal dials are level indices: dist 1 → 4 → 5, rt60 0 → 2 → 3 (texts read the
     ladders below so the numbers on screen are the ones in js/engine/dials.js). ---- */
  function lv(id, i, fallback) {
    var k = K(), d = k && k.dialOf('far', id);
    return d && d.levels && d.levels[i] != null ? String(d.levels[i]) : fallback;
  }
  /* fix3-ui (FRESH-A M4): Far's tutorial is the first most players meet, so it is the shortest: an example, two practice
     phrases (a near miss moves on; a miss replays the second phrase alone with its words), a one-line ending. */
  function steps() {
    var v = K() ? K().verb() : 'tap';
    return [
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'Someone in a room says two phrases. The first lets you hear the room. Then ' + v + ' what you heard in the second.' },
      { kind: 'demo', force: { dials: { dist: 1, rt60: 0, noise: 30 } }, notes: { neighbour: 'sounds alike', number: 'another number', random: 'not in the phrase' },
        text: 'An example first: a talker ' + lv('dist', 1, '1.5 m') + ' away in a small room.' },
      { kind: 'practice', force: { dials: { dist: 1, rt60: 0, noise: 30 }, answerAt: [1, 3] },
        text: 'Your turn. Listen to the room, then catch the second phrase.' },
      { kind: 'practice', force: { dials: { dist: 5, rt60: 3, noise: 20 }, answerAt: [3, 0] },
        text: 'Now the talker is farther away (' + lv('dist', 5, '6 m') + '), with more echo and some room noise.' },
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'From here distance, echo and noise adapt to you, and the rooms keep changing so the skill can travel to new rooms: that is Far’s bet.' }
    ];
  }
  M.tutorial = {};
  Object.defineProperty(M.tutorial, 'steps', { get: steps, enumerable: true });

  // Night out venues that use this exercise: read from the game's map (ES.game.venues), else this list.
  var VENUES = ['restaurant', 'lecture', 'park', 'station', 'stadium', 'cathedral'];
  Object.defineProperty(M, 'venues', { enumerable: true, get: function () { var k = K(); return k ? k.venuesOf(M.id, VENUES) : VENUES.slice(); } });

  ES.ex.far = M;
})(typeof window !== 'undefined' ? window : globalThis);
