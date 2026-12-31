/* Earshot — Voices (exercise view; CONTRACTS §11). Meet a cast of named voices, then tell who is talking (quiet →
   noise) and find a voice you know in a crowd. The shell's Play screen runs it from the engine's TrialSpecs
   (js/engine/items/voices.js: tasks 'meet', 'who', 'find'); this module supplies the copy, the tutorial (meet,
   meet, who), strategy cards and the presentation hooks:
   - meet: the name and what the voice does on screen, up to three clips of the voice (more listening, more
     familiarity: R3 §7), "tap the name"; the trial never moves a threshold (engine: setting.noUpdate).
   - who: after a miss, a pitch comparison from the stimulus data and the two voices one after the other (the first
     replay is the trial's own sound with its words, 1.0.1 plan A5; every other option's voice is a replay; the first
     two are buttons, review() picks the auto ones).
   - find: the crowd drawn around the voice you know; a word from another voice is named as such.
   Voices from the player's life live in js/ex/voices-own.js (screen 'voices-own'). Helpers: ES.ex._kit. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  function K() { return ES.ex._kit; }
  function X() { return ES.engine && ES.engine.items && ES.engine.items.data; }

  var M = {
    id: 'voices', name: 'Voices',
    short: 'Get to know a cast of voices, then pick one out by ear.',
    card: { trains: 'Get to know a cast of voices, then pick your friend out of a crowd.', bet: 'fast voice familiarity, trained on voices from your own life' },
    betNew: true,
    view: 'keyword', feedback: 'standard',
    strategies: ['voices.cues', 'voices.ten', 'voices.follow'],
    tips: [
      'Each new voice introduces itself first. Listen to how it sounds, not only to what it says: pitch, pace, the size of the voice.',
      'After a miss you hear the right voice, then the one you picked. Side by side is how two voices come apart.',
      'A voice you know is easier to follow in a crowd. In one study a voice heard for only about ten minutes of a who-is-talking task was already easier to follow against another talker.'
    ],
    helpData: function () {
      return {
        goal: 'Meet a cast of voices, each with a name. Then hear a voice and tap who is talking, first in quiet, later in noise. Sometimes you find a voice you know in a crowd and tap what it said.',
        dials: {
          cast: 'How many voices you choose from.',
          similar: 'How alike those voices are, from mixed to the same sex with a similar pitch.',
          snr: 'How loud the voice is against the noise around it. 30 dB is close to quiet.',
          // shown only when this build has single-word clips (else every clip is a sentence or phrase; C9)
          length: lengthVaries() ? 'How much of the voice you hear: a sentence, a few words or one word.' : false
        },
        why: 'Familiar voices are easier to follow: in one study a familiar voice raised scores by about 10 points against a competing talker, and in another a voice heard for about ten minutes of a who-is-talking task was already easier to follow. Voices bets that each new voice takes less listening to learn than the one before, across the cast of up to ' + castWord() + ' voices you meet here. That bet is untested as far as we found.'
      };
    }
  };
  /* What this build delivers (1.0.1, plan C9; R0 B2): the texts name the most voices a player can meet (engine:
     items/voices.js maxMet(); since 1.1 D5 the whole cast, one new voice a set at most once every met voice was heard
     30 times), and clip length varies only with single-word clips (lengthTop()). */
  function engineVoices() { return ES.engine && ES.engine.items && ES.engine.items.voices; }
  function castMax() { var G = engineVoices(); try { var n = G && typeof G.maxMet === 'function' ? G.maxMet() : 6; return n > 0 ? n : 6; } catch (e) { return 6; } }
  function castWord() { var n = castMax(); return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n); }
  function lengthVaries() { var G = engineVoices(); try { return !G || typeof G.lengthTop !== 'function' || G.lengthTop() > 0; } catch (e) { return true; } }
  M.castMax = castMax;
  M.lengthVaries = lengthVaries;
  Object.defineProperty(M, 'bet', { enumerable: true, get: function () {
    return 'Fast voice familiarity: getting to know new voices quickly, and getting quicker at it across a cast of up to ' + castWord() + ', practised on the cast and on voices from your own life.';
  } });

  // RV-claims C37: the card offers recording only when the own-voices screen is in this build (js/ex/voices-own.js)
  Object.defineProperty(M.card, 'trains', { enumerable: true, get: function () {
    return 'Get to know a cast of voices, then pick your friend out of a crowd.' + (ES.ui && ES.ui.screens && ES.ui.screens['voices-own'] ? ' Option: record people you know (stays on your device).' : '');
  } });

  /* ---- voices and names ---- */
  function vdat(v) { var D = ES.data && ES.data.voices; return (D && D[v]) || null; }
  function nameOf(v) {
    var G = ES.engine && ES.engine.items && ES.engine.items.voices;
    if (G && typeof G.nameOf === 'function') { try { return G.nameOf(v); } catch (e) { /* fall through */ } }
    var d = vdat(v), n = d && d.cast && d.cast.name ? d.cast.name : String(v);
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  function blurbOf(v) { var d = vdat(v); return d && d.cast && d.cast.blurb ? String(d.cast.blurb) : ''; }
  function f0Of(v) { var d = vdat(v); return d && typeof d.f0 === 'number' ? d.f0 : null; }
  function hz(f) { return 'about ' + Math.round(f / 5) * 5 + ' Hz'; }
  function clipMeta(id) { var m = ES.data && ES.data.manifest && ES.data.manifest.clips; return (m && m[id]) || null; }
  function durOf(id) { var c = clipMeta(id); return c && c.dur ? c.dur : 1.5; }
  function taskOf(t) { return (t.meta && t.meta.task) || 'who'; }
  function targetOf(t) { var m = t.meta || {}; return m.newVoice || (m.voices && m.voices[0]) || null; }
  /* fix4-ui (RV11b-code H1b): the clips these hooks add (a meet trial's introduction, the "Compare" replays) come only
     from packs that are in now (items/data.js drawableOf: ES.core.loader.present, looked up at the draw; every pack in
     Node), like the generators' incidental draws, so a Voices set never waits for a pack between trials and works
     offline before the worker's fill. With nothing else loaded a meet trial keeps the engine's own clip. */
  function byVoice(x, v, kind) { return (typeof x.drawableOf === 'function' ? x.drawableOf(v, kind) : x.kindsOf(v, kind)) || []; }
  /** A clip by voice v of the same kind as `like` (else any speech clip), never one in `not`; only from loaded packs. */
  function clipBy(v, like, not, rng) {
    var x = X();
    if (!x) return null;
    var kinds = [], k0 = clipMeta(like) && clipMeta(like).kind;
    if (k0) kinds.push(k0);
    ['sentence', 'phrase', 'intro', 'word'].forEach(function (k) { if (kinds.indexOf(k) < 0) kinds.push(k); });
    for (var i = 0; i < kinds.length; i++) {
      var ids = byVoice(x, v, kinds[i]).filter(function (c) { return (not || []).indexOf(c) < 0; });
      if (ids.length) return ids[rng ? rng.int(0, ids.length - 1) : 0];
    }
    return null;
  }
  function solo(t, clip, label) {
    return { label: label, audio: { out: (t.audio && t.audio.out) || { db: -20 }, dur: Math.round((durOf(clip) + 0.5) * 100) / 100, spatial: 'mono',
      parts: [{ clip: clip, at: 0.2, db: 0, role: 'target' }], beds: [], room: null }, voice: null };
  }
  function rngOf(t, label) { return ES.core && ES.core.rng ? ES.core.rng('voices:' + (t.seed || t.id) + ':' + label) : null; }

  /* ---- presentation hooks ---- */
  function isCallSign(c) { var m = clipMeta(c); return !!(m && m.tags && m.tags.indexOf('callsign') >= 0); }
  /** Clips that introduce a voice: its intro, then natural sentences, then other phrases and words; never a call-sign
      phrase, which names someone else (RV-stimuli ST-12). Two at most, so an introduction lasts about 4–8 s. */
  function meetClips(v, first, rng) {
    var x = X(), out = [];
    function add(c) { if (c && out.length < 2 && out.indexOf(c) < 0 && !isCallSign(c)) out.push(c); }
    if (x && v) byVoice(x, v, 'intro').forEach(add);
    add(first);
    if (x && v) ['sentence', 'phrase', 'word'].forEach(function (k) { var ids = byVoice(x, v, k).slice(); (rng ? rng.shuffle(ids) : ids).forEach(add); });
    return out;
  }
  function prepMeet(t) {
    var v = targetOf(t), name = nameOf(v), blurb = blurbOf(v), parts = (t.audio && t.audio.parts) || [];
    var first = parts[0] && parts[0].clip, have = meetClips(v, first, rngOf(t, 'meet'));
    if (!have.length && first) have = [first];   // nothing else by this voice in the build: keep the engine's clip
    if (have.length) {
      var at = 0.3;
      t.audio.parts = have.map(function (c) { var p = { clip: c, at: Math.round(at * 1000) / 1000, db: 0, role: 'target' }; at += durOf(c) + 0.45; return p; });
      t.audio.dur = Math.round((at + 0.3) * 100) / 100;
    }
    // FRESH-A: say how long the introduction lasts (nothing moves while it plays); FRESH-B C7: one key, the name
    t.question.prompt = 'Meet ' + name + (blurb ? ': ' + blurb.charAt(0).toLowerCase() + blurb.slice(1) : '.') +
      ' Listen for about ' + Math.max(2, Math.round(t.audio.dur || 0)) + ' s, then tap the name.';
    var sl = t.question.slots[0];
    if (sl) { sl.options = [sl.answer]; sl.foils = {}; sl.label = ''; }
    t.picture = { voices: [{ id: 'v0', role: 'target', az: 0, dist: 1.2, label: name }], maxDist: 2, labels: false, title: 'A new voice: ' + name };
    t.feedback = t.feedback || {};
    t.feedback.replays = [{ label: name + ' again', audio: t.audio }];
  }
  function prepWho(t) {
    var m = t.meta || {}, v = targetOf(t), name = nameOf(v), noisy = !!(t.audio && t.audio.beds && t.audio.beds.length);
    var vb = K().cap(K().verb(t));              // 'Type' in a typed round (1.1 M4)
    t.question.prompt = noisy ? 'Who is talking through the noise? ' + vb + ' the name.' : 'Who is talking? ' + vb + ' the name.';
    var vs = [{ id: 'v0', role: 'target', az: 0, dist: 1.2, label: '?' }];
    if (noisy) [[-120, 2.4], [70, 2.2], [160, 2.7]].forEach(function (p, i) { vs.push({ id: 'n' + i, role: 'other', az: p[0], dist: p[1], label: '' }); });
    t.picture = { voices: vs, maxDist: 2.8, labels: false, title: 'Someone you have met is talking' + (noisy ? ', in noise' : '') };
    var first = t.audio && t.audio.parts && t.audio.parts[0] && t.audio.parts[0].clip, r = rngOf(t, 'who');
    var alone = K() ? K().findReplay(t, /alone/i) : null;
    // 1.0.1 (plan A5): first the trial's own sound with its words (the shell plays it after every miss); in quiet
    // that is the voice again, so only a noisy trial adds the voice alone
    var reps = [{ label: 'Again, with the words', audio: t.audio, showText: true, voice: v }];
    if (noisy) reps.push({ label: name + ' alone', audio: alone ? alone.audio : (K() ? K().audioAlone(t.audio) : t.audio), voice: v });
    // every other option's voice, closest in pitch first (the second button), for the side-by-side after a miss
    var f = f0Of(v) || 0, others = (m.cast || []).filter(function (o) { return o !== v; });
    others.sort(function (a, b) { return Math.abs((f0Of(a) || 0) - f) - Math.abs((f0Of(b) || 0) - f); });
    others.forEach(function (o) {
      var c = clipBy(o, first, [], r);
      if (c) { var s = solo(t, c, 'Compare: ' + nameOf(o)); s.voice = o; reps.push(s); }
    });
    t.feedback = t.feedback || {};
    t.feedback.replays = reps;
  }
  function prepFind(t) {
    var k = K(), v = targetOf(t), name = nameOf(v), parts = (t.audio && t.audio.parts) || [];
    var others = parts.filter(function (p) { return p.role === 'masker'; }).length;
    t.question.prompt = 'Find ' + name + ' among the voices and ' + k.verb(t) + ' the word ' + name + ' said.';
    var vs = [{ id: 'v0', role: 'target', az: 0, dist: 1.5, label: name }];
    for (var i = 0; i < others; i++) vs.push({ id: 'v' + (i + 1), role: 'other', az: 0, dist: 1.5, label: '' });
    if (k) k.clusterSamePlace(vs, 1.5);
    t.picture = { voices: vs, maxDist: 2.6, labels: false, title: name + ' and ' + others + (others === 1 ? ' other voice' : ' other voices') + ', all from the same place' };
    var alone = k ? k.findReplay(t, /alone/i) : null, solo = { label: name + ' alone', audio: alone ? alone.audio : (k ? k.audioAlone(t.audio) : t.audio) };
    t.feedback = t.feedback || {};
    // 1.0.1 (plan A5): "The crowd again" is now the with-words replay (first), then the voice alone
    t.feedback.replays = k ? k.withWords(t, [solo]) : [{ label: 'Again, with the words', audio: t.audio, showText: true }, solo];
  }
  M.prepare = function (t) {
    if (!t || t._exB || t.ex !== 'voices' || !t.question) return t;
    t._exB = true;
    var task = taskOf(t);
    if (task === 'meet') prepMeet(t); else if (task === 'find') prepFind(t); else prepWho(t);
    return t;
  };
  function pitchLine(a, b) {
    var fa = f0Of(a), fb = f0Of(b), na = nameOf(a), nb = nameOf(b);
    if (!fa || !fb) return na + ' and ' + nb + ' differ in more than pitch: listen for pace and voice quality.';
    var st = 12 * Math.log(fa / fb) / Math.LN2;
    if (Math.abs(st) < 2) return na + ' and ' + nb + ' are close in pitch (' + (hz(fa) === hz(fb) ? 'both ' + hz(fa) : hz(fa) + ' and ' + hz(fb)) + '): listen for pace and voice quality.';
    return na + '’s voice sits ' + (st > 0 ? 'higher' : 'lower') + ' (' + hz(fa) + ') than ' + nb + '’s (' + hz(fb) + ').';
  }
  /** Feedback per task. meet: who they are; who: the pitch comparison and both voices (auto) after a miss; find:
      the word from another voice. Returns {text, words, auto}. */
  M.review = function (t, result) {
    var k = K();
    if (!k || !result || !result.slots || !result.slots[0]) return null;
    var task = taskOf(t), v = targetOf(t), name = nameOf(v), r = result.slots[0];
    if (task === 'meet') {
      var bl = blurbOf(v);
      return { text: (bl ? 'That was ' + name + '. ' + bl : 'That was ' + name + '.') + ' You will hear this voice again.', words: null, auto: [] };
    }
    if (task === 'find') {
      if (r.correct) return { text: name + ' said ' + k.q(r.answer) + '. You found the voice you know.', words: null, auto: [] };
      var line = r.foil === 'masker' ? k.q(r.picked) + ' came from another voice; ' + name + ' said ' + k.q(r.answer) + '.' : k.missLine(t, 0, r, name);
      // replay 1 = the voice alone, replay 0 = the crowd again with the words (1.0.1, plan A5)
      return { text: line + ' Hear ' + name + ' alone, then the crowd again with the words.', words: null, auto: [1, 0] };
    }
    if (r.correct) return { text: 'That was ' + name + '.', words: null, auto: [] };
    var reps = (t.feedback && t.feedback.replays) || [], picked = null, pi = -1;
    reps.forEach(function (x, i) { if (x && x.voice && nameOf(x.voice) === String(r.picked) && x.voice !== v) { picked = x.voice; pi = i; } });
    var text = 'That was ' + name + (r.picked != null ? ', not ' + r.picked + '.' : '.');
    if (picked) text += ' ' + pitchLine(v, picked) + ' Hear ' + name + ', then ' + nameOf(picked) + '.';
    return { text: text, words: null, auto: pi >= 0 ? [0, pi] : [0] };
  };
  M.helpBody = function (el) {
    addCards();
    K().helpBody(M, el);
    var U = ES.core.util;
    if (!ES.ui.inSet && ES.ui.screens && ES.ui.screens['voices-own']) {
      el.appendChild(U.el('p', { class: 'help-why' }, 'You can also add voices from your own life: a recording or a voice note, made with the speaker’s permission. They stay on this device.'));
      el.appendChild(ES.ui.button('Voices from your life', { kind: 'secondary', small: true, attrs: { 'data-own-link': '' },
        onClick: function () { if (ES.ui.closeSheets) ES.ui.closeSheets(); ES.core.router.go('voices-own'); } }));
    }
    return el;
  };
  M.openHelp = function (opts) { addCards(); return K().openHelp(M, opts); };

  /* ---- two-minute tutorial: meet two voices, then tell them apart. Own tutorialTrial: the generator gets
     ctx.task and ctx.met (the voices met in the earlier steps of this run), so the 'who' step uses them. ---- */
  var tut = { byStep: {} };
  function playerSeed() { var L = ES.engine && ES.engine.learner; return L && L.state && L.state.seed ? L.state.seed : 'p'; }
  M.tutorialTrial = function (step, i, rng) {
    var G = ES.engine && ES.engine.items && ES.engine.items.voices, k = K();
    if (!G || typeof G.make !== 'function' || !k) return null;
    var f = (step && step.force) || {}, key = String(rng && rng.seed || '');
    var first = Object.keys(tut.byStep).map(Number).sort(function (a, b) { return a - b; })[0];
    if (key.indexOf(':again:') < 0 && (first === undefined || i <= first)) tut.byStep = {};   // a new tutorial run
    var met = Object.keys(tut.byStep).map(Number).filter(function (s) { return s < i; }).sort(function (a, b) { return a - b; }).map(function (s) { return tut.byStep[s]; });
    var dials = { cast: 0, similar: 0, snr: 30, length: 0 };
    Object.keys(f.dials || {}).forEach(function (d) { dials[d] = f.dials[d]; });
    var setting = { dials: dials, focus: null, anchor: true, warmup: true }, t = null;
    // fix3-ui (FRESH-B M2): the second voice met differs clearly in pitch from the first (≥ 40 Hz where the cast allows),
    // so the first "Who is it?" is the easy kind the step promises
    // (the generator meets the next voice of the player's cast order, so a voice too close is passed over, not redrawn)
    var f1 = (f.task || 'meet') === 'meet' && met.length === 1 ? f0Of(met[0]) : null, skip = [], first = null;
    for (var n = 0; n < 12; n++) {
      var c = null;
      try { c = G.make(rng, setting, { tutorial: true, mode: 'tutorial', breadth: 0, task: f.task || 'meet', met: met.concat(skip), playerSeed: playerSeed() }); }
      catch (e) { k.report('voices tutorial', e); return null; }
      if (!c) break;
      t = c; if (!first) first = c;
      var nv = c.meta && c.meta.newVoice, f2 = f1 !== null && nv ? f0Of(nv) : null;
      if (f1 === null || f2 === null || Math.abs(f2 - f1) >= 40 || skip.indexOf(nv) >= 0) break;
      skip.push(nv);
    }
    if (f1 !== null && t && t.meta && t.meta.newVoice && Math.abs((f0Of(t.meta.newVoice) || f1) - f1) < 40) t = first;   // none apart: the first draw
    if (!t) return null;
    if (t.meta && t.meta.task === 'meet' && t.meta.newVoice) tut.byStep[i] = t.meta.newVoice;
    t.setting = t.setting || setting;
    if (t.seed == null) t.seed = rng && rng.seed;
    if (f.answerAt) k.placeAnswers(t, f.answerAt);
    return M.prepare(t);
  };
  // After the tutorial, its two voices count as met (the engine's learner.noteMet; the game hears of it via cast:met).
  if (ES.hooks && typeof ES.hooks.on === 'function') ES.hooks.on('tutorial:done', function (p) {
    if (!p || p.exId !== 'voices' || p.skipped) return;
    var L = ES.engine && ES.engine.learner, vs = Object.keys(tut.byStep).map(function (s) { return tut.byStep[s]; });
    if (!vs.length) return;
    if (L && typeof L.noteMet === 'function') { try { L.noteMet(vs); } catch (e) { if (K()) K().report('voices noteMet', e); } }
    vs.forEach(function (v) { ES.hooks.emit('cast:met', { voice: v }); });
  });
  function steps() {
    return [
      { kind: 'caption', minMs: 3000, then: 'tap',
        text: 'Meet a cast of voices, each with a name. Every new voice introduces itself before you are asked to name it; then you hear a voice and tap who is talking.' },
      // FRESH-B: how to learn a voice comes before the first test (pitch, pace, voice quality)
      { kind: 'practice', force: { task: 'meet', dials: { snr: 30 } }, next: 'Next voice',
        text: 'Your first voice introduces itself. Listen for its pitch (high or low), its pace and its voice quality, then tap the name.' },
      { kind: 'practice', force: { task: 'meet', dials: { snr: 30 } },
        text: 'A second voice. Notice how it differs from the first in pitch, pace and voice quality. After the name you can hear it again.' },
      { kind: 'practice', force: { task: 'who', dials: { cast: 0, similar: 0, snr: 30, length: 0 }, answerAt: [1] },
        text: 'Now one of them talks. Who is it? Go by pitch, pace and voice quality.' },
      { kind: 'caption', minMs: 3500, then: 'tap',
        text: 'From here the cast grows to ' + castWord() + ' voices, the voices get more alike' + (lengthVaries() ? ', the clips shorter' : '') + ' and the room noisier, always near your limit. Later you find a voice you know in a crowd. Help shows how to add voices from your own life.' }
    ];
  }
  M.tutorial = {};
  Object.defineProperty(M.tutorial, 'steps', { get: steps, enumerable: true });

  /* ---- strategy cards (plateau breaker), from the notes: v1.1/R10 §2 (Darwin 2003, full text: pitch and
     vocal-tract size changes together beat the sum of each in 11 of 12 conditions; 1.0 cited it through a review),
     R3 §7 (~10 min of talker identification gave a benefit, Holmes 2021; a familiar target +9.5 points, no release
     from a familiar masker, Domingo 2020). ---- */
  var CARDS = [
    { id: 'voices.cues', ex: 'voices', dial: 'similar', title: 'Pitch and size together',
      text: 'Voices differ in pitch and in the size of the voice. In one study, pitch and size differences together separated two talkers more than either alone, so listen for both: high or low, big or small.',
      tryIt: 'Next set: for each voice, decide first whether it sits high or low, then whether it sounds big or small.' },
    { id: 'voices.ten', ex: 'voices', dial: 'cast', title: 'Ten minutes makes a voice familiar',
      text: 'In one study a voice heard for only about ten minutes of a who-is-talking task was already easier to follow against another talker, and twenty minutes did no better than ten. Familiarity builds fast.',
      tryIt: 'Next set: after every miss, replay both voices once. Each listen adds to what you know of them.' },
    { id: 'voices.follow', ex: 'voices', dial: 'snr', bridge: true, title: 'Know the voice you need to follow',
      text: 'A familiar voice helps when it is the one you follow: in one study it raised scores by about 10 points. A familiar voice in the background did not get easier to ignore.',
      tryIt: 'This week: before a noisy evening, spend a few quiet minutes talking with the person you will most want to hear.' }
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
  var VENUES = ['cafe', 'restaurant', 'bar', 'party', 'club'];
  Object.defineProperty(M, 'venues', { enumerable: true, get: function () { var k = K(); return k ? k.venuesOf(M.id, VENUES) : VENUES.slice(); } });

  ES.ex.voices = M;
})(typeof window !== 'undefined' ? window : globalThis);
