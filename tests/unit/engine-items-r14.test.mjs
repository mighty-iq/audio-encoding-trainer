// R14 (CONTRACTS-v1.1 §7, memory must not answer) on the data as built: every scored word sits in a set crossed inside
// one voice (tools/audio/content_r14.py), the generators offer that set as the options (cue-matched foils) and draw the
// answer uniformly inside it, Crowd's other talkers come from the target's cohort, and Echo's messages are put
// together from one-fact sentences. Skipped on a build before R14 (items without their voice). The sims measure the
// memory responder itself (node tests/sim/items.mjs). Run: node tests/unit/run.mjs engine-items-r14
import { loadEngine } from '../sim/load.mjs';

const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture || !(ES.data.vocab.phrases || []).some((p) => p.voice) ? null : ES; }
const make = (ES, ex, seed, dials, ctx = {}, extra = {}) => ES.engine.items[ex].make(ES.core.rng(seed), Object.assign({ dials, focus: Object.keys(dials)[0] }, extra),
  Object.assign({ breadth: 0.3, playerSeed: 'r14', learner: ES.engine.learner.create(null, () => 0) }, ctx));
// the answers items sharing a slot's cue have had (same voice, every other word the same)
function cueSets(items, keysOf, voiceOf) {
  const m = new Map();
  items.forEach((it) => keysOf(it).forEach((k, j) => { const w = it.words.map(norm), a = w[k]; w[k] = '_'; const key = voiceOf(it) + '|' + j + '|' + w.join(' '); if (!m.has(key)) m.set(key, new Set()); m.get(key).add(a); }));
  return m;
}
function chi2(counts) { const v = Object.values(counts), n = v.reduce((a, x) => a + x, 0), e = n / v.length; return v.reduce((a, x) => a + (x - e) * (x - e) / e, 0); }
const CRIT = { 3: 16.3, 7: 24.3, 15: 37.7 };      // χ² at p = 0.001 for df 3, 7, 15

export const tests = [
  { name: 'the data: every cue of Far, Strange, Repair and Crowd has four answers or more (a complete crossing in one voice)', fn(ES0, assert) {
    const ES = real(); if (!ES) { console.log('    skipped: a build before R14'); return; }
    const V = ES.data.vocab, M = ES.data.manifest.clips;
    const check = (name, sets) => { for (const [k, s] of sets) assert.ok(s.size >= 4, name + ' cue ' + k + ' has ' + s.size + ' answers'); return sets.size; };
    const nFar = check('Far', cueSets(V.phrases, (it) => it.keys, (it) => it.voice));
    const nSus = check('Strange', cueSets(V.sus, (it) => it.keys, (it) => it.voice));
    const nRep = check('Repair', cueSets(V.repair, (it) => [it.key], (it) => it.voice));
    const cs = Object.values(M).filter((e) => (e.tags || []).includes('callsign') && e.set === 'train').map((e) => ({ words: e.words, voice: e.voice }));
    const nCs = check('Crowd', cueSets(cs, () => [1, 2], (it) => it.voice));
    (V.echo14 || []).forEach((e) => e.facts.forEach((f) => assert.ok(f.values.length >= 4, 'Echo ' + e.voice + ' ' + f.fact + ' has ' + f.values.length + ' values')));
    console.log('    cues: Far ' + nFar + ', Strange ' + nSus + ', Repair ' + nRep + ', Crowd ' + nCs + '; Echo voices ' + (V.echo14 || []).length);
  } },
  { name: 'options are the cue\'s answers (Crowd word and number, Far, Strange, Repair, Echo) at four options', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const A = ES.engine.items.adapt, V = ES.data.vocab;
    const far = cueSets(V.phrases, (it) => it.keys, (it) => it.voice), sus = cueSets(V.sus, (it) => it.keys, (it) => it.voice), rep = cueSets(V.repair, (it) => [it.key], (it) => it.voice);
    const cueOf = (sets, voice, words, k, j) => { const w = words.map(norm); w[k] = '_'; return sets.get(voice + '|' + j + '|' + w.join(' ')); };
    for (let s = 0; s < 300; s++) {
      const cr = make(ES, 'crowd', 'r14c:' + s, { tmr: 6, talkers: s % 3, similar: s % 3 });
      if (cr.meta.phrase && !(cr.meta.relaxed || []).length) {
        const v = cr.meta.voices[0];
        assert.deepEqual(cr.question.slots[0].options.map(norm).sort(), A.familyOf(v).map(norm).sort(), 'Crowd word options = the family');
        if (cr.question.slots[1]) assert.deepEqual(cr.question.slots[1].options.map(norm).sort(), A.numbersOf(v).map(norm).sort(), 'Crowd number options = the numbers');
        cr.meta.voices.slice(1).forEach((m) => assert.equal(A.cohortOf(m), A.cohortOf(v), 'other talkers from the target cohort'));
      }
      const fa = make(ES, 'far', 'r14f:' + s, { dist: s % 6, rt60: s % 5, noise: 12 });
      const fit = V.phrases.find((p) => norm(p.text) === norm(fa.meta.text));
      fa.question.slots.forEach((sl, j) => assert.deepEqual(sl.options.map(norm).sort(), [...cueOf(far, fit.voice, fit.words, fit.keys[j], j)].sort(), 'Far slot ' + j));
      const st = make(ES, 'strange', 'r14s:' + s, { fast: s % 4 }, { breadth: 0.2 });
      if (!st.meta.natural) {
        const sit = V.sus.find((p) => norm(p.text) === norm(st.meta.text));
        st.question.slots.forEach((sl, j) => assert.deepEqual(sl.options.map(norm).sort(), [...cueOf(sus, sit.voice, sit.words, sit.keys[j], j)].sort(), 'Strange slot ' + j));
      }
      const re = make(ES, 'repair', 'r14r:' + s, { gap: 3, context: s % 3, gate: 0, fill: 0 });
      const rit = V.repair.find((p) => norm(p.text) === norm(re.meta.text));
      assert.deepEqual(re.question.slots[0].options.map(norm).sort(), [...cueOf(rep, rit.voice, rit.words, rit.key, 0)].sort(), 'Repair options = the frame\'s endings');
      const ec = make(ES, 'echo', 'r14e:' + s, { snr: 10, details: s % 4, rate: 0, delay: 0 });
      assert.ok(ec.meta.composed, 'Echo composed');
      const ev = (V.echo14 || []).find((e) => e.voice === ec.meta.voices[0]);
      ec.question.slots.forEach((sl) => {
        const f = ev.facts.find((x) => x.q === sl.label), vals = f.values.map((x) => norm(x.value));
        assert.ok(sl.options.length === 4 && sl.options.every((o) => vals.includes(norm(o))), 'Echo options from the frame ' + sl.label);
      });
      assert.equal(ec.audio.parts.length, ec.meta.facts.length, 'one sentence per fact');
      assert.equal(ec.question.slots.length, Math.min(3, ec.meta.facts.length - 1), 'one fewer question than facts (at most 3)');
    }
  } },
  { name: 'six options: the four answers of the cue plus two pool words', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    for (let s = 0; s < 100; s++) {
      const sp = make(ES, 'far', 'r14six:' + s, { dist: 2, rt60: 2, noise: 12 }, {}, { answer: { n: 6 } });
      sp.question.slots.forEach((sl) => { assert.equal(sl.options.length, 6); assert.equal(Object.values(sl.src).filter((x) => x === 'cue').length, 3, 'three cue foils'); });
    }
  } },
  { name: 'uniform draws inside a crossed set: within one voice every item comes up about equally often (χ², p = 0.001)', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const C = ES.engine.items.common, report = [];
    // one voice at a time (ctx.voices), as a talker block plays it; the learner records every item it heard
    for (const ex of ['far', 'strange', 'repair', 'crowd']) {
      const lr = ES.engine.learner.create(null, () => 0), V = ES.data.vocab;
      const voice = ex === 'crowd' ? ES.engine.items.adapt.callsign()[0].voice : ex === 'far' ? V.phrases[0].voice : ex === 'strange' ? V.sus.find((x) => /piper/.test(x.voice)).voice : V.repair[0].voice;
      const counts = {};
      for (let s = 0; s < 640; s++) {
        const dials = ex === 'far' ? { dist: 2, rt60: 2, noise: 12 } : ex === 'strange' ? { fast: 1 } : ex === 'repair' ? { gap: 3, context: 0, gate: 0, fill: 0 } : { tmr: 6, talkers: 0, similar: 0 };
        const sp = make(ES, ex, 'r14u:' + ex + ':' + s, dials, { voices: [voice], learner: lr, breadth: 1 });
        if (sp.meta.voices[0] !== voice || sp.meta.natural) continue;
        if (ex === 'repair' && sp.meta.pred !== 'hi') continue;
        const k = norm(sp.meta.text); counts[k] = (counts[k] || 0) + 1;
        C.noteItem(lr, ex, C.itemKeyOf(sp));
      }
      const df = Object.keys(counts).length - 1, x2 = chi2(counts), crit = CRIT[df] || df + 3.1 * Math.sqrt(2 * df);
      report.push(ex + ' ' + Object.keys(counts).length + ' items χ² ' + x2.toFixed(1) + ' (df ' + df + ', critical ' + crit.toFixed(1) + ')');
      assert.ok(x2 < crit, ex + ': draws not uniform inside the voice, χ² ' + x2.toFixed(1));
    }
    console.log('    ' + report.join('; '));
  } }
];
