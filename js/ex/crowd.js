/* Earshot — Crowd (exercise view; CONTRACTS §11). Follow the call-sign voice among 1–3 others over a background
   bed and tap its word and number. The shell's Play screen runs it from the engine's TrialSpecs
   (js/engine/items/crowd.js); this module supplies the copy (Home, map, Help), the two-minute tutorial, the
   strategy cards and the presentation hooks: prepare(trial) → prompt, picture (who stands where), replays;
   review(trial, result) → which voice a picked word came from (the intrusion message), with the crowd replayed
   after a miss with the words on screen (1.0.1, plan A5; "the voice you follow alone" stays a button). 1.1 (plan A1,
   ruling R4): with one other voice the dial is the size of the level difference and either voice may be the louder,
   drawn per trial; with two or three others they sit about ±4 dB around the level; the level never goes below 0 dB.
   D9's live voices (loudness moves, uneven pace) are dials of their own; the player meets them as condition labels
   and in Help. Shared helpers: ES.ex._kit (js/ex/strategies.js), used inside functions only, so the load order
   among js/ex/* does not matter. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  function K() { return ES.ex._kit; }

  var M = {
    id: 'crowd', name: 'Crowd',
    short: 'Follow one voice while others talk over it.',
    card: { trains: 'Follow one voice while others talk over it. The crowd gets louder, more alike and closer together as you improve.',
      bet: 'attention control and voice cues against competing talkers' },
    bet: 'Attention control and voice and place cues against competing talkers; ever-changing crowds aim to keep the skill general.',
    betNew: false,
    view: 'keyword', feedback: 'standard',
    strategies: ['crowd.lock-on', 'crowd.borrowed', 'crowd.space'],
    tips: [
      'The call sign comes first. Lock on to that voice, its pitch and pace (with headphones, its place too), and let it lead you to the words.',
      // Brungart 2001 and Darwin 2003, read in full (docs/research/v1.1/R10-papers-read.md §1, §2; 1.0.1, C9)
      'A wrong word that another voice said is a real word from the wrong talker. In a study of two voices talking at once, most wrong answers were the other voice’s words, far more often than chance would give.',
      'The closer two voices are, the harder it gets: in that study, when the other voice was louder, a voice of the same sex cost about 20 points and the same voice about 40, against a voice of the other sex. Pitch and size differences together help more than either alone. With headphones, even 10 to 15° between voices helps a lot.'
    ],
    helpData: function () {
      return {
        goal: 'One voice says a call sign, then a word and a number. Follow it through the crowd and tap what it said. The other voices say words and numbers too.',
        dials: {
          // 1.1 (plan A1, ruling R4; numbers from js/engine/items/crowd.js and dials.js): the range shown stops at 0 dB
          tmr: 'How loud the voice you follow is against the others. With one other voice it is how far apart the two are, down to equally loud, and which of them is louder is drawn anew for every trial, so loudness never tells you which voice to follow. With two or three others it is how much louder the voice you follow is; each other voice sits up to 4 dB above or below that, so the one you follow is not always the loudest.',
          talkers: 'How many other voices talk at the same time.',
          similar: 'How alike the other voices sound, from the other sex to a near-twin of the voice you follow.',
          space: 'How far apart the voices stand around you. Unlocks with headphones (the check, or the switch in Settings).',
          // D9 live voices (R13): every voice of the mix moves the same way; they join after the first week
          swell: 'Every voice rises and falls in loudness while it talks, up to this many dB between its loudest and quietest moments, with the same average, so which voice is loudest can change within a sentence. Joins after your first week, once your level has held for two training days (or sooner, when a plateau calls for it).',
          pace: 'Every voice speeds up and slows down while it talks, by up to this much; from ±50 % these are stress tests. Joins like Loudness moves. Even at none, each voice drifts a little in loudness and pace, so no clip sounds the same twice.'
        },
        why: 'Most of the difficulty in a crowd is choosing which talker to follow, not hearing the words. Crowd trains that choice with call signs and voices, and with headphones, places. In one study, gains from practice in babble did not carry over to babble in another language, so the crowd here keeps changing: voices, sexes, numbers of talkers and backgrounds.'
      };
    }
  };

  /* ---- who is who ---- */
  function cueOf(t) { return (t.meta && t.meta.cue) || 'callsign'; }
  function callSign(t) {
    var m = t.meta || {};
    if (cueOf(t) !== 'callsign') return null;
    if (m.callSign) return String(m.callSign);
    if (m.items && m.items[0]) return String(m.items[0]);
    var v = ((t.picture && t.picture.voices) || []).filter(function (x) { return x.role === 'target'; })[0];
    return v && v.label ? String(v.label) : null;
  }
  function targetAz(t) {
    var v = ((t.picture && t.picture.voices) || []).filter(function (x) { return x.role === 'target'; })[0];
    return v ? v.az || 0 : 0;
  }
  function where(az) { return ES.ui && ES.ui.field && ES.ui.field.where ? ES.ui.field.where(az) : 'ahead'; }
  function spatial(t) { return !!(t.audio && t.audio.spatial && t.audio.spatial !== 'mono'); }
  /** How the feedback names the voice to follow: "Comet", "the first voice", "the voice on your left". */
  /* fix4-ui (RV11b-stimuli S11b-08, fix4-items' request): under R14 a voice has one call sign, often a name usually
     given to the other sex, so the texts name the voice by what it says ("the voice that says “Daisy”", "“Daisy”"),
     never as a person to look for by sex. */
  function qcs(cs) { return '“' + cs + '”'; }
  function subject(t) {
    var cs = callSign(t), cue = cueOf(t);
    if (cs) return qcs(cs);
    if (cue === 'preview') return 'the first voice';
    if (cue === 'location') return 'the voice ' + where(targetAz(t));
    return 'the voice you follow';
  }
  /** Which voice said a word: "the blue voice ahead-left", "the near-twin voice", "the other voice". */
  function whoSaid(t, word) {
    var ms = (t.meta && t.meta.maskers) || [], w = String(word).toLowerCase(), pic = (t.picture && t.picture.voices) || [];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if ([m.word, m.num, m.name].some(function (x) { return x != null && String(x).toLowerCase() === w; })) {
        if (m.near) return 'the near-twin voice';
        var v = pic.filter(function (x) { return x.id === 'v' + (i + 1); })[0];
        if (spatial(t) && v && typeof v.az === 'number' && Math.abs(v.az - targetAz(t)) >= 10) return 'the blue voice ' + where(v.az);
        return ms.length > 1 ? 'another voice' : 'the other voice';
      }
    }
    return ms.length > 1 ? 'another voice' : 'the other voice';
  }

  /* ---- presentation hooks ---- */
  function picture(t, retro) {
    var k = K(), base = k.clone(t.picture) || { voices: [] }, vs = (base.voices || []).map(k.clone);
    if (!vs.length) {
      var n = ((t.meta && t.meta.maskers) || []).length;
      vs.push({ id: 'v0', role: 'target', az: 0, dist: 1 });
      for (var i = 0; i < n; i++) vs.push({ id: 'v' + (i + 1), role: 'other', az: 0, dist: 1 });
    }
    var cs = callSign(t), cue = cueOf(t);
    vs.forEach(function (v) {
      v.dist = 1.5;
      // A4 retro-cue (R20 V7): who to report comes after the sound, so no voice is marked before it
      if (v.role === 'target' && !retro) v.label = cs || (cue === 'preview' ? 'first voice' : cue === 'location' ? 'this one' : '');
      else { v.role = v.role === 'decoy' ? 'decoy' : 'other'; v.label = ''; }
    });
    var same = !spatial(t);
    if (same) vs.forEach(function (v) { v.az = 0; });
    k.clusterSamePlace(vs, 1.5);
    base.voices = vs;
    base.maxDist = 2.6;
    base.labels = false;       // fixT12 (FRESH-12b H1): every voice stands at the same distance, so the rings carry no metres
    base.title = retro ? vs.length + ' voices; who to report comes after the sound' + (same ? ', all from the same place' : '') :
      (cs ? 'Voice to follow: ' + qcs(cs) : 'The voice to follow is red') + '; ' +
      (vs.length - 1) + (vs.length === 2 ? ' other voice' : ' other voices') + (same ? ', all from the same place' : '');
    return base;
  }
  M.prepare = function (t) {
    var k = K();
    if (!t || !k || t._exA || t.ex !== 'crowd') return t;
    t._exA = true;
    var slots = k.slotsOf(t), labels = slots.map(function (s) { return String(s.label || '').toLowerCase(); }).filter(Boolean);
    var what = labels.length ? labels.join(' and ') : 'words', cs = callSign(t), cue = cueOf(t);
    var retro = t.question && t.question.retro && typeof t.question.retro === 'object' ? t.question.retro : null;
    if (t.question && retro) {
      // 1.2 A4 (engine12, requests 2026-12-10 22:48): the engine's prompt ("Follow every voice…") stays before and during
      // the sound; the trial view shows retro.prompt, naming the call sign, when the keys open
      var vr = k.verb(t);
      if (!retro.prompt) retro.prompt = 'Now the voice that said ' + (cs ? qcs(cs) : 'the call sign') + ': ' + vr + ' its ' + what + '.';
    } else if (t.question) {
      var v = k.verb(t);                       // 'type' in a typed round (1.1 M4)
      t.question.prompt = cue === 'preview' ? 'Follow the voice you hear first: ' + v + ' the ' + what + ' it says next.'
        : cue === 'location' ? 'Follow the voice ' + where(targetAz(t)) + ': ' + v + ' its ' + what + '.'
        : 'Follow ' + (cs ? 'the voice that says ' + qcs(cs) : 'the red voice') + ': ' + v + ' its ' + what + '.';
    }
    t.picture = picture(t, !!retro);
    t.feedback = t.feedback || {};
    // 1.1 M4 (plan A6): a "not there" trial keeps the engine's words ("Nora did not call this time…") and has no "alone"
    // replay (there is no voice to play alone); its question, picture and keys stay as on every trial
    var none = !!(t.meta && t.meta.catch);
    var said = none ? '' : k.slotsOf(t).map(function (s) { return s.answer; }).join(', ');
    if (said) t.feedback.text = (cs ? qcs(cs) + (retro ? '' : ' (red)') : 'The red voice') + ' said ' + k.q(said) + '.';   // shown with the worked example
    // 1.0.1 (plan A5): the crowd again, with the words on screen, first (1.0's "The crowd again" was that sound)
    var alone = k.findReplay(t, /alone/i);
    t.feedback.replays = k.withWords(t, none ? [] : [{ label: (cs ? qcs(cs) : 'The voice you follow') + ' alone', audio: alone ? alone.audio : k.audioAlone(t.audio) }]);
    return t;
  };
  /** Feedback after scoring: the intrusion message when a picked word came from another voice; after a miss the
      crowd again with the words on screen (auto; the voice alone stays a button). Returns {text, words, auto}. */
  M.review = function (t, result) {
    var k = K();
    if (!k || !result || !result.slots) return null;
    var who = subject(t), lines = [], borrowed = [], other = [];
    result.slots.forEach(function (r, i) {
      if (!r || r.correct) return;
      if (r.foil === 'masker' && r.picked != null) borrowed.push({ r: r, who: whoSaid(t, r.picked) });
      else other.push(k.missLine(t, i, r, k.cap(who)));
    });
    // Borrowed words from one voice read as one sentence: "“mat, eighteen” came from the other voice; Juno said “zinc, eighty”."
    var byWho = {};
    borrowed.forEach(function (b) { (byWho[b.who] = byWho[b.who] || []).push(b.r); });
    Object.keys(byWho).forEach(function (w) {
      var rs = byWho[w];
      lines.push(k.q(rs.map(function (r) { return r.picked; }).join(', ')) + ' came from ' + w + '; ' + who + ' said ' +
        k.q(rs.map(function (r) { return r.answer; }).join(', ')) + '.');
    });
    lines = lines.concat(other);
    // after a surprise the timeline's own tip says how to find the voice again (js/ui/eventview.js), so this one waits
    var evT = !!(t.meta && t.meta.ev && t.meta.ev.list && t.meta.ev.list.length);
    if (borrowed.length && !evT) lines.push(cueOf(t) === 'callsign' ? 'Real words, from the wrong voice: lock on at the call sign.' : 'Real words, from the wrong voice: stay with the voice you follow from its first word.');
    if (result.correct) lines.push(k.cap(who) + ' said ' + k.q(result.slots.map(function (r) { return r.answer; }).join(', ')) + '.');
    return { text: lines.join(' '), words: null, auto: result.correct ? [] : [0] };
  };
  M.helpBody = function (el) { return K().helpBody(M, el); };
  M.openHelp = function (opts) { return K().openHelp(M, opts); };
  M.tutorialTrial = function (step, i, rng) { return K().tutorialTrial(M, step, i, rng); };

  /* ---- two-minute tutorial: an example, then three practice trials from easy to a little harder ----
     Every dial is forced (ordinal = level index): talkers 0 = one other voice; similar 0 = other sex, 1 = same sex.
     fixT12 (FRESH-12 M1, L1): the opening caption is the worked example's own text, where the red dot is on screen; the
     closing caption is on the end card (end: true); short practice captions, so a careful reader (230 words a minute)
     answers the set's first trial within 1:50 of opening the app. */
  function steps() {
    return [
    // fixT12 (FRESH-12b M2, L1): the example marks the answer with its ✓ and labels only the blue voice's two words
    { kind: 'demo', force: { dials: { tmr: 12, talkers: 0, similar: 0 } }, answerNote: '',
      notes: { masker: 'blue voice', neighbour: '', number: '', random: '' },
      text: 'Follow the red dot: it says its call sign (a name), then a word and a number. First an example, with a quieter blue voice.' },
    { kind: 'practice', force: { dials: { tmr: 12, talkers: 0, similar: 0 }, answerAt: [2, 0] },
      text: 'Your turn.' },
    { kind: 'practice', force: { dials: { tmr: 3, talkers: 0, similar: 0 }, answerAt: [0, 3] },
      text: 'Now the blue voice is almost as loud.' },
    { kind: 'practice', force: { dials: { tmr: 6, talkers: 0, similar: 1 }, answerAt: [3, 1] },
      text: 'Now a same-sex voice talks over the red one.' },
    { kind: 'caption', end: true,
      text: 'From here either voice may be louder: follow the call sign.' }
  ]; }
  M.tutorial = {};
  Object.defineProperty(M.tutorial, 'steps', { get: steps, enumerable: true });

  // Night out venues that use this exercise: read from the game's map (ES.game.venues), else this list.
  var VENUES = ['cafe', 'restaurant', 'bar', 'party', 'club', 'concert'];
  Object.defineProperty(M, 'venues', { enumerable: true, get: function () { var k = K(); return k ? k.venuesOf(M.id, VENUES) : VENUES.slice(); } });

  ES.ex.crowd = M;
})(typeof window !== 'undefined' ? window : globalThis);
