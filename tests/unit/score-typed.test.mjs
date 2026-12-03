// Typed answers (PLAN-v1.1 A4; CONTRACTS-v1.1 §8): the scorer against hand-scored cases (tests/unit/score-typed.cases.json,
// scored by rule as a human scorer would: the keyword or its plural, a homophone, digits for number words and the same
// time in any wording count; a non-word typo within the allowance for the word's length counts; a different real word,
// another option or nothing close is wrong; a list of guesses gains nothing). Agreement must reach 95 % with the
// lexicon the build ships (data/vocab.js, and data/phon.js once it exists). Run: node tests/unit/run.mjs score-typed
import fs from 'node:fs';
import path from 'node:path';
import { loadEngine } from '../sim/load.mjs';

const CASES = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'score-typed.cases.json'), 'utf8'));
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }
function agreement(ES) {
  const T = ES.engine.typed; let n = 0, ok = 0; const bad = [];
  for (const c of CASES) {
    if (c.slots) T.scoreLine(c.typed, c.slots.map((a) => ({ answer: a }))).forEach((x, i) => { n++; if (x.correct === c.correct[i]) ok++; else bad.push(c.slots[i] + ' ← ' + c.typed); });
    else { const r = T.typed(c.typed, { answer: c.answer, options: c.options }); n++; if (r.correct === c.correct) ok++; else bad.push(c.answer + ' ← ' + c.typed + ' (' + r.kind + ')'); }
  }
  return { n, ok, rate: ok / n, bad };
}

export const tests = [
  { name: 'A4 typed scorer: ≥ 200 hand-scored cases, agreement ≥ 95 % with the lexicon as built', fn(ES0, assert) {
    const ES = real() || ES0;
    const a = agreement(ES);
    assert.ok(a.n >= 200, 'cases: ' + a.n);
    console.log('    typed scorer agreement ' + a.ok + '/' + a.n + ' (' + (100 * a.rate).toFixed(1) + ' %), lexicon ' + ES.engine.typed.lexicon().n + ' words' +
      (ES.data.phon ? ' with data/phon.js' : ' (vocabulary only; data/phon.js requested)') + '; disagreements: ' + a.bad.join('; '));
    assert.ok(a.rate >= 0.95, 'agreement ' + (100 * a.rate).toFixed(1) + ' %');
  } },
  { name: 'A4 typed scorer: kinds, numbers and times, order-free lines, one token per keyword, no gain from lists', fn(ES0, assert) {
    const T = (real() || ES0).engine.typed;
    assert.equal(T.typed('boat', { answer: 'boat' }).kind, 'exact');
    assert.equal(T.typed('baot', { answer: 'boat' }).kind, 'typo');
    assert.equal(T.typed('to', { answer: 'two' }).kind, 'homophone');
    assert.equal(T.typed('7', { answer: 'seven' }).kind, 'number');
    assert.equal(T.typed('goat', { answer: 'boat' }).kind, 'other-real-word');
    assert.equal(T.typed('xqzv', { answer: 'boat' }).kind, 'wrong');
    assert.equal(T.typed('', { answer: 'boat' }).correct, false);
    assert.ok(T.typed('6:30', { answer: 'half past six' }).correct && !T.typed('6:30', { answer: 'half past seven' }).correct);
    assert.ok(T.typed('24', { answer: 'twenty-four' }).correct && !T.typed('24', { answer: 'twenty' }).correct && !T.typed('24', { answer: 'four' }).correct);
    const r = T.scoreLine('seven boat', [{ answer: 'boat' }, { answer: 'seven' }]);
    assert.deepEqual(r.map((x) => x.correct), [true, true]);
    assert.deepEqual(T.scoreLine('cat', [{ answer: 'cat' }, { answer: 'cat' }]).map((x) => x.correct), [true, false], 'one token serves one keyword');
    // a list of every candidate is read up to its first few tokens only
    assert.equal(T.typed('cat hat bat rat goat coat boat', { answer: 'boat' }).correct, false);
  } }
];
