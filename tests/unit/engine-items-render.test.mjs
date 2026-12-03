// Earshot 1.1 M2 items through the real renderer (js/audio, CONTRACTS-v1.1 §4): specs from every rendered generator
// (fixture data; synthetic clips with the manifest's word times stand in for the MP3s) render without warnings about
// their fields, deliver the planned levels (Far's and Echo's noise mixes, Crowd's roved levels), report every voice's
// words, and items.annotate() turns the report into per-slot offsets. Run: node tests/unit/run.mjs engine-items-render
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SR, speechlike } from './audio-helpers.mjs';

const ENGINE = ['js/engine/dials.js', 'js/engine/learner.js', 'js/engine/items/common.js', 'js/engine/items/data.js', 'js/engine/items/adapt.js',
  'js/engine/items/crowd.js', 'js/engine/items/far.js', 'js/engine/items/strange.js', 'js/engine/items/repair.js', 'js/engine/items/echo.js',
  'js/engine/items/voices.js'];
export async function setup(env) {
  const { scriptList } = await import(pathToFileURL(path.join(env.ROOT, 'tools', 'build-index.mjs')).href);
  const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')),
    ['tests/fixtures/data-fixture.js'], ENGINE);
  const { ES, errors } = env.spawn({ scripts });
  if (errors.length) throw errors[0].error;
  return ES;
}
// harmonic bursts on the clip's word times (or speech-like sound without them); recorded beds: pink noise
function clipFor(D, c, id) {
  const dur = Math.max(0.5, +c.dur || 2), n = Math.round(dur * SR);
  if (c.kind === 'bed') return D.scale(D.pink(n, D.rng('bed:' + id)), 0.05);
  if (!c.wt || !c.wt.length) return speechlike(D, dur, 120 + (id.length % 7) * 15, id.length);
  const x = new Float32Array(n), f0 = 100 + (id.length % 9) * 14, R = Math.round(0.008 * SR);
  c.wt.forEach(([a, b], k) => {
    const ia = Math.round(a * SR), ib = Math.min(n, Math.round(b * SR));
    for (let i = ia; i < ib; i++) { const u = (i - ia) / SR; let v = 0; for (let h = 1; h * f0 < 3000; h++) v += Math.sin(2 * Math.PI * h * f0 * u + h + k) / h; x[i] = 0.1 * v * Math.min(1, (i - ia) / R, (ib - 1 - i) / R); }
  });
  return x;
}
function stub(ES) {
  const A = ES.audio, D = A.dsp, M = ES.data.manifest.clips, cache = {};
  const get = (id) => { if (!M[id]) return null; return cache[id] || (cache[id] = clipFor(D, M[id], id)); };
  A.assets = { sampleRate: () => SR, meta: (id) => M[id] || null,
    samples: (id) => (get(id) ? Promise.resolve(get(id)) : Promise.reject(new Error('missing clip ' + id))),
    level: (id) => (get(id) ? Promise.resolve(D.activeDb(get(id), SR, { tail: D.SOURCE_TAIL })) : Promise.reject(new Error('missing clip ' + id))) };
  A.native.makeBuffer = (chs, sr) => ({ numberOfChannels: chs.length, sampleRate: sr, length: chs[0].length, duration: chs[0].length / sr, getChannelData: (c) => chs[c] });
}
const BAD = /unknown|without clips|missing|clamped|not applied|outside/;
const mk = (ES, ex, seed, dials, ctx = {}) => ES.engine.items[ex].make(ES.core.rng(seed), { dials, focus: Object.keys(dials)[0], seed }, Object.assign({ breadth: 0.6, playerSeed: 'rn', met: ES.engine.items.voices.cast().slice(0, 6) }, ctx));

export const tests = [
  { name: 'every rendered generator: no field warnings, every voice reports its words, annotate() gives a number per scored slot', async fn(ES, assert) {
    stub(ES);
    const plans = [['crowd', { tmr: 3, talkers: 1, similar: 1, swell: 3, pace: 2 }], ['crowd', { tmr: 6, talkers: 0, similar: 2, swell: 5, pace: 4 }],
      ['far', { dist: 6, rt60: 4, noise: 4, swell: 4 }], ['far', { dist: 2, rt60: 1, noise: 12 }],
      ['echo', { snr: 2, details: 1, rate: 0, delay: 0, swell: 2, pace: 2 }], ['echo', { snr: 6, details: 0, rate: 2, delay: 0 }],
      ['strange', { uneven: 6 }], ['strange', { fast: 9 }], ['strange', { accent: 9 }], ['strange', { whisper: 7 }],
      ['repair', { gap: 5, context: 2, gate: 1, fill: 4 }], ['repair', { gap: 3, context: 1, gate: 0, fill: 6 }],
      ['voices', { cast: 2, similar: 0, snr: 6, length: 0 }]];
    for (const [ex, dials] of plans) {
      const sp = mk(ES, ex, 'rn:' + ex + JSON.stringify(dials), dials, ex === 'voices' ? { task: 'find' } : {});
      const res = await ES.audio.render(sp.audio, { seed: sp.seed }), rep = res.report;
      const bad = (rep.warnings || []).filter((w) => BAD.test(w) && !/pace m .* lowered/.test(w));
      assert.equal(bad.length, 0, ex + ' warnings: ' + bad.join('; '));
      assert.equal(rep.parts.length, sp.audio.parts.length);
      rep.parts.forEach((p, i) => { const c = ES.data.manifest.clips[sp.audio.parts[i].clip]; if (c.wt) assert.equal(p.words.length, c.wt.length, ex + ' words of part ' + i); });
      const f = ES.engine.items.annotate(sp, rep);
      assert.equal(sp.meta.offsets.length, sp.question.slots.length);
      sp.meta.scoredAt.forEach((sa, j) => { if (sa) assert.ok(typeof sp.meta.offsets[j] === 'number' && isFinite(sp.meta.offsets[j]), ex + ' offset ' + j + ' ' + sp.meta.offsets[j]); });
      assert.deepEqual(f.offsets, sp.meta.offsets);
      // the beds as delivered: same kinds, the recording at the offset the engine drew
      assert.deepEqual(rep.beds.map((b) => b.kind), sp.audio.beds.map((b) => b.kind), ex + ' bed kinds');
      const amb = sp.audio.beds.find((b) => b.kind === 'ambience');
      if (amb) { const rb = rep.beds.find((b) => b.kind === 'ambience'); assert.ok(rb.id === amb.bed && Math.abs(rb.offset - amb.offset) < 0.002, 'recording offset ' + rb.offset + ' vs ' + amb.offset); assert.deepEqual(sp.meta.bed, { id: rb.id, offset: rb.offset }); }
      // what moved: every voice part reports its live draw
      sp.audio.parts.forEach((p, i) => { if (p.live) assert.ok(rep.parts[i].live, ex + ' part ' + i + ' without a live report'); });
    }
  } },
  { name: 'planned levels are delivered: Far and Echo noise mixes at the dial, Crowd roved levels at their ratio', async fn(ES, assert) {
    stub(ES);
    for (let s = 0; s < 4; s++) {
      const far = mk(ES, 'far', 'lv:far' + s, { dist: s * 2, rt60: s * 2, noise: -2 + 5 * s, swell: s });
      const rf = (await ES.audio.render(far.audio, { seed: far.seed })).report;
      assert.ok(Math.abs(rf.snrDb - far.setting.dials.noise) <= 0.5, 'Far speech vs noise ' + rf.snrDb + ' vs ' + far.setting.dials.noise);
      const echo = mk(ES, 'echo', 'lv:echo' + s, { snr: -4 + 6 * s, details: s % 4, rate: s % 2, delay: 0 });
      const re = (await ES.audio.render(echo.audio, { seed: echo.seed })).report;
      assert.ok(Math.abs(re.snrDb - echo.setting.dials.snr) <= 0.5, 'Echo speech vs noise ' + re.snrDb + ' vs ' + echo.setting.dials.snr);
      const cr = mk(ES, 'crowd', 'lv:crowd' + s, { tmr: [9, 3, 0, -4][s], talkers: s % 3, similar: s % 3 });
      const rc = (await ES.audio.render(cr.audio, { seed: cr.seed })).report, loud = Math.max(...cr.meta.maskers.map((m) => m.db));
      assert.ok(Math.abs(rc.tmrDb - (-loud)) <= 0.5, 'Crowd target vs loudest other ' + rc.tmrDb + ' vs ' + (-loud));
    }
  } }
];
