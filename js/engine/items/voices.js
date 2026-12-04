/* Earshot engine — Voices: meet a cast of named voices, then tell who is talking (quiet → noise), and find a
   known voice in a crowd ("What did Maya say?"). Voice familiarity builds in 10–60 minutes (Holmes 2021, R3 §7).
   Dials: cast (how many voices to choose from; guess rate 1/cast), similar (mixed → same sex → similar pitch),
   snr (babble), length (sentence → few words → one word). Tasks: 'meet' (introduces a new cast member; does not
   move thresholds), 'who' (main), 'find' (joins as variety widens). ctx.met lists met voice ids; without it the
   learner's own record of met voices is used. Recordings of people the player knows stay in js/ex (never here).
   1.1 (PLAN-v1.1 A1; CONTRACTS-v1.1 §6): the always-on floor on every voice, the voice to recognise or find from
   ctx.voices when the controller names talkers, meta.scoredAt, and in find trials meta.levelRank and meta.maskerWords. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;

  function val(id, i) { var d = E.dialDef('voices', id); return d.values[Math.max(d.min, Math.min(d.max, Math.round(i)))]; }
  function castVoices() {
    var idx = X.idx(); idx.poolCache = idx.poolCache || {};
    if (idx.poolCache['voices:cast']) return idx.poolCache['voices:cast'];
    var out = idx.voices.filter(function (v) { var vo = idx.vdat[v]; return vo.cast && vo.cast.name && I.adapt.anyClips(v); });
    idx.poolCache['voices:cast'] = out;
    return out;
  }
  function nameOf(v) { var vo = X.voice(v), n = vo && vo.cast ? vo.cast.name : v; return n.charAt(0).toUpperCase() + n.slice(1); }
  function similarTo(t, v) {
    var a = X.voice(t), b = X.voice(v), s = X.semis(a.f0, b.f0);
    return a.sex === b.sex && s !== null && Math.abs(s) < 2;
  }
  function choose(rng, target, pool, k, lvl) {
    var tv = X.voice(target), cand = pool.filter(function (v) { return v !== target; });
    if (lvl >= 1) {
      var same = cand.filter(function (v) { return X.voice(v).sex === tv.sex; });
      if (lvl >= 2) same.sort(function (a, b) { return Math.abs(X.semis(X.voice(a).f0, tv.f0) || 0) - Math.abs(X.semis(X.voice(b).f0, tv.f0) || 0); });
      if (same.length >= k - 1) return { list: lvl >= 2 ? C.shuffle(rng, same.slice(0, k - 1)) : C.sample(rng, same, k - 1), level: lvl };
      if (lvl >= 2 && same.length) return { list: same.concat(C.sample(rng, cand.filter(function (v) { return same.indexOf(v) < 0; }), k - 1 - same.length)), level: 0 };
    }
    return { list: C.sample(rng, cand, k - 1), level: 0 };
  }
  function utterance(rng, v, len, nouns) {
    // only clips whose pack is in now (a voice's sentences sit in Echo's, Repair's … packs: items/data.js drawable)
    var okP = X.packTest(), words = X.drawableOf(v, 'word', okP), sents = X.drawableOf(v, 'sentence', okP).concat(X.drawableOf(v, 'phrase', okP));
    if (len === 'word' && words.length) return [C.pick(rng, words)];
    if (len === 'phrase' && words.length >= 2) return C.sample(rng, words, 2);
    if (sents.length) return [C.pick(rng, sents)];
    return [C.pick(rng, words.length ? words : X.drawableOf(v, 'intro', okP).length ? X.drawableOf(v, 'intro', okP) : X.kindsOf(v, 'intro'))];
  }

  function make(rng, setting, ctx) {
    ctx = ctx || {};
    var V = (ES.data && ES.data.vocab) || {}, breadth = C.breadthOf(setting, ctx);
    var dials = JSON.parse(JSON.stringify(setting.dials || {}));
    var k = val('cast', dials.cast || 0), lvl = Math.round(dials.similar || 0), snr = dials.snr !== undefined ? dials.snr : 30, len = val('length', dials.length || 0);
    var cast = castVoices(), lr = E.lrOf(ctx.learner);
    var met = (ctx.met || Object.keys((lr.state && lr.state.cast) || {})).filter(function (v) { return cast.indexOf(v) >= 0; });
    var meta = X.clip, nouns = X.pool('word', V.nouns || [], 2), A = I.adapt, phr = A.phraseMode();
    // a 'find' friend needs a call-sign phrase (or a word clip of the noun pool): never a find trial without one (M2)
    function wordsOf(v) { return nouns.filter(function (w) { return X.has(v, 'word', w); }); }
    function findable(v) { return phr ? A.callsignBy(v).length > 0 : wordsOf(v).length > 0; }
    var allMet = cast.length > 0 && cast.every(function (v) { return met.indexOf(v) >= 0; });
    var task = ctx.task || (met.length < Math.max(2, k) && !allMet ? 'meet' : rotateDue(rng, ctx, lr, met, allMet, k) ? 'meet' : breadth >= 0.4 && C.chance(rng, 0.25) ? 'find' : 'who');
    // ladder (meta.relaxed): 'who' needs two met voices, else 'find' (all met, one findable) or 'meet'; 'find' needs a
    // met voice that has a phrase, else 'who' (two met) or 'meet'; 'meet' with a one-voice cast uses stand-in names
    var relaxed = [], canWho = met.length >= 2, canFind = met.some(findable);
    if (task === 'who' && !canWho) { task = canFind && allMet ? 'find' : 'meet'; relaxed.push('who → ' + task); }
    if (task === 'find' && !canFind) { task = canWho ? 'who' : 'meet'; relaxed.push('find → ' + task); }
    var parts = [], beds = [], slots, target, prompt, fb, others = [], setOut = { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup };
    var lim = null, words = '', line = null;
    if (task === 'meet') {
      var order = C.shuffle(ES.core.rng('cast:' + (ctx.playerSeed || 'p')), cast);
      target = order.filter(function (v) { return met.indexOf(v) < 0; })[0] || C.pick(rng, cast);
      var intro = X.kindsOf(target, 'intro'), clip0 = intro.length ? intro[0] : utterance(rng, target, 'sentence', nouns)[0];
      parts.push({ clip: clip0, at: 0.3, db: 0, role: 'target' });
      var namesPool = cast.map(nameOf);
      if (namesPool.length < 2) {
        namesPool = namesPool.concat((V.names || []).map(function (n) { return n.charAt(0).toUpperCase() + n.slice(1); }).filter(function (n) { return C.norm(n) !== C.norm(nameOf(target)); }).slice(0, 3));
        relaxed.push('meet with stand-in names');
      }
      slots = [C.slot(rng, { label: 'Who was that?', answer: nameOf(target), pool: namesPool, neighbours: function () { return []; } })];
      prompt = 'Meet a new voice.';
      fb = 'That was ' + nameOf(target) + '. You will hear this voice again.';
      setOut.noUpdate = true;
    } else if (task === 'who') {
      // RV11b-stimuli S11b-01 (fix round 4): the options first, then the talker uniformly among them. A target drawn
      // away from the last answers while its options came from every met voice let "not the voice of the last
      // trials" answer without sound (0.59–0.80 against chance 0.42–0.47). Recent talkers now stay out of every
      // option while the met cast allows (else out of none), so no option is more or less likely to be the answer.
      // A talker named by the caller (ctx.voices: listen-only items) is still the talker.
      var recent = C.recentOf(ctx) || [], kk = Math.min(k, met.length), ch;
      if (ctx.voices && ctx.voices.length) {
        var tp = met.filter(function (v) { return recent.indexOf(v) < 0; });
        target = C.pick(rng, C.narrow([tp.length ? tp : met, met], ctx, relaxed));
        ch = choose(rng, target, met, kk, lvl);
        others = ch.list;
      } else {
        var fresh = met.filter(function (v) { return recent.indexOf(v) < 0; }), P = fresh.length >= kk ? fresh : met;
        var seed = C.pick(rng, P);
        ch = choose(rng, seed, P, kk, lvl);
        // the planned similarity may need the whole met cast (same-sex voices left after the recent ones are set aside)
        if (ch.level < lvl && P !== met) { var ch2 = choose(rng, seed, met, kk, lvl); if (ch2.level > ch.level) ch = ch2; }
        var opt0 = [seed].concat(ch.list);
        target = C.pick(rng.fork('who-talker'), opt0);
        others = opt0.filter(function (v) { return v !== target; });
      }
      dials.similar = Math.min(lvl, ch.level === 0 && lvl > 0 ? 0 : lvl);
      dials.cast = Math.max(0, Math.min(4, others.length + 1 - 2));
      // D4/D5: a sentence-length clip is one of the lines every cast voice says (vocab.voicesLines), so the words never
      // tell who is talking; only a line that the target and every voice on offer say (else the voice's own clips)
      line = len === 'sentence' || len === undefined ? sharedLine(rng, [target].concat(others)) : null;
      if (!line && (len === 'sentence' || len === undefined) && (V.voicesLines || []).length) relaxed.push('no shared line');
      var utt = line ? [line.clip] : utterance(rng, target, len, nouns), nW = utt.filter(function (id) { var c = meta(id); return c && c.kind === 'word'; }).length;
      // the clip length as delivered (1.0.1, C9): one word clip = 'one word', two = 'a few words', else a sentence or
      // phrase, whatever was asked for (a build without word clips plays sentences at every level)
      var gotLen = nW === utt.length && nW === 1 ? 2 : nW === utt.length && nW === 2 ? 1 : 0;
      if (typeof dials.length === 'number' && Math.round(dials.length) !== gotLen) { lim = { length: dials.length }; dials.length = gotLen; }
      words = utt.map(function (id) { return (meta(id) && meta(id).text) || ''; }).filter(Boolean).join(' ');
      var seq = C.sequence(utt, meta, 0.35, 0.15, { db: 0, role: 'target' });
      parts = seq.parts;
      var opts = [target].concat(others), foils = {};
      // 'similar': a voice close to the talker's (same sex, < 2 semitones apart), not a sound-alike word
      others.forEach(function (v) { foils[nameOf(v)] = similarTo(target, v) ? 'similar' : 'random'; });
      slots = [{ label: 'Who is talking?', options: C.shuffle(rng, opts.map(nameOf)), answer: nameOf(target), foils: foils }];
      prompt = 'Who is talking?';
      fb = words ? nameOf(target) + ' said “' + words + '”' : 'That was ' + nameOf(target) + '.';
    } else {
      target = C.pick(rng, C.narrow(met.filter(findable), ctx, relaxed));
      var nOther = Math.max(1, Math.min(3, k - 1)), used = [];
      var tw = null, tclip = null;
      if (phr) { var tp = C.pick(rng, A.callsignBy(target)); tw = tp.word; tclip = tp.clip; }
      else { tw = C.pick(rng, wordsOf(target)); tclip = X.clipFor(target, 'word', tw); }
      used.push(C.norm(tw));
      parts.push({ clip: tclip, at: 0.4, db: 0, role: 'target' });
      // the crowd from the other met voices first, so their words follow the answer mix of the foils (review ST-03)
      // R14 (CONTRACTS-v1.1 §7): the crowd from the friend's cohort (voices that say the same rhyme family), so its words are
      // words this friend's phrases have had and memory cannot pick the friend's word out of the options
      var coh = phr ? A.cohortOf(target) : '', inCoh = function (v) { return !coh || A.cohortOf(v) === coh; };
      var crowdAll = X.voicePool({ filter: function (vo, v) { return (phr ? A.callsignBy(v).length > 0 : X.kindsOf(v, 'word').length > 0) && inCoh(v); }, avoid: [target] });
      var crowd = C.sample(rng, met.filter(function (v) { return v !== target && findable(v) && inCoh(v); }), nOther), spoken = [];
      if (crowd.length < nOther) crowd = crowd.concat(C.sample(rng, crowdAll.filter(function (v) { return crowd.indexOf(v) < 0; }), nOther - crowd.length));
      crowd.forEach(function (v) {
        if (phr) {
          var cp = C.pick(rng, A.callsignBy(v).filter(function (p) { return used.indexOf(p.word) < 0 && X.drawable([p.clip]).length; }));
          if (cp) { used.push(cp.word); spoken.push(cp.word); parts.push({ clip: cp.clip, at: 0.4 + rng.next() * 0.1, db: -snr, role: 'masker' }); others.push(v); }
          return;
        }
        for (var b2 = 0; b2 < 40; b2++) {
          var w2 = nouns[C.ri(rng, nouns.length)];
          if (used.indexOf(C.norm(w2)) < 0 && X.has(v, 'word', w2)) { used.push(C.norm(w2)); spoken.push(w2); parts.push({ clip: X.clipFor(v, 'word', w2), at: 0.4 + rng.next() * 0.1, db: -snr, role: 'masker' }); others.push(v); break; }
        }
      });
      // foils follow the words reachable from the friends that can be asked about (review ST-03)
      var csAll = phr ? A.callsign() : null, dv = phr ? X.slotDist('voices:w', X.reach('voices:cs', csAll, met.filter(findable), function (p) { return [p.clip]; }), csAll, function (p) { return p.word; }) : null;
      // R14 (a): first the words this friend's phrases have had with the rest of this phrase (its rhyme family)
      var tpv = phr ? A.callsignBy(target).filter(function (p) { return p.clip === tclip; })[0] : null;
      var cueV = tpv ? X.cueAnswers('crowd', csAll, function () { return [1, 2]; }, function (p) { return [p.voice]; }, tpv, 0, target) : null;
      slots = [C.slot(rng, { label: 'What did ' + nameOf(target) + ' say?', answer: tw, spoken: spoken, pool: dv ? dv.support : nouns, draw: dv && dv.draw, freq: dv && dv.freq, neighbours: X.neighbours, cue: cueV })];
      prompt = 'Find ' + nameOf(target) + ' in the crowd.';
      fb = nameOf(target) + ' said “' + tw + '”.';
    }
    if ((task === 'who' || (task === 'find' && !others.length)) && snr < 30) {
      beds.push(X.bedSpec(rng, ['babble', 'cafe'], { avoid: [target].concat(others), talkers: X.bedTalkers(rng, breadth), db: -snr, ctx: ctx, secs: partsEnd(parts) + 1 }) || { kind: 'pink', db: -snr });
    }
    C.remember(ctx, target, null);
    // A1 floor on every voice (no live dials here); the replays below copy it, so a voice sounds as it did in the trial
    var L = C.liveFor('voices', setting, ctx, dials), liveInfo = C.applyLive(parts, L, rng, {});
    setOut.live = C.liveSetting(L);
    // what is scored, for meta.offsets after the render: who → every word of the target's parts; find → the friend's word
    var scoredAt = [];
    if (task === 'who') scoredAt = [parts.map(function (p, i) { return p.role === 'target' ? [i, C.clipWords(p.clip).map(function (w, k) { return k; })] : null; }).filter(Boolean)];
    if (task === 'find') { var fw = C.wordSpan(parts[0].clip, slots[0].answer, phr ? 1 : 0); scoredAt = [fw.length ? [[0, fw]] : null]; }
    var end = 0.5;
    parts.forEach(function (p) { end = Math.max(end, p.at + ((meta(p.clip) && meta(p.clip).dur) || 0.6)); });
    var audio = { out: { db: -20 }, dur: Math.round((end + 0.5) * 100) / 100, spatial: 'mono', parts: parts, beds: beds, room: null };
    var lead = C.leadIn(audio, rng, ctx);
    var tparts = parts.filter(function (p) { return p.role === 'target'; });
    var alone = { label: nameOf(target) + ' alone', audio: { out: audio.out, dur: audio.dur, spatial: 'mono', parts: tparts, beds: [], room: null } };
    return {
      id: 'voices-' + C.seedOf(rng).toString(36), ex: 'voices', seed: setting.seed || null,
      setting: setOut, audio: audio,
      question: { prompt: prompt, slots: slots },
      // scored tasks replay the same sound with the words after a miss (1.0.1, plan A5); a meet has nothing to miss
      feedback: { text: fb, replays: task === 'meet' ? [] : [C.withWords(audio), alone] },
      picture: { voices: [{ id: 'v0', role: 'target', az: 0, dist: 1, label: task === 'who' ? '' : nameOf(target) }] },
      meta: { items: [slots[0].answer], voices: [target].concat(others), family: null, probe: false, ctxKey: 'voices', cond: task, task: task,
        cast: [target].concat(task === 'who' ? others : []), newVoice: task === 'meet' ? target : null, line: line ? line.id : null, offsetDb: 0, relaxed: relaxed,
        limited: lim, text: words || null, leadIn: lead, live: liveInfo, stress: false, bed: X.bedLog(beds), yardstick: C.yardstick(setting, ctx),
        levelRank: task === 'find' ? 1 + parts.filter(function (p) { return p.role === 'masker' && p.db > 1e-9; }).length : null,
        maskerWords: task === 'find' ? (spoken || []).map(function (w) { return [w]; }) : [], scoredAt: scoredAt }
    };
  }
  /** The most cast voices a player can meet in this build: every cast voice, since 1.1 rotates the cast (D5: once
      every met voice has been heard ROTATE.heard times, a set may introduce one new voice). The game offers only the
      "know N voices" milestones up to this number (1.0.1, C9). */
  function maxMet() { return castVoices().length; }
  /* D5 (PLAN-v1.1: players meet voices beyond the first six): when the player has met at least as many voices as the
     cast dial shows and every one of them has been heard ROTATE.heard times, a trial meets a new voice with chance
     ROTATE.p, at most one new voice per set. A familiar voice helps against a competing talker without being named
     (Holmes 2018), so the cast keeps growing slowly instead of stopping at six. */
  var ROTATE = { heard: 30, p: 0.1 };
  function rotateDue(rng, ctx, lr, met, allMet, k) {
    if (allMet || met.length < Math.max(2, k) || (ctx && (ctx.tutorial || ctx.yardstick))) return false;
    var m = C.memo(ctx), heard = (lr && lr.state && lr.state.cast) || {};
    if (m.metNew) return false;
    if (!met.every(function (v) { return (heard[v] || 0) >= ROTATE.heard; })) return false;
    if (rng.fork('rotate').next() >= ROTATE.p) return false;
    m.metNew = true;
    return true;
  }
  /** A shared line (vocab.voicesLines) said by every voice of `voices`, with the first voice's clip, or null. */
  function sharedLine(rng, voices) {
    var L = ((ES.data && ES.data.vocab && ES.data.vocab.voicesLines) || []).filter(function (l) {
      return voices.every(function (v) { return (l.voices || []).indexOf(v) >= 0 && X.clipFor(v, 'sentence', l.text); });
    });
    var l = C.pick(rng.fork('line'), L);
    return l ? { id: l.id, text: l.text, clip: X.clipFor(voices[0], 'sentence', l.text) } : null;
  }
  /** The hardest clip length this build can play (the length dial's level index): 'one word' (2) when cast voices
      have single-word clips, else 0, a sentence or phrase at every level (1.0.1, C9). Read by E.limits. */
  function lengthTop() {
    var cache = X.idx().poolCache = X.idx().poolCache || {};
    if (cache['voices:lengthTop'] === undefined) cache['voices:lengthTop'] = castVoices().some(function (v) { return X.kindsOf(v, 'word').length > 0; }) ? 2 : 0;
    return cache['voices:lengthTop'];
  }
  // What a rise in variety from b0 to b1 adds (make(): "find a voice you know in a crowd" trials join from 0.4), for
  // the plateau breaker's text (1.0.1, C9).
  function variety(b0, b1) { return b0 < 0.4 && b1 >= 0.4 ? ['trials where you find a voice you know in a crowd'] : []; }
  function partsEnd(parts) { var e = 0.5; parts.forEach(function (p) { var c = X.clip(p.clip); e = Math.max(e, (+p.at || 0) + ((c && c.dur) || 0.6)); }); return e; }
  I.voices = { make: make, cast: castVoices, nameOf: nameOf, maxMet: maxMet, lengthTop: lengthTop, variety: variety, sharedLine: sharedLine, ROTATE: ROTATE,
    ready: function () { return I.adapt.ready('voices'); } };
})(typeof window !== 'undefined' ? window : globalThis);
