/* Earshot engine — Conversation (PLAN-v1.1 D7; CONTRACTS-v1.1 §10; brief docs/dev/briefs/m6-conv.md). Two or three
   people take turns at a party (original scripted exchanges: vocab.conversations, 4–5 one-sentence turns, the cast's
   Kokoro and the Piper LibriTTS voices; docs/dev/STIMULI.md, 1.1 M6). After the exchange the player answers a gist
   question about what was said and says who said the answer (closed set below the top step); at the typed top step two
   gist questions are typed. Bet: following a conversation, switching attention from talker to talker as turns change
   (a talker switch between turns cost about 10 points of words and 7–9 of comprehension: Lin & Carlile 2015,
   docs/research/R3 §5; whether practice lowers that cost is untested: R3 §14 item 10).
   Dials, registered here at load (js/engine/dials.js is not edited): snr (speech vs the party noise), talkers (2 | 3),
   overlap (turn timing: clear pauses → overlaps of up to 0.5 s), similar (mixed → same sex → same sex, similar pitch;
   the last only with two talkers: a delivery limit), and D9's live swell and pace once their kind has entered
   (stage.js). Every voice gets the always-on floor (A1); the noise is a fresh mix each trial (A1, items/data.js).
   The exchanges, who says the answer, least-heard-first choice (A3) and the answer slots live in
   js/engine/items/conversation-pick.js (ES.engine.items.convPick); this file holds the dials and the trial. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var I = E.items = E.items || {};
  var EX = 'conversation';
  function C() { return I.common; }
  function X() { return I.data; }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function logit(p) { return Math.log(p / (1 - p)); }

  /* ---- dials (D7). overlap: the gap from one turn's last word to the next turn's first word, drawn per turn change
     within [lo, hi] s (negative: the next talker starts before the last one has finished); the steps are ours. */
  var OVERLAP = [{ lo: 0.5, hi: 0.9 }, { lo: 0.25, hi: 0.5 }, { lo: 0.05, hi: 0.25 }, { lo: -0.15, hi: 0.1 }, { lo: -0.3, hi: 0 }, { lo: -0.5, hi: -0.15 }];
  var OVERLAP_PH = ['clear pauses between turns', 'short pauses between turns', 'quick replies', 'turns overlapping now and then', 'turns often overlapping',
    'turns overlapping by up to 0.5 s'];
  function ord(id, label, unit, values, levels, o) {
    var d = { id: id, label: label, unit: unit, kind: 'ord', min: 0, max: values.length - 1, step: 1, dir: 1, start: 0, slope: o.slope, comfort: 0, margin: 0,
      levels: levels, values: values, prior: o.prior, drift: 0.035 };
    if (o.live) d.live = o.live;
    if (o.stressFrom !== undefined) d.stressFrom = o.stressFrom;
    return d;
  }
  // slope priors (logit per unit) are assumptions to be learned: sentences in babble ≈ 6 %/dB (R4's conversion: 0.25/dB)
  var DIALS = [
    { id: 'snr', label: 'Speech vs the party', unit: 'dB', kind: 'cont', min: -10, max: 25, step: 0.5, dir: -1, start: 15, comfort: 15, slope: 0.25,
      prior: { m: 2, s: 5 }, drift: 0.08, margin: 0 },
    ord('talkers', 'Voices talking', 'voices', [2, 3], ['2 voices', '3 voices'], { slope: 0.6, prior: { m: 1.5, s: 1 } }),
    ord('overlap', 'Turn-taking', '', OVERLAP, ['clear pauses', 'short pauses', 'quick replies', 'some overlap', 'frequent overlap', 'overlaps up to 0.5 s'],
      { slope: 0.3, prior: { m: 3.5, s: 1.5 } }),
    ord('similar', 'Voice similarity', '', [0, 1, 2], ['mixed voices', 'same-sex voices', 'same sex, similar pitch'], { slope: 0.5, prior: { m: 2, s: 1 } })
  ];
  // D9 live voices as in Echo (R13 §7.7: change during encoding costs most, so pace stops at ±35 %)
  var LIVE = [
    ord('swell', 'Loudness moves', 'dB', [0, 3, 6, 9, 12, 15], ['none', '3 dB', '6 dB', '9 dB', '12 dB', '15 dB'], { slope: 0.25, prior: { m: 3.5, s: 2 }, live: 'swell' }),
    ord('pace', 'Uneven pace', '%', [0, 0.2, 0.35], ['none', '±20 %', '±35 %'], { slope: 0.2, prior: { m: 3.5, s: 2 }, live: 'pace', stressFrom: 3 })
  ];
  // guessing floor per slot: 1/4 for the gist question, 1/k for who said it (B9: 1/(1 + other voices))
  var META = { gamma: 0.33, slots: 2, primary: 'snr', setTrials: 10, secPerTrial: 22.9,   // seconds: R22 §2.3 (dials.js)
    gammaOf: function (dl) { var k = Math.round(+((dl && dl.talkers) || 0)) >= 1 ? 3 : 2; return Math.round((0.25 + 1 / k) / 2 * 1000) / 1000; } };
  // with three talkers the content has mixed and same-sex classes only: "similar pitch" is a two-talker step
  var LIMITS = { 'conversation.similar': { at: function (dl) { return Math.round(+((dl && dl.talkers) || 0)) >= 1 ? 1 : null; }, any: function () { return null; } } };

  function dialDef(id) { var a = (E.dials && E.dials[EX]) || DIALS.concat(LIVE); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  // the dial in running text ("speech 6 dB over the party", "turns overlapping by up to 0.5 s")
  function phrase(id, v) {
    var d = dialDef(id);
    if (!d || v === undefined || v === null || typeof v !== 'number') return '';
    var li = d.kind === 'ord' ? clamp(Math.round(v), d.min, d.max) : null, m = Math.abs(Math.round(v * 2) / 2);
    if (d.live) return li === 0 ? (d.live === 'swell' ? 'a steady loudness' : 'a steady pace') : (d.live === 'swell' ? 'loudness moving by ' : 'a pace uneven by ') + d.levels[li];
    if (id === 'snr') return m === 0 ? 'speech as loud as the party' : 'speech ' + m + ' dB ' + (v > 0 ? 'over' : 'under') + ' the party';
    if (id === 'overlap') return OVERLAP_PH[li];
    if (id === 'talkers') return d.levels[li] + ' talking';
    if (id === 'similar') return 'voices: ' + d.levels[li];
    return '';
  }
  function wrapPhrase() {
    var orig = E.dialPhrase;
    if (typeof orig !== 'function' || orig.__conv) return;
    var w = function (ex, id, v) { if (ex === EX) { var p = phrase(id, v); if (p) return p; } return orig.apply(this, arguments); };
    w.__conv = true;
    E.dialPhrase = w;
  }
  // margins as dials.js computes them ("the other dials sit this far below your edge"; four typical dials)
  function margins() {
    var md = E.model || { target: 0.72, fc: 0.92, lapse: 0.04 }, fT = (md.target - META.gamma) / (1 - META.gamma - md.lapse);
    var zStar = logit(Math.min(0.99, fT / Math.pow(md.fc, DIALS.length - 1)));
    DIALS.concat(LIVE).forEach(function (d) { d.margin = Math.round(Math.max(0, logit(md.fc) - zStar) / d.slope * 10) / 10; });
  }
  var registered = false;
  /** Adds the exercise's dials, model constants, live dials and delivery limit to the engine's tables (idempotent). */
  function register() {
    if (registered) return true;
    if (!E.dials || !E.dialMeta) return false;
    margins();
    if (!E.dials[EX]) E.dials[EX] = DIALS.slice();
    if (!E.dialMeta[EX]) E.dialMeta[EX] = META;
    if (E.liveDials && !E.liveDials[EX]) E.liveDials[EX] = LIVE;
    // the learner has already installed the live dials (learner.js at load): add ours the same way
    if (typeof E.installLive === 'function' && E.live && typeof E.live.installed === 'function' && E.live.installed()) E.installLive();
    if (E.limits && E.limits.LIMITS) Object.keys(LIMITS).forEach(function (k) { if (!E.limits.LIMITS[k]) E.limits.LIMITS[k] = LIMITS[k]; });
    wrapPhrase();
    fresh();
    registered = true;
    return true;
  }
  // R14 c: flow notes each answered trial's item (meta.itemKey: the exchange) in the learner's `items` record only for
  // the exercises items/common.js lists; Conversation adds itself, as it adds its dials, so a return can be recognised
  function fresh() { var F = C() && C().FRESH; if (F && F.ex && !F.ex[EX]) F.ex[EX] = 1; }


  /* ---- material and choices: js/engine/items/conversation-pick.js (ES.engine.items.convPick, loaded first) ---- */
  function P() { return I.convPick; }
  function content() { return P().content(); }

  /* ---- the trial ---- */
  function makeRaw(rng, setting, ctx) {
    // 1.2 parity rule: the exchanges whose turns are all in packs the draw may use (a fixed set's fromPacks scope, else
    // what is loaded: items/data.js packTest); every exchange once the gate has loaded the packs (conversation-pick.js)
    var k = P().content(typeof X().packTest === 'function' ? X().packTest() : null);
    if (!k.list.length) throw new Error('conversation: no exchanges in this build');
    var dials = JSON.parse(JSON.stringify(setting.dials || {})), relaxed = [], limited = null, breadth = C().breadthOf(setting, ctx), memo = C().memo(ctx);
    var dS = dialDef('snr'), snr = num(dials.snr) !== null ? clamp(dials.snr, dS.min, dS.max) : dS.start;
    var tk = clamp(Math.round(+dials.talkers || 0), 0, 1), sim = clamp(Math.round(+dials.similar || 0), 0, 2), ov = clamp(Math.round(+dials.overlap || 0), 0, OVERLAP.length - 1);
    var cf = P().classFor(k, tk, sim, relaxed);
    if (cf.similar < sim) limited = { similar: sim };
    cf = P().steer(k, cf, setting, ctx, relaxed);          // R14 c: unheard exchanges of the nearest class first
    dials.snr = snr; dials.talkers = cf.talkers; dials.similar = cf.similar; dials.overlap = ov;
    // the exchange, its question and the part heard (turns sk … n − 1 − ct: joined late or left early, R13)
    var pick = P().choose(rng, k, cf.cls, setting, ctx, memo), e = pick.e, q = pick.q, sk = pick.s || 0, ct = pick.c || 0;
    if (!ctx.tutorial) memo.convUsed = (memo.convUsed || []).filter(function (id) { return id !== e.id; }).concat([e.id]).slice(-40);
    var played = e.turns.slice(sk, e.turns.length - ct), sp = P().speakers(e, sk, ct), vOf = function (role) { return sp.indexOf(role); }, said = {};
    played.forEach(function (t) { t.words.forEach(function (w) { said[w] = 1; }); });
    // turn-taking: each turn starts a gap (or an overlap) after the last word of the turn before
    var hp = !!ctx.headphones, tr = rng.fork('timing'), o = OVERLAP[ov], parts = [], gaps = [], at = 0.5, prev = null, end = 0, az = null;
    if (hp) { var spr = 25 + Math.round(tr.next() * 20), mid = Math.round(tr.next() * 16 - 8); az = C().shuffle(tr, e.talkers === 3 ? [-spr, mid, spr] : [-spr, spr]); }
    played.forEach(function (t) {
      if (prev) {
        at = Math.max(prev.at + prev.t.on + 0.3, prev.at + prev.t.off + o.lo + (o.hi - o.lo) * tr.next() - t.on);
        gaps.push(r3(at + t.on - (prev.at + prev.t.off)));
      }
      var p = { clip: t.clip, at: r3(at), db: 0, role: 'target' };
      if (hp) p.az = az[t.role];
      parts.push(p);
      prev = { at: r3(at), t: t };
      end = Math.max(end, at + t.dur);
    });
    // now and then a room once variety is wide (as Crowd), never in a tutorial
    var rr = rng.fork('room'), room = null;
    if (!ctx.tutorial && breadth >= 0.6 && rr.next() < 0.25) {
      room = X().room(rr, [0.4, 0.5, 0.6, 0.7][Math.floor(rr.next() * 4)], 1.5);
      parts.forEach(function (p) { p.room = true; });
    }
    // the party: a fresh mix every trial (A1: live babble, a synthetic noise, a party or café recording at a lower share)
    var mix = X().noiseMix(rng, { db: -snr, avoid: e.voices, talkers: X().bedTalkers(rng.fork('bed-talkers'), breadth), rec: ['party', 'cafe'],
      recP: ctx.tutorial ? 0 : 0.45, ctx: ctx, secs: end + 1, room: !!room });
    // D9 + A1: every talker moves alike (a dip or a lean sits on the asked word in its turn)
    var L = C().liveFor(EX, setting, ctx, dials), qi = q.turn - sk;
    ['swell', 'pace'].forEach(function (kd) { if (typeof dials[kd] === 'number') dials[kd] = L.levels[kd] || 0; });
    if (L.limited) limited = Object.assign(limited || {}, L.limited);
    var liveInfo = C().applyLive(parts, L, rng, { keys: function (p, i) { return i === qi ? [q.word] : null; } });
    var audio = { out: { db: -20 }, dur: Math.round((end + 0.6) * 100) / 100, spatial: hp ? 'hrtf' : 'mono', parts: parts, beds: mix.beds, room: room };
    var lead = C().leadIn(audio, rng, ctx);
    // questions (R17): the gist question with its written options and who said its answer; at the typed top step two
    // gist questions
    var typed = !!(setting.answer && setting.answer.mode === 'type'), qs = [q], slots = [P().gistSlot(rng.fork('gist'), q, said, { mix: !!pick.mix })];
    if (typed) {
      var rest = P().asked(e, sk, ct).filter(function (x) { return x !== q; }), q2 = rest.length ? rest[C().ri(rng.fork('q2'), rest.length)] : null;
      if (q2) { qs.push(q2); slots.push(P().gistSlot(rng.fork('gist2'), q2, said)); }
    } else slots.push(P().whoSlot(e.talkers, vOf(q.role), q));
    var scoredAt = slots.map(function (s) { var x = qs.filter(function (y) { return y.id === s.q; })[0] || q; return [[x.turn - sk, [x.word]]]; });
    var text = P().transcript(e, sk, ct);
    // R14 c: a player who heard this exchange before may answer from memory (returns ask another question, R13, but the
    // words of the exchange were heard, and shown after a miss): its trials train and are logged, and the learner, the
    // plateau check, marks and the level leave them out, until its wait is over (1.3 P8: conversation-pick.js memory)
    var seen = ctx.tutorial || !ctx.learner ? null : P().memory(ctx)[e.id], memo2 = !!seen && !seen.ok, ret = seen ? seen.ret : null;
    // the field: the talkers numbered in the order they speak (where they stand with headphones; otherwise drawn
    // together, all from one place), the party around them
    var vs = [];
    sp.forEach(function (role, i) { vs.push({ id: 'conv-v' + (i + 1), role: 'target', az: hp ? az[role] : (i - (e.talkers - 1) / 2) * 32, dist: 1.3, label: String(i + 1) }); });
    [[-118, 2.7], [64, 2.5], [152, 2.9], [-52, 3.1], [110, 3.0]].forEach(function (pp, i) { vs.push({ id: 'conv-b' + i, role: 'other', az: pp[0], dist: pp[1], label: '' }); });
    var alone = { out: audio.out, dur: audio.dur, spatial: audio.spatial, parts: JSON.parse(JSON.stringify(parts)), beds: [], room: room };
    return {
      id: 'conversation-' + C().seedOf(rng).toString(36), ex: EX, seed: setting.seed || null,
      setting: { dials: dials, focus: setting.focus, anchor: !!setting.anchor, warmup: !!setting.warmup, live: C().liveSetting(L), answer: setting.answer || undefined },
      audio: audio,
      question: { prompt: typed ? (slots.length > 1 ? 'Listen, then type both answers.' : 'Listen, then type the answer.') : 'Listen to the whole conversation.', slots: slots },
      // after a miss the shell replays the same mix with the words on screen (A5)
      feedback: { text: text, replays: [C().withWords(audio), { label: 'The voices alone', audio: alone }] },
      picture: { voices: vs, maxDist: 3.2, labels: false, title: 'A conversation of ' + e.talkers + ' voices at a party, numbered in the order they speak' +
        (hp ? '' : ', all from the same place') + '; the questions come after it' },
      meta: { items: [e.id].concat(qs.map(function (x) { return x.id; })), voices: [e.voices[q.role]].concat(sp.filter(function (r) { return r !== q.role; }).map(function (r) { return e.voices[r]; })),
        roles: e.voices.slice(), family: null, probe: false, ctxKey: EX, cond: cf.cls, offsetDb: 0, text: text, exchange: e.id, question: q.id,
        itemKey: P().itemKey(e), memoryPossible: memo2, ret: ret,
        questions: qs.map(function (x) { return x.id; }), topic: e.topic, talkers: e.talkers, skip: sk, cut: ct, version: pick.key || 'full', speakers: sp, answerRole: q.role, answerVoice: vOf(q.role) + 1,
        answerTurn: q.turn, turns: parts.map(function (p, i) { var t = played[i]; return { role: t.role, v: vOf(t.role), clip: t.clip, at: p.at, from: r3(p.at + t.on), to: r3(p.at + t.off) }; }),
        gaps: gaps, overlap: { lo: o.lo, hi: o.hi }, spatial: hp, az: az, relaxed: relaxed, limited: limited, f0gap: e.f0gap, levelRank: 1, leadIn: lead,
        scoredAt: scoredAt, live: liveInfo, stress: L.stress, bed: X().bedLog(mix.beds), masker: mix.info, maskers: [], maskerWords: [],
        yardstick: C().yardstick(setting, ctx), roomInfo: room, cursor: pick.cursor || null }
    };
  }
  // The pack phase a call runs in (as js/engine/packs.js does for the other generators): ctx.packs when named; a
  // tutorial takes the app learner's. The turns come from the conversation pack in any phase (it has no first-day
  // material), so a first-day player who picks Conversation waits for that pack (ES.audio.assets).
  function stageFor(ctx) {
    if (ctx.packs === 'first' || ctx.packs === 'all' || ctx.packs === 'present') return ctx.packs === 'all' ? null : ctx.packs;
    if (ctx.tutorial && E.packs && typeof E.packs.phase === 'function') return E.packs.phase(E.learner);
    return undefined;
  }
  function make(rng, setting, ctx) {
    register(); fresh();
    setting = setting || {}; ctx = ctx || {};
    var c = C(), run = function () { return c.using ? c.using({ ex: EX, setting: setting, ctx: ctx }, function () { return makeRaw(rng, setting, ctx); }) : makeRaw(rng, setting, ctx); };
    var st = stageFor(ctx);
    return st === undefined || typeof X().using !== 'function' ? run() : X().using(st, run);
  }
  function exposure(rng, setting, ctx) { var t = make(rng, setting, ctx); return [{ text: t.meta.text, audio: t.audio }]; }
  // what a rise in variety adds (for the plateau breaker's words): rooms and the 4–8-talker babble from 0.6
  function variety(b0, b1) { return b0 < 0.6 && b1 >= 0.6 ? ['an echoing room in some conversations', 'more or fewer people talking in the background'] : []; }
  function ready() { register(); return content().list.length > 0; }

  var G = { make: make, exposure: exposure, variety: variety, ready: ready, content: content, phrase: phrase, register: register,
    DIALS: DIALS, LIVE: LIVE, META: META, LIMITS: LIMITS, OVERLAP: OVERLAP };
  // the material's helpers under their old names (tests and tools read them from the generator)
  ['classFor', 'passOrder', 'speakers', 'asked', 'balance', 'itemAt', 'CLASSES', 'VOICE', 'VERSIONS'].forEach(function (k) {
    Object.defineProperty(G, k, { enumerable: true, get: function () { return P()[k]; } });
  });
  // packs.js wraps the generators it knows; this one sets its own phase and option context
  try { Object.defineProperty(G, '__packs', { value: true, enumerable: false }); } catch (e) { G.__packs = true; }
  I.conversation = G;
  register();
})(typeof window !== 'undefined' ? window : globalThis);
