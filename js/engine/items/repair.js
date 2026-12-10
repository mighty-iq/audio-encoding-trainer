/* Earshot engine — Repair: a sentence in which one word is lost under a noise burst or a gap, while the rest of
   the sentence may be broken up by periodic gating; choose the lost word. Dials: gap (share of the word lost),
   context (sentence predictability), gate (how much of the sentence survives), fill (noise-filled gaps help
   restoration; silence is hardest: Benard & Başkent 2013). Variety: more voices. The lost word was the last word
   of every item in the 1.0 material (R0 C4); the R14 frames (fix round 3) put it before the end in 92 of 312
   sentences (23 frames), so at low variety the position filter below keeps the gap late and from 0.4 the clue can
   come after it (hasLaterWords(): true in this build; the texts follow it).
   Feedback: the broken sentence again with its words (first replay, after every miss: 1.0.1, plan A5), and the
   whole sentence. Bet: a general strategy (hold the sentence, then repair it) plus dip listening (R3 §4, §6).
   1.1 (PLAN-v1.1 B5, D9, A1; CONTRACTS-v1.1 §6): the fill ladder goes on past silence: the voice fades out into the
   gap (a 12-dB trail, or a dip when words follow the lost one; R13 §7.3 "the word fades out"), then a second word of
   the sentence is lost too (less context to repair from; it is not asked), then babble at +6 dB behind it all. The
   always-on floor on the voice, the talker from ctx.voices when named; meta.lost2, meta.scoredAt. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;

  function val(id, i) { var d = E.dialDef('repair', id); return d.values[Math.max(d.min, Math.min(d.max, Math.round(i)))]; }
  var PRED = ['hi', 'mid', 'lo'];
  // words a second lost word avoids when the sentence has a content word to lose instead
  var FUNCTION_WORDS = {};
  ('the and but for with was were are his her its our you your they she him them this that these those from into onto over ' +
    'not has had have will would could should can may might must did does been being than then there their what when where ' +
    'which who whom why how all any some very just only also about after before under').split(' ').forEach(function (w) { FUNCTION_WORDS[w] = 1; });
  // Sound-alikes per word: the items' authored ones (both ways) plus the vocab neighbours. They are options only
  // when they are answers reachable in the same pool (review ST-02): a sound-alike that is never an answer would be
  // the one option never seen as right, and authored sound-alikes of the answer alone made it the phonetic centre.
  function soundAlikes() {
    var cache = X.idx().poolCache = X.idx().poolCache || {};
    if (cache['repair:sa']) return cache['repair:sa'];
    var m = {};
    I.adapt.repairItems().forEach(function (it) {
      var k = C.norm(it.words[it.key]);
      (it.foils || []).forEach(function (f) { var b = C.norm(f); if (!b || b === k) return; (m[k] = m[k] || {})[b] = 1; (m[b] = m[b] || {})[k] = 1; });
    });
    cache['repair:sa'] = m;
    return m;
  }
  function neighboursOf(w) { var m = soundAlikes()[C.norm(w)], a = X.neighbours(w); return m ? C.uniq(a.concat(Object.keys(m))) : a; }

  /* The lost stretch [t0, t1] of word k in clip c at gap share g (as make() masks it): the middle g of the word; a full
     gap starts up to 60 ms before the word's timed onset, never reaching into the word before. */
  function stretchOf(c, k, g) {
    var q = c && c.wt && c.wt[k]; if (!q) return null;
    var w0 = q[0], w1 = q[1], lost = (w1 - w0) * g, t0 = w0 + (w1 - w0 - lost) / 2, t1 = t0 + lost;
    var prevEnd = k > 0 && c.wt[k - 1] ? c.wt[k - 1][1] : 0;
    if (g >= 0.999) t0 = Math.min(w0, Math.max(prevEnd + 0.005, w0 - 0.06, 0));
    return t1 - t0;
  }
  /* B-03: the longest lost stretch among the sentences that share this frame (the same words apart from the lost one,
     at the same place) in the hit's voice: the gap every ending of the frame gets. */
  function siblingStretch(all, hit, g) {
    var fk = function (it) { var w = it.words.map(C.norm); w[it.key] = '_'; return it.key + ':' + w.join(' '); }, key = fk(hit.item), x = X.idx(), best = 0;
    all.forEach(function (it) {
      if (it.key !== hit.item.key || it.words.length !== hit.item.words.length || fk(it) !== key) return;
      I.adapt.clipsOf(it).forEach(function (id) { var c = x.man[id]; if (!c || c.voice !== hit.voice) return; var s = stretchOf(c, it.key, g); if (s > best) best = s; });
    });
    return best;
  }
  function make(rng, setting, ctx) {
    ctx = ctx || {};
    var V = (ES.data && ES.data.vocab) || {}, breadth = C.breadthOf(setting, ctx);
    var dials = JSON.parse(JSON.stringify(setting.dials || {}));
    var g = val('gap', dials.gap || 0), pred = val('context', dials.context || 0), gate = val('gate', dials.gate || 0), fill = val('fill', dials.fill || 0);
    // Relaxation (meta.relaxed): (1) all voices with material; (2) the build's call-sign phrases with word times,
    // losing their word (little context: recorded as context level 'lo').
    var A = I.adapt, all = A.repairItems().filter(function (it) { return it.key >= 0 && it.words && it.words[it.key]; }), withMat = {}, relaxed = [];
    var timed = function (list) { return list.filter(function (it) { return A.clipsOf(it).some(function (id) { var c = X.clip(id); return c.wt && c.wt[it.key]; }); }); };
    if (!timed(all).length) {
      all = A.fallbackItems().map(function (it) { return { id: it.id, text: it.text, words: it.words, key: it.keys[0], pred: 'lo', alts: [], foils: null, kind: it.kind }; });
      relaxed.push('call-sign phrases');
    }
    A.voicesWith(all).forEach(function (v) { withMat[v] = 1; });
    var answers = X.keyPool('repair', all, function (it) { return [it.words[it.key]].concat(it.alts || []); });
    var pool = X.voicePool({ filter: function (vo, v) { return withMat[v]; }, breadth: breadth, order: ctx.playerSeed || 'p', minN: 4, avoid: ctx.avoidVoices });
    var want = PRED.indexOf(pred), cand = [];
    for (var off = 0; off < 3 && !cand.length; off++) {
      cand = all.filter(function (it) { return Math.abs(PRED.indexOf(it.pred) - want) === off; });
      // low variety: lost word near the end (context before it); later both positions, where the build has both
      if (breadth < 0.4) { var late = cand.filter(function (it) { return it.key >= it.words.length / 2; }); if (late.length) cand = late; }
    }
    var withTimes = cand.filter(function (it) { return true; });
    var hit = null, tries = 0, vp = C.narrow([pool, Object.keys(withMat)], ctx, relaxed);
    while (!hit && tries++ < 6) {
      // R14 (CONTRACTS-v1.1 §7): uniformly among the sentences of the allowed voices (each frame is said with four endings by
      // one voice; no "least recently heard" rotation inside a frame, which would tell the ending by elimination)
      var h = X.itemVoice(rng, withTimes, 'any', vp, C.recentOf(ctx));
      if (h && X.clip(h.clip).wt && X.clip(h.clip).wt[h.item.key]) hit = h;
      else if (h) withTimes = withTimes.filter(function (it) { return it !== h.item; });
      if (!withTimes.length) break;
    }
    if (!hit) { var hb = X.itemVoice(rng, timed(cand.length ? cand : all), 'any', Object.keys(withMat), []); if (hb && X.clip(hb.clip).wt && X.clip(hb.clip).wt[hb.item.key]) { hit = hb; relaxed.push('all voices'); } }
    if (!hit) throw new Error('repair: no timed speech in this build');
    dials.context = PRED.indexOf(hit.item.pred) >= 0 ? PRED.indexOf(hit.item.pred) : dials.context;
    var c = X.clip(hit.clip), wt = c.wt[hit.item.key], w0 = wt[0], w1 = wt[1], lost = (w1 - w0) * g;
    var t0 = w0 + (w1 - w0 - lost) / 2, t1 = t0 + lost;
    // a full gap starts 60 ms before the word's timed onset (an onset fragment survived on some clips; review
    // ST-11), never reaching into the word before
    var prevEnd = hit.item.key > 0 && c.wt[hit.item.key - 1] ? c.wt[hit.item.key - 1][1] : 0;
    if (g >= 0.999) t0 = Math.min(w0, Math.max(prevEnd + 0.005, w0 - 0.06, 0));
    var fx = [{ type: 'mask', t0: Math.round(t0 * 1000) / 1000, t1: Math.round(t1 * 1000) / 1000, fill: fill.fill, db: fill.db !== undefined ? fill.db : null }];
    // B-03: the masked stretch lasts as long as the longest this frame's endings would have in this voice (the mask's
    // `span`: the renderer inserts the difference and moves the words after it, js/audio/render-prep.js), so its length
    // no longer tells which ending was said to a player who remembers every ending's length (S11b-03)
    var longest = siblingStretch(all, hit, g);
    if (longest > fx[0].t1 - fx[0].t0 + 0.0005) fx[0].span = Math.round(longest * 1000) / 1000;
    if (gate.rate > 0) fx.push({ type: 'gate', rateHz: gate.rate, duty: gate.duty, fill: fill.fill === 'noise' ? 'noise' : 'silence' });
    // B5: a second word lost as well (the key's mask stays the first mask), a content word at least one word away
    var lost2 = null;
    if (fill.lost2) {
      var lr = rng.fork('lost2'), kk = hit.item.key, ws = hit.item.words, cand2 = [];
      var ok2 = function (i, gapW, content) { var w = C.norm(ws[i]); return Math.abs(i - kk) >= gapW && w.length >= 3 && !!c.wt[i] && w !== C.norm(ws[kk]) && (!content || !FUNCTION_WORDS[w]); };
      [[2, true], [1, true], [2, false], [1, false]].forEach(function (o) { if (!cand2.length) cand2 = ws.map(function (w, i) { return i; }).filter(function (i) { return ok2(i, o[0], o[1]); }); });
      var i2 = C.pick(lr, cand2);
      if (i2 !== undefined) {
        var a2 = c.wt[i2][0], b2 = c.wt[i2][1], pe = i2 > 0 && c.wt[i2 - 1] ? c.wt[i2 - 1][1] : 0, ns = c.wt[i2 + 1] ? c.wt[i2 + 1][0] : b2 + 0.02;
        // the whole word, and up to 20 ms around it where the neighbours leave room (word times may touch)
        var u0 = Math.min(a2, Math.max(pe + 0.005, a2 - 0.02, 0)), u1 = Math.max(b2, Math.min(ns - 0.005, b2 + 0.02));
        fx.push({ type: 'mask', t0: Math.round(u0 * 1000) / 1000, t1: Math.round(u1 * 1000) / 1000, fill: 'silence', db: null });
        lost2 = { index: i2, word: ws[i2] };
      } else relaxed.push('one word lost');
    }
    var part = { clip: hit.clip, at: 0.35, db: 0, role: 'target', fx: fx };
    var beds = [];
    if (typeof fill.snr === 'number') beds.push(X.bedSpec(rng.fork('bed'), ['babble'], { avoid: [hit.voice], talkers: 6, db: -fill.snr }) || { kind: 'ssn', db: -fill.snr });
    var audio = { out: { db: -20 }, dur: Math.round((0.35 + (c.dur || 2) + 0.5) * 100) / 100, spatial: 'mono', parts: [part], beds: beds, room: null };
    var lead = C.leadIn(audio, rng, ctx);
    // A1 floor; D9 "the word fades out": the voice trails off into the gap (a dip when words follow the lost one)
    var L = C.liveFor('repair', setting, ctx, dials), liveInfo = C.applyLive(audio.parts, L, rng, {});
    var keyMid = Math.round((w0 + w1) / 2 * 1000) / 1000, last = hit.item.key === hit.item.words.length - 1;
    if (fill.fade) {
      part.live = part.live || {};
      part.live.swell = last ? { range: fill.fade, shape: 'trail' } : { range: fill.fade, shape: 'dip', at: keyMid };
      liveInfo = liveInfo || { floor: null, swell: null, pace: null, parts: [] };
      liveInfo.fade = { range: fill.fade, shape: part.live.swell.shape, at: last ? null : keyMid };
    }
    var clearPart = { clip: hit.clip, at: 0.35, db: 0, role: 'target' }, lc = C.liveCopy(part.live, true);
    if (lc) clearPart.live = lc;
    var clear = { out: audio.out, dur: audio.dur, spatial: 'mono', parts: [clearPart], beds: [], room: null };
    // options: the answers of the same candidate list (same level, same variety filter) reachable with this voice
    // pool, as the answer was (review ST-03); sound-alike pairs only among them (see soundAlikes)
    var key = hit.item.words[hit.item.key], lvlItems = cand.filter(function (it) { return it.pred === hit.item.pred; });
    var nm = 'repair:' + hit.item.pred + ':' + (breadth < 0.4 ? 'late' : 'any');
    var R = relaxed.indexOf('all voices') < 0 ? X.reach(nm, lvlItems, pool) : lvlItems;
    var dist = X.slotDist(nm + (R === lvlItems ? ':all' : ''), R, lvlItems, function (it) { return C.norm(it.words[it.key]); });
    // R14 (a): first the endings this frame has had in this voice (its crossed set: four that fit a class-constrained
    // frame, four rhymes in a neutral one); the other words of the sentence are never options
    var vOf = function (it) { if (it.voice) return [it.voice]; var x = X.idx(); return I.adapt.clipsOf(it).map(function (id) { return x.man[id].voice; }); };
    var cueSet = X.cueAnswers('repair', all, function (it) { return [it.key]; }, vOf, hit.item, 0, hit.voice);
    var s1 = C.slot(rng, { label: 'Lost word', answer: key, pool: dist.support, draw: dist.draw, freq: dist.freq, neighbours: neighboursOf, context: hit.item.alts || [],
      avoid: hit.item.words.filter(function (w, i) { return i !== hit.item.key; }), cue: cueSet });
    C.remember(ctx, hit.voice, null);
    var shown = hit.item.words.map(function (w, i) { return i === hit.item.key || (lost2 && i === lost2.index) ? '[' + w + ']' : w; }).join(' ');
    var span = C.wordSpan(hit.clip, key, hit.item.key);
    return {
      id: 'repair-' + C.seedOf(rng).toString(36), ex: 'repair', seed: setting.seed || null,
      setting: { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup, live: C.liveSetting(L) },
      audio: audio,
      question: { prompt: 'Which word was lost?', slots: [s1] },
      // 1.0.1 (plan A5): 1.0's "Again with the gap" was this same sound with its words, so it is the first replay now
      feedback: { text: shown, replays: [C.withWords(audio), { label: 'The whole sentence', audio: clear }] },
      picture: { voices: [{ id: 'v0', role: 'target', az: 0, dist: 1, label: '' }] },
      meta: { items: [key], voices: [hit.voice], family: null, probe: false, ctxKey: 'repair', cond: 'base', pred: hit.item.pred, key: hit.item.key, relaxed: relaxed,
        ctx: hit.item.key >= hit.item.words.length / 2 ? 'before' : 'after',
        keyPos: hit.item.key / Math.max(1, hit.item.words.length - 1), offsetDb: c.diff || 0, text: hit.item.text,
        lost2: lost2, leadIn: lead, levelRank: null, maskerWords: [], live: liveInfo, stress: false, bed: X.bedLog(beds), yardstick: C.yardstick(setting, ctx),
        scoredAt: [span.length ? [[0, span]] : null] }
    };
  }
  function exposure(rng, setting, ctx) {
    var t = make(rng, setting, ctx), whole = C.replayOf(t, /whole/i);
    return [{ text: t.meta.text, audio: whole ? whole.audio : t.audio }, { text: t.meta.text, audio: t.audio }];
  }
  /** Whether this build has Repair items whose lost word has words after it (a clue after the gap). False for the
      1.0 material, where every lost word is the last one; texts about clues after the gap follow this (M0.3). */
  function hasLaterWords() {
    var cache = X.idx().poolCache = X.idx().poolCache || {};
    if (cache['repair:later'] === undefined) {
      var A = I.adapt;
      cache['repair:later'] = A.repairItems().some(function (it) { return it.key >= 0 && it.words && it.key < it.words.length - 1 && A.voicesWith([it]).length > 0; });
    }
    return cache['repair:later'];
  }
  // What a rise in variety from b0 to b1 adds (make(): the voice pool; lost words with a clue after them from 0.4,
  // only where the build has such items), for the plateau breaker's text (1.0.1, C9).
  function variety(b0, b1) {
    var A = I.adapt, all = A.repairItems().filter(function (it) { return it.key >= 0 && it.words && it.words[it.key]; }), withMat = {}, out = [];
    A.voicesWith(all.length ? all : A.fallbackItems()).forEach(function (v) { withMat[v] = 1; });
    if (X.poolGrows(function (vo, v) { return withMat[v]; }, 4, b0, b1)) out.push('more voices');
    if (b0 < 0.4 && b1 >= 0.4 && hasLaterWords()) out.push('lost words with the clue after them');
    return out;
  }
  I.repair = { make: make, exposure: exposure, variety: variety, hasLaterWords: hasLaterWords, ready: function () { return I.adapt.ready('repair'); } };
})(typeof window !== 'undefined' ? window : globalThis);
