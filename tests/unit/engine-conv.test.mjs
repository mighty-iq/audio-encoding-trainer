// Conversation (plan D7; brief docs/dev/briefs/m6-conv.md): the generator js/engine/items/conversation.js on the data
// as built. Checks: registration (dials, model constants, live dials, delivery limit, phrases); the independent solver
// (tests/unit/engine-conv-solver.mjs) with 0 failures on 10,000 seeds over every dial level, tapped and typed, with and
// without headphones; the house shortcut responders (tests/sim/shortcuts.mjs) within chance + 0.05 in every bin, both
// questions together and each alone; responders that hear who talks most or longest; least-heard-first cycling per
// player; the engine's flow end to end; typed scoring; the tutorial's choice; the always-on floor; the fixture world.
// Run: node tests/unit/run.mjs engine-conv
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { buildIndex, checkSpec, randomSetting, norm } from './engine-conv-solver.mjs';
import { makeShortcutState, scoreSpec, summarise, binsOf } from '../sim/shortcuts.mjs';

const FILES = ENGINE_FILES;
const SEEDS = 10000, T0 = Date.UTC(2026, 11, 1, 17);
export function setup() { return loadEngine({ realData: true, files: FILES }); }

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
  { name: 'content: 69 exchanges in five talker classes; the parts heard are solved so that every shortcut voice says the answer 1/k of the time (R13)', fn(ES, assert) {
    const G = ES.engine.items.conversation, P = ES.engine.items.convPick, K = G.content();
    assert.equal(K.list.length, 69);
    assert.deepEqual(Object.keys(K.byClass).sort(), ['mixed', 'mixed3', 'same', 'same3', 'similar']);
    for (const [cls, list] of Object.entries(K.byClass)) {
      const k = list[0].talkers, b = P.balance(list), fit = K.fit[cls], near = (x) => Math.abs(x - 1 / k) <= 0.002;
      assert.ok(fit.resid < 1e-6, cls + ' solved: residual ' + fit.resid);
      assert.ok(b.voice.length === k && b.voice.every(near), cls + ' voices ' + b.voice.map((v) => v.toFixed(3)));
      assert.ok(near(b.last) && near(b.longest) && near(b.most), cls + ': last ' + b.last.toFixed(3) + ', longest ' + b.longest.toFixed(3) + ', most ' + b.most.toFixed(3));
      // every question can be heard whole; every version keeps ≥ 3 turns and every talker; the whole exchange is the
      // most common part heard
      let full = 0, raw = 0;
      list.forEach((e) => e.qs.forEach((q) => {
        assert.ok(q.vs.some((v) => v.key === 'full') && Math.abs(q.vx.reduce((x, y) => x + y, 0) - 1) < 1e-9, e.id + ' ' + q.id);
        q.vs.forEach((v, i) => {
          assert.ok(e.turns.length - v.s - v.c >= 3 && v.order.length === k && q.turn >= v.s && q.turn < e.turns.length - v.c);
          if (v.key === 'full') { full += q.vx[i] / (list.length * e.qs.length); raw += (v.longest.includes(q.role) ? 1 / v.longest.length : 0) / (list.length * e.qs.length); }
        });
      }));
      assert.ok(full >= 0.45, cls + ' whole exchange ' + full.toFixed(3));
      // why the solve is needed: heard whole, the scripts give the talker with the most speech more of the asked words
      if (k === 2) assert.ok(raw / 1 > 0.55, cls + ': the scripts alone favour the longest talker (' + raw.toFixed(3) + ')');
      const d = K.dist[cls], tot = Object.values(d.freq).reduce((a, x) => a + x, 0);
      assert.ok(Math.abs(tot - 1) < 1e-9 && d.pool.length >= 20, cls + ' answer pool ' + d.pool.length);
    }
  } },
  { name: 'solver: 0 failures on 10,000 seeds (every dial level; tapped and typed; headphones; yardsticks)', fn(ES, assert) {
    const X = buildIndex(ES), bad = {};
    let fails = 0;
    specs(ES).forEach((t) => { const e = checkSpec(ES, X, t); if (e.length) { fails++; e.forEach((m) => { bad[m] = (bad[m] || 0) + 1; }); } });
    assert.equal(fails, 0, JSON.stringify(Object.entries(bad).slice(0, 6)));
    const typed = SPECS.filter((t) => t.setting.answer).length, hp = SPECS.filter((t) => t.audio.spatial === 'hrtf').length;
    assert.ok(typed > 1500 && hp > 2500, 'both answer modes and both outputs were checked: ' + typed + ' typed, ' + hp + ' with headphones');
  } },
  { name: 'shortcut responders within chance + 0.05 in every bin: both questions, the gist question alone, who said it alone', fn(ES, assert) {
    const runs = { both: null, gist: [0], who: [1] }, out = {};
    for (const [name, keep] of Object.entries(runs)) {
      const st = makeShortcutState(), rr = ES.core.rng('resp:' + name);
      specs(ES).forEach((t) => {
        if (t.setting.answer) return;                    // typed trials have no options to guess from
        const c = JSON.parse(JSON.stringify(t));
        c.question.slots[0].label = 'gist';              // one key for every question: a responder that learns the answers' vocabulary
        if (keep) c.question.slots = keep.map((i) => c.question.slots[i]);
        scoreSpec(ES, st, c, binsOf(ES, t), rr);
      });
      out[name] = summarise(st).conversation;
    }
    for (const [name, bins] of Object.entries(out)) {
      for (const [bin, v] of Object.entries(bins)) {
        assert.deepEqual(v.flag, [], name + ' ' + bin + ': ' + JSON.stringify(v.dev));
        // the brief's bound, chance + 0.05, with room for sampling error in small bins (2.5 standard errors)
        assert.ok(v.worst <= 0.05 + 2.5 * Math.sqrt(v.chance * (1 - v.chance) / v.n), name + ' ' + bin + ': worst ' + v.worst + ' (n ' + v.n + ')');
      }
    }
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
    for (let i = 0; i < 20 * L; i++) {
      const set = { __flow: true };                    // a new set every trial: only the learner's count carries over
      const t = G.make(ES.core.rng('c' + i), { dials: { snr: 6, talkers: 1, overlap: 2, similar: 1 }, focus: 'snr' }, { learner: lr, playerSeed: 'cycle', set });
      ids.push(t.meta.exchange); qs.push(t.meta.question); roles[t.meta.answerVoice - 1]++;
      const qk = t.meta.exchange + '|' + t.meta.question;
      if (lastV[qk]) { again[1]++; if (lastV[qk] !== t.meta.version) again[0]++; }
      lastV[qk] = t.meta.version;
      if (lastQ[t.meta.exchange]) { sameQ[1]++; if (lastQ[t.meta.exchange] === t.meta.question) sameQ[0]++; }
      lastQ[t.meta.exchange] = t.meta.question;
      (lr.state.cond['conversation:' + cls] = lr.state.cond['conversation:' + cls] || { n: 0, acc: 0.7, at: 0 }).n++;
    }
    for (let p = 0; p < 20; p++) assert.equal(new Set(ids.slice(p * L, p * L + L)).size, L, 'pass ' + p + ' plays each exchange once');
    ids.forEach((id, i) => { if (i) assert.ok(ids.slice(Math.max(0, i - 6), i).indexOf(id) < 0, 'exchange ' + id + ' back within six trials at ' + i); });
    roles.forEach((n) => assert.ok(Math.abs(n / ids.length - 1 / 3) < 0.05, 'voices as answers: ' + roles));
    // R13 item memory: a return never asks the question it asked last time, and asks each question once before any
    // comes back; a question back for its next round mostly comes with another part of the exchange heard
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
    assert.equal(lr.state.cond['conversation:' + E.items.conversation.classFor(E.items.conversation.content(), 0, 0, []).cls].n, 12);
    assert.ok(rec.dose && rec.dose.scored === 24, 'counted toward today: two items a trial (dose.UNIT)');
    const row = E.features.row(t || E.items.conversation.make(ES.core.rng('row'), { dials: {} }, {}), { correct: true, prop: 1, slots: [] }, T0);
    assert.equal(row.length, E.features.ROW_V2.length);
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
  { name: 'tutorial: the shortest exchanges of a woman and a man, the voice the step asks for, every kind of option in the example, no recording', fn(ES, assert) {
    const G = ES.engine.items.conversation, K = G.content(), short = K.byClass.mixed.slice().sort((x, y) => x.dur - y.dur).slice(0, 12).map((e) => e.id);
    for (let i = 0; i < 40; i++) {
      const role = i % 2, example = i % 3 === 0, t = G.make(ES.core.rng('tut' + i), { dials: { snr: 16, talkers: 0, overlap: 0, similar: 0 }, anchor: true, warmup: true }, { tutorial: true, force: { role, example } });
      assert.ok(short.indexOf(t.meta.exchange) >= 0, t.meta.exchange);
      assert.equal(t.question.slots[1].answer, 'Voice ' + (role + 1));
      const kinds = Object.values(t.question.slots[0].foils);
      if (example) assert.ok(kinds.indexOf('neighbour') >= 0 && kinds.indexOf('context') >= 0, 'the example shows a sound-alike and a said word: ' + kinds);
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
  { name: 'first day: the noise draws only from first packs while the turns come from the conversation pack', fn(ES, assert) {
    const G = ES.engine.items.conversation, P = ES.data.packs, C = ES.data.manifest.clips;
    for (let i = 0; i < 20; i++) {
      const t = G.make(ES.core.rng('first' + i), { dials: { snr: 5 } }, { packs: 'first' });
      const noise = t.audio.beds.flatMap((b) => (b.clips || []).concat(b.bed ? [b.bed] : []));
      assert.ok(noise.every((id) => P[C[id].pack].stage === 'first'), 'noise from first packs');
      assert.ok(t.audio.parts.every((p) => C[p.clip].pack === 'conversation'));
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
    assert.equal(o.text, "Yesterday's hardest: speech 1 dB under the party. The first three trials check it again after a night's sleep.");
  } }
];
