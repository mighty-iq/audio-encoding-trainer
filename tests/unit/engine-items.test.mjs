// Engine: item generators against the independent solver (which knows the 1.1 M2 rules), determinism, foil types,
// dial phrases (the planner, plateau and path tests moved to m1-engine's tests/unit/engine-core-plan.test.mjs,
// 2026-12-03). 1.1 item rules: engine-items-m2.test.mjs. Run: node tests/unit/run.mjs engine-items
import { buildIndex, checkSpec, randomSetting } from '../sim/solver.mjs';
import { loadEngine } from '../sim/load.mjs';

function specs(ES, ex, n) {
  const out = [], cast = ES.engine.items.voices.cast();
  for (let s = 0; s < n; s++) {
    const rng = ES.core.rng('unit:' + ex + ':' + s), st = randomSetting(ES, ex, rng.fork('set'));
    out.push(ES.engine.items[ex].make(rng.fork('make'), { dials: st.dials, focus: Object.keys(st.dials)[0] },
      { breadth: st.breadth, headphones: st.hp, playerSeed: 'u', met: cast.slice(0, 8), task: ex === 'voices' ? ['who', 'find', 'meet'][s % 3] : undefined }));
  }
  return out;
}
export const tests = [
  { name: 'every generator passes the independent solver on 300 seeds', fn(ES, assert) {
    const X = buildIndex(ES);
    // exercises with material in this world (the fixture has no Conversation exchanges: its own tests cover it)
    for (const ex of ES.engine.exercises.filter((ex) => !ES.engine.items[ex].ready || ES.engine.items[ex].ready())) for (const sp of specs(ES, ex, 300)) {
      const errs = checkSpec(ES, X, sp);
      assert.equal(errs.length, 0, errs.join('; '));
    }
  } },
  { name: 'foil types: number foils are never sound-alikes; similar voices are typed similar', fn(ES, assert) {
    const num = (w) => ES.engine.items.common.isNum(w);
    for (const ex of ['crowd', 'far', 'strange', 'echo']) for (const sp of specs(ES, ex, 200)) sp.question.slots.forEach((sl) => {
      const fs = Object.entries(sl.foils || {});
      if (num(sl.answer) && fs.every(([f]) => num(f))) fs.forEach(([f, t]) => assert.ok(['masker', 'context', 'number'].includes(t), ex + ' ' + f + ' typed ' + t));
    });
    const crowd = specs(ES, 'crowd', 100).filter((sp) => sp.question.slots[1]);
    assert.ok(crowd.length > 20 && crowd.every((sp) => Object.values(sp.question.slots[1].foils).every((t) => t === 'masker' || t === 'number')));
    specs(ES, 'voices', 150).filter((sp) => sp.meta.task === 'who').forEach((sp) => Object.values(sp.question.slots[0].foils).forEach((t) => assert.ok(t === 'similar' || t === 'random', t)));
  } },
  { name: 'seek: live scene fields (found, spatial, seed) and a preview clip by the target voice', fn(ES, assert) {
    const C = ES.data.manifest.clips, words = (id) => (C[id].words && C[id].words.length ? C[id].words : C[id].text.toLowerCase().split(/[^a-z']+/)).filter(Boolean);
    let withPreview = 0;
    for (const sp of specs(ES, 'seek', 120)) {
      const L = sp.audio.live, loc = sp.question.slots[0], ws = sp.question.slots[1];
      assert.equal(L.radius, undefined); assert.equal(L.found, loc.answer.r);
      assert.equal(L.spatial, sp.audio.spatial); assert.ok(typeof L.seed === 'string' && L.seed.length > 0);
      if (!sp.meta.preview) { assert.ok(sp.meta.relaxed.includes('no preview')); continue; }
      withPreview++;
      const pv = sp.meta.preview, scene = [L.target.clip].concat(L.decoys.map((d) => d.clip));
      assert.equal(C[pv].voice, C[L.target.clip].voice); assert.ok(!scene.includes(pv));
      const pw = new Set(words(pv));
      [sp.meta.items[0]].concat(sp.meta.decoyWords).forEach((w) => assert.ok(!pw.has(String(w).toLowerCase()), 'preview says ' + w));
      ws.options.forEach((o) => assert.ok(!pw.has(String(o).toLowerCase()), 'option ' + o + ' is in the preview'));
    }
    assert.ok(withPreview > 100, 'previews ' + withPreview);
  } },
  { name: 'generators are deterministic by seed', fn(ES, assert) {
    for (const ex of ES.engine.exercises.filter((ex) => !ES.engine.items[ex].ready || ES.engine.items[ex].ready())) assert.deepEqual(specs(ES, ex, 3), specs(ES, ex, 3));
  } },
  { name: 'real data when present: ready exercises pass the solver', fn(ES, assert) {
    const R = loadEngine({ realData: true });
    if (!R.data.manifest || R.data.__fixture) return;
    const X = buildIndex(R);
    for (const ex of R.engine.exercises) {
      if (!R.engine.items[ex].ready()) continue;
      for (const sp of specs(R, ex, 150)) { const errs = checkSpec(R, X, sp); assert.equal(errs.length, 0, ex + ': ' + errs.join('; ')); }
    }
  } },
  { name: 'dials: plain phrases (P10, P11, ST-08)', fn(ES, assert) {
    const E = ES.engine, P = E.dialPhrase;
    assert.equal(P('crowd', 'tmr', -2), 'the voice you follow 2 dB quieter than the others');
    assert.equal(P('far', 'noise', 1), 'speech 1 dB over the room noise');
    assert.equal(P('strange', 'muffled', 3), 'speech muffled to 1.2 kHz');
    assert.equal(P('repair', 'context', 2), 'little context');
    assert.equal(E.dialDef('crowd', 'tmr').label, 'The voice you follow vs the others');
    assert.ok(E.dialDef('strange', 'whisper').levels.every((l) => !/whisper/i.test(l)));
    assert.ok(E.dialDef('strange', 'accent').levels.every((l) => !/mild|moderate|strong/.test(l) && /accented voice/.test(l)));
    E.exercises.forEach((ex) => E.dials[ex].forEach((d) => { const t = P(ex, d.id, d.kind === 'ord' ? d.max : d.min); assert.ok(t && !/-[0-9]/.test(t), ex + '.' + d.id + ': ' + t); }));
  } }
];
