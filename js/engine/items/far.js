/* Earshot engine — Far: a room cue (the same talker in the same room, ≥ 1 s; room adaptation acts within 1–3 s:
   Brandewie & Zahorik 2010, R3 §10) then an everyday phrase from a distance in a simulated room with room
   noise; report two of its words. Dials: dist (direct-to-reverberant ratio), rt60, noise (speech vs noise at the
   ear). Variety: more voices, more room types, and room switching between trials (switching costs 1–7 points:
   Vlahou 2021), widening with accuracy. Bet: room adaptation trained across many rooms (Vlahou 2019).
   1.1 (PLAN-v1.1 A1, D9; CONTRACTS-v1.1 §6): the room noise is a fresh mix every trial (live babble and a synthetic
   noise in the room, the recorded loop of the room's kind at a lower share from a drawn offset, one tilt; items/data.js
   noiseMix), the always-on floor on the voice, the swell dial moving the direct sound only (a talker turning away or
   stepping back), ctx.voices for the talker; meta.masker, meta.bed, meta.scoredAt. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;
  var SIZES = ['small', 'medium', 'large', 'hall'];
  var BEDS = { small: ['hum'], medium: ['cafe', 'hum'], large: ['babble', 'station', 'cafe'], hall: ['hall', 'babble', 'station'] };

  function val(id, i) { var d = E.dialDef('far', id); return d.values[Math.max(d.min, Math.min(d.max, Math.round(i)))]; }

  function make(rng, setting, ctx) {
    ctx = ctx || {};
    var V = (ES.data && ES.data.vocab) || {}, breadth = C.breadthOf(setting, ctx);
    var dials = JSON.parse(JSON.stringify(setting.dials || {}));
    var distM = val('dist', dials.dist || 0), rt = val('rt60', dials.rt60 || 0), snr = dials.noise !== undefined ? dials.noise : 20;
    var A = I.adapt, items = A.farItems(), withMat = {};
    A.voicesWith(items).forEach(function (v) { withMat[v] = 1; });
    var answers = X.keyPool('far', items, function (it) { return it.keys.map(function (k) { return it.words[k]; }); });
    var pool = X.voicePool({ filter: function (vo, v) { return withMat[v]; }, breadth: breadth, order: ctx.playerSeed || 'p', minN: 4, avoid: ctx.avoidVoices });
    var idx = X.idx(); idx.poolCache = idx.poolCache || {};
    var ok = idx.poolCache['far:items'] || (idx.poolCache['far:items'] = items.filter(function (it) {
      return it.keys.length >= 2 && it.keys.every(function (k) { return answers.indexOf(C.norm(it.words[k])) >= 0; });
    }));
    // relaxation: all voices with material, recency dropped (meta.relaxed); the talker from ctx.voices when named
    var relaxed = [], vp = C.narrow([pool, Object.keys(withMat)], ctx, relaxed);
    var hit = X.itemVoice(rng, ok, 'any', vp, C.recentOf(ctx));
    if (!hit) { hit = X.itemVoice(rng, ok, 'any', Object.keys(withMat), []); if (hit) relaxed.push('all voices'); }
    if (!hit) throw new Error('far: no speech material in this build');
    // carrier: another sentence by the same voice in the same room
    var carriers = X.kindsOf(hit.voice, 'sentence').concat(X.kindsOf(hit.voice, 'phrase')).filter(function (id) { return id !== hit.clip; });
    var carrier = C.pick(rng, carriers);
    // room: keep the last room unless switching (probability grows with breadth); size follows reverberation
    var sizeIdx = Math.min(3, Math.max(0, Math.floor(dials.rt60 / 2.6)));
    var size = SIZES[sizeIdx];
    if (breadth >= 0.5 && C.chance(rng, 0.4)) size = SIZES[Math.min(3, Math.max(0, sizeIdx + (C.chance(rng, 0.5) ? 1 : -1)))];
    size = X.fitSize(size, distM);
    var last = ctx.lastRoom || C.memo(ctx).lastRoom, room;
    if (last && last.size === size && !C.chance(rng, 0.8 * breadth)) room = { rt60: rt, dist: distM, size: size, seed: last.seed };
    else room = X.room(rng, rt, distM, size);
    size = room.size;
    var meta = X.clip, t = 0.35, parts = [];
    if (carrier) {
      parts.push({ clip: carrier, at: t, db: 0, role: 'cue', room: true });
      t += ((meta(carrier) && meta(carrier).dur) || 1.2) + 0.45;
    }
    var hp = !!ctx.headphones, az = hp && breadth >= 0.4 ? Math.round(rng.next() * 60 - 30) : 0;
    parts.push({ clip: hit.clip, at: Math.round(t * 1000) / 1000, db: 0, role: 'target', room: true, az: az });
    var end = t + ((meta(hit.clip) && meta(hit.clip).dur) || 1.5);
    // A1: a fresh mix of room noise, whose powers add up to the noise dial (speech vs all of it)
    var recorded = X.idx().beds, rec = BEDS[size].filter(function (k) { return recorded[k] && recorded[k].length; });
    if (!rec.length) rec = Object.keys(recorded);
    // R7: a recording on about 45 % of trials, the least-heard stretch for this player (the room's kinds first)
    var nm = X.noiseMix(rng, { db: -snr, avoid: [hit.voice], talkers: X.bedTalkers(rng.fork('talkers'), breadth), rec: rec, room: true, recP: I.beds ? I.beds.P.SHARE : undefined,
      any: true, ctx: ctx, secs: end + 1 }), beds = nm.beds;
    // D9 + A1 floor: the voice moves; the swell moves its direct sound only (R13 §7.3); the room cue gets the floor only
    var L = C.liveFor('far', setting, ctx, dials);
    ['swell', 'pace'].forEach(function (k) { if (typeof dials[k] === 'number') dials[k] = L.levels[k] || 0; });
    var k1 = hit.item.words[hit.item.keys[0]], k2 = hit.item.words[hit.item.keys[1]];
    // the keywords' places in the clip (its own words and word times): a dip or a lean sits on one of them
    var kw = [k1, k2].map(function (w, j) { return C.wordSpan(hit.clip, w, hit.item.keys[j]); });
    var liveInfo = C.applyLive(parts, L, rng, { direct: true, keys: function (p) { return p.role === 'target' ? kw[0].concat(kw[1]) : null; } });
    var audio = { out: { db: -20 }, dur: Math.round((end + 0.7) * 100) / 100, spatial: hp ? 'hrtf' : 'mono', parts: parts, beds: beds, room: room };
    var lead = C.leadIn(audio, rng, ctx);
    var carrierWords = carrier ? (meta(carrier).words || []) : [];
    var avoid1 = [k2].concat(carrierWords), avoid2 = [k1].concat(carrierWords);
    // foils follow the answers reachable with this voice pool (the answer's own filter; review ST-03)
    var R = relaxed.indexOf('all voices') < 0 ? X.reach('far', ok, pool) : ok;
    var dist = [0, 1].map(function (j) { return X.slotDist('far:' + j + (R === ok ? ':all' : ''), R, ok, function (it) { return C.norm(it.words[it.keys[j]]); }); });
    var cs = hit.item.kind === 'phrase';
    var s1 = C.slot(rng, { label: cs ? 'Word' : 'First word', answer: k1, pool: dist[0].support, draw: dist[0].draw, freq: dist[0].freq, neighbours: X.neighbours, avoid: avoid1 });
    var s2 = C.slot(rng, { label: cs ? 'Number' : 'Second word', answer: k2, pool: dist[1].support, draw: dist[1].draw, freq: dist[1].freq, neighbours: X.neighbours, avoid: avoid2, type: cs ? 'number' : undefined });
    // a slot needs three or more possible answers in this build; else it is not asked
    var slots = [s1, s2].filter(function (sl, j) { return dist[j].support.length >= 3 && sl.options.length >= 2; });
    if (!slots.length) slots = [s1];
    var tPart = parts[parts.length - 1], nearPart = { clip: hit.clip, at: 0.3, db: 0, role: 'target' }, lc = C.liveCopy(tPart.live);
    if (lc) nearPart.live = lc;
    var near = { out: audio.out, dur: audio.dur, spatial: audio.spatial, beds: [], parts: [nearPart], room: null };
    near.dur = Math.round((0.3 + ((meta(hit.clip) && meta(hit.clip).dur) || 1.5) + 0.5) * 100) / 100;
    var c = meta(hit.clip);
    C.remember(ctx, hit.voice, room);
    return {
      id: 'far-' + C.seedOf(rng).toString(36), ex: 'far', seed: setting.seed || null,
      setting: { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup, live: C.liveSetting(L) },
      audio: audio,
      question: { prompt: cs ? 'What did the voice say after the first phrase?' : 'Which words did the voice say after the first sentence?', slots: slots },
      // 1.0.1 (plan A5): the with-words replay is the same sound as 1.0's "Again from N m", so it takes its place
      feedback: { text: '“' + hit.item.text + '”, from ' + distM + ' m in a ' + size + ' room (' + rt + ' s echo).',
        replays: [C.withWords(audio), { label: 'Up close', audio: near }] },
      picture: { voices: [{ id: 'v0', role: 'target', az: az, dist: distM, label: '' }], room: { size: size, rt60: rt } },
      meta: { items: slots.map(function (sl) { return sl.answer; }), voices: [hit.voice], family: null, probe: false, ctxKey: 'far', cond: 'room:' + size, relaxed: relaxed,
        room: room, offsetDb: (c && c.diff) || 0, text: hit.item.text, leadIn: lead, levelRank: null, maskerWords: [], live: liveInfo, stress: L.stress,
        masker: nm.info, bed: nm.info.bed, yardstick: C.yardstick(setting, ctx), limited: L.limited || undefined,
        // where each slot's answer is said in the target clip (part, word indices), for meta.offsets after the render
        scoredAt: slots.map(function (sl) { var w = kw[sl.answer === k1 ? 0 : 1]; return w.length ? [[parts.length - 1, w]] : null; }) }
    };
  }
  function exposure(rng, setting, ctx) {
    var t = make(rng, setting, ctx), near = C.replayOf(t, /close/i);
    return [{ text: t.meta.text, audio: near ? near.audio : t.audio }, { text: t.meta.text, audio: t.audio }];
  }
  // What a rise in variety from b0 to b1 adds (make(): the voice pool; a new room more often, chance 0.8 × variety;
  // rooms of a neighbouring size from 0.5), for the plateau breaker's text (1.0.1, C9).
  function variety(b0, b1) {
    var A = I.adapt, withMat = {}, out = [];
    A.voicesWith(A.farItems()).forEach(function (v) { withMat[v] = 1; });
    if (X.poolGrows(function (vo, v) { return withMat[v]; }, 4, b0, b1)) out.push('more voices');
    if (b1 > b0) out.push('a new room more often');
    if (b0 < 0.5 && b1 >= 0.5) out.push('rooms of other sizes');
    return out;
  }
  I.far = { make: make, exposure: exposure, variety: variety, ready: function () { return I.adapt.ready('far'); } };
})(typeof window !== 'undefined' ? window : globalThis);
