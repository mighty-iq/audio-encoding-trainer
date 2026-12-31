/* Earshot engine — index over ES.data for the generators (train set only; probe voices, probe clips and probe
   words such as the matrix and story vocabulary are never used). Rebuilt when the manifest changes. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.engine = ES.engine || {};
  var I = ES.engine.items = ES.engine.items || {};
  var C = I.common;
  /* 1.1 D1 (lazy packs): an index per pack phase. 'first' holds only clips of packs staged 'first' in data/packs.js (what
     a new player's first day needs: packs.js decides when that is); null (all) holds every training clip, and a clip
     whose pack is not loaded yet is waited for by ES.audio.assets. A build whose packs carry no stage has one index. */
  var caches = {}, cur = null;
  function firstStaged() { var P = ES.data && ES.data.packs; return !!P && Object.keys(P).some(function (k) { return P[k] && P[k].stage === 'first'; }); }
  function packStage(name) { var P = ES.data && ES.data.packs; return P && P[name] ? P[name].stage || null : null; }
  /** The packs that are in now, by name (null without a pack list or a loader: every pack counts as in). */
  function presentPacks() {
    var P = ES.data && ES.data.packs, L = ES.core && ES.core.loader;
    if (!P || !L || typeof L.present !== 'function') return null;
    return Object.keys(P).filter(function (n) { return L.present(n); }).sort();
  }

  function build(stage) {
    var D = ES.data || {}, man = (D.manifest && D.manifest.clips) || {}, voices = D.voices || {}, vocab = D.vocab || {};
    if (stage === 'first' && !firstStaged()) stage = null;
    var inNow = stage === 'present' ? presentPacks() : null, here = {};
    if (stage === 'present' && (!inNow || inNow.length === Object.keys(D.packs || {}).length)) { stage = null; inNow = null; }
    (inNow || []).forEach(function (n) { here[n] = 1; });
    var key = stage === 'present' ? 'present:' + inNow.join(',') : stage || 'all', cache = caches[key];
    if (cache && cache.man === man && cache.vdat === voices && cache.vocab === vocab && cache.ver === (D.manifest && D.manifest.version)) return cache;
    var ids = Object.keys(man);
    var sig = (D.manifest && D.manifest.version) + ':' + ids.length + ':' + Object.keys(voices).length + ':' + key;
    var X = { sig: sig, ver: D.manifest && D.manifest.version, stage: stage || null, byVK: {}, byVKP: {}, byKT: {}, byVKT: {}, beds: {}, rirs: [], voices: [], probeWords: {}, man: man, vdat: voices, vocab: vocab };
    var inStage = {};
    // probe-only words: the matrix probe vocabulary and story texts, plus any word that only probe clips speak
    var mx = vocab.matrix || {};
    Object.keys(mx).forEach(function (k) { (mx[k] || []).forEach(function (w) { X.probeWords[C.norm(w)] = 1; }); });
    ids.forEach(function (id) {
      var c = man[id];
      if (!c || c.set !== 'train' || (c.asr && c.asr.ok === false)) return;
      if (stage === 'first' && packStage(c.pack) !== 'first') return;
      if (inNow && c.pack && !here[c.pack]) return;
      if (c.voice) inStage[c.voice] = 1;
      if (c.kind === 'bed') { (X.beds[c.bed || 'babble'] = X.beds[c.bed || 'babble'] || []).push(id); return; }
      if (c.kind === 'rir') { if (c.room && +c.rt60 > 0) X.rirs.push(id); return; }     // D3 measured rooms
      if (!c.voice || !voices[c.voice] || voices[c.voice].set !== 'train') return;
      var t = C.norm(c.text);
      if (X.probeWords[t]) return;
      var vk = c.voice + '|' + c.kind;
      (X.byVK[vk] = X.byVK[vk] || []).push(id);
      // the packs a voice's clips of a kind come in (incidental draws below take only loaded packs)
      var gp = X.byVKP[vk] = X.byVKP[vk] || {}; gp[c.pack || ''] = 1;
      (X.byKT[c.kind + '|' + t] = X.byKT[c.kind + '|' + t] || []).push(id);
      var key = vk + '|' + t;
      if (!X.byVKT[key]) X.byVKT[key] = id;
    });
    X.voices = Object.keys(voices).filter(function (v) { return voices[v].set === 'train' && (!stage || inStage[v]); }).sort();
    caches[key] = X;
    return X;
  }

  function idx() { return build(cur); }
  /** Run fn with the generators drawing from one pack phase ('first', 'present' or null = all); the previous phase comes back. */
  function using(stage, fn) {
    var prev = cur;
    cur = stage === 'first' || stage === 'present' ? stage : null;
    try { return fn(); } finally { cur = prev; }
  }
  /* 1.1 D1, incidental draws (RV11-code H1; the lead's rule of 2026-12-04): the clips a trial plays beside its target
     material — live babble and its reversed and modulated forms, recorded beds, Far's room cue, Voices' own clips, the
     other talkers' phrases — come only from packs that are in now, `!ES.core.loader || ES.core.loader.present(pack)`,
     looked up at every draw (so a set never waits for a pack mid-set; in Node without a loader every pack is in), or,
     while fromPacks(list, fn) runs, only from the packs in `list` (fixed sets such as the Daily minute: the same on every
     device whatever is loaded). The target's own packs are the gate's job (js/engine/packs.js packsNeeded). */
  var SCOPE = null;
  function fromPacks(list, fn) {
    var prev = SCOPE, s = {};
    (list || []).forEach(function (n) { s[n] = 1; });
    SCOPE = s;
    try { return fn(); } finally { SCOPE = prev; }
  }
  function packOk(name) {
    if (SCOPE) return !!SCOPE[name];
    var L = ES.core && ES.core.loader;
    return !L || L.present(name);
  }
  // a pack test for one draw (each pack asked once per draw; nothing is kept between draws)
  function packTest() { var m = {}; return function (p) { if (!p) return true; if (!(p in m)) m[p] = !!packOk(p); return m[p]; }; }
  /** The clip ids of `ids` that may be drawn now (same order; the same array's elements when every pack is in). */
  function drawable(ids, ok) {
    ok = ok || packTest();
    var man = idx().man;
    return (ids || []).filter(function (id) { var c = man[id]; return !!c && ok(c.pack || ''); });
  }
  /** kindsOf(v, kind) narrowed to the clips that may be drawn now (the same list when all of that voice's packs are in). */
  function drawableOf(v, kind, ok) {
    ok = ok || packTest();
    var all = kindsOf(v, kind), g = idx().byVKP[v + '|' + kind], bad = false;
    if (!g) return all;
    for (var p in g) if (!ok(p)) { bad = true; break; }
    return bad ? drawable(all, ok) : all;
  }
  function clip(id) { return idx().man[id]; }
  function textOf(id) { var c = clip(id); return c ? c.text : ''; }
  function voice(v) { return idx().vdat[v]; }
  function has(v, kind, text) { return !!idx().byVKT[v + '|' + kind + '|' + C.norm(text)]; }
  function clipFor(v, kind, text) { return idx().byVKT[v + '|' + kind + '|' + C.norm(text)] || null; }
  function kindsOf(v, kind) { return idx().byVK[v + '|' + kind] || []; }
  // Texts of `kind` available from at least `minVoices` train voices, restricted to `list` when given.
  function pool(kind, list, minVoices) {
    var X = idx(), out = [], seen = {};
    var ck = kind + '|' + (minVoices || 1) + '|' + (list || []).length + '|' + (list && list[0]) + '|' + (list && list[list.length - 1]);
    X.poolCache = X.poolCache || {};
    if (X.poolCache[ck]) return X.poolCache[ck];
    X.poolCache[ck] = out;
    (list || []).forEach(function (w) {
      var t = C.norm(w);
      if (seen[t] || X.probeWords[t]) return;
      var a = X.byKT[kind + '|' + t];
      if (a && a.length >= (minVoices || 1)) { seen[t] = 1; out.push(w); }
    });
    return out;
  }
  function isProbeWord(w) { return !!idx().probeWords[C.norm(w)]; }
  // Sound-alike neighbours, symmetric (x lists w ⇒ w's neighbours include x): one-way lists made long answers'
  // neighbours shorter on average, which an always-pick-the-longest player could exploit (review: option length).
  function neighbours(w) {
    var X = idx();
    if (!X.nbSym) {
      var src = X.vocab.neighbours || {}, m = {};
      Object.keys(src).forEach(function (k) {
        var a = C.norm(k);
        (src[k] || []).forEach(function (x) { var b = C.norm(x); if (!a || !b || a === b) return; (m[a] = m[a] || {})[b] = 1; (m[b] = m[b] || {})[a] = 1; });
      });
      X.nbSym = {}; Object.keys(m).forEach(function (k) { X.nbSym[k] = Object.keys(m[k]); });
    }
    return (X.nbSym[C.norm(w)] || []).slice();
  }
  /* Neighbours over the authored sound-alike lists: the vocabulary's and Repair's keyword ↔ foils, symmetric (the
     solver's definition; for items whose words come from any list: the natural sentences in Strange). */
  function neighboursAll(w) {
    var X = idx();
    if (!X.nbAll) {
      var V = X.vocab || {}, m = {};
      var link = function (a, b) { a = C.norm(a); b = C.norm(b); if (!a || !b || a === b) return; (m[a] = m[a] || {})[b] = 1; (m[b] = m[b] || {})[a] = 1; };
      Object.keys(V.neighbours || {}).forEach(function (k) { (V.neighbours[k] || []).forEach(function (x) { link(k, x); }); });
      (V.repair || []).forEach(function (it) { var kw = it.keyword || (it.words || [])[it.key]; (it.foils || []).forEach(function (f) { link(kw, f); }); });
      X.nbAll = {}; Object.keys(m).forEach(function (k) { X.nbAll[k] = Object.keys(m[k]); });
    }
    return (X.nbAll[C.norm(w)] || []).slice();
  }
  function semis(a, b) { return a && b ? 12 * Math.log(a / b) / Math.LN2 : null; }

  /* Voices allowed now: train voices that have every needed (kind, text) or at least `kinds`, in a stable
     per-player order truncated by breadth (variety widens as accuracy holds). */
  function voicePool(opts) {
    opts = opts || {};
    var X = idx();
    var ck = (opts.kinds || []).join(',') + '|' + (opts.order || '') + '|' + (opts.avoid || []).join(',');
    X.vpCache = X.vpCache || {};
    var base = !opts.filter && X.vpCache[ck];
    if (base) return truncate(base, opts);
    var list = X.voices.filter(function (v) {
      var vo = X.vdat[v];
      if (opts.filter && !opts.filter(vo, v)) return false;
      if (opts.avoid && opts.avoid.indexOf(v) >= 0) return false;
      return (opts.kinds || []).every(function (k) { return kindsOf(v, k).length > 0; });
    });
    if (opts.order) {
      var r = ES.core.rng('voices:' + opts.order);
      list = C.shuffle(r, list);
    }
    if (!opts.filter) X.vpCache[ck] = list;
    return truncate(list, opts);
  }
  function truncate(list, opts) {
    if (opts.breadth === undefined) return list.slice();
    var minN = opts.minN || 4;
    var nKeep = Math.max(Math.min(minN, list.length), Math.round(minN + opts.breadth * (list.length - minN)));
    return list.slice(0, nKeep);
  }

  /* Near-twin (Crowd's top similarity level): the target's own voice resampled by 1.06 (longer and lower, −1.0
     semitone) or 0.94 (shorter and higher, +1.1 semitones). The first twin's direction is drawn per trial from a fork
     of the trial's rng, so "follow the higher (or lower) voice" is never a fixed rule (Darwin 2003: with nothing else
     to go on, listeners lean towards the voice with the shorter vocal tract; R10 §2; 1.0.1, plan B10 interim). A
     second twin in the same trial takes the other direction. k = how many twins the trial already has. */
  function twinRatio(rng, k) {
    var up = (rng && typeof rng.fork === 'function' ? rng.fork('twin') : rng).next() < 0.5;
    return (k % 2 === 0) === up ? 0.94 : 1.06;
  }
  /** Median F0 of voice v (data/voices.js) as played with fx, in Hz (a resample by r divides it by r); null when
      the voice has none. */
  function f0Of(v, fx) {
    var vo = idx().vdat[v], f = vo && typeof vo.f0 === 'number' && vo.f0 > 0 ? vo.f0 : null;
    (fx || []).forEach(function (e) { if (f && e && e.type === 'resample' && e.ratio > 0) f = f / e.ratio; });
    return f;
  }

  /* Maskers by similarity level: 0 other sex; 1 same sex, 2–6 semitones apart (1.1 B10: an upper bound keeps the
     ladder's steps near even, 2 st ≈ +12 points and 11 st ≈ +24 over the same talker; Darwin 2003, R10 §2); when the
     pool has no such voice, the voices outside it, then the same-sex voice nearest to that band (meta.f0gap logs the
     gap); 2 same sex, closest pitch (< 2 semitones where possible); 3 near-twin (the target's own voice,
     pitch-shifted ~1 semitone up or down). */
  var BAND = [2, 6];
  function bandDist(s) { if (s === null) return Infinity; var a = Math.abs(s); return a < BAND[0] ? BAND[0] - a : a > BAND[1] ? a - BAND[1] : 0; }
  function maskers(rng, target, level, count, pool, needs, wide) {
    var X = idx(), tv = X.vdat[target], out = [];
    var cand = pool.filter(function (v) { return v !== target && (!needs || needs(v)); });
    var extra = (wide || []).filter(function (v) { return v !== target && cand.indexOf(v) < 0 && (!needs || needs(v)); });
    function sexIn(list, same) { return list.filter(function (v) { return (X.vdat[v].sex === tv.sex) === same && out.every(function (o) { return o.v !== v; }); }); }
    // the variety-limited pool first; voices outside it only when the pool lacks the wanted kind
    function bySex(same) { var a = sexIn(cand, same); return a.length ? a : sexIn(extra, same); }
    function gapOf(v) { return semis(X.vdat[v].f0, tv.f0); }
    function level1() {
      var inBand = function (v) { return bandDist(gapOf(v)) === 0; };
      var b = sexIn(cand, true).filter(inBand);
      if (!b.length) b = sexIn(extra, true).filter(inBand);
      if (b.length) return C.pick(rng, b);
      var all = sexIn(cand, true).concat(sexIn(extra, true));
      if (!all.length) return undefined;
      var best = Math.min.apply(null, all.map(function (v) { return bandDist(gapOf(v)); }));
      return C.pick(rng, all.filter(function (v) { return bandDist(gapOf(v)) === best; }));
    }
    var lvl = level;
    while (out.length < count) {
      var left = cand.filter(function (v) { return out.indexOf(v) < 0; });
      var pickV = null, fx = null;
      var twins = out.filter(function (o) { return o.v === target; }).length;
      if (lvl >= 3 && twins < 2) {
        pickV = target; fx = [{ type: 'resample', ratio: twinRatio(rng, twins) }];
      } else if (lvl === 0) {
        pickV = C.pick(rng, bySex(false));
      } else if (lvl === 1) {
        pickV = level1();
      } else {
        var same = bySex(true);
        same.sort(function (a, b) { return Math.abs(semis(X.vdat[a].f0, tv.f0) || 0) - Math.abs(semis(X.vdat[b].f0, tv.f0) || 0); });
        pickV = C.pick(rng, same.slice(0, 3));
      }
      if (!pickV) {
        // not enough voices of the wanted kind: fall back one level easier, record what was used
        if (lvl > 0) { lvl--; continue; }
        pickV = C.pick(rng, left);
        if (!pickV) break;
      }
      if (pickV !== target) { cand = cand.filter(function (v) { return v !== pickV; }); extra = extra.filter(function (v) { return v !== pickV; }); }
      out.push({ v: pickV, fx: fx, level: lvl });
    }
    // the trial's similarity is that of its most similar masker (it drives the informational masking)
    var used = out.length ? Math.max.apply(null, out.map(function (o) { return o.level; })) : level;
    return { list: out, level: Math.min(level, used) };
  }

  function bed(rng, kinds) {
    var X = idx(), ok = packTest(), have = (kinds || Object.keys(X.beds)).filter(function (k) { return drawable(X.beds[k], ok).length; });
    var k = C.pick(rng, have);
    return k ? { kind: k, id: C.pick(rng, drawable(X.beds[k], ok)) } : null;
  }
  // Babble from other train voices' sentences when no bed clip exists (only clips whose pack is in now: drawable).
  function babbleClips(rng, avoidVoices, n) {
    var ok = packTest();
    return C.shuffle(rng, sentenceVoices(avoidVoices, ok)).slice(0, n).map(function (v) { return C.pick(rng, drawableOf(v, 'sentence', ok)); });
  }
  // The items an answer can come from with this voice pool (any clip by a pool voice; clipsOf(it) → clip ids), and
  // their answer distribution: foils follow it, so a word that was right before is no likelier to be right again
  // (review ST-03). Memoised per list name and pool.
  function reach(name, items, pool, clipsOf) {
    var X = idx(), key = 'reach:' + name + ':' + items.length + ':' + pool.slice().sort().join(',');
    X.poolCache = X.poolCache || {};
    if (X.poolCache[key]) return X.poolCache[key];
    var inPool = {}; pool.forEach(function (v) { inPool[v] = 1; });
    var get = clipsOf || function (it) { return I.adapt.clipsOf(it); };
    var out = items.filter(function (it) { return get(it).some(function (id) { return inPool[X.man[id].voice]; }); });
    out.key = key;
    X.poolCache[key] = out;
    return out;
  }
  function distOf(name, list, getAns) {
    var X = idx(), key = 'dist:' + name + ':' + (list.key || list.length);
    X.poolCache = X.poolCache || {};
    return X.poolCache[key] || (X.poolCache[key] = C.answerDist(list, getAns));
  }
  // A slot's answer distribution: over the reachable items when they hold ≥ 4 different answers, else over all.
  function slotDist(name, reachable, all, getAns) {
    var d = distOf(name, reachable, getAns);
    return d.support.length >= 4 || reachable === all ? d : distOf(name + ':all', all, getAns);
  }
  // Background bed spec (review M3): 'babble' = one train sentence clip per talker, from voices other than `avoid`
  // ({kind:'babble', clips, db}; never a recorded bed id, which the renderer cannot split into talkers); any other
  // kind = a recorded bed of that kind ({kind:'ambience', bed:id, db}). With fewer than 3 babble talkers in the build
  // the recorded crowd bed stands in as an ambience, else speech-shaped noise. Talkers: o.talkers (default 6).
  // Returns null when no listed kind exists in the build (the caller picks its default).
  function sentenceVoices(avoid, ok) { var X = idx(); ok = ok || packTest(); return X.voices.filter(function (v) { return (avoid || []).indexOf(v) < 0 && drawableOf(v, 'sentence', ok).length > 0; }); }
  // A recorded ambience at an offset drawn here (s into the recording, from a fork of the trial's stream, so no other
  // draw moves), so the trial log knows which stretch was heard (1.1 A1 and B6: bed id and offset in every trial).
  function ambienceSpec(rng, id, db, offset) {
    var r = rng && typeof rng.fork === 'function' ? rng.fork('bed-offset') : rng, c = idx().man[id] || {};
    return { kind: 'ambience', bed: id, db: db, offset: typeof offset === 'number' ? offset : Math.round(r.next() * Math.max(0.5, +c.dur || 10) * 1000) / 1000 };
  }
  /* A recorded ambience through the bed scheduler (items/beds.js, ruling R7): the least-heard stretch for this player
     among the recordings of `kinds` (those of o.prefer first), or null when every stretch has been heard enough. */
  function recorded(rng, kinds, o) {
    o = o || {};
    var X = idx();
    if (!I.beds) { var okB = packTest(), k0 = C.pick(rng, (kinds || []).filter(function (k) { return drawable(X.beds[k], okB).length; })); return k0 ? ambienceSpec(rng, C.pick(rng, drawable(X.beds[k0], okB)), o.db || 0) : null; }
    var got = I.beds.pick(rng, { ctx: o.ctx, kinds: kinds, prefer: o.prefer, secs: o.secs });
    return got ? ambienceSpec(rng, got.id, o.db || 0, got.offset) : null;
  }
  /* 1.2 A3 (scene.js): while keepPlace(place, fn) runs, bedSpec and noiseMix give the place's background again — the
     same recording continuing where the last trial left it, the same babble talkers, synthetic noise and tilt, at this
     trial's level — unless one of its talkers is a voice this trial must keep out (then a new place is drawn). */
  var PLACE = null;
  function keepPlace(place, fn) { var prev = PLACE; PLACE = place || null; try { return fn(); } finally { PLACE = prev; } }
  function placeOk(beds, avoid) {
    var X = idx(), bad = {};
    (avoid || []).forEach(function (v) { bad[v] = 1; });
    return beds.every(function (b) { return !(b.clips || []).some(function (id) { var c = X.man[id]; return !c || bad[c.voice] || !packOk(c.pack || ''); }) && (!b.bed || (X.man[b.bed] && packOk(X.man[b.bed].pack || ''))); });
  }
  function onward(b, secs) {
    if (b.kind !== 'ambience' || !b.bed || typeof b.offset !== 'number') return;
    var c = idx().man[b.bed], len = c && c.dur ? c.dur : 60, next = b.offset + (PLACE.dur || 0);
    b.offset = Math.round((next + (secs || 0) <= len ? next : 0) * 1000) / 1000;
  }
  function keptBed(o) {
    if (!PLACE || !PLACE.beds || PLACE.beds.length !== 1 || PLACE.mix) return null;
    var b = JSON.parse(JSON.stringify(PLACE.beds[0]));
    if (!placeOk([b], o.avoid)) return null;
    b.db = o.db || 0; onward(b, o.secs);
    return b;
  }
  function keptMix(o) {
    if (!PLACE || !PLACE.mix || !PLACE.beds || !PLACE.beds.length || !Array.isArray(PLACE.mix.mix) || PLACE.mix.mix.length !== PLACE.beds.length) return null;
    var beds = JSON.parse(JSON.stringify(PLACE.beds)), db = o.db || 0;
    if (!placeOk(beds, o.avoid)) return null;
    beds.forEach(function (b, i) { b.db = Math.round((db + 10 * Math.log10(Math.max(1e-6, PLACE.mix.mix[i].share || 1))) * 100) / 100; onward(b, o.secs); if (o.room && b.kind !== 'ambience') b.room = true; else delete b.room; });
    var mix = beds.map(function (b, i) { var e = { kind: b.kind, share: PLACE.mix.mix[i].share, db: b.db }; if (b.bed) { e.id = b.bed; e.offset = b.offset; } if (b.env) e.env = b.env; return e; });
    return { beds: beds, info: { mix: mix, tilt: PLACE.mix.tilt, synth: PLACE.mix.synth, bed: bedLog(beds), kept: true } };
  }
  function bedSpec(rng, kinds, o) {
    o = o || {};
    var kb = keptBed(o);
    if (kb) return kb;
    var X = idx(), db = o.db || 0, rec = X.beds.babble || [];
    var have = (kinds || []).filter(function (k) { return k === 'babble' ? sentenceVoices(o.avoid).length >= 3 || rec.length > 0 : X.beds[k] && X.beds[k].length; });
    var k = C.pick(rng, have);
    if (!k) return null;
    if (k !== 'babble') {
      // a recorded kind: the least-heard stretch among the trial's recorded kinds, this one first (R7); when all of them
      // have been heard enough for now, live babble stands in
      var amb = recorded(rng, have.filter(function (x) { return x !== 'babble'; }), { ctx: o.ctx, prefer: [k], secs: o.secs, db: db });
      if (amb) return amb;
    }
    var clips = babbleClips(rng, o.avoid, o.talkers || 6);
    if (clips.length >= 3) return { kind: 'babble', clips: clips, db: db };
    return (rec.length && recorded(rng, ['babble'], { ctx: o.ctx, secs: o.secs, db: db })) || { kind: 'ssn', db: db };
  }
  /** {id, offset} of the recorded bed among `beds` (the first ambience), or null: meta.bed (CONTRACTS-v1.1 §6). */
  function bedLog(beds) {
    var b = (beds || []).filter(function (x) { return x && x.kind === 'ambience' && x.bed; })[0];
    return b ? { id: b.bed, offset: typeof b.offset === 'number' ? b.offset : null } : null;
  }
  /* A1 fresh noise (PLAN-v1.1 A1; R10 §7: a babble sample heard again and again is learned within one sitting and
     lifts scores by ≈ 10 points, Felty 2009; recurring noise is learned without feedback and kept for weeks, Agus
     2010): one trial's noise is a mix of live babble, a synthetic noise drawn among speech-shaped noise ('ssn'),
     speech-like modulated noise ('mod') and reversed-speech babble ('rev'), and a recorded ambience at a lower share
     from an offset drawn here, all with one spectral tilt drawn within ±3 dB per octave. The shares sum to one, so the
     beds' powers add up to `db` exactly (the dial's speech vs noise; the renderer calibrates each bed by measurement).
     o = { db (total re the target), avoid (voices kept out of babble), talkers, rec: [recorded bed kinds that fit the
     scene], recP (share of trials with a recording; R7: 0.45 for Far and Echo), any (true: every recorded kind may
     stand in, rec's first), ctx and secs (the player and how long the trial plays: items/beds.js), room (true: babble
     and synthetic noise sound in the room, coloured by it; the recording stays as it was recorded) }.
     Returns { beds, info: { mix: [{kind, share, db, id?, offset?, env?}], tilt, synth, bed: {id, offset} | null } }. */
  function noiseMix(rng, o) {
    o = o || {};
    var km = keptMix(o);
    if (km) return km;
    var r = rng.fork('noise-mix'), X = idx(), db = o.db || 0, avoid = (o.avoid || []).slice();
    var tilt = Math.round((r.next() * 6 - 3) * 10) / 10, comps = [];
    var bab = babbleClips(r, avoid, o.talkers || 6);
    if (bab.length >= 3) comps.push({ kind: 'babble', clips: bab });
    else bab = [];
    var others = avoid.concat(bab.map(function (id) { return X.man[id].voice; }));
    var synth = ['ssn', 'mod', 'rev'][Math.min(2, Math.floor(r.next() * 3))];
    if (synth === 'rev') {
      var rc = babbleClips(r, others, 4);
      if (rc.length >= 3) comps.push({ kind: 'rev', clips: rc }); else synth = 'ssn';
    }
    if (synth === 'mod') {
      var env = r.next() < 0.5 ? 'babble' : 'random', mc = env === 'babble' ? babbleClips(r, others, 4) : [];
      if (env === 'babble' && mc.length < 3) env = 'random';
      comps.push(env === 'babble' ? { kind: 'mod', clips: mc, env: env, depth: 1 } : { kind: 'mod', env: env, depth: 1 });
    }
    if (synth === 'ssn') comps.push({ kind: 'ssn' });
    // the recording (R7): on o.recP of the trials (default: every trial), the least-heard stretch for this player among
    // the recordings of o.rec, or of every recorded kind with o.any (o.rec's kinds preferred); none when all are heard
    // enough for now (items/beds.js)
    var kinds = (o.rec || []).filter(function (k) { return X.beds[k] && X.beds[k].length; }), recB = null;
    if (kinds.length && (typeof o.recP !== 'number' || r.next() < o.recP)) {
      recB = recorded(r, o.any ? Object.keys(X.beds) : kinds, { ctx: o.ctx, prefer: kinds, secs: o.secs, db: 0 });
    }
    // shares: the recording 10–30 % (a lower level, jittered), the rest split 35–65 % between babble and synthetic
    var wL = recB ? 0.1 + 0.2 * r.next() : 0, u = 0.35 + 0.3 * r.next(), live = comps.length;
    comps.forEach(function (c) { c.share = live === 1 ? 1 - wL : (c.kind === 'babble' ? u : 1 - u) * (1 - wL); });
    if (recB) { recB.share = wL; comps.push(recB); }
    if (!comps.length) comps.push({ kind: 'pink', share: 1 });
    if (comps.length === 1) comps[0].share = 1;
    var beds = comps.map(function (c) {
      var b = { kind: c.kind, db: Math.round((db + 10 * Math.log10(c.share)) * 100) / 100, tilt: tilt };
      ['clips', 'env', 'depth', 'bed', 'offset'].forEach(function (k) { if (c[k] !== undefined) b[k] = c[k]; });
      if (o.room && c.kind !== 'ambience') b.room = true;
      return b;
    });
    var mix = beds.map(function (b, i) {
      var e = { kind: b.kind, share: Math.round(comps[i].share * 1000) / 1000, db: b.db };
      if (b.bed) { e.id = b.bed; e.offset = b.offset; }
      if (b.env) e.env = b.env;
      return e;
    });
    return { beds: beds, info: { mix: mix, tilt: tilt, synth: synth, bed: bedLog(beds) } };
  }
  // Talkers in a babble bed: 6, and 4–8 once variety is wide (talker count is one of the masker variations, PLAN §3).
  function bedTalkers(rng, breadth) { return breadth >= 0.6 ? 4 + 2 * Math.floor(rng.next() * 3) : 6; }
  // For the generators' variety(b0, b1) (what a rise in variety adds, named by the plateau breaker; 1.0.1, C9):
  // whether bedSpec can make each kind in this build, and whether the variety-limited voice pool grows.
  function hasBeds(kinds) { var X = idx(); return kinds.every(function (k) { return k === 'babble' || !!(X.beds[k] && X.beds[k].length); }); }
  function poolGrows(filter, minN, b0, b1) {
    return voicePool({ filter: filter, breadth: b1, minN: minN }).length > voicePool({ filter: filter, breadth: b0, minN: minN }).length;
  }

  // Synthetic training rooms: seeds 1…9999 only (probes use ≥ 10000 or measured responses). Size words map to fixed
  // lengths in the renderer (CONTRACTS §12 R1); the talker distance must stay ≤ 0.8 × the room length.
  var SIZES = ['small', 'medium', 'large', 'hall'], LEN = { small: 5, medium: 10, large: 22, hall: 38 };
  function fitSize(size, dist) {
    var i = Math.max(0, SIZES.indexOf(size));
    while (i < SIZES.length - 1 && dist > 0.8 * LEN[SIZES[i]]) i++;
    return SIZES[i];
  }
  function room(rng, rt60, dist, sizeHint) {
    var size = sizeHint || (rt60 >= 1.7 ? 'hall' : rt60 >= 0.8 ? 'large' : rt60 >= 0.5 ? 'medium' : 'small');
    return { rt60: rt60, dist: dist, size: fitSize(size, dist), seed: 1 + C.ri(rng, 9999) };
  }

  /* An item (with .text) and a voice from `pool` that has its clip of `kind`; tries items in random order.
     Returns { item, voice, clip } or null. avoidVoices are skipped when possible. fresh = {ctx, ex} (A3): the items
     this player should hear now (never heard, else the least recently heard quarter: C.freshItems) are tried first. */
  function itemVoice(rng, items, kind, pool, avoidVoices, fresh) {
    rng = C.itemRng(rng);
    var X = idx(), inPool = {}, avoid = {};
    pool.forEach(function (v) { inPool[v] = 1; });
    (avoidVoices || []).forEach(function (v) { avoid[v] = 1; });
    var order = C.shuffle(rng, items), fallback = null, tier = null;
    if (fresh && fresh.ex) {
      var pref = C.freshItems(items, function (it) { return it.text; }, fresh.ctx, fresh.ex);
      if (pref !== items) {
        tier = {}; pref.forEach(function (it) { tier[it.id || it.text] = 1; });
        order = order.filter(function (it) { return tier[it.id || it.text]; }).concat(order.filter(function (it) { return !tier[it.id || it.text]; }));
      }
    }
    for (var i = 0; i < order.length; i++) {          // every item (D4: pools of 150–300; no fixed cap)
      var it = order[i], ids = kind === 'any' && I.adapt ? I.adapt.clipsOf(it) : (X.byKT[kind + '|' + C.norm(it.text)] || []);
      // a fresh item said by a recent voice comes before an item heard lately (A3 before voice variety)
      if (fallback && tier && tier[fallback.item.id || fallback.item.text] && !tier[it.id || it.text]) return fallback;
      var vs = ids.filter(function (id) { return inPool[X.man[id].voice]; });
      if (!vs.length) continue;
      var newV = vs.filter(function (id) { return !avoid[X.man[id].voice]; });
      var id = C.pick(rng, newV.length ? newV : vs);
      var hit = { item: it, voice: X.man[id].voice, clip: id };
      if (newV.length) return hit;
      if (!fallback) fallback = hit;
    }
    return fallback;
  }
  /* R14 (CONTRACTS-v1.1 §7) cue-matched foils: the answers that items sharing a slot's cue have had — said by the same
     voice with every other word the same (the item's words with that slot's word left out). items: [{words, keys}]
     (keysOf(item) → word indices of its slots), voicesOf(item) → the voices that say it. Returns the answers (normalised;
     the item's own included) for slot ki of item `it` said by `voice`. Memoised per list name and length (per pack
     phase: each phase has its own index). */
  function cueAnswers(name, items, keysOf, voicesOf, it, ki, voice) {
    var X = idx(); X.poolCache = X.poolCache || {};
    var ck = 'cue:' + name + ':' + items.length, M = X.poolCache[ck];
    var keyOf = function (x, j, v) { var w = (x.words || []).map(C.norm), k = keysOf(x)[j]; if (k === undefined || k < 0 || !w[k]) return null; w[k] = '_'; return v + '|' + j + '|' + w.join(' '); };
    if (!M) {
      M = X.poolCache[ck] = {};
      items.forEach(function (x) {
        var ks = keysOf(x) || [], vs = voicesOf(x) || [];
        ks.forEach(function (k, j) {
          var a = C.norm((x.words || [])[k]);
          if (!a) return;
          vs.forEach(function (v) { var key = keyOf(x, j, v); if (!key) return; var L = M[key] = M[key] || []; if (L.indexOf(a) < 0) L.push(a); });
        });
      });
    }
    var key = keyOf(it, ki, voice);
    return key && M[key] ? M[key].slice() : [];
  }
  // Unique words at `keys` positions across items (the answer pool of an exercise), probe words removed.
  function keyPool(name, items, getKeys) {
    var X = idx();
    X.poolCache = X.poolCache || {};
    if (X.poolCache['keys:' + name]) return X.poolCache['keys:' + name];
    var seen = {}, out = [];
    (items || []).forEach(function (it) {
      getKeys(it).forEach(function (w) { var t = C.norm(w); if (t && !seen[t] && !X.probeWords[t]) { seen[t] = 1; out.push(t); } });
    });
    X.poolCache['keys:' + name] = out;
    return out;
  }

  I.data = { keepPlace: keepPlace, itemVoice: itemVoice, keyPool: keyPool, idx: idx, clip: clip, textOf: textOf, voice: voice, has: has, clipFor: clipFor, kindsOf: kindsOf, pool: pool,
    fromPacks: fromPacks, packOk: packOk, packTest: packTest, drawable: drawable, drawableOf: drawableOf, cueAnswers: cueAnswers,
    isProbeWord: isProbeWord, neighbours: neighbours, neighboursAll: neighboursAll, semis: semis, voicePool: voicePool, maskers: maskers, twinRatio: twinRatio, f0Of: f0Of, bed: bed,
    babbleClips: babbleClips, bedSpec: bedSpec, bedTalkers: bedTalkers, hasBeds: hasBeds, poolGrows: poolGrows, reach: reach, distOf: distOf, slotDist: slotDist, room: room, fitSize: fitSize, ROOM_LEN: LEN,
    ambienceSpec: ambienceSpec, recorded: recorded, bedLog: bedLog, noiseMix: noiseMix, BAND: BAND, bandDist: bandDist, using: using, stage: function () { return cur; },
    firstStaged: firstStaged, packStage: packStage, presentPacks: presentPacks, reset: function () { caches = {}; } };
})(typeof window !== 'undefined' ? window : globalThis);
