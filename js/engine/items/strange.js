/* Earshot engine — Strange voices: semantically unpredictable phrases (context cannot replace listening:
   Loebach 2010) from unusual talkers; report two words. One family per trial, each with its own severity ladder
   (easy-to-hard ramp: Guediche 2016): accent (accented voices; accent trials run in babble because accent costs
   grow as SNR falls: Stringer & Iverson 2019), fast (WSOLA time compression), whisper, phone line, muffled,
   vocoded. Feedback pops out: degraded → words on screen → degraded again (Davis 2005). The held-out family
   for the New-voice probe (tone-vocoded speech) is never generated here. Bet: adapting to new voices (R2).
   1.1 (PLAN-v1.1 B5, D9, A1; CONTRACTS-v1.1 §6): every family ends in two combined steps (B5: a family's hardest
   condition plus a second one, e.g. fast speech on a thin phone line, an accented voice in babble in a room); the
   family 'uneven' (D9 pace: the voice speeds up and slows down, local duration 1 ± m, in babble; m ≥ 0.5 is a stress
   test, meta.stress); the always-on floor on the voice; the talker from ctx.voices when named; meta.scoredAt. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;
  var NATIVE = { us: 1, gb: 1, au: 1, ca: 1, ie: 1, nz: 1 };

  function familyOf(dials) {
    var a = E.dials.strange;
    for (var i = 0; i < a.length; i++) if (dials[a[i].id] !== undefined && dials[a[i].id] !== null) return a[i];
    return null;
  }
  function isAccented(vo) { return !!vo && !I.adapt.isNative(vo); }
  /* A family level as it is played: fx chain, the noise and its level (babble, or hiss for the phone line), a room,
     an uneven pace. Plain values (the 1.0 levels) and the combined top steps (objects, B5) both work. */
  function condition(fam, v) {
    var o = { fx: [], snr: null, noise: 'babble', room: null, pace: null }, obj = !!v && typeof v === 'object';
    if (fam === 'accent') { o.snr = v.snr; o.room = v.room || null; }
    else if (fam === 'fast') { o.fx.push({ type: 'wsola', rate: obj ? v.rate : v }); if (obj && v.lo) o.fx.push({ type: 'band', lo: v.lo, hi: v.hi }); }
    else if (fam === 'whisper') { o.fx.push({ type: 'whisper' }); o.snr = obj ? v.snr : v; o.room = obj ? v.room || null : null; }
    else if (fam === 'phone') { if (v.rate) o.fx.push({ type: 'wsola', rate: v.rate }); o.fx.push({ type: 'band', lo: v.lo, hi: v.hi }); o.snr = v.snr; o.noise = 'pink'; }
    else if (fam === 'muffled') { o.fx.push({ type: 'lowpass', f: obj ? v.f : v }); if (obj) o.snr = v.snr; }
    else if (fam === 'vocoded') { o.fx.push({ type: 'vocode', bands: obj ? v.bands : v, carrier: 'noise' }); if (obj) o.snr = v.snr; }
    else if (fam === 'uneven') { o.pace = v.m; o.snr = v.snr; }
    return o;
  }

  function make(rng, setting, ctx) {
    ctx = ctx || {};
    var V = (ES.data && ES.data.vocab) || {}, breadth = C.breadthOf(setting, ctx);
    var dials = JSON.parse(JSON.stringify(setting.dials || {}));
    var d = (setting.focus && E.dialDef('strange', setting.focus) && dials[setting.focus] !== undefined && dials[setting.focus] !== null ? E.dialDef('strange', setting.focus) : null) ||
      familyOf(dials) || E.dialDef('strange', ctx.family || 'vocoded');
    if (dials[d.id] === undefined || dials[d.id] === null) dials[d.id] = 0;
    Object.keys(dials).forEach(function (k) { if (k !== d.id) delete dials[k]; });
    var lvl = Math.max(d.min, Math.min(d.max, Math.round(dials[d.id]))), v = d.values[lvl];
    dials[d.id] = lvl;
    // Relaxation (recorded in meta.relaxed): (1) call-sign phrases when the build has no sentences for Strange;
    // (2) accent family without accented voices → the next family at the same level; (3) all voices with material.
    var A = I.adapt, items = A.susItems(), withMat = {}, relaxed = [], fb = false;
    if (!A.voicesWith(items).length) { items = A.fallbackItems(); fb = true; relaxed.push('call-sign phrases'); }
    A.voicesWith(items).forEach(function (v) { withMat[v] = 1; });
    if (d.id === 'accent' && !Object.keys(withMat).some(function (v) { return isAccented(X.voice(v)); })) {
      var alt = E.dials.strange.filter(function (x) { return x.id !== 'accent'; })[0];
      relaxed.push('accent → ' + alt.id + ' (no accented voices)');
      delete dials[d.id]; d = alt; lvl = Math.max(d.min, Math.min(d.max, lvl)); v = d.values[lvl]; dials[d.id] = lvl;
    }
    var answers = X.keyPool(fb ? 'strange:fb' : 'strange', items, function (it) { return it.keys.map(function (k) { return it.words[k]; }); });
    var pool, filter;
    if (d.id === 'accent') {
      // accented voices of the wanted strength (nearest tier available); the accent pool widens with breadth
      var tierOk = function (vo) { return isAccented(vo) && Math.abs((vo.tier || 2) - v.tier) === 0; };
      filter = function (vo) { return tierOk(vo); };
      pool = X.voicePool({ filter: function (vo, v) { return withMat[v] && filter(vo); }, order: ctx.playerSeed || 'p' });
      if (pool.length < 2) pool = X.voicePool({ filter: function (vo, v) { return withMat[v] && isAccented(vo); }, order: ctx.playerSeed || 'p' });
      var accents = C.uniq(pool.map(function (x) { return X.voice(x).accent; }));
      var nAcc = Math.max(1, Math.round(1 + breadth * (accents.length - 1)));
      var keepAcc = ctx.accent && accents.indexOf(ctx.accent) >= 0 ? [ctx.accent] : accents.slice(0, nAcc);
      pool = pool.filter(function (x) { return keepAcc.indexOf(X.voice(x).accent) >= 0; });
    } else {
      pool = X.voicePool({ filter: function (vo, v) { return withMat[v] && !isAccented(vo); }, order: ctx.playerSeed || 'p' });
      var nKeep = Math.max(3, Math.round(3 + breadth * (pool.length - 3)));
      pool = pool.slice(0, nKeep);
    }
    // the talker from ctx.voices when the controller names talkers (listen-only blocks, B2 talker blocking)
    pool = C.narrow([pool, Object.keys(withMat).filter(function (x) { return (d.id === 'accent') === isAccented(X.voice(x)); })], ctx, relaxed);
    var idx = X.idx(); idx.poolCache = idx.poolCache || {};
    var ik = fb ? 'strange:fb:items' : 'strange:items';
    var ok = idx.poolCache[ik] || (idx.poolCache[ik] = items.filter(function (it) {
      return it.keys && it.keys.length >= 2 && it.keys.every(function (k) { return answers.indexOf(C.norm(it.words[k])) >= 0; });
    }));
    var hit = X.itemVoice(rng, ok, 'any', pool, C.recentOf(ctx));
    // relaxation: every voice with material, accented ones only for the accent family
    if (!hit) { hit = X.itemVoice(rng, ok, 'any', Object.keys(withMat).filter(function (x) { return d.id !== 'accent' || isAccented(X.voice(x)); }), []); if (hit) relaxed.push('all voices'); }
    if (!hit) throw new Error('strange: no speech material in this build');
    var cnd = condition(d.id, v), fx = cnd.fx, beds = [], snr = cnd.snr;
    if (snr !== null && snr !== undefined) {
      if (cnd.noise === 'pink') beds.push({ kind: 'pink', db: -snr });
      else {
        beds.push(X.bedSpec(rng, ['babble'], { avoid: [hit.voice], talkers: 6, db: -snr }) || { kind: 'ssn', db: -snr });
      }
    }
    var meta = X.clip, dur = (meta(hit.clip) && meta(hit.clip).dur) || 1.6;
    fx.forEach(function (f) { if (f.type === 'wsola') dur = dur / f.rate; });
    var part = { clip: hit.clip, at: 0.35, db: 0, role: 'target' };
    if (fx.length) part.fx = fx;
    // B5 combined steps in a room: the voice 2 m away in a medium room, the babble in the same room
    var room = null;
    if (cnd.room) { room = X.room(rng.fork('room'), cnd.room, 2, 'medium'); part.room = true; beds.forEach(function (b) { b.room = true; }); }
    var audio = { out: { db: -20 }, dur: Math.round((0.35 + dur + (room ? 0.8 : 0.5)) * 100) / 100, spatial: 'mono', parts: [part], beds: beds, room: room };
    var lead = C.leadIn(audio, rng, ctx);
    // A1 floor on the voice; D9's 'uneven' family: the voice's own pace moves (one curve: the larger of floor and pace)
    var L = C.liveFor('strange', setting, ctx, dials), liveInfo = C.applyLive(audio.parts, L, rng, {});
    var stress = false;
    if (cnd.pace) {
      part.live = part.live || {}; part.live.pace = { m: cnd.pace };
      liveInfo = liveInfo || { floor: null, swell: null, pace: null, parts: [] };
      liveInfo.pace = { m: cnd.pace };
      stress = cnd.pace >= ES.engine.live.STRESS_M - 1e-9;
    }
    var k1 = hit.item.words[hit.item.keys[0]], k2 = hit.item.words[hit.item.keys[1]];
    // foils follow the answers reachable with this voice pool (the answer's own filter; review ST-03)
    var R = relaxed.indexOf('all voices') < 0 ? X.reach(fb ? 'strange:fb' : 'strange', ok, pool) : ok;
    var dist = [0, 1].map(function (j) { return X.slotDist((fb ? 'strange:fb:' : 'strange:') + j + (R === ok ? ':all' : ''), R, ok, function (it) { return C.norm(it.words[it.keys[j]]); }); });
    var s1 = C.slot(rng, { label: fb ? 'Word' : 'First word', answer: k1, pool: dist[0].support, draw: dist[0].draw, freq: dist[0].freq, neighbours: X.neighbours, avoid: [k2] });
    var s2 = C.slot(rng, { label: fb ? 'Number' : 'Second word', answer: k2, pool: dist[1].support, draw: dist[1].draw, freq: dist[1].freq, neighbours: X.neighbours, avoid: [k1], type: fb ? 'number' : undefined });
    var slots = [s1, s2].filter(function (sl, j) { return dist[j].support.length >= 3 && sl.options.length >= 2; });
    if (!slots.length) slots = [s1];
    var vo = X.voice(hit.voice), c = meta(hit.clip);
    C.remember(ctx, hit.voice, null);
    var cond = d.id === 'accent' ? 'accent:' + (vo.accent || '?') : d.id;
    return {
      id: 'strange-' + C.seedOf(rng).toString(36), ex: 'strange', seed: setting.seed || null,
      setting: { dials: dials, focus: d.id, anchor: !!setting.anchor, warmup: !!setting.warmup, live: liveOut(L, cnd) },
      audio: audio,
      question: { prompt: 'Which words did you hear?', slots: slots },
      feedback: { text: '“' + hit.item.text + '”', popout: true, levelLabel: d.levels[lvl],
        replays: [C.withWords(audio)] },
      picture: { voices: [{ id: 'v0', role: 'target', az: 0, dist: 1, label: '' }] },
      meta: { items: [k1, k2], voices: [hit.voice], family: d.id, levelLabel: d.levels[lvl], probe: false, ctxKey: 'strange', cond: cond,
        accent: vo.accent, synthetic: vo.src === 'kokoro' || vo.src === 'piper-libritts', offsetDb: (c && c.diff) || 0, text: hit.item.text, relaxed: relaxed,
        leadIn: lead, levelRank: null, maskerWords: [], live: liveInfo, stress: stress, bed: X.bedLog(beds), yardstick: C.yardstick(setting, ctx),
        // where each slot's answer is said in the clip (part, word indices), for meta.offsets after the render
        scoredAt: slots.map(function (sl) { var w = C.wordSpan(hit.clip, sl.answer, hit.item.keys[sl.answer === k1 ? 0 : 1]); return w.length ? [[0, w]] : null; }) }
    };
  }
  // setting.live as delivered: the floor, and the pace when the family is 'uneven'
  function liveOut(L, cnd) { var o = C.liveSetting(L); if (cnd.pace) o.pace = { m: cnd.pace }; return o; }
  // Listen-only exposure: words first, then the degraded phrase (text before sound helps: Sohoglu 2014).
  function exposure(rng, setting, ctx) {
    var out = [];
    for (var i = 0; i < 3; i++) { var t = make(rng.fork('x' + i), setting, ctx); out.push({ text: t.meta.text, textFirst: true, audio: t.audio }); }
    return out;
  }
  // What a rise in variety from b0 to b1 adds (make(): more voices for the non-accent families, more accents per tier
  // for the accent family), for the plateau breaker's text (1.0.1, C9).
  function variety(b0, b1) {
    var A = I.adapt, items = A.susItems(), withMat = {}, out = [];
    if (!A.voicesWith(items).length) items = A.fallbackItems();
    A.voicesWith(items).forEach(function (v) { withMat[v] = 1; });
    var plain = X.voicePool({ filter: function (vo, v) { return withMat[v] && !isAccented(vo); } }).length;
    var nKeep = function (b) { return Math.min(plain, Math.max(3, Math.round(3 + b * (plain - 3)))); };
    if (nKeep(b1) > nKeep(b0)) out.push('more voices');
    var tiers = {};
    X.voicePool({ filter: function (vo, v) { return withMat[v] && isAccented(vo); } }).forEach(function (v) {
      var vo = X.voice(v), t = vo.tier || 2; (tiers[t] = tiers[t] || {})[vo.accent] = 1;
    });
    var nAcc = function (k, b) { return Math.max(1, Math.round(1 + b * (k - 1))); };
    if (Object.keys(tiers).some(function (t) { var k = Object.keys(tiers[t]).length; return nAcc(k, b1) > nAcc(k, b0); })) out.push('voices from more other-language models');
    return out;
  }
  I.strange = { ready: function () { return I.adapt.ready('strange'); }, make: make, exposure: exposure, variety: variety, families: function () { return E.dials.strange.map(function (d) { return d.id; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
