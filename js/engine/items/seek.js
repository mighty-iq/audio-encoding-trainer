/* Earshot engine — Seek: drag the listener through a noisy scene to find a faint voice that repeats a word and
   grows clearer up close, then name the word. Played live by ES.audio.live (not rendered offline). Field units
   −1…1 on both axes; the listener starts at the bottom centre. Dials: snr (voice vs bed up close), decoys
   (other voices calling other words), size (how close counts as found), gap (pause between calls). With
   headphones and wider variety the scene adds the head-turn view (turning toward the talker improves the better
   ear). Bet: sound-guided movement (audiomotor loop) and head-turn practice — under-tested (R3 §3, §9).
   audio.live (read by ES.audio.live.scene): bed, target, decoys, found (field units: how close counts as found; the
   locate slot's r), spatial, seed, start, headTurn; `radius` (metres per field unit) is left to the scene's default.
   meta.preview: another clip by the target voice whose words are none of the scene's (relaxed: not its called
   words), so the player knows whom to seek; its words are never options.
   1.1: the target voice from ctx.voices when the controller names talkers (requests 2026-12-03 15:31). The always-on
   floor of 1.1 A1 is a rendered-trial feature (part.live); the live scene plays its clips as they are. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;

  function val(id, i) { var d = E.dialDef('seek', id); return d.values[Math.max(d.min, Math.min(d.max, Math.round(i)))]; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function place(rng, avoid, minD, startPt) {
    for (var t = 0; t < 200; t++) {
      var p = { x: Math.round((rng.next() * 1.7 - 0.85) * 1000) / 1000, y: Math.round((rng.next() * 1.7 - 0.85) * 1000) / 1000 };
      if (startPt && dist(p, startPt) < 0.7) continue;
      if (avoid.every(function (q) { return dist(p, q) >= minD; })) return p;
    }
    return null;
  }

  function wordsOf(id) { var c = X.clip(id) || {}; return (c.words && c.words.length ? c.words : C.norm(c.text).split(' ')).map(C.norm).filter(Boolean); }
  /* fix3-core (RV11-code H1): a set never waits for a sound pack mid-set, so Seek's incidental draws (the search
     crowd, the preview, every clip of a Trace board) take only clips whose pack may be used now, looked up at draw time
     (never cached): ES.engine.items.data.packOk (a fixed set's pack scope, else the loader), else the loader itself. */
  function clipOk(id) {
    var c = X.clip(id), p = c && c.pack;
    if (!p) return true;
    if (typeof X.packOk === 'function') return !!X.packOk(p);
    var L = ES.core && ES.core.loader;
    return !L || typeof L.present !== 'function' || !!L.present(p);
  }
  function okKinds(v, kind) { return X.kindsOf(v, kind).filter(clipOk); }
  // Preview clip: same voice, none of the scene's words (target and decoys); relaxed: none of the called words.
  function previewOf(rng, v, scene, called) {
    var bad = {}, hot = {};
    scene.forEach(function (id) { wordsOf(id).forEach(function (w) { bad[w] = 1; }); });
    called.forEach(function (w) { hot[C.norm(w)] = 1; });
    var kinds = ['phrase', 'sentence', 'word'], loose = null;
    for (var i = 0; i < kinds.length; i++) {
      var cand = okKinds(v, kinds[i]).filter(function (id) { return scene.indexOf(id) < 0; });
      var ok = cand.filter(function (id) { return !wordsOf(id).some(function (w) { return bad[w]; }); });
      if (ok.length) return { clip: C.pick(rng, ok), relaxed: false };
      if (!loose) { var lo = cand.filter(function (id) { return !wordsOf(id).some(function (w) { return hot[w]; }); }); if (lo.length) loose = lo; }
    }
    return loose ? { clip: C.pick(rng, loose), relaxed: true } : null;
  }

  /** R14 preview in a crossed build: another phrase of the voice always shares its word family, so the preview is a
      shared line or the voice's introduction whose words are none of its family and numbers (loaded packs only, as
      Crowd's previewPhrase); else no preview. */
  function crossedPreview(rng, v) {
    var bad = {}, A = I.adapt;
    A.familyOf(v).concat(A.numbersOf(v)).forEach(function (w) { bad[C.norm(w)] = 1; });
    var ids = (X.drawableOf ? X.drawableOf(v, 'sentence', clipOkPack).concat(X.drawableOf(v, 'intro', clipOkPack)) : okKinds(v, 'sentence').concat(okKinds(v, 'intro')))
      .filter(function (id) { return !wordsOf(id).some(function (w) { return bad[w]; }); });
    var id = C.pick(rng, ids);
    return id ? { clip: id, relaxed: false } : null;
  }
  function clipOkPack(pack) { if (!pack) return true; if (typeof X.packOk === 'function') return !!X.packOk(pack); var L = ES.core && ES.core.loader; return !L || !L.present || !!L.present(pack); }

  function make(rng, setting, ctx) {
    ctx = ctx || {};
    var V = (ES.data && ES.data.vocab) || {}, breadth = C.breadthOf(setting, ctx);
    var dials = JSON.parse(JSON.stringify(setting.dials || {}));
    var snr = dials.snr !== undefined ? dials.snr : 10, nDec = val('decoys', dials.decoys || 0), r = val('size', dials.size || 0), gap = val('gap', dials.gap || 0);
    var A = I.adapt, phrase = A.phraseMode();
    var nouns = phrase ? A.callsign().map(function (p) { return p.word; }).filter(function (w, i, a) { return a.indexOf(w) === i; }) : X.pool('word', V.nouns || [], 2);
    var pool = X.voicePool({ filter: function (vo, v) { return phrase ? A.callsignBy(v).length > 0 : X.kindsOf(v, 'word').length > 0; }, breadth: breadth, order: ctx.playerSeed || 'p', minN: 5, avoid: ctx.avoidVoices });
    var recent = C.recentOf(ctx) || [], tp = pool.filter(function (v) { return recent.indexOf(v) < 0; });
    // the word first, uniformly among the words the pool's voices call, then a voice of the pool that calls it: no
    // word is the answer more often than another, as foils are drawn (review ST-03)
    var relaxed = [], vSet = C.narrow([tp.length ? tp : pool, pool], ctx, relaxed), wordsBy = {};
    vSet.forEach(function (v) { (phrase ? A.callsignBy(v).map(function (p) { return p.word; }) : nouns.filter(function (w) { return X.has(v, 'word', w); })).forEach(function (w) { (wordsBy[C.norm(w)] = wordsBy[C.norm(w)] || []).push(v); }); });
    var wKeys = Object.keys(wordsBy), tw0 = wKeys.length ? wKeys[C.ri(rng, wKeys.length)] : null;
    var tv = tw0 ? C.pick(rng, C.uniq(wordsBy[tw0])) : C.pick(rng, vSet);
    var used = [], start = { x: 0, y: -0.9 };
    var clipOf = {};
    function wordOf(v, want) {
      if (phrase) {
        var ps = A.callsignBy(v).filter(function (p) { return used.indexOf(p.word) < 0 && (!want || C.norm(p.word) === want); }), p = C.pick(rng, ps);
        if (!p) return null;
        used.push(p.word); clipOf[v + '|' + p.word] = p.clip; return p.word;
      }
      if (want && X.has(v, 'word', want)) { used.push(want); clipOf[v + '|' + want] = X.clipFor(v, 'word', want); return want; }
      for (var k = 0; k < 40; k++) { var w = nouns[C.ri(rng, nouns.length)]; if (used.indexOf(C.norm(w)) < 0 && X.has(v, 'word', w)) { used.push(C.norm(w)); clipOf[v + '|' + C.norm(w)] = X.clipFor(v, 'word', w); return w; } }
      return null;
    }
    var tw = wordOf(tv, tw0) || wordOf(tv);
    var tpos = place(rng, [], 0, start);
    var target = { clip: clipOf[tv + '|' + C.norm(tw)], x: tpos.x, y: tpos.y, db: snr, gapMs: Math.round(gap * 1000) };
    // decoys from the target's voice pool first, so their words follow the same answer mix (review ST-03)
    var others = X.voicePool({ filter: function (vo, v) { return phrase ? A.callsignBy(v).length > 0 : X.kindsOf(v, 'word').length > 0; }, avoid: [tv].concat(ctx.avoidVoices || []) });
    // R14 (fix3-items, requests 2026-12-04 01:57 UTC): in a crossed build the decoys come from the target's cohort first,
    // each calling another word of its family, so the decoy words that become options are words this call sign has had
    // too; a voice of the other cohort only after them (its word is never an option: `spoken` keeps the cohort's)
    var coh = phrase && A.cohortOf ? A.cohortOf(tv) : '', dvs;
    if (coh) {
      var nCoh = Math.min(nDec, A.familyOf(tv).length - 1), mates = A.cohortVoices(tv).filter(function (v) { return v !== tv && others.indexOf(v) >= 0; });
      dvs = C.sample(rng, mates.filter(function (v) { return pool.indexOf(v) >= 0; }), nCoh);          // the player's voices first
      if (dvs.length < nCoh) dvs = dvs.concat(C.sample(rng, mates.filter(function (v) { return dvs.indexOf(v) < 0; }), nCoh - dvs.length));
    } else dvs = C.sample(rng, pool.filter(function (v) { return v !== tv && others.indexOf(v) >= 0; }), nDec);
    if (dvs.length < nDec) dvs = dvs.concat(C.sample(rng, others.filter(function (v) { return dvs.indexOf(v) < 0 && (!coh || A.cohortOf(v) !== coh); }), nDec - dvs.length));
    var decoys = [], spots = [tpos];
    dvs.forEach(function (v) {
      var w = wordOf(v), p = place(rng, spots, Math.max(3 * r, 0.45), start);
      if (!w || !p) return;
      spots.push(p);
      decoys.push({ clip: clipOf[v + '|' + C.norm(w)], x: p.x, y: p.y, db: snr - 1, gapMs: Math.round(gap * 1000 * (0.8 + 0.4 * rng.next())), word: w, voice: v });
    });
    if (decoys.length < nDec) dials.decoys = decoys.length;
    C.remember(ctx, tv, null);
    // the scene's crowd is live talkers (1.1 A1, R7; fix-2 task 4): each reads its own list of sentences on its own loop
    // (ES.audio.live bed kind 'seats' with each), lists of different lengths of at least SEAT_SEC, so the crowd as a whole
    // never repeats within a search (Agus 2010: a noise repeated within a trial is learned fastest; 1.0's scene looped an
    // 8.2-s mix of one clip per talker for the whole search); babble, and from variety 0.4 reversed babble or speech-like
    // modulated noise drawn per trial
    var bAvoid = [tv].concat(decoys.map(function (d) { return d.voice; })), bSeats = crowdSeats(rng.fork('crowd'), bAvoid, X.bedTalkers(rng, breadth));
    var bKind = breadth < 0.4 ? 'babble' : ['babble', 'rev', 'mod'][Math.min(2, Math.floor(rng.fork('seek-bed').next() * 3))];
    var bedLive = bSeats.length < 3 ? { kind: 'pink', db: 0 } : { kind: 'seats', each: true, style: bKind, seats: bSeats, db: 0 };
    var hp = !!ctx.headphones;
    var pv = coh ? crossedPreview(rng, tv) : previewOf(rng, tv, [target.clip].concat(decoys.map(function (d) { return d.clip; })), [tw].concat(decoys.map(function (d) { return d.word; })));
    if (!pv) relaxed.push('no preview'); else if (pv.relaxed) relaxed.push('preview shares a name or number');
    var sid = C.seedOf(rng), spatial = hp ? 'hrtf' : 'ild';
    var live = { bed: bedLive,
      target: target, decoys: decoys.map(function (d) { return { clip: d.clip, x: d.x, y: d.y, db: d.db, gapMs: d.gapMs }; }),
      found: r, spatial: spatial, seed: setting.seed != null ? String(setting.seed) : 'seek-' + sid.toString(36), start: start, headTurn: hp && breadth >= 0.5 };
    var audio = { out: { db: -20 }, spatial: spatial, parts: [], beds: [], room: null, live: live };
    // foils follow the words reachable with this voice pool (the target's own filter; review ST-03)
    var csAll = phrase ? A.callsign() : null, dist = phrase ? X.slotDist('seek:w', X.reach('seek:cs', csAll, pool, function (p) { return [p.clip]; }), csAll, function (p) { return p.word; }) : null;
    // foils uniform over the reachable words, as the answer is (no frequency weighting: answers are uniform now)
    var S2 = dist ? dist.support : nouns;
    // R14 (a): the answers this call sign has had with the rest of its phrase (same voice, name and number) come first
    var tph = coh ? A.callsignBy(tv).filter(function (p) { return p.clip === target.clip; })[0] : null;
    var cue = tph && X.cueAnswers ? X.cueAnswers('crowd', csAll, function () { return [1, 2]; }, function (p) { return [p.voice]; }, tph, 0, tv) : null;
    var spoken = decoys.filter(function (d) { return !coh || A.cohortOf(d.voice) === coh; }).map(function (d) { return d.word; }).slice(0, 3);
    var w2 = C.slot(rng, { label: 'Which word was it calling?', answer: tw, spoken: spoken, pool: S2, draw: function (r2) { return S2[C.ri(r2, S2.length)]; }, neighbours: X.neighbours, avoid: pv ? wordsOf(pv.clip) : [], cue: cue });
    var loc = { label: 'Find the voice', kind: 'locate', answer: { x: tpos.x, y: tpos.y, r: r }, gamma: Math.round(Math.PI * r * r / 4 * 1000) / 1000, options: [], foils: {} };
    return {
      id: 'seek-' + sid.toString(36), ex: 'seek', seed: setting.seed || null,
      setting: { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup },
      audio: audio,
      question: { prompt: 'Find the voice that keeps calling one word, then name the word.', slots: [loc, w2] },
      feedback: { text: 'It was calling “' + tw + '”.', replays: [] },
      picture: { voices: [{ id: 'v0', role: 'target', x: tpos.x, y: tpos.y, label: '' }].concat(decoys.map(function (d, i) { return { id: 'v' + (i + 1), role: 'other', x: d.x, y: d.y, label: '' }; })), reveal: false },
      meta: { items: [tw], voices: [tv].concat(decoys.map(function (d) { return d.voice; })), family: null, probe: false, ctxKey: 'seek', cond: hp ? 'hp' : 'base',
        decoyWords: decoys.map(function (d) { return d.word; }), offsetDb: (X.clip(target.clip) || {}).diff || 0,
        preview: pv ? pv.clip : null, relaxed: relaxed }
    };
  }
  /* The search crowd: n talkers (seats), each reading at least SEAT_SEC of sentences (at most 8 clips) from voices other
     than the scene's; a voice with less material hands on to the next voice (as Trace's seats), and no clip is read
     twice in one crowd. Fewer than three seats: [] (the scene then plays pink noise). */
  var SEAT_SEC = 12;
  function crowdSeats(rng, avoid, n) {
    var vs = C.shuffle(rng, X.idx().voices.filter(function (v) { return avoid.indexOf(v) < 0 && okKinds(v, 'sentence').length > 0; })), seats = [], used = {}, vi = 0;
    if (vs.length < 3) return [];
    for (var k = 0; k < n; k++) {
      var ids = [], dur = 0;
      for (var guard = 0; dur < SEAT_SEC && guard < vs.length; guard++) {
        C.shuffle(rng, okKinds(vs[vi++ % vs.length], 'sentence')).forEach(function (id) { if (!used[id] && dur < SEAT_SEC && ids.length < 8) { used[id] = 1; ids.push(id); dur += durOf(id) + 0.3; } });
      }
      if (ids.length) seats.push(ids);
    }
    return seats.length >= 3 ? seats : [];
  }
  // What a rise in variety from b0 to b1 adds (make(): the voice pool; reversed babble and modulated noise from 0.4),
  // for the plateau breaker's text (1.0.1, C9).
  function variety(b0, b1) {
    var A = I.adapt, phrase = A.phraseMode(), out = [];
    if (X.poolGrows(function (vo, v) { return phrase ? A.callsignBy(v).length > 0 : X.kindsOf(v, 'word').length > 0; }, 5, b0, b1)) out.push('more voices');
    if (b0 < 0.4 && b1 >= 0.4) out.push('backgrounds of reversed and pulsing babble');
    return out;
  }
  /* ---- 1.1 D8: the Trace board (PLAN-v1.1 D8; CONTRACTS-v1.1 §10; R10 §4, Whitton et al. 2017). The study's closed
     loop: keep a fingertip on a hidden path while a sound tells how far you are from it. Here the sound is a voice in
     a crowd: on the path it plays at the board's ceiling (its level over the crowd); off the path it fades with the
     log of the distance until `sat` m, where it stops fading (the study's gradient saturated about 2 cm from the
     outline, so the fine information was near it). Score = the mean tracking error (m, time-weighted while the finger
     is down and the sound plays): Seek's skill meter. Progression is the study's ratchet, not a staircase: the
     ceiling drops after every finished board (2 dB while above +3 dB, then 1 dB) and paths gain a corner every 4
     finished boards, up to 6. Ours: three unfinished boards in a row raise the ceiling 2 dB (a safety catch: no one
     supervises this ratchet); 10 boards without a new lowest ceiling ease the next 3 (one corner fewer, or a wider
     clear band on a one-corner path) and the player is told why; a yardstick board (fixed +6 dB, 3 corners) as the
     3rd board and every 8th after measures tracking apart from the ratchet (the study's fixed yardstick board).
     Field units −1…1, 10 m per unit (Search's room). The state lives in learner.state.trace.seek (clean()). */
  var MU = 10;
  var TR = {
    LAW: { span: 15, d0: 0.4, sat: 3, mSpan: 6, lpTop: 8000, lpLow: 550 },
    R: { start: 9, top: 12, floor: -20, stepHi: 2, stepLo: 1, hiAbove: 3, catchAfter: 3, catchUp: 2, cornerEvery: 4, maxCorners: 6, stall: 10, ease: 3 },
    YARD: { ceil: 6, corners: 3, first: 2, every: 8 },
    PRACTICE: { ceil: 12, corners: 0, sat: 3.5, lenMin: 0.5, lenMax: 0.75, limitS: 40 },   // fix3-ui: a 5–7.5 m line, 40 s (two-minute start)
    GEOM: { lim: 0.84, lenMin: 0.42, lenMax: 0.8, turnMin: 50, turnMax: 125, gap: 0.42, capture: 1.5, jump: 2, reenter: 0.5, endTol: 0.8, errCap: 5 },
    LIMIT: { base: 25, perM: 3, min: 45, max: 150 },
    SOUND: { loopSec: 24, targetSec: 40, seatMin: 3, seatMax: 6, gapMs: [250, 450] },
    MUFFLE: { from: 8, share: 1 / 3 }, GOALS: [60, 120, 210], HIST: 40, YHIST: 30
  };
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function clampN(x, a, b) { return x < a ? a : x > b ? b : x; }
  function pd(px, py, a, b) {
    var vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy, t = L2 ? ((px - a[0]) * vx + (py - a[1]) * vy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var dx = a[0] + t * vx - px, dy = a[1] + t * vy - py;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function side(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function segDist(a, b, c, d) {
    if ((side(a, b, c) > 0) !== (side(a, b, d) > 0) && (side(c, d, a) > 0) !== (side(c, d, b) > 0)) return 0;
    return Math.min(pd(a[0], a[1], c, d), pd(b[0], b[1], c, d), pd(c[0], c[1], a, b), pd(d[0], d[1], a, b));
  }
  /** A hidden path with `corners` turns (field units): segments 4.2–8 m (shorter as corners grow), turns of 50–125°,
      inside the board, and every two segments that do not meet at least `gap` apart (so the clear bands of different
      parts of the path never run into each other). null when no such path turned up. */
  function genPath(rng, corners, G) {
    G = G || TR.GEOM;
    var segs = corners + 1, lenMax = Math.max(G.lenMin + 0.12, G.lenMax - 0.05 * Math.max(0, corners - 2)), lim = G.lim, s0 = lim * 0.75;
    for (var t = 0; t < 200; t++) {
      var p = [[r3(rng.next() * 2 * s0 - s0), r3(rng.next() * 2 * s0 - s0)]], h = rng.next() * 2 * Math.PI, ok = true;
      for (var k = 0; k < segs && ok; k++) {
        ok = false;
        for (var a = 0; a < 40 && !ok; a++) {
          var hk = k > 0 ? h + (G.turnMin + rng.next() * (G.turnMax - G.turnMin)) * (rng.next() < 0.5 ? -1 : 1) * Math.PI / 180 : a > 0 ? rng.next() * 2 * Math.PI : h;
          var L = G.lenMin + rng.next() * (lenMax - G.lenMin), q = [r3(p[k][0] + L * Math.sin(hk)), r3(p[k][1] + L * Math.cos(hk))];
          if (Math.abs(q[0]) > lim || Math.abs(q[1]) > lim) continue;
          var clear = true;
          for (var j = 0; j + 1 < k && clear; j++) if (segDist(p[j], p[j + 1], p[k], q) < G.gap) clear = false;
          if (clear) { p.push(q); h = hk; ok = true; }
        }
      }
      if (ok) return p;
    }
    return null;
  }
  function pathLen(pts) { var s = 0; for (var i = 0; i + 1 < pts.length; i++) s += Math.sqrt(Math.pow(pts[i + 1][0] - pts[i][0], 2) + Math.pow(pts[i + 1][1] - pts[i][1], 2)); return s * MU; }
  /** The point of the path nearest to (x, y) (field units): {d: distance (m), s: arc length from the start (m), seg}. */
  function near(pts, x, y) {
    var best = Infinity, bs = 0, acc = 0, seg = 0;
    for (var i = 0; i + 1 < pts.length; i++) {
      var a = pts[i], vx = pts[i + 1][0] - a[0], vy = pts[i + 1][1] - a[1], L2 = vx * vx + vy * vy, L = Math.sqrt(L2);
      var t = L2 ? ((x - a[0]) * vx + (y - a[1]) * vy) / L2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      var dx = a[0] + t * vx - x, dy = a[1] + t * vy - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < best - 1e-12) { best = d; bs = acc + t * L; seg = i; }
      acc += L;
    }
    return { d: best * MU, s: bs * MU, seg: seg };
  }
  /** The clarity law: 0 on the path, 1 from `sat` m away, logarithmic in between. */
  function fade(dM, law) { if (!(dM > 0)) return 0; var v = Math.log(1 + dM / law.d0) / Math.log(1 + law.sat / law.d0); return v > 1 ? 1 : v; }
  /** What the scene plays at dM metres from the path: the voice's level over the crowd and, on 'muffle' boards, a
      low-pass (8 kHz → 550 Hz, log steps) with a smaller level change. */
  function mixAt(board, dM) {
    var law = board.law, f = fade(dM, law);
    if (board.cue === 'muffle') return { snrDb: Math.round((board.ceil - law.mSpan * f) * 10) / 10, lpHz: Math.round(law.lpTop * Math.pow(law.lpLow / law.lpTop, f)) };
    return { snrDb: Math.round((board.ceil - law.span * f) * 10) / 10, lpHz: null };
  }
  /** Scoring as the finger moves (pure). add(x, y, tMs) while the finger is down and the sound plays; pause(tMs)
      when it lifts or the sound stops (paused time never counts). Error = distance (capped at 5 m) weighted by time;
      progress = the furthest point of the path traced inside the clear band (`capture` m): it grows only while the
      finger moves on from the furthest point inside the band, in steps of at most `jump` m, or when it comes back into
      the band at most `jump` m further on after a short excursion (never more than twice the band's half-width away: a
      cut corner, a drift); after a longer excursion it must come back within `reenter` m of that point (fix3-ui,
      FRESH-B M5: sweeps that only cross the band no longer count as traced). Finished within `endTol` m of the end.
      inBand = the share of the time spent inside the band. */
  function tracker(board) {
    var G = TR.GEOM, pts = board.path.pts, L = board.path.len, cap = board.capture || G.capture, end = Math.max(0, L - (board.endTol || G.endTol));
    var st = { prog: 0, sum: 0, ms: 0, off: 0, last: null, d: 0, n: 0, done: false, worst: 0, wasIn: false, lastS: 0, outMax: 0 };
    function advance(q) {
      var inBand = q.d <= cap;
      if (inBand && q.s > st.prog) {
        var ride = st.wasIn && st.lastS <= st.prog + 0.05 && q.s - st.lastS <= G.jump;     // moving on from the furthest point
        var back = !st.wasIn && q.s <= st.prog + (st.outMax <= 2 * cap ? G.jump : G.reenter);
        if (ride || back) st.prog = Math.min(q.s, st.prog + G.jump);
      }
      if (inBand) { st.wasIn = true; st.outMax = 0; } else { st.wasIn = false; if (q.d > st.outMax) st.outMax = q.d; }
      st.lastS = q.s;
    }
    function close(t) {
      if (st.last === null) return;
      var dt = t - st.last;
      dt = dt > 0 ? Math.min(dt, 5000) : 0;
      st.sum += Math.min(st.d, G.errCap) * dt; st.ms += dt;
      if (st.d > cap) st.off += dt;
      st.last = t;
    }
    return {
      add: function (x, y, t) {
        close(t);
        if (st.last === null) st.last = t;
        var q = near(pts, x, y);
        st.d = q.d; st.n++;
        if (q.d > st.worst) st.worst = q.d;
        advance(q);
        if (!st.done && st.prog >= end) st.done = true;
        return { d: q.d, s: q.s, prog: st.prog, done: st.done };
      },
      pause: function (t) { close(t); st.last = null; },
      activeMs: function (t) { return st.ms + (st.last !== null && t > st.last ? Math.min(t - st.last, 5000) : 0); },
      peek: function () { return { prog: Math.round(st.prog * 100) / 100, d: Math.round(st.d * 100) / 100, n: st.n, done: st.done, ms: Math.round(st.ms) }; },
      result: function (t) {
        close(t); st.last = null;
        var err = st.ms > 0 ? st.sum / st.ms : st.d;
        return { err: Math.round(err * 100) / 100, prog: end > 0 ? Math.min(1, Math.round(st.prog / end * 1000) / 1000) : 1, finished: st.done,
          ms: Math.round(st.ms), off: Math.round(st.off), n: st.n, worst: Math.round(st.worst * 100) / 100, len: Math.round(L * 10) / 10,
          inBand: st.ms > 0 ? Math.round((st.ms - st.off) / st.ms * 1000) / 1000 : 0 };
      }
    };
  }

  // ---- the ratchet's record (learner.state.trace.seek; merges by `at`)
  function fresh() {
    var R = TR.R;
    return { v: 1, at: 0, ceil: R.start, low: R.start + 1, k: 1, n: 0, fin: 0, miss: 0, stall: 0, ease: 0, prac: 0, ms: 0, sec: 0, wk: { k: '', s: 0 }, h: [], y: [],
      weeks: { on: false, goal: 60, since: '' } };
  }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  /** A stored record repaired entry by entry (null when it is not one). */
  function clean(r) {
    if (!r || typeof r !== 'object' || r.v !== 1) return null;
    var R = TR.R, o = fresh();
    if (num(r.at) && r.at > 0) o.at = r.at;
    if (num(r.ceil)) o.ceil = clampN(Math.round(r.ceil * 2) / 2, R.floor, R.top);
    if (num(r.low)) o.low = clampN(r.low, R.floor, R.start + 1);
    if (num(r.k)) o.k = clampN(Math.round(r.k), 1, R.maxCorners);
    ['n', 'fin', 'miss', 'stall', 'ease', 'prac', 'ms', 'sec'].forEach(function (f) { if (num(r[f]) && r[f] >= 0) o[f] = Math.floor(r[f]); });
    if (r.wk && typeof r.wk === 'object' && typeof r.wk.k === 'string' && num(r.wk.s) && r.wk.s >= 0) o.wk = { k: r.wk.k.slice(0, 10), s: Math.floor(r.wk.s) };
    o.ease = Math.min(o.ease, R.ease); o.miss = Math.min(o.miss, R.catchAfter - 1); o.fin = Math.min(o.fin, o.n);
    if (Array.isArray(r.h)) o.h = r.h.filter(function (x) { return Array.isArray(x) && x.length >= 5 && x.slice(0, 5).every(num); })
      .map(function (x) { return x.slice(0, 7).map(function (v) { return num(v) ? v : 0; }); }).filter(function (x) { return x[4] || x[1] >= 5; }).slice(-TR.HIST);     // C-12: not the ones given up at the start
    if (Array.isArray(r.y)) o.y = r.y.filter(function (x) { return Array.isArray(x) && x.length >= 2 && num(x[0]) && num(x[1]); })
      .map(function (x) { return x.slice(0, 3).map(function (v) { return num(v) ? v : 0; }); }).filter(function (x) { return x[2] || x[1] >= 5; }).slice(-TR.YHIST);
    var w = r.weeks;
    if (w && typeof w === 'object') o.weeks = { on: w.on === true, goal: TR.GOALS.indexOf(w.goal) >= 0 ? w.goal : 60, since: typeof w.since === 'string' ? w.since.slice(0, 10) : '' };
    return o;
  }
  function load(lr) { var t = lr && lr.state && lr.state.trace; return clean(t && t.seek) || fresh(); }
  function save(lr, st) { if (!lr || !lr.state) return; lr.state.trace = lr.state.trace && typeof lr.state.trace === 'object' ? lr.state.trace : {}; lr.state.trace.seek = st; }
  function isYard(n) { var Y = TR.YARD; return n === Y.first || (n > Y.first && (n - Y.first) % Y.every === 0); }
  // given up with less than LEFT m of the line traced and never LEFT m away from it (the view's own rule for "still at the start ring");
  // boards stored before 1.3 kept no path: there an unfinished one with an error under 0.05 m (contracts K26)
  var LEFT = 0.6;
  function notWalked(res) { return !res.finished && (typeof res.prog === 'number' ? res.prog * (res.len || 0) < LEFT && !((num(res.worst) ? res.worst : res.err) >= LEFT) : res.err < 0.05); }
  /** The record after a board: {st, notes:[{kind, …}]} (kinds: low, down, floor, corner, hold, catch, stall, yard). */
  function after(st0, board, res, now) {
    var st = clean(JSON.parse(JSON.stringify(st0 || fresh()))) || fresh(), R = TR.R, notes = [];
    st.at = now || st.at;
    if (board.practice) { if (res.finished) st.prac++; return { st: st, notes: notes }; }
    st.n++; st.ms += Math.max(0, res.ms || 0);
    // 1.3 C-12: a board given up before the finger left the start is a miss without a tracking error to keep (about 0 m, which
    // flattered the meter and could fake a gain between yardsticks): it enters neither the history nor the yardsticks
    if (notWalked(res)) {
      if (board.yard) return { st: st, notes: notes };
    } else st.h.push([now || 0, Math.round(res.err * 100), board.ceil, board.corners, res.finished ? 1 : 0, board.yard ? 1 : 0, board.cue === 'muffle' ? 1 : 0]);
    if (st.h.length > TR.HIST) st.h.splice(0, st.h.length - TR.HIST);
    if (board.yard) {
      st.y.push([now || 0, Math.round(res.err * 100), res.finished ? 1 : 0]);
      if (st.y.length > TR.YHIST) st.y.splice(0, st.y.length - TR.YHIST);
      notes.push({ kind: 'yard', err: res.err, first: st.y.length > 1 ? st.y[0][1] / 100 : null });
      return { st: st, notes: notes };
    }
    if (board.eased && st.ease > 0) st.ease--;
    if (res.finished) {
      st.fin++; st.miss = 0;
      if (board.ceil < st.low) { st.low = board.ceil; st.stall = 0; notes.push({ kind: 'low', ceil: board.ceil }); } else st.stall++;
      var c1 = Math.max(R.floor, st.ceil - (st.ceil > R.hiAbove ? R.stepHi : R.stepLo));
      notes.push(c1 < st.ceil ? { kind: 'down', from: st.ceil, to: c1 } : { kind: 'floor', ceil: st.ceil });
      st.ceil = c1;
      if (st.fin % R.cornerEvery === 0 && st.k < R.maxCorners) { st.k++; notes.push({ kind: 'corner', k: st.k }); }
    } else {
      st.miss++; st.stall++;
      if (st.miss >= R.catchAfter) { var c2 = Math.min(R.top, st.ceil + R.catchUp); notes.push({ kind: 'catch', from: st.ceil, to: c2, n: R.catchAfter }); st.ceil = c2; st.miss = 0; }
      else notes.push({ kind: 'hold', ceil: st.ceil, left: R.catchAfter - st.miss });
    }
    if (st.stall >= R.stall && !st.ease) { st.ease = R.ease; st.stall = 0; notes.push({ kind: 'stall', ceil: st.ceil, boards: R.stall, ease: R.ease, how: st.k > 1 ? 'corner' : 'wide' }); }
    return { st: st, notes: notes };
  }
  function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  /** Seek's skill meter: tracking error (m; lower is better) on recent boards and on the yardstick boards. */
  function meter(st) {
    st = st || fresh();
    var rows = st.h.filter(function (r) { return !r[5]; }), last5 = rows.slice(-5).map(function (r) { return r[1] / 100; }), y = st.y.map(function (r) { return r[1] / 100; });
    var r2 = function (x) { return x === null ? null : Math.round(x * 100) / 100; };
    return { boards: st.n, finished: st.fin, ceil: st.ceil, low: st.low <= TR.R.start ? st.low : null, corners: st.k, recent: r2(median(last5)), recentN: last5.length,
      yard: y, yardFirst: r2(mean(y.slice(0, 2))), yardNow: r2(mean(y.slice(-2))), yardN: y.length, ms: st.ms };
  }

  // ---- a board: the path, the ceiling and the sounds (a talker's playlist against a seated crowd)
  function speechOf(v) { return okKinds(v, 'sentence').concat(okKinds(v, 'phrase')); }   // loaded packs only (clipOk)
  function durOf(id) { var c = X.clip(id); return c && c.dur > 0 ? c.dur : 2; }
  function sounds(rng, ctx, nSeats) {
    var S = TR.SOUND, sum = function (ids) { return ids.reduce(function (a, id) { return a + durOf(id); }, 0); };
    var pool = X.voicePool({ filter: function (vo, v) { return sum(speechOf(v)) >= 12; }, breadth: ctx.breadth === undefined ? 0.4 : ctx.breadth, order: ctx.playerSeed || 'p', minN: 6, avoid: ctx.avoidVoices });
    if (!pool.length) pool = X.voicePool({ filter: function (vo, v) { return speechOf(v).length > 0; } });
    if (!pool.length) return null;
    var recent = ctx.recentVoices || [], fresh1 = pool.filter(function (v) { return recent.indexOf(v) < 0; });
    var tv = C.pick(rng, fresh1.length ? fresh1 : pool), tc = [], ts = 0;
    C.shuffle(rng, okKinds(tv, 'sentence')).concat(C.shuffle(rng, okKinds(tv, 'phrase'))).forEach(function (id) { if (ts < S.targetSec && tc.length < 16) { tc.push(id); ts += durOf(id) + 0.35; } });
    var others = C.shuffle(rng, X.idx().voices.filter(function (v) { return v !== tv && speechOf(v).length > 0; })), seats = [], vi = 0;
    for (var k = 0; k < nSeats && others.length; k++) {
      var ids = [], dur = 0, guard = 0;
      while (dur < S.loopSec + 2 && guard++ < 40) {
        C.shuffle(rng, speechOf(others[vi++ % others.length])).forEach(function (id) { if (dur < S.loopSec + 2 && ids.length < 24) { ids.push(id); dur += durOf(id) + 0.3; } });
      }
      seats.push(ids);
    }
    return { voice: tv, clips: tc, seats: seats };
  }
  function phaseOf(ctx) {
    if (ctx.packs === 'first' || ctx.packs === 'all' || ctx.packs === 'present') return ctx.packs === 'all' ? null : ctx.packs;
    return E.packs && E.packs.phase(ctx.learner || E.learner) === 'first' ? 'first' : null;
  }
  /** One board for the record `st`. ctx: {practice, fixed (a set that does not teach: yardstick settings), seed,
      breadth, playerSeed, avoidVoices, recentVoices, headphones, packs, learner}. */
  function traceBoard(rng, st, ctx) {
    ctx = ctx || {}; st = st || fresh();
    var Y = TR.YARD, PR = TR.PRACTICE, practice = !!ctx.practice, fixed = !!ctx.fixed, yard = !practice && (fixed || isYard(st.n));
    var eased = !practice && !yard && st.ease > 0, ceil = practice ? PR.ceil : yard ? Y.ceil : st.ceil;
    var want = practice ? PR.corners : yard ? Y.corners : st.k - (eased && st.k > 1 ? 1 : 0), law = JSON.parse(JSON.stringify(TR.LAW));
    if (practice) law.sat = PR.sat; else if (eased && st.k <= 1) law.sat = Math.round(TR.LAW.sat * 15) / 10;
    var cue = practice || yard || st.n < TR.MUFFLE.from || rng.fork('cue').next() >= TR.MUFFLE.share ? 'level' : 'muffle';
    var pts = null, G = practice ? Object.assign({}, TR.GEOM, { lenMin: PR.lenMin, lenMax: PR.lenMax }) : TR.GEOM;   // the practice line: 5–7.5 m
    for (var k = want; k >= 0 && !pts; k--) pts = genPath(rng.fork('path:' + k), k, G);
    var len = pathLen(pts), S = TR.SOUND, nSeats = practice ? 4 : S.seatMin + C.ri(rng.fork('seats'), S.seatMax - S.seatMin + 1);
    var snd = X.using(phaseOf(ctx), function () { return sounds(rng.fork('sound'), ctx, nSeats); });
    var sid = C.seedOf(rng), seed = ctx.seed != null ? String(ctx.seed) : 'trace-' + sid.toString(36);
    return { id: 'trace-' + sid.toString(36), kind: 'trace', seed: seed, practice: practice, yard: yard, fixed: fixed, eased: eased,
      ceil: ceil, corners: pts.length - 2, cue: cue, law: law, path: { pts: pts, len: Math.round(len * 100) / 100 }, start: pts[0],
      capture: TR.GEOM.capture, endTol: TR.GEOM.endTol, limitS: practice ? PR.limitS : Math.round(clampN(TR.LIMIT.base + TR.LIMIT.perM * len, TR.LIMIT.min, TR.LIMIT.max)),
      voice: snd ? snd.voice : null,
      live: snd ? { target: { clips: snd.clips, gapMs: S.gapMs.slice(), db: 0 }, bed: { kind: 'seats', seats: snd.seats, db: 0, loopSec: S.loopSec },
        spatial: ctx.headphones ? 'hrtf' : 'ild', seed: seed, mix: { snrDb: ceil, lp: cue === 'muffle' }, smoothMs: 50 } : null };
  }
  /** The board as a TrialSpec for the session's record and trial rows (no learner update: the ratchet is its own). */
  function traceSpec(b) {
    return { id: b.id, ex: 'seek', seed: b.seed,
      setting: { dials: { ceil: b.ceil, corners: b.corners }, focus: 'ceil', anchor: false, warmup: !!b.practice, cond: { id: 'trace', label: 'Trace', family: 'trace', kind: 'distinct' } },
      audio: { out: { db: -20 }, spatial: b.live ? b.live.spatial : 'mono', parts: [], beds: [], room: null, live: b.live },
      question: { prompt: 'Trace the hidden path by ear.', slots: [{ label: 'Trace the path', kind: 'trace', answer: null, options: [], foils: {} }] },
      feedback: { text: '', replays: [] }, picture: { voices: [], reveal: false },
      meta: { items: [], voices: b.voice ? [b.voice] : [], family: null, probe: false, ctxKey: 'seek', cond: 'trace', board: 'trace', traceYard: !!b.yard,
        trace: { ceil: b.ceil, corners: b.corners, cue: b.cue, len: b.path.len, eased: !!b.eased, practice: !!b.practice }, relaxed: [] } };
  }
  /** Every clip a board plays (to preload while the previous board's feedback is on screen). */
  function traceClips(b) { var L = b && b.live; return L ? L.target.clips.concat([].concat.apply([], L.bed.seats || [])).filter(function (x, i, a) { return a.indexOf(x) === i; }) : []; }

  I.seek = { make: make, variety: variety, ready: function () { return I.adapt.ready('seek'); },
    trace: { TR: TR, genPath: genPath, pathLen: pathLen, near: near, fade: fade, mixAt: mixAt, tracker: tracker, fresh: fresh, clean: clean, load: load,
      save: save, isYard: isYard, after: after, meter: meter, board: traceBoard, spec: traceSpec, clips: traceClips, M_PER_UNIT: MU } };
})(typeof window !== 'undefined' ? window : globalThis);
