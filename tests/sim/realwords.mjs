// R15 check (fix round 4, RV11b-science H3): "a real word is never accepted as a typo of another real word". Every
// common real word is typed against every answer word of real typed trials (and every word data/phon.js lists as an
// askable key); none may score right except the word itself or one of its forms ('exact'), a homophone or the same
// number. Candidates per answer word: the same rough sound code (typed.js sound()), or within three edits
// (a symmetric-delete index), which covers the plain, sound-spelling and dropped-vowel typo paths.
// Usage: node tests/sim/realwords.mjs --words FILE [--trials 300] [--json out.json]
//   FILE: python3 -I tools/audio/phon.py --words FILE (SCOWL lower-case forms in CMUdict, Zipf >= 1.5; a word list
//   built from the corpora outside the repository, so it is not kept here). Exit code 1 when a real word passes.
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { randomSetting } from './solver.mjs';
import { randomSetting as convSetting } from '../unit/engine-conv-solver.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const file = opt('words', null), TRIALS = +opt('trials', 300);
if (!file || !fs.existsSync(file)) { console.error('usage: node tests/sim/realwords.mjs --words FILE (python3 -I tools/audio/phon.py --words FILE)'); process.exit(2); }
const ES = loadEngine({ realData: true }), E = ES.engine, T = E.typed;
if (ES.data.__fixture) { console.error('needs the real data (data/*.js)'); process.exit(2); }

// answer words of real typed trials, by exercise
const TYPED = ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'conversation'], answers = {}, lr = E.learner.create(null, () => Date.UTC(2026, 0, 20));
const content = (s) => T.tokens(s).filter((w) => /^[a-z']+$/.test(w) && !['the', 'a', 'an', 'some', 'of', 'to', 'at', 'in', 'on', 'by', 'for', 'with', 'and', 'or', 'your', 'my'].includes(w));
for (const ex of TYPED) {
  if (E.items[ex].ready && !E.items[ex].ready()) continue;
  const set = (answers[ex] = new Set());
  for (let s = 0; s < TRIALS; s++) {
    const rng = ES.core.rng('rw:' + ex + ':' + s);
    let spec;
    try {
      if (ex === 'conversation') { const cs = convSetting(rng.fork('set'), s); cs.setting.answer = { mode: 'type', n: null, step: 'type' }; spec = E.items[ex].make(rng.fork('make'), cs.setting, Object.assign(cs.ctx, { learner: lr, playerSeed: 'rw' + (s % 7) })); }
      else { const st = randomSetting(ES, ex, rng.fork('set')); spec = E.items[ex].make(rng.fork('make'), { dials: st.dials, focus: Object.keys(st.dials)[0], answer: { mode: 'type', n: null, step: 'type' } }, { breadth: st.breadth, headphones: st.hp, playerSeed: 'rw' + (s % 7), learner: lr, met: ex === 'voices' ? E.items.voices.cast().slice(0, 8) : undefined }); }
    } catch (e) { continue; }
    (spec.question.slots || []).forEach((sl) => { if (sl.kind !== 'locate' && typeof sl.answer === 'string') content(sl.answer).forEach((w) => set.add(w)); });
  }
}
const P = ES.data.phon || {}, keys = new Set(Object.keys(P.pron || {}).concat(Object.keys(P.nb || {})).filter((w) => /^[a-z']+$/.test(w)));
const all = new Map();
for (const [ex, s] of Object.entries(answers)) s.forEach((w) => { (all.get(w) || all.set(w, new Set()).get(w)).add(ex); });
keys.forEach((w) => { if (!all.has(w)) all.set(w, new Set(['key'])); });

// candidates: the same sound code, or within three edits (deletes of up to 3 letters, then the scorer itself decides)
const words = JSON.parse(fs.readFileSync(file, 'utf8')).filter((w) => /^[a-z]+$/.test(w));
const bySound = new Map(), del = new Map();
function deletes(w, d) { let out = new Set([w]), fr = new Set([w]); for (let k = 0; k < d; k++) { const nx = new Set(); fr.forEach((x) => { for (let i = 0; i < x.length; i++) nx.add(x.slice(0, i) + x.slice(i + 1)); }); nx.forEach((x) => out.add(x)); fr = nx; } return out; }
for (const w of words) {
  const c = T.sound(w); (bySound.get(c) || bySound.set(c, []).get(c)).push(w);
  deletes(w, w.length >= 7 ? 3 : 2).forEach((x) => { (del.get(x) || del.set(x, []).get(x)).push(w); });
}
const fails = [], byEx = {};
let pairs = 0;
const t0 = Date.now();
for (const [w, exs] of all) {
  const cand = new Set(bySound.get(T.sound(w)) || []);
  deletes(w, w.length >= 7 ? 3 : 2).forEach((x) => (del.get(x) || []).forEach((t) => cand.add(t)));
  cand.delete(w);
  for (const t of cand) {
    pairs++;
    const r = T.typed(t, { answer: w });
    if (!r.correct || r.kind === 'exact' || r.kind === 'homophone' || r.kind === 'number') continue;
    const m = T.tokenMatch(t, w, null);
    fails.push({ typed: t, answer: w, kind: r.kind, path: m && m.sound ? 'sound' : 'plain or dropped vowels', ex: [...exs] });
    [...exs].forEach((ex) => { byEx[ex] = (byEx[ex] || 0) + 1; });
  }
}
const out = { words: words.length, answerWords: Object.fromEntries(Object.entries(answers).map(([ex, s]) => [ex, s.size])), keys: keys.size, pairs, secs: (Date.now() - t0) / 1000,
  realWordsRight: fails.length, byExercise: byEx, examples: fails.slice(0, 40) };
console.log(JSON.stringify(out, null, 1));
if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(Object.assign(out, { all: fails }), null, 1));
process.exit(fails.length ? 1 : 0);
