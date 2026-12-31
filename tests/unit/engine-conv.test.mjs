// Conversation (plan D7; brief docs/dev/briefs/m6-conv.md): the generator js/engine/items/conversation.js on the data
// as built. Checks: registration (dials, model constants, live dials, delivery limit, phrases); the independent solver
// (tests/unit/engine-conv-solver.mjs) with 0 failures on 10,000 seeds over every dial level, tapped and typed, with and
// without headphones; the house shortcut responders (tests/sim/shortcuts.mjs) within chance + 0.05 in every bin, both
// questions together and each alone; responders that hear who talks most or longest; least-heard-first cycling per
// player; the engine's flow end to end; typed scoring; the tutorial's choice; the always-on floor; the fixture world.
// fix3-conv (R17, R14 c, FRESH-A M1): written wrong options, the who rule, tutorial exchanges never scored,
// meta.memoryPossible on an exchange heard before.
// Run: node tests/unit/run.mjs engine-conv   (EARSHOT_CONV_OVERLAY=<file>: test re-texted exchanges before the stimuli
// owner publishes them; the file holds {clips, conversations} to lay over data/, as tests/sim/conversation.mjs takes)
import fs from 'node:fs';
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { buildIndex, checkSpec, randomSetting, norm } from './engine-conv-solver.mjs';
import { makeShortcutState, scoreSpec, summarise, binsOf } from '../sim/shortcuts.mjs';

const FILES = ENGINE_FILES;
const SEEDS = 10000, T0 = Date.UTC(2026, 11, 1, 17);
export function overlay(ES) {
  const f = process.env.EARSHOT_CONV_OVERLAY;
  if (f) { const o = JSON.parse(fs.readFileSync(f, 'utf8')); Object.assign(ES.data.manifest.clips, o.clips); ES.data.vocab = Object.assign({}, ES.data.vocab, { conversations: o.conversations }); }
  return ES;
}
export function setup() { return overlay(loadEngine({ realData: true, files: FILES })); }
/** True (and a note in the log) while data/vocab.js still holds the Conversation content from before ruling R17 (its
    re-texted turns are rendered but not yet published by the stimuli owner): the R17 checks then wait for the data. */
export function pendingR17(ES, name) {
  const ok = (ES.data.vocab.conversations || []).some((c) => c.questions.some((q) => Array.isArray(q.alike)));
  if (!ok) console.log('    conversation: ' + name + ': waiting for the R17 content in data/vocab.js (tools/audio/patch_conversations.py after the publish)');
  return !ok;
}

let SPECS = null;   // the 10,000 solver trials, shared by the responder checks
function specs(ES) {
  if (SPECS) return SPECS;
  const G = ES.engine.items.conversation;
  SPECS = [];
  for (let i = 0; i < SEEDS; i++) {
    const r = ES.core.rng('conv-solver:' + i), { setting, ctx } = randomSetting(r.fork('set'), i);
    SPECS.push(G.make(r, setting, ctx));
  }
  return SPECS;
}
function lrAt(E, seed = 'unit') { const box = { t: T0 }, lr = E.learner.create(null, () => box.t); lr.state.seed = seed; return { lr, box }; }
function rightPicks(t) { return t.question.slots.map((s) => s.answer); }

export const tests = [
  { name: 'registers its dials, model constants, live dials and delivery limit without editing dials.js', fn(ES, assert) {
    const E = ES.engine, G = E.items.conversation;
    assert.deepEqual(E.dials.conversation.map((d) => d.id), ['snr', 'talkers', 'overlap', 'similar', 'swell', 'pace']);
    assert.equal(E.dialMeta.conversation.primary, 'snr');
    assert.equal(E.dialMeta.conversation.gammaOf({ talkers: 0 }), 0.375, 'floor: a quarter for the gist question, a half for who of two');
    assert.equal(E.dialMeta.conversation.gammaOf({ talkers: 1 }), 0.292);
    assert.ok(E.live.def('conversation', 'swell') && E.live.def('conversation', 'pace').max === 2, 'live swell and pace up to ±35 %');
    assert.equal(E.limits.hardAt('conversation', 'similar', { talkers: 1 }), 1, 'similar pitch only with two talkers');
    assert.equal(E.deliver('conversation', { talkers: 1, similar: 2 }).similar, 1);
    assert.equal(E.deliver('conversation', { talkers: 0, similar: 2 }).similar, 2);
    E.dials.conversation.forEach((d) => assert.ok(d.margin > 0 && d.prior && d.slope > 0, d.id));
    assert.equal(E.dialPhrase('conversation', 'snr', -3), 'speech 3 dB under the party');
    assert.equal(E.dialPhrase('conversation', 'overlap', 5), 'turns overlapping by up to 0.5 s');
    assert.equal(E.dialPhrase('conversation', 'swell', 0), 'a steady loudness');
    assert.equal(E.dialPhrase('crowd', 'talkers', 1), '2 other voices talking', 'other exercises keep their phrases');
    assert.ok(G.ready() && G.register(), 'ready on the data as built');
    assert.ok(G.__packs === true && Object.keys(G).indexOf('__packs') < 0, 'packs.js leaves it unwrapped (it sets its own phase)');
  } },
  { name: 'content: scored exchanges in five talker classes, tutorial ones apart; the parts heard are solved so that every shortcut voice says the answer 1/k of the time (R13)', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    const G = ES.engine.items.conversation, P = ES.engine.items.convPick, K = G.content(), V = ES.data.vocab.conversations;
    assert.equal(K.list.length + K.tut.length + K.practice.length, V.length, 'every exchange playable');
    // R17 amended: scored exchanges ask only scored questions; one left with none is practice only (listen-only)
    assert.ok(K.list.every((e) => e.qs.length && e.qs.every((q) => !q.practice)), 'no practice question among the scored ones');
    assert.ok(K.practice.every((e) => !e.qs.length && e.practice.length && e.practiceOnly && !Object.values(K.byClass).flat().includes(e)), 'practice-only exchanges kept apart');
    assert.ok(K.list.length >= 60, K.list.length + ' scored exchanges');
    assert.ok(K.tut.length >= 3 && K.tut.every((e) => e.cls === 'mixed' && e.talkers === 2 && e.tutorial), 'tutorial exchanges: a woman and a man, kept apart');
    assert.ok(K.list.every((e) => !e.tutorial) && Object.values(K.byClass).flat().every((e) => !e.tutorial), 'no tutorial exchange in a scored class');
    assert.deepEqual(Object.keys(K.byClass).sort(), ['mixed', 'mixed3', 'same', 'same3', 'similar']);
    for (const [cls, list] of Object.entries(K.byClass)) {
      const k = list[0].talkers, b = P.balance(list), fit = K.fit[cls], near = (x) => Math.abs(x - 1 / k) <= 0.002;
      assert.ok(fit.resid < 1e-6, cls + ' solved: residual ' + fit.resid);
      assert.ok(b.voice.length === k && b.voice.every(near), cls + ' voices ' + b.voice.map((v) => v.toFixed(3)));
      assert.ok(near(b.last) && near(b.longest) && near(b.most), cls + ': last ' + b.last.toFixed(3) + ', longest ' + b.longest.toFixed(3) + ', most ' + b.most.toFixed(3));
      // every question can be heard whole; every version keeps ≥ 3 turns and every talker; the whole exchange is the
      // most common part heard
      let full = 0;
      list.forEach((e) => e.qs.forEach((q) => {
        assert.ok(q.vs.some((v) => v.key === 'full') && Math.abs(q.vx.reduce((x, y) => x + y, 0) - 1) < 1e-9, e.id + ' ' + q.id);
        q.vs.forEach((v, i) => {
          assert.ok(e.turns.length - v.s - v.c >= 3 && v.order.length === k && q.turn >= v.s && q.turn < e.turns.length - v.c);
          if (v.key === 'full') full += q.vx[i] / (list.length * e.qs.length);
        });
        // R17: three or more written wrong options, all kept by the generator
        assert.ok(q.wrong.length >= 3, q.id + ' written options ' + q.wrong.length);
      }));
      assert.ok(full >= 0.4, cls + ' whole exchange ' + full.toFixed(3));
    }
  } },
  { name: 'solver: 0 failures on 10,000 seeds (every dial level; tapped and typed; headphones; yardsticks)', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    const X = buildIndex(ES), bad = {};
    let fails = 0;
    specs(ES).forEach((t) => { const e = checkSpec(ES, X, t); if (e.length) { fails++; e.forEach((m) => { bad[m] = (bad[m] || 0) + 1; }); } });
    assert.equal(fails, 0, JSON.stringify(Object.entries(bad).slice(0, 6)));
    const typed = SPECS.filter((t) => t.setting.answer).length, hp = SPECS.filter((t) => t.audio.spatial === 'hrtf').length;
    assert.ok(typed > 1500 && hp > 2500, 'both answer modes and both outputs were checked: ' + typed + ' typed, ' + hp + ' with headphones');
  } },
  { name: 'shortcut responders within chance + 0.05 in every bin on first hearings, each simulated player with its own memory (R14 c: returns are memory-possible and count for nothing): both questions, the gist question alone, who said it alone', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    // R17 writes every question's wrong options, so a responder that remembers which words were right before on
    // returns of the same question (10,000 random trials repeat each of ~150 questions ~65 times) learns the answers:
    // that is item memory, which R14 c handles (meta.memoryPossible). Here each player hears every scored exchange
    // once (least-heard-first, classes interleaved) and its responders remember only its own earlier trials.
    const E = ES.engine, G = E.items.conversation, K = G.content(), runs = { both: null, gist: [0], who: [1] }, out = {};
    const CLS = { mixed: [0, 0], same: [0, 1], similar: [0, 2], mixed3: [1, 0], same3: [1, 1] }, PLAYERS = 120;
    const trials = [];
    for (let p = 0; p < PLAYERS; p++) {
      const { lr } = lrAt(E, 'first' + p), order = [];
      Object.keys(K.byClass).forEach((cls) => K.byClass[cls].forEach(() => order.push(cls)));
      const r = ES.core.rng('first-order' + p), seq = ES.engine.items.common.shuffle(r, order), mine = [];
      seq.forEach((cls, i) => {
        const [tk, sim] = CLS[cls], t = G.make(r.fork('t' + i), { dials: { snr: 6, talkers: tk, overlap: 2, similar: sim }, focus: 'snr' }, { learner: lr, playerSeed: 'first' + p, set: { __flow: true } });
        (lr.state.cond['conversation:' + t.meta.cond] = lr.state.cond['conversation:' + t.meta.cond] || { n: 0, acc: 0.7, at: 0 }).n++;
        assert.equal(t.meta.memoryPossible, false, 'a first hearing');
        mine.push(t);
      });
      assert.equal(new Set(mine.map((t) => t.meta.exchange)).size, mine.length, 'player ' + p + ' hears each exchange once');
      trials.push(mine);
    }
    for (const [name, keep] of Object.entries(runs)) {
      const st = makeShortcutState(), rr = ES.core.rng('resp:' + name);
      trials.forEach((mine, p) => {
        st.player = 'p' + p;                                // each player's responders remember only its own trials
        mine.forEach((t) => {
          const c = JSON.parse(JSON.stringify(t));
          c.question.slots[0].label = 'gist';              // one key for every question: a responder that learns the answers' vocabulary
          if (keep) c.question.slots = keep.map((i) => c.question.slots[i]);
          scoreSpec(ES, st, c, binsOf(ES, t), rr);
        });
      });
      out[name] = summarise(st).conversation;
    }
    for (const [name, bins] of Object.entries(out)) {
      for (const [bin, v] of Object.entries(bins)) {
        // A responder below chance is no shortcut by itself; its opposite (pick among the other options) is, so a low
        // flag passes when that opposite stays within chance + 0.05 (the bound is one-sided: "within chance + 0.05").
        const k = Math.max(2, Math.round(1 / v.chance));
        const bad = v.flag.filter((r) => typeof v.dev[r] !== 'number' || v.dev[r] > v.chance || (1 - v.dev[r]) / (k - 1) - v.chance > 0.05);
        assert.deepEqual(bad, [], name + ' ' + bin + ': ' + JSON.stringify(v.dev));
        // the brief's bound, chance + 0.05, with room for sampling error in small bins (2.5 standard errors)
        assert.ok(v.worst <= 0.05 + 2.5 * Math.sqrt(v.chance * (1 - v.chance) / v.n), name + ' ' + bin + ': worst ' + v.worst + ' (n ' + v.n + ')');
      }
    }
  } },
  { name: 'a centre the questions were never written against (the option closest in spelling to the others, by letter edit distance) is the answer at chance + 0.05 at most over every scored question, and every option word is in tests/sim/cmudict-subset.dict', fn(ES, assert) {
    // Lead, 2026-12-04. The responders above were the checks the question rewrites were made against; this one was not.
    // It is judged over the whole pool, because each question's four options are fixed: per voice class (20 to 27
    // questions) a fixed set spreads by about 0.09 around chance on its own (0.175 to 0.308 on the 1.1 questions).
    const K = ES.engine.items.conversation.content(), qs = Object.values(K.byClass).flat().flatMap((e) => e.qs);
    const lev = (a, b) => {
      const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
      for (let j = 1; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return d[a.length][b.length] / Math.max(1, a.length, b.length);
    };
    let hit = 0, chance = 0;
    for (const q of qs) {
      const opts = [q.answer, ...q.wrong].map((o) => norm(o).replace(/ /g, '')), D = opts.map((o, i) => opts.reduce((a, p, j) => (j === i ? a : a + lev(o, p)), 0));
      const m = Math.min(...D), top = opts.filter((o, i) => D[i] - m < 1e-9);
      hit += top.includes(opts[0]) ? 1 / top.length : 0; chance += 1 / opts.length;
    }
    console.log('    conversation: letter centre ' + (hit / qs.length).toFixed(3) + ' vs chance ' + (chance / qs.length).toFixed(3) + ' over ' + qs.length + ' questions');
    assert.ok(qs.length >= 100, 'scored questions: ' + qs.length);
    assert.ok((hit - chance) / qs.length <= 0.05, 'letter centre ' + (hit / qs.length).toFixed(3) + ' vs chance ' + (chance / qs.length).toFixed(3));
    const lex = new Set(fs.readFileSync(new URL('../sim/cmudict-subset.dict', import.meta.url), 'utf8').split('\n').filter((l) => /^[a-z']/.test(l)).map((l) => l.split(' ')[0]));
    const missing = [...new Set(qs.flatMap((q) => [q.answer, ...q.wrong]).flatMap((o) => norm(o).split(' ')))].filter((w) => w && !lex.has(w));
    assert.deepEqual(missing, [], 'option words missing from the subset (node tools/make-cmudict-subset.mjs)');
  } },
  { name: 'responders that hear the talkers (most speech, most turns, last word) or every word said stay at their chance (R13)', fn(ES, assert) {
    const C = ES.data.manifest.clips, acc = { most: [0, 0], longest: [0, 0], last: [0, 0], heard: [0, 0] };
    let n = 0;
    specs(ES).forEach((t) => {
      const who = t.question.slots.find((s) => s.ask === 'who'), gist = t.question.slots[0], k = t.meta.talkers;
      if (who) {
        const turns = new Array(k).fill(0), time = new Array(k).fill(0), ans = who.options.indexOf(who.answer);
        t.meta.turns.forEach((x) => { turns[x.v]++; time[x.v] += x.to - x.from; });
        const share = (a) => { const m = Math.max(...a), top = a.map((x, i) => (x > m - 1e-6 ? i : -1)).filter((i) => i >= 0); return top.includes(ans) ? 1 / top.length : 0; };
        acc.most[0] += share(turns); acc.longest[0] += share(time); acc.last[0] += t.meta.turns[t.meta.turns.length - 1].v === ans ? 1 : 0;
        ['most', 'longest', 'last'].forEach((r) => { acc[r][1] += 1 / k; });
        n++;
      }
      // every word of the exchange heard, without knowing which answers the question: picks among the said options
      const said = new Set(t.meta.turns.flatMap((x) => (C[x.clip].words || []).map(norm))), heard = gist.options.filter((o) => said.has(norm(o)));
      if (heard.length >= 2) { acc.heard[0] += heard.some((o) => o === gist.answer) ? 1 / heard.length : 0; acc.heard[1] += 1 / heard.length; }
    });
    for (const r of ['most', 'longest', 'last']) {
      console.log('    conversation: ' + r + '-talker responder ' + (acc[r][0] / n).toFixed(3) + ' vs chance ' + (acc[r][1] / n).toFixed(3));
      assert.ok(Math.abs(acc[r][0] - acc[r][1]) / n <= 0.05, r + ': ' + (acc[r][0] / n).toFixed(3) + ' vs ' + (acc[r][1] / n).toFixed(3));
    }
    assert.ok(acc.heard[0] <= acc.heard[1] + 1e-9, 'heard every word: at its own chance');
  } },
  { name: 'a player hears every exchange of a class before any returns; no return within six trials; returns ask another question (R13) and each voice evenly', fn(ES, assert) {
    const E = ES.engine, G = E.items.conversation, { lr } = lrAt(E, 'cycle'), K = G.content(), cls = 'same3', L = K.byClass[cls].length;
    const ids = [], qs = [], roles = [0, 0, 0], lastQ = {}, sameQ = [0, 0], lastV = {}, again = [0, 0];
    // an exchange left with one scored question (the others practice, R17 amended) can only ask that one again
    const multi = new Set(K.byClass[cls].filter((e) => e.qs.length > 1).map((e) => e.id));
    for (let i = 0; i < 20 * L; i++) {
      const set = { __flow: true };                    // a new set every trial: only the learner's count carries over
      const t = G.make(ES.core.rng('c' + i), { dials: { snr: 6, talkers: 1, overlap: 2, similar: 1 }, focus: 'snr' }, { learner: lr, playerSeed: 'cycle', set });
      ids.push(t.meta.exchange); qs.push(t.meta.question); roles[t.meta.answerVoice - 1]++;
      const qk = t.meta.exchange + '|' + t.meta.question;
      if (lastV[qk]) { again[1]++; if (lastV[qk] !== t.meta.version) again[0]++; }
      lastV[qk] = t.meta.version;
      if (lastQ[t.meta.exchange] && multi.has(t.meta.exchange)) { sameQ[1]++; if (lastQ[t.meta.exchange] === t.meta.question) sameQ[0]++; }
      lastQ[t.meta.exchange] = t.meta.question;
      (lr.state.cond['conversation:' + cls] = lr.state.cond['conversation:' + cls] || { n: 0, acc: 0.7, at: 0 }).n++;
    }
    for (let p = 0; p < 20; p++) assert.equal(new Set(ids.slice(p * L, p * L + L)).size, L, 'pass ' + p + ' plays each exchange once');
    ids.forEach((id, i) => { if (i) assert.ok(ids.slice(Math.max(0, i - 6), i).indexOf(id) < 0, 'exchange ' + id + ' back within six trials at ' + i); });
    roles.forEach((n) => assert.ok(Math.abs(n / ids.length - 1 / 3) < 0.05, 'voices as answers: ' + roles));
    // R13 item memory: a return never asks the question it asked last time, and asks each question once before any
    // comes back; a question back for its next round mostly comes with another part of the exchange heard
    assert.ok(multi.size >= L / 2 && sameQ[1] > 100, multi.size + ' of ' + L + ' exchanges with two or more scored questions; ' + sameQ[1] + ' of their returns');
    assert.equal(sameQ[0], 0, 'a return repeats its last question in ' + sameQ[0] + ' of ' + sameQ[1] + ' returns');
    const byEx = {};
    ids.forEach((id, i) => (byEx[id] = byEx[id] || []).push(qs[i]));
    Object.entries(byEx).forEach(([id, a]) => { const nq = K.byId[id].qs.length; assert.equal(new Set(a.slice(0, nq)).size, nq, id + ' asks each question once first: ' + a.slice(0, nq)); });
    assert.ok(again[0] / again[1] >= 0.5, 'a question back with another part heard in ' + again[0] + ' of ' + again[1]);
  } },
  { name: 'flow: a set runs through the engine; the learner learns; condition labels, the live floor and the day tally come with it', fn(ES, assert) {
    const E = ES.engine, { lr } = lrAt(E, 'flow');
    const sc = E.flow.start('conversation', { learner: lr, mode: 'edge', seed: 'u:conv', trials: 12 }), seen = new Set();
    let t, k = 0;
    while ((t = E.flow.next(sc))) {
      assert.ok(!seen.has(t.meta.exchange), 'no exchange twice in a set'); seen.add(t.meta.exchange);
      assert.ok(t.setting.cond && t.setting.cond.label && t.setting.stage, 'condition label and stage');
      assert.ok(t.audio.parts.every((p) => p.live && p.live.floor), 'the always-on floor on every voice');
      assert.equal(typeof t.meta.planned, 'number');
      E.flow.answer(sc, t, { picks: (k++ % 4 === 3) ? t.question.slots.map((s) => s.options.find((o) => o !== s.answer)) : rightPicks(t), rt: 1800 });
    }
    const rec = E.flow.end(sc);
    assert.equal(rec.n, 12); assert.equal(rec.ex, 'conversation');
    assert.ok(lr.state.dials['conversation.snr'] && lr.state.dials['conversation.snr'].n > 0, 'snr learned');
    // a class whose every exchange this player has heard hands over to the nearest class (R14 c), so the twelve
    // trials may span two classes
    assert.equal(Object.keys(lr.state.cond).filter((k) => k.indexOf('conversation:') === 0).reduce((a, k) => a + lr.state.cond[k].n, 0), 12);
    assert.ok(rec.dose && rec.dose.scored === 24, 'counted toward today: two items a trial (dose.UNIT)');
    const row = E.features.row(t || E.items.conversation.make(ES.core.rng('row'), { dials: {} }, {}), { correct: true, prop: 1, slots: [] }, T0);
    assert.equal(row.length, E.features.ROW_V3.length, 'a 1.2 row (ROW_V3: ROW_V2 then the 1.2 columns)');
  } },
  { name: 'typed top step: two gist questions, scored per question (one line each, or one line for both)', fn(ES, assert) {
    const E = ES.engine, G = E.items.conversation;
    const t = G.make(ES.core.rng('typed'), { dials: { snr: 4 }, answer: { mode: 'type', n: null, step: 'type' } }, {});
    assert.equal(t.question.slots.length, 2); assert.ok(t.question.slots.every((s) => s.ask === 'gist'));
    const [a, b] = t.question.slots.map((s) => s.answer);
    t.question.mode = 'type'; t.question.typeLayout = 'each';
    let r = E.score(t, { mode: 'type', typed: [a, b] });
    assert.ok(r.correct && r.prop === 1, 'both right');
    r = E.score(t, { mode: 'type', typed: [a.slice(0, -1) + (a.slice(-1) === 'e' ? 'a' : 'e'), ''] });
    assert.equal(r.slots[1].correct, false);
    t.question.typeLayout = 'one';
    r = E.score(t, { mode: 'type', typed: b + ' ' + a });
    assert.equal(r.prop, 1, 'one line, any order');
  } },
  { name: 'tutorial: only the tutorial exchanges (a woman and a man), the voice the step asks for, every kind of option in the example, no recording', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    const G = ES.engine.items.conversation, K = G.content(), tut = K.tut.map((e) => e.id);
    assert.ok(tut.length >= 3);
    for (let i = 0; i < 40; i++) {
      const role = i % 2, example = i % 3 === 0, t = G.make(ES.core.rng('tut' + i), { dials: { snr: 16, talkers: 0, overlap: 0, similar: 0 }, anchor: true, warmup: true }, { tutorial: true, force: { role, example } });
      assert.ok(tut.indexOf(t.meta.exchange) >= 0, t.meta.exchange);
      assert.equal(t.question.slots[1].answer, 'Voice ' + (role + 1));
      assert.equal(t.meta.memoryPossible, false);
      const kinds = Object.values(t.question.slots[0].foils);
      if (example && role === 0) assert.deepEqual(kinds.slice().sort(), ['context', 'neighbour', 'random'], 'the example shows a said word, a sound-alike and neither: ' + kinds);
      assert.ok(t.audio.beds.every((b) => b.kind !== 'ambience') && !t.meta.leadIn && !t.audio.room, 'plain and on time');
      assert.ok(t.meta.skip === 0 && t.meta.cut === 0 && t.meta.version === 'full', 'the whole exchange');
    }
  } },
  { name: 'live voices: none on a yardstick set; swell and pace move every talker alike; the asked word carries a dip or lean', fn(ES, assert) {
    const G = ES.engine.items.conversation;
    const y = G.make(ES.core.rng('y'), { dials: { snr: 5, swell: 3 }, yardstick: true }, {});
    assert.ok(y.audio.parts.every((p) => !p.live) && y.meta.yardstick === true);
    for (let i = 0; i < 30; i++) {
      const t = G.make(ES.core.rng('lv' + i), { dials: { snr: 5, swell: 4, pace: 2 } }, {});
      assert.ok(t.audio.parts.every((p) => p.live.swell.range === 12 && p.live.pace.m === 0.35 && p.live.floor.db === 1.5));
      const p = t.audio.parts[t.meta.scoredAt[0][0][0]];
      if (/dip|lean/.test(p.live.swell.shape)) {
        const w = ES.data.manifest.clips[p.clip].wt[t.meta.scoredAt[0][0][1][0]];
        assert.ok(Math.abs(p.live.swell.at - (w[0] + w[1]) / 2) < 0.002, 'on the asked word');
      }
    }
  } },
  { name: 'first day: the noise draws only from first packs while the turns come from Conversation\'s own packs', fn(ES, assert) {
    const G = ES.engine.items.conversation, P = ES.data.packs, C = ES.data.manifest.clips;
    // Conversation's own packs: those tagged with Conversation alone (on the web data the 1.1 turns and the web-only 1.2
    // exchanges, conversation2; the offline file's data has 'conversation' alone: tests/unit/engine-packs)
    const own = Object.keys(P).filter((n) => (P[n].exercises || []).length && P[n].exercises.every((x) => x === 'conversation'));
    assert.ok(own.includes('conversation'), 'own packs: ' + own.join(','));
    for (let i = 0; i < 20; i++) {
      const t = G.make(ES.core.rng('first' + i), { dials: { snr: 5 } }, { packs: 'first' });
      const noise = t.audio.beds.flatMap((b) => (b.clips || []).concat(b.bed ? [b.bed] : []));
      assert.ok(noise.every((id) => P[C[id].pack].stage === 'first'), 'noise from first packs');
      t.audio.parts.forEach((p) => assert.ok(own.includes(C[p.clip].pack), 'a turn ' + p.clip + ' in ' + C[p.clip].pack));
    }
  } },
  { name: 'fixture world: not ready, and make says why; the dials still register', setup: true, fn(ES, assert, env) {
    const FX = loadEngine({ files: FILES }), G = FX.engine.items.conversation;
    assert.equal(G.ready(), false);
    assert.throws(() => G.make(FX.core.rng('x'), { dials: {} }, {}), /no exchanges/);
    assert.ok(FX.engine.dials.conversation.length === 6);
  } },
  { name: 'overnight check of a Conversation level: words true at any setting, and no promise of new voices (its exchanges have their own)', fn(ES, assert) {
    const E = ES.engine, DAY = 864e5, lr = E.learner.create(null, () => T0);
    const log = { sessions: [{ id: 'y', start: T0 - DAY, end: T0 - DAY + 900000, answered: 40, sets: [{ ex: 'conversation', n: 20, focus: 'snr', end: { snr: -1 }, foci: { snr: 18 }, voices: [] }] }] };
    const o = E.planner.overnight({ learner: lr, log, now: T0 + 3600000 });
    assert.ok(o && o.exId === 'conversation', JSON.stringify(o));
    // 1.3: the exercise's own noun where js/engine/mix.js is loaded (mix.NOUN)
    assert.equal(o.text, "Yesterday's hardest: speech 1 dB under the party. The first three " + (E.mix ? 'talks' : 'trials') + " check it again after a night's sleep.");
  } },
  { name: 'tutorial exchanges never come as scored trials: least-heard-first cycles, listen-only blocks, yardsticks, random draws (FRESH-A M1)', fn(ES, assert) {
    const E = ES.engine, G = E.items.conversation, K = G.content(), tut = new Set(K.tut.map((e) => e.id)), { lr } = lrAt(E, 'tut-out');
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const dials = { snr: 6, talkers: i % 2, overlap: 2, similar: (i >> 1) % 3 }, set = { __flow: true };
      const ctx = i % 4 === 0 ? {} : { learner: lr, playerSeed: 'tut-out', set };
      const setting = { dials, focus: 'snr', listen: i % 5 === 1, yardstick: i % 7 === 3 };
      const t = G.make(ES.core.rng('tut-out' + i), setting, ctx);
      assert.ok(!tut.has(t.meta.exchange), 'tutorial exchange ' + t.meta.exchange + ' in trial ' + i);
      seen.add(t.meta.exchange);
      if (ctx.learner) { const c = lr.state.cond['conversation:' + t.meta.cond] = lr.state.cond['conversation:' + t.meta.cond] || { n: 0, acc: 0.7, at: 0 }; c.n++; }
    }
    assert.ok(seen.size >= K.list.length - 2, 'the scored exchanges come round: ' + seen.size + ' of ' + K.list.length);
  } },
  { name: 'R17 amended: practice questions are never asked (tapped, typed, returns, yardsticks, random draws); an exchange with no other question plays only in listen-only blocks, where it comes first', fn(ES, assert) {
    if (pendingR17(ES, 'R17 practice')) return;
    const E = ES.engine, G = E.items.conversation, K = G.content(), V = ES.data.vocab.conversations;
    const prQ = new Set(V.flatMap((c) => c.questions).filter((q) => q.practice === true).map((q) => q.id)), prE = new Set(K.practice.map((e) => e.id));
    if (!prQ.size) { console.log('    (no practice questions in this build)'); return; }
    const scored = K.list.reduce((a, e) => a + e.qs.length, 0), all = V.filter((c) => !c.questions.some((q) => q.tutorial)).reduce((a, c) => a + c.questions.length, 0);
    assert.equal(scored + prQ.size, all, 'scored ' + scored + ' + practice ' + prQ.size + ' = every non-tutorial question');
    const { lr } = lrAt(E, 'pr-out');
    let listened = 0, fromPractice = 0, typedN = 0;
    for (let i = 0; i < 600; i++) {
      const dials = { snr: 6, talkers: i % 2, overlap: 2, similar: (i >> 1) % 3 }, set = { __flow: true }, listen = i % 5 === 1;
      const ctx = i % 4 === 0 ? {} : { learner: lr, playerSeed: 'pr-out', set };
      const setting = { dials, focus: 'snr', listen, yardstick: i % 7 === 3 };
      if (i % 3 === 2) setting.answer = { mode: 'type', n: null, step: 'type' };
      const t = G.make(ES.core.rng('pr-out' + i), setting, ctx);
      if (listen) { listened++; if (prE.has(t.meta.exchange)) fromPractice++; continue; }
      assert.ok(!prE.has(t.meta.exchange), 'practice-only exchange ' + t.meta.exchange + ' in scored trial ' + i);
      t.question.slots.filter((s) => s.ask === 'gist').forEach((s) => assert.ok(!prQ.has(s.q), 'practice question ' + s.q + ' asked in trial ' + i));
      assert.ok(t.meta.questions.every((id) => !prQ.has(id)), 'practice question in trial ' + i + ': ' + t.meta.questions);
      if (setting.answer) typedN++;
      if (ctx.learner) { const c = lr.state.cond['conversation:' + t.meta.cond] = lr.state.cond['conversation:' + t.meta.cond] || { n: 0, acc: 0.7, at: 0 }; c.n++; }
    }
    assert.ok(typedN > 100, 'typed trials checked: ' + typedN);
    assert.ok(fromPractice > 0, 'listen-only blocks play the practice-only exchanges: ' + fromPractice + ' of ' + listened);
  } },
  { name: 'R14 c: an exchange heard before (answered in a set, or heard in a listen-only block) is memory-possible; first hearings are not', fn(ES, assert) {
    const E = ES.engine, G = E.items.conversation, P = E.items.convPick, C = E.items.common, K = G.content();
    assert.ok(C.FRESH.ex.conversation, 'flow notes Conversation trials in the learner record');
    // the record: answered trials under meta.itemKey, listen-only items under their words
    const { lr } = lrAt(E, 'mem'), [e1, e2] = K.byClass.same3;
    assert.equal(P.heard({ learner: lr }, e1), false);
    C.noteItem(lr, 'conversation', P.itemKey(e1));
    assert.equal(P.heard({ learner: lr }, e1), true, 'answered before');
    const v = e2.vers[e2.vers.length - 1];
    C.noteItem(lr, 'conversation', C.norm(P.transcript(e2, v.s, v.c)));
    assert.equal(P.heard({ learner: lr }, e2), true, 'heard in a listen-only block (its words)');
    assert.equal(P.heard({}, e1), false, 'no learner, no memory');
    // end to end: sets through the flow; each trial is memory-possible exactly when its exchange was played before,
    // and a class whose exchanges are all heard hands over to the nearest class, so every scored exchange is heard
    // once before any comes back
    const { lr: lr2 } = lrAt(E, 'mem-flow'), before = new Set();
    let firsts = 0, returns = 0, firstReturnAt = -1, i = 0;
    // enough sets of 12 to hear every scored exchange once and then at least six returns (the pool grows with the data:
    // 121 scored exchanges after the 1.2 blind readers)
    const sets = Math.ceil((K.list.length + 6) / 12);
    for (let s = 0; s < sets; s++) {
      const sc = E.flow.start('conversation', { learner: lr2, mode: 'edge', seed: 'u:mem:' + s, trials: 12, listen: false });
      let t;
      while ((t = E.flow.next(sc))) {
        assert.equal(t.meta.itemKey, 'conv:' + t.meta.exchange);
        assert.equal(t.meta.memoryPossible, before.has(t.meta.exchange), t.meta.exchange + ' in set ' + s);
        if (before.has(t.meta.exchange)) { returns++; if (firstReturnAt < 0) firstReturnAt = i; } else firsts++;
        before.add(t.meta.exchange); i++;
        E.flow.answer(sc, t, { picks: rightPicks(t), rt: 1800 });
      }
      E.flow.end(sc);
    }
    assert.equal(firsts, K.list.length, 'every scored exchange heard once: ' + firsts + ' of ' + K.list.length);
    assert.equal(firstReturnAt, K.list.length, 'the first return comes after the last first hearing');
    assert.ok(returns > 5, 'returns ' + returns);
  } },
  { name: 'R17: the gist slot shows three written options, those said in what was played first, and keeps all of them as its pool', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    const G = ES.engine.items.conversation, K = G.content();
    let n = 0;
    for (let i = 0; i < 300; i++) {
      const t = G.make(ES.core.rng('r17-' + i), { dials: { snr: 6, talkers: i % 2, overlap: 2, similar: i % 3 } }, {}), g = t.question.slots[0];
      const e = K.byId[t.meta.exchange], q = e.qs.find((x) => x.id === g.q), said = new Set(e.turns.slice(t.meta.skip, e.turns.length - t.meta.cut).flatMap((x) => x.words));
      assert.equal(g.options.length, 4);
      g.options.filter((o) => o !== g.answer).forEach((o) => assert.ok(q.wrong.indexOf(o) >= 0, o + ' is a written option of ' + q.id));
      const shownUnsaid = g.options.filter((o) => o !== g.answer && !said.has(norm(o))).length, hidden = q.wrong.filter((w) => said.has(norm(w)) && g.options.indexOf(w) < 0).length;
      assert.ok(!(shownUnsaid && hidden), q.id + ': a said option left out for an unsaid one');
      const d = Object.getOwnPropertyDescriptor(g, 'pool');
      assert.ok(d && !d.enumerable && d.value.length === q.wrong.length + 1, 'pool');
      assert.ok(!Object.prototype.hasOwnProperty.call(JSON.parse(JSON.stringify(g)), 'pool'), 'the pool stays out of logged copies');
      n++;
    }
    assert.equal(n, 300);
  } }
];
