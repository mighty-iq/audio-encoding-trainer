/* Earshot engine — Crowd: follow the call-sign voice among 1–3 others over a background bed; report its word and
   number. Dials: tmr (one other voice: the size of the level difference, either voice louder; more: each other voice
   about −tmr dB re the target), talkers, similar (other sex → same sex 2–6 st apart → similar pitch → near-twin),
   space (headphones only: separation of the others from the target); live dials swell and pace (D9, below).
   Variety (breadth) widens the voice pool, bed kinds, cue types (call sign, voice preview, location) and onset jitter.
   Material: separate name/word/number clips, or whole call-sign phrases ("Daisy, dish, three.") when the build
   has those only (items/adapt.js). Bet: attention control and voice/spatial cue use against informational
   masking; masker variety for generality (R3 §1).
   Small voice pools never make it throw; constraints relax in this order (each recorded in meta.relaxed, and the
   dials report what was delivered): (1) all voices instead of the variety-limited pool, recency and avoid lists
   dropped; (2) masker similarity one level easier at a time (items/data.js maskers); (3) fewer other talkers;
   (4) the number is not asked; (5) one voice only: the other talker is the target's own voice pitch-shifted;
   (6) no other talker at all: the target in babble only, a trial that does not move thresholds.
   1.1 (PLAN-v1.1, CONTRACTS-v1.1 §6, §7 R4): A1 level-rank roving (meta.levelRank, 1 = loudest; meta.levelSign with one
   other voice; the ratio never below 0 dB, the others ±4 dB around it), the always-on floor and D9 swell/pace on every voice of the mix (the cue: floor only), ctx.voices for
   the target, setting.rotate === false keeps the scene unrotated (B2 headphone days), meta.maskerWords, meta.bed. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;

  function wordFor(rng, v, kind, list, exclude) {
    var ex = {}; (exclude || []).forEach(function (w) { ex[C.norm(w)] = 1; });
    for (var t = 0; t < 40 && list.length; t++) {
      var w = list[C.ri(rng, list.length)];
      if (!ex[C.norm(w)] && X.has(v, kind, w)) return w;
    }
    return C.pick(rng, list.filter(function (w) { return !ex[C.norm(w)] && X.has(v, kind, w); }));
  }
  function dialVal(id, i) { var d = E.dialDef('crowd', id); return d.values[Math.max(d.min, Math.min(d.max, Math.round(i)))]; }
  function cap(w) { w = String(w || ''); return w.charAt(0).toUpperCase() + w.slice(1); }
  // a phrase of voice v whose name, word and number all differ from those already used
  function phraseFor(rng, v, used, askNum, twin) {
    // (only phrases whose pack is in now: the other talkers are incidental to the target's packs; items/data.js)
    // twin: the target's own voice as a near-twin says one of its twin-only phrases first (R14: every voice says ONE
    // name in its crossed set, so its call-sign phrases all carry the target's name)
    // (each voice's twin phrases carry two names in turn, so two twins say different names too)
    var okP = X.packTest(), fits = function (p) { return used.n.indexOf(p.name) < 0 && used.w.indexOf(p.word) < 0 && (!askNum || used.k.indexOf(p.number) < 0) && okP(X.clip(p.clip).pack || ''); };
    var tw = twin && I.adapt.twinsBy ? I.adapt.twinsBy(v).filter(fits) : [];
    return C.pick(rng, tw.length ? tw : I.adapt.callsignBy(v).filter(fits));
  }

  // Preview cue (phrase mode): another phrase by the target voice with none of the trial's words; else one whose
  // word and number differ from every talker's (sharing a name only); else none (the cue falls back to the call sign).
  function previewPhrase(rng, v, T, tal) {
    var words = {};
    [T].concat(tal).forEach(function (t) { [t.name, t.word, t.num].forEach(function (w) { words[C.norm(w)] = 1; }); });
    var okP = X.packTest(), fam = I.adapt.familyOf(v);
    if (I.adapt.crossed(v)) {
      // R14: the voice's phrases are one crossed set (each says a word and a number the options hold), so the preview is
      // another clip of that voice — a shared line, else its introduction — that says none of the set's words (only
      // clips whose pack is in: they are incidental here)
      var bad = {}; fam.concat(I.adapt.numbersOf(v)).forEach(function (w) { bad[C.norm(w)] = 1; }); Object.keys(words).forEach(function (w) { bad[w] = 1; });
      var other = X.drawableOf(v, 'sentence', okP).concat(X.drawableOf(v, 'intro', okP)).filter(function (id) { return !C.clipWords(id).some(function (w) { return bad[w]; }); });
      return C.pick(rng, other) || null;
    }
    var cand = I.adapt.callsignBy(v).filter(function (p) { return p.clip !== T.clips[0] && okP(X.clip(p.clip).pack || ''); });
    var strict = cand.filter(function (p) { return !p.words.some(function (w) { return words[w]; }); });
    var loose = cand.filter(function (p) { return !words[p.word] && !words[p.number]; });
    var p = C.pick(rng, strict.length ? strict : loose);
    return p ? p.clip : null;
  }

  function make(rng, setting, ctx) {
    ctx = ctx || {};
    var V = (ES.data && ES.data.vocab) || {}, breadth = C.breadthOf(setting, ctx), A = I.adapt, phrase = A.phraseMode();
    var dials = JSON.parse(JSON.stringify(setting.dials || {}));
    var tmr = typeof dials.tmr === 'number' ? dials.tmr : 6, nMask = dialVal('talkers', dials.talkers || 0), simLevel = Math.round(dials.similar || 0);
    var hp = !!ctx.headphones && dials.space !== undefined && dials.space !== null;
    var has3 = function (v) { return phrase ? A.callsignBy(v).length > 0 : (X.kindsOf(v, 'name').length && X.kindsOf(v, 'word').length && X.kindsOf(v, 'number').length); };
    var relaxed = [], allVoices = X.voicePool({ filter: function (vo, v) { return has3(v); } });
    var pool = X.voicePool({ filter: function (vo, v) { return has3(v); }, breadth: breadth, order: ctx.playerSeed || 'p', minN: phrase ? 4 : 6, avoid: ctx.avoidVoices });
    if (pool.length < 2) { pool = allVoices.slice(); relaxed.push('all voices'); }
    if (!pool.length) throw new Error('crowd: no voice material in this build');
    var recent = C.recentOf(ctx), tPool = pool.filter(function (v) { return recent.indexOf(v) < 0; });
    // phrase builds: the word first, uniformly among the call-sign words of the pool, then a voice of the pool that
    // says it, so no word is the answer more often than another, as foils are drawn (review ST-03)
    // the target from ctx.voices when the controller names talkers (listen-only blocks, B2 talker blocking)
    var vPool = C.narrow([tPool.length ? tPool : pool, pool, allVoices], ctx, relaxed), byWord = {}, tPick = null;
    // R14 cohorts can be small (cohort B ships five voices): the target is a voice whose cohort can supply the planned
    // talkers of the planned kind (other sex at level 0, same sex above it; at level 3 two of them are near-twins), so a
    // trial never falls back to a voice of the wrong sex (solver: B10 and the level rules); else as before
    if (phrase && A.cohortOf) {
      var cohAll = {};
      allVoices.forEach(function (v) { var c = A.cohortOf(v); if (c) (cohAll[c] = cohAll[c] || []).push(v); });
      var fits = function (v) {
        var c = A.cohortOf(v);
        if (!c) return true;
        var sx = X.voice(v).sex, others = cohAll[c].filter(function (o) { return o !== v; });
        var same = others.filter(function (o) { return X.voice(o).sex === sx; }).length;
        return simLevel <= 0 ? others.length - same >= nMask : same >= (simLevel >= 3 ? nMask - 2 : nMask);
      };
      // B10: at level 1 the others are 2–6 semitones away too where the cohort has enough such voices for the target
      var inBand = function (v) {
        var c = A.cohortOf(v), tv = X.voice(v);
        if (!c) return true;
        return cohAll[c].filter(function (o) { return o !== v && X.voice(o).sex === tv.sex && X.bandDist(X.semis(X.voice(o).f0, tv.f0)) === 0; }).length >= nMask;
      };
      // 1.3 (flow.example): the same voice at any setting, so one whose cohort can supply three talkers of either kind
      var company = function (v) {
        var c = A.cohortOf(v), sx = X.voice(v).sex, o = c ? cohAll[c].filter(function (x) { return x !== v; }) : allVoices.filter(function (x) { return x !== v; });
        var same = o.filter(function (x) { return X.voice(x).sex === sx; }).length;
        return Math.min(3, same, o.length - same);
      };
      if (ctx.itemSeed) { var most = Math.max.apply(null, allVoices.map(company)); vPool = allVoices.filter(function (v) { return company(v) === most; }); }
      var vFit = ctx.itemSeed ? [] : vPool.filter(fits), vBand = simLevel === 1 ? vFit.filter(inBand) : [];
      if (vBand.length) vPool = vBand;
      else if (vFit.length) vPool = vFit;
    }
    if (phrase) {
      vPool.forEach(function (v) { A.callsignBy(v).forEach(function (p) { (byWord[C.norm(p.word)] = byWord[C.norm(p.word)] || []).push(p); }); });
      var wKeys = Object.keys(byWord);
      // R14 (CONTRACTS-v1.1 §7): uniformly among that word's phrases (a voice says every word of its family with every
      // number of its set), never "least recently heard": a rotation inside a crossed set would tell the answer by
      // what has not come up for a while
      var ir = C.itemRng(rng);
      if (wKeys.length) tPick = C.pick(ir, byWord[wKeys[C.ri(ir, wKeys.length)]]);
    }
    var target = tPick ? tPick.voice : C.pick(rng, vPool);
    var names = X.pool('name', V.names || [], 2), nouns = X.pool('word', V.nouns || [], 2), nums = X.pool('number', V.numbers || [], 2);
    var pc = X.idx().poolCache = X.idx().poolCache || {};
    // foils follow the answers reachable with this voice pool (the target's own filter; review ST-03)
    var csAll = phrase ? A.callsign() : null, csR = phrase ? X.reach('crowd:cs', csAll, pool, function (p) { return [p.clip]; }) : null;
    var dist = phrase ? [X.slotDist('crowd:w', csR, csAll, function (p) { return p.word; }), X.slotDist('crowd:n', csR, csAll, function (p) { return p.number; })] : null;
    // a slot is asked only when this build has at least three different answers for it
    var askNum = !dist || dist[1].support.length >= 3;
    var used = { n: [], w: [], k: [] }, tal = [], T;
    if (phrase) {
      var tp = tPick || C.pick(rng, A.callsignBy(target));
      T = { v: target, name: tp.name, word: tp.word, num: tp.number, clips: [tp.clip], text: tp.text };
    } else {
      var tn = wordFor(rng, target, 'name', names), tw = wordFor(rng, target, 'word', nouns), tk = wordFor(rng, target, 'number', nums);
      T = { v: target, name: tn, word: tw, num: tk, clips: [X.clipFor(target, 'name', tn), X.clipFor(target, 'word', tw), X.clipFor(target, 'number', tk)], text: cap(tn) + ', ' + tw + ', ' + tk + '.' };
    }
    used.n.push(T.name); used.w.push(T.word); used.k.push(T.num);
    // maskers from the player's pool first (their words then follow the answer mix of the foils; review ST-03),
    // every voice only when the pool lacks the wanted kind
    // R14: the other talkers come from the target's cohort (the voices that say the same rhyme family and numbers), so
    // their words are among the answers this call sign has had and memory cannot tell them from the target's word
    var coh = phrase ? A.cohortOf(target) : '', sameCoh = phrase && coh ? function (v) { return A.cohortOf(v) === coh; } : null;
    var mk = X.maskers(rng, target, simLevel, nMask, pool, sameCoh, allVoices);
    dials.similar = mk.level;
    var twinLost = false, tv0 = X.voice(target);
    mk.list.forEach(function (m) {
      var e;
      if (phrase) {
        var taken = tal.some(function (t) { return t.v === m.v && !t.fx && !m.fx; });
        var p = taken ? null : phraseFor(rng, m.v, used, askNum, !!m.fx), mv = m.v, fx = m.fx;
        if (!p) {
          // another voice of the same kind (same sex from level 1 up, other sex at level 0)
          if (fx) twinLost = true;
          var alt = C.shuffle(rng, allVoices.filter(function (v) { return v !== target && (!sameCoh || sameCoh(v)) && !tal.some(function (t) { return t.v === v; }) && !mk.list.some(function (o) { return o.v === v && o !== m; }) && ((X.voice(v).sex === tv0.sex) === (mk.level >= 1)); }));
          // B10: at the same-sex level the stand-in is 2–6 semitones away too when one is (nearest to that band first)
          if (mk.level === 1) { var bd = function (v) { return X.bandDist(X.semis(X.voice(v).f0, tv0.f0)); }; alt.sort(function (a, b) { return bd(a) - bd(b); }); }
          for (var q = 0; q < alt.length && !p; q++) { p = phraseFor(rng, alt[q], used, askNum); if (p) { mv = alt[q]; fx = null; } }
          if (!p) return;
        }
        e = { v: mv, fx: fx, name: p.name, word: p.word, num: p.number, clips: [p.clip] };
      }
      else {
        var n = wordFor(rng, m.v, 'name', names, used.n), w = wordFor(rng, m.v, 'word', nouns, used.w), k = wordFor(rng, m.v, 'number', nums, used.k);
        if (!n || !w || !k) return;
        e = { v: m.v, fx: m.fx, name: n, word: w, num: k, clips: [X.clipFor(m.v, 'name', n), X.clipFor(m.v, 'word', w), X.clipFor(m.v, 'number', k)] };
      }
      used.n.push(e.name); used.w.push(e.word); used.k.push(e.num); tal.push(e);
    });
    if (twinLost && !tal.some(function (t) { return t.v === target; })) dials.similar = Math.min(dials.similar, 2);
    if (!tal.length) {
      // (5) the target's own voice, pitch-shifted, saying something else
      var tw0 = null;
      if (phrase) { var tp2 = phraseFor(rng, target, used, askNum); if (tp2) tw0 = { name: tp2.name, word: tp2.word, num: tp2.number, clips: [tp2.clip] }; }
      else { var n2 = wordFor(rng, target, 'name', names, used.n), w2 = wordFor(rng, target, 'word', nouns, used.w), k2 = wordFor(rng, target, 'number', nums, used.k);
        if (n2 && w2 && k2) tw0 = { name: n2, word: w2, num: k2, clips: [X.clipFor(target, 'name', n2), X.clipFor(target, 'word', w2), X.clipFor(target, 'number', k2)] }; }
      if (tw0) { tw0.v = target; tw0.fx = [{ type: 'resample', ratio: X.twinRatio(rng, 0) }]; tal.push(tw0); dials.similar = 3; relaxed.push('near-twin (one voice)'); }
      else relaxed.push('no other talker');
    }
    if (tal.length && tal.length < nMask) { dials.talkers = Math.max(0, tal.length - 1); relaxed.push('fewer talkers'); }
    if (!askNum) relaxed.push('number not asked');
    // Never below 0 dB, for any number of other voices: with one the dial is the size of the level difference (1.1 A1
    // draws which voice is louder, below); with two or three the ratio stops at 0 dB and the others spread ±4 dB around
    // it (lead ruling R4, CONTRACTS-v1.1 §7). The dials report the delivered value, so the learner and every
    // prediction use it; meta.limited keeps the planned value.
    var limited = null;
    if (tmr < 0) { limited = { tmr: tmr }; tmr = 0; dials.tmr = 0; }
    // 1.1 A1 level roving (PLAN-v1.1 A1; Brungart 2001 Fig. 7, R10 §1: with the louder voice drawn at random, accuracy
    // rose with the size of the difference, so "follow the quieter voice" wins nothing): one other voice is louder or
    // quieter by tmr at 50/50; two or three sit each within ±4 dB of −tmr, drawn per trial. The target's rank among the
    // voices (1 = loudest; ties count as not louder) goes to the model as a trial feature.
    // Tutorials keep the voice to follow the louder one (their captions say the other voice is quieter: js/ex/crowd.js).
    var lvr = rng.fork('level'), levelSign = null;
    if (tal.length === 1) { levelSign = tmr > 0 ? (ctx.tutorial || lvr.next() < 0.5 ? 1 : -1) : 0; tal[0].db = levelSign ? -levelSign * tmr : 0; }
    else tal.forEach(function (m) { m.db = Math.round((-tmr + (lvr.next() * 8 - 4)) * 10) / 10; });
    var levelRank = 1 + tal.filter(function (m) { return m.db > 1e-9; }).length;
    var sep = hp ? dialVal('space', dials.space) : 0, cue = 'callsign';
    if (breadth >= 0.5 && C.chance(rng, 0.2)) cue = 'preview';
    if (hp && sep >= 15 && breadth >= 0.4 && C.chance(rng, 0.15)) cue = 'location';
    var meta = X.clip, gap = 0.12, t0 = 0.45, parts = [];
    var cueWords = [];
    if (cue === 'preview') {
      // the cue is another phrase by the target voice that says none of the trial's words (else it would give away
      // the answer unmasked or put a word in the target voice that the options call another voice's); relaxed:
      // a different word and number from every talker's; its words are never options
      var pv = phrase ? previewPhrase(rng, target, T, tal) : X.clipFor(target, 'name', T.name);
      if (pv && phrase) cueWords = (X.clip(pv).words || []).map(C.norm);
      if (pv) { parts.push({ clip: pv, at: 0.25, db: 0, role: 'cue' }); t0 = 0.25 + ((meta(pv) && meta(pv).dur) || 0.5) + 0.7; } else cue = 'callsign';
    }
    // B2 headphone days: setting.rotate === false keeps the scene unrotated (requests 2026-12-03 15:31)
    var rot = hp && breadth >= 0.5 && setting.rotate !== false ? Math.round(rng.next() * 60 - 30) : 0, tAz = hp ? rot : 0;
    // A6 uncertainty (PLAN-v1.1 A6; Kidd 2005, R9 §2.3: not knowing when costs points): once Crowd's runs are random, the
    // call sign comes 0.5–1 s late in 10 % of trials (answers.js P), so the first voice is not always the one to follow
    var AP = E.answers && E.answers.P, lateR = rng.fork('late');
    var late = AP && setting.stage === 'random' && !ctx.tutorial && lateR.next() < AP.lateP ? Math.round((AP.lateMin + (AP.lateMax - AP.lateMin) * lateR.next()) * 100) / 100 : 0;
    var seqT = C.sequence(T.clips, meta, t0 + late, gap, { db: 0, role: 'target' }), tIdx = [];
    seqT.parts.forEach(function (p) { if (hp) p.az = tAz; tIdx.push(parts.length); parts.push(p); });
    var end = seqT.end, jit = Math.min(0.25, 0.25 * breadth);
    tal.forEach(function (m, i) {
      var start = t0 + (jit ? (rng.next() * 2 - 1) * jit : 0), az = hp ? (rot + (i % 2 ? -1 : 1) * sep * (i === 2 ? 0.5 : 1)) : undefined;
      m.az = az;
      var sq = C.sequence(m.clips, meta, Math.max(0.15, start), gap, { db: m.db, role: 'masker' });
      sq.parts.forEach(function (p) { if (m.fx) p.fx = m.fx; if (hp) p.az = az; parts.push(p); });
      end = Math.max(end, sq.end);
    });
    // the bed: with one other voice 10 dB under the quieter of the two (the same scene whichever voice is the target;
    // 1.0's rule when the target is the louder), with more 10 dB under the planned level of the others (as in 1.0)
    var bedDb = tal.length === 1 ? Math.min(0, tal[0].db) - 10 : -tmr - 10, bk = breadth < 0.3 ? ['babble'] : breadth < 0.6 ? ['babble', 'cafe', 'hum'] : ['babble', 'cafe', 'party', 'hum', 'street'];
    var beds = [X.bedSpec(rng, bk, { avoid: [target].concat(tal.map(function (m) { return m.v; })), talkers: X.bedTalkers(rng, breadth), db: bedDb, ctx: ctx, secs: end + 1 }) || { kind: 'ssn', db: bedDb }];
    var room = null;
    if (breadth >= 0.6 && C.chance(rng, 0.3)) {
      room = X.room(rng, 0.3 + Math.round(rng.next() * 2) / 10, 1.5);
      parts.forEach(function (p) { p.room = true; }); beds.forEach(function (bb) { bb.room = true; });
    }
    // D9 + A1 floor: every voice of the mix moves alike (a dip or a lean sits on a keyword: the word and the number
    // of a call-sign phrase, the word or number clip itself); the cue gets the floor only
    var L = C.liveFor('crowd', setting, ctx, dials);
    ['swell', 'pace'].forEach(function (k) { if (typeof dials[k] === 'number') dials[k] = L.levels[k] || 0; });
    var keys = function (p) { var c = meta(p.clip); return !c ? null : c.kind === 'phrase' ? (askNum ? [1, 2] : [1]) : c.kind === 'name' ? null : [0]; };
    var liveInfo = C.applyLive(parts, L, rng, { keys: keys });
    var targetParts = tIdx.map(function (i) { return JSON.parse(JSON.stringify(parts[i])); });
    var audio = { out: { db: -20 }, dur: Math.round((end + 0.6) * 100) / 100, spatial: hp ? 'hrtf' : 'mono', parts: parts, beds: beds, room: room };
    var lead = C.leadIn(audio, rng, ctx);
    var side = tAz < -10 ? 'on your left' : tAz > 10 ? 'on your right' : 'in front of you', CS = cap(T.name);
    var prompt = cue === 'preview' ? 'What did the voice you heard first say next?' : cue === 'location' ? 'What did the voice ' + side + ' say?' : 'What did ' + CS + ' say?';
    // 1.2 A4 retro-cue (scene.js; R20 V7): the call sign to report is shown only after the sound, so every voice must be
    // followed; question.retro holds the real question for the screen to show then
    var retro = !!(ctx.template && ctx.template.retro) && cue === 'callsign' && !ctx.tutorial ? { prompt: prompt, callSign: CS } : null;
    if (retro) prompt = 'Follow every voice: who to report comes after the sound.';
    // foils uniform over the reachable words and numbers, as the answer word is (no frequency weighting)
    var uni = function (S) { return function (r) { return S[C.ri(r, S.length)]; }; };
    // R14 (a): the answers the call sign has had with the rest of this phrase (same voice, name and other slot)
    var tp0 = phrase ? A.callsignBy(target).filter(function (p) { return p.clip === T.clips[0]; })[0] : null;
    var cueOf = function (ki) { return tp0 ? X.cueAnswers('crowd', csAll, function () { return [1, 2]; }, function (p) { return [p.voice]; }, tp0, ki, target) : null; };
    var s1 = C.slot(rng, { label: 'Word', answer: T.word, spoken: tal.map(function (m) { return m.word; }), pool: dist ? dist[0].support : nouns, draw: dist ? uni(dist[0].support) : undefined, neighbours: X.neighbours, avoid: cueWords, cue: cueOf(0) });
    var s2 = C.slot(rng, { label: 'Number', answer: T.num, spoken: tal.map(function (m) { return m.num; }), pool: dist ? dist[1].support : nums, draw: dist ? uni(dist[1].support) : undefined, neighbours: X.neighbours, avoid: cueWords, type: 'number', cue: cueOf(1) });
    var others = tal.map(function (m) { return '“' + m.word + ', ' + m.num + '”'; }).join(' and '), said = { v0: [T.name, T.word, T.num] };
    tal.forEach(function (m, i) { said['v' + (i + 1)] = [m.name, m.word, m.num]; });
    var offs = targetParts.map(function (p) { var c = meta(p.clip); return (c && c.diff) || 0; });
    var offsetDb = Math.round((offs.reduce(function (a, x) { return a + x; }, 0) / Math.max(1, offs.length)) * 100) / 100;
    // where each slot's answer is said (part, word indices), for meta.offsets after the render (C.annotate)
    var at = function (w, k) {
      for (var j = 0; j < tIdx.length; j++) { var c = meta(parts[tIdx[j]].clip); if (c && c.kind === 'phrase') return [[tIdx[j], [k]]]; if (c && C.norm(c.text) === C.norm(w)) return [[tIdx[j], [0]]]; }
      return null;
    };
    var scoredAt = askNum ? [at(T.word, 1), at(T.num, 2)] : [at(T.word, 1)];
    C.remember(ctx, target, null);
    var ctxKey = E.lrOf(ctx.learner).ctxKey('crowd', hp);
    // pitch gap of every other voice to the target, in semitones (+ = higher), from the voices' median F0 and any
    // near-twin shift; meta.f0gap = the closest one (1.0.1, plan B10 interim: R10 §2 asks for it in every trial)
    var f0t = X.f0Of(target, null), raw = tal.map(function (m) {
      var f = X.f0Of(m.v, m.fx);
      return f0t && f ? 12 * Math.log(f / f0t) / Math.LN2 : null;
    }), f0gap = null;
    raw.forEach(function (g) { if (g !== null && (f0gap === null || Math.abs(g) < Math.abs(f0gap))) f0gap = g; });
    var r2 = function (g) { return g === null ? null : Math.round(g * 100) / 100; }, gaps = raw.map(r2);
    f0gap = r2(f0gap);
    if (L.limited) limited = Object.assign(limited || {}, L.limited);
    var alone = { out: audio.out, dur: audio.dur, spatial: audio.spatial, parts: targetParts, beds: [], room: room };
    return {
      id: 'crowd-' + C.seedOf(rng).toString(36), ex: 'crowd', seed: setting.seed || null,
      setting: { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup, noUpdate: !tal.length || undefined, live: C.liveSetting(L) },
      audio: audio,
      question: retro ? { prompt: prompt, slots: askNum ? [s1, s2] : [s1], retro: retro } : { prompt: prompt, slots: askNum ? [s1, s2] : [s1] },
      // after a miss the shell replays the same mix with these words on screen (1.0.1, plan A5); 1.0's "The mix
      // again" was that same sound, so the with-words replay takes its place
      feedback: { text: (cue === 'callsign' ? CS : 'The voice you followed') + ' said “' + T.word + ', ' + T.num + '”. ' + (others ? 'The others said ' + others + '.' : ''),
        replays: [C.withWords(audio), { label: 'The voice you follow, alone', audio: alone }] },
      picture: { voices: [{ id: 'v0', role: 'target', az: tAz, dist: 1, label: cue === 'callsign' ? CS : '' }].concat(tal.map(function (m, i) {
        return { id: 'v' + (i + 1), role: 'other', az: hp ? m.az : 0, dist: 1, label: '' }; })), reveal: cue === 'location' },
      meta: { items: [T.name, T.word, T.num], voices: [target].concat(tal.map(function (m) { return m.v; })), family: null, probe: false,
        cue: cue, ctxKey: ctxKey, cond: hp ? 'hp' : 'base', offsetDb: offsetDb, text: T.text, callSign: CS, said: said, phrase: phrase, relaxed: relaxed,
        limited: limited, f0gap: f0gap, leadIn: lead, late: late || undefined, levelRank: levelRank, levelSign: levelSign, scoredAt: scoredAt, live: liveInfo, stress: L.stress,
        bed: X.bedLog(beds), maskerWords: tal.map(function (m) { return [m.name, m.word, m.num]; }), yardstick: C.yardstick(setting, ctx),
        maskers: tal.map(function (m, i) { return { voice: m.v, name: m.name, word: m.word, num: m.num, near: !!m.fx, f0gap: gaps[i], db: m.db }; }) }
    };
  }
  // Listen-only exposure (between sets): the target alone, then in the mix, with its words on screen.
  function exposure(rng, setting, ctx) {
    var t = make(rng, setting, ctx), alone = C.replayOf(t, /alone/i);
    return [{ text: t.feedback.text, audio: alone ? alone.audio : t.audio }, { text: t.feedback.text, audio: t.audio }];
  }
  // What a rise in variety from b0 to b1 adds here, in words, from the thresholds in make() (the voice pool; café
  // and hum beds from 0.3; the voice-preview cue from 0.5; party and street beds and rooms from 0.6). The plateau
  // breaker names these and is not used when the list is empty (1.0.1, C9).
  function variety(b0, b1) {
    var A = I.adapt, phrase = A.phraseMode(), out = [], up = function (t) { return b0 < t && b1 >= t; };
    var has3 = function (vo, v) { return phrase ? A.callsignBy(v).length > 0 : !!(X.kindsOf(v, 'name').length && X.kindsOf(v, 'word').length && X.kindsOf(v, 'number').length); };
    if (X.poolGrows(has3, phrase ? 4 : 6, b0, b1)) out.push('more voices');
    if (up(0.3) && X.hasBeds(['cafe', 'hum'])) out.push('backgrounds of café noise and hum');
    if (up(0.5)) out.push('a preview of the voice in place of its call sign in some trials');
    if (up(0.6) && X.hasBeds(['party', 'street'])) out.push('backgrounds of party and street noise');
    if (up(0.6)) out.push('an echoing room in some trials');
    return out;
  }
  I.crowd = { make: make, exposure: exposure, variety: variety, ready: function () { return I.adapt.ready('crowd'); } };
})(typeof window !== 'undefined' ? window : globalThis);
