// 1.3: what is the same for everyone stays what it was in 1.2.1 (CONTRACTS-v1.3 §3). The weekly nights, daily minutes,
// yardsticks, Wild Night codes, held-out picks, the Lab's places and forms, a season's places and the Path steps are made
// with the seeds of parity.test.mjs and compared, one hash an entry, with tests/unit/identity-1.2.1.json, which was written
// from the code of 1.2.1 before any change of 1.3. Compared per trial: what plays (audio), what is asked and offered
// (question, answer, ui) and the setting (dials, focus); new fields beside them do not count.
// Run:   node tests/unit/run.mjs identity13
// Write: node tests/unit/identity13.test.mjs --write   (only on the code whose behaviour is the reference)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './run.mjs';
import { load, outputs, FULL } from './parity.test.mjs';

const FILE = path.join(ROOT, 'tests', 'unit', 'identity-1.2.1.json');
const canon = (x) => (x === null || typeof x !== 'object' ? JSON.stringify(x === undefined ? null : x) : Array.isArray(x) ? '[' + x.map(canon).join(',') + ']'
  : '{' + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}');
const hash = (x) => crypto.createHash('sha1').update(canon(x)).digest('hex').slice(0, 16);
function trial(t) {
  if (!t || typeof t !== 'object') return t;
  const s = t.setting || {};
  return { audio: t.audio, question: t.question, answer: t.answer, ui: t.ui, dials: s.dials, focus: s.focus };
}
function reduce(part, v) {
  if (!v || typeof v !== 'object') return v;
  if (v.error) return { error: v.error };
  if (Array.isArray(v.sets)) return v.sets.map((s) => ({ ex: s.exId, n: s.trials, venue: s.venue, specs: (s.specs || []).map(trial) }));
  if (part === 'lab') return { trials: (v.trials || []).map(trial), fin: v.fin };
  return v;
}
/** {part: {key: hash}} of everything that is the same for everyone. */
export function identity(ES) {
  const out = {}, all = outputs(ES, FULL);
  Object.keys(all).forEach((part) => { out[part] = {}; Object.keys(all[part]).forEach((k) => { out[part][k] = hash(reduce(part, all[part][k])); }); });
  out.path = {};
  const P = ES.engine.path;
  ES.engine.exercises.filter((ex) => !P.has || P.has(ex)).forEach((ex) => { out.path[ex] = hash(JSON.parse(JSON.stringify(P.steps(ex)))); });
  return out;
}

export async function setup() { return null; }
export const tests = {
  async 'the weekly, the daily minute, yardsticks, Wild Night, held-out picks, the Lab, season places and Path are those of 1.2.1'(ES0, assert) {
    const ref = JSON.parse(fs.readFileSync(FILE, 'utf8')).parts, now = identity(await load());
    const bad = [];
    Object.keys(ref).forEach((part) => Object.keys(ref[part]).forEach((k) => { if (!now[part] || now[part][k] !== ref[part][k]) bad.push(part + ' ' + k); }));
    assert.deepEqual(bad.slice(0, 12), [], bad.length + ' of ' + Object.values(ref).reduce((a, p) => a + Object.keys(p).length, 0) + ' differ from 1.2.1');
  }
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url && process.argv.includes('--write')) {
  const parts = identity(await load());
  fs.writeFileSync(FILE, JSON.stringify({ of: '1.2.1', parts }, null, 1) + '\n');
  console.log('written: ' + Object.keys(parts).map((p) => p + ' ' + Object.keys(parts[p]).length).join(', '));
}
