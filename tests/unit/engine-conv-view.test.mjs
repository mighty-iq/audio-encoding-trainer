// Conversation view (js/ex/conversation.js; plan D7): the module's shape, prepare() (a neutral prompt while the sound
// plays, one typed line per question), review() (lines for a said-but-wrong word, a sound-alike and the other voice;
// the words one turn a line; the replay after a miss), the tutorial's trials through the kit (each step's voice, the
// right answer in a new key, every kind of option in the example) and Help texts that cover every dial.
// Run: node tests/unit/run.mjs engine-conv
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { overlay, pendingR17 } from './engine-conv.test.mjs';
const FILES = ENGINE_FILES.concat(['js/ex/strategies.js', 'js/ex/conversation.js']);
export function setup() { return overlay(loadEngine({ realData: true, files: FILES })); }

function trial(ES, seed, setting = {}, ctx = {}) {
  return ES.engine.items.conversation.make(ES.core.rng(seed), Object.assign({ dials: { snr: 6, talkers: 0, overlap: 2, similar: 0 } }, setting), ctx);
}

export const tests = [
  { name: 'module: a keyword exercise with its bet marked new, a short tutorial (example, practice), cards and Help', fn(ES, assert) {
    const M = ES.ex.conversation;
    assert.equal(M.id, 'conversation'); assert.equal(M.view, 'keyword'); assert.equal(M.betNew, true);
    assert.ok(/following a conversation/i.test(M.bet) && /not been tested/.test(M.bet), 'the bet says it is untested');
    const kinds = M.tutorial.steps.map((s) => s.kind);
    assert.ok(kinds[0] === 'caption' && kinds[kinds.length - 1] === 'caption' && kinds.indexOf('demo') > 0 && kinds.indexOf('practice') > 0, kinds.join());
    assert.ok(M.tutorial.steps.every((s) => s.kind !== 'caption' || (s.minMs >= 3000 && /Voice 1|near your limit/.test(s.text))));
    const ids = ES.engine.dials.conversation.map((d) => d.id), help = M.helpData();
    ids.forEach((id) => assert.ok(help.dials[id], 'Help says what ' + id + ' does'));
    assert.ok(ES.ex.strategies.pick('conversation', { dial: 'similar' }).id === 'conversation.tag', 'cards reach the plateau breaker');
    assert.deepEqual(M.venues.slice().sort(), ['bar', 'party', 'restaurant']);
  } },
  { name: 'prepare: the prompt names no question before the sound; a typed round gets one line per question', fn(ES, assert) {
    const M = ES.ex.conversation, t = M.prepare(trial(ES, 'p1'));
    assert.equal(t.question.prompt, 'Listen to the whole conversation.');
    assert.equal(t.feedback.text.split('\n').length, t.meta.turns.length, 'the words one turn a line');
    t.question.slots.forEach((s) => assert.ok(t.question.prompt.indexOf(s.label) < 0));
    const ty = trial(ES, 'p2', { answer: { mode: 'type', n: null, step: 'type' } });
    ty.question.mode = 'type'; ty.question.typeLayout = 'one';           // as js/engine/flow.js sets it
    M.prepare(ty);
    assert.equal(ty.question.typeLayout, 'each'); assert.equal(ty.question.prompt, 'Listen, then type both answers.');
    assert.equal(M.prepare(ty), ty, 'idempotent');
  } },
  { name: 'review: what a wrong pick was, the words one turn a line, the conversation again after a miss', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    const M = ES.ex.conversation;
    let found = { context: 0, who: 0, right: 0 };
    for (let i = 0; i < 60; i++) {
      const t = M.prepare(trial(ES, 'r' + i)), [g, w] = t.question.slots;
      const ctxFoil = Object.keys(g.foils).find((f) => g.foils[f] === 'context');
      const right = ES.engine.score(t, { picks: [g.answer, w.answer] }), rv = M.review(t, right);
      assert.equal(rv.text, w.answer + ' said “' + g.answer + '”.'); found.right++;
      assert.deepEqual(rv.auto, []);
      const lines = rv.words.split('\n');
      assert.equal(lines.length, t.meta.turns.length); assert.ok(lines[0].indexOf('Voice 1: ') === 0, lines[0]);
      if (ctxFoil) {
        const r2 = M.review(t, ES.engine.score(t, { picks: [ctxFoil, w.answer] }));
        assert.equal(r2.text, '“' + ctxFoil + '” was said too, but it does not answer “' + g.label + '”.'); assert.deepEqual(r2.auto, [0]); found.context++;
      }
      const other = w.options.find((o) => o !== w.answer), r3 = M.review(t, ES.engine.score(t, { picks: [g.answer, other] }));
      assert.equal(r3.text, w.answer + ' said “' + g.answer + '”, not ' + other + '.'); found.who++;
    }
    assert.ok(found.context > 30, 'context foils in most trials: ' + found.context);
  } },
  { name: 'tutorial trials: the step’s voice, the right answer in a new key, every kind of option in the example', fn(ES, assert) {
    if (pendingR17(ES, 'R17 content')) return;
    const M = ES.ex.conversation, steps = M.tutorial.steps, keys = [], seen = new Set();
    steps.forEach((st, i) => {
      if (st.kind === 'caption') return;
      const t = M.tutorialTrial(st, i, ES.core.rng('tutorial:conversation:' + i));
      const [g, w] = t.question.slots;
      assert.equal(t.meta.talkers, 2); assert.equal(t.meta.skip, 0); assert.equal(t.meta.cond, 'mixed');
      assert.equal(w.answer, 'Voice ' + (st.force.items.role + 1));
      if (st.force.answerAt) { assert.equal(g.options.indexOf(g.answer), st.force.answerAt[0]); keys.push(st.force.answerAt[0]); }
      assert.deepEqual(w.options, ['Voice 1', 'Voice 2'], 'the voices keep their order');
      if (st.kind === 'demo') assert.deepEqual([...new Set(Object.values(g.foils))].sort(), ['context', 'neighbour', 'random']);
      assert.ok(t.audio.dur < 12.5, 'a short conversation: ' + t.audio.dur + ' s');
      assert.ok(!seen.has(t.meta.exchange), 'a new conversation for every step'); seen.add(t.meta.exchange);
      assert.ok(t._conv && t.question.prompt, 'prepared');
    });
    assert.equal(new Set(keys).size, keys.length, 'practice answers in different keys');
  } }
];
