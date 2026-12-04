// fix4-ui (RV11b-code H1b, L2b): the Voices view's prepare hook (a meet trial's introduction, the "Compare" replays) and
// the "Voices from your life" practice's crowd draw only from packs that are in, so a Voices set never waits for a pack
// between trials and works offline before the worker's fill. A fake loader holds exactly the 'first' packs and the
// set's packsNeeded (what the gate loads), and every clip of every prepared trial and replay must come from them.
// Run: node tests/unit/run.mjs ex-voices-packs
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';

const VIEWS = ['js/core/util.js', 'js/core/field.js', 'js/ex/strategies.js', 'js/ex/voices.js'];
const T0 = Date.UTC(2026, 0, 5, 17), DAY = 86400000;
export function setup() { return loadEngine({ realData: true, files: ENGINE_FILES.concat(VIEWS) }); }

function fakeLoader(ES, loaded) {
  const st = { calls: 0 };
  ES.core.loader = { present(n) { st.calls++; return loaded.has(n); }, loaded: () => Array.from(loaded) };
  return st;
}

export const tests = {
  'H1b: prepared Voices trials (meet, who, find) and their replays play only clips of the packs the gate loaded'(ES, assert) {
    if (ES.data.__fixture) return;
    const E = ES.engine, M = ES.data.manifest.clips, P = ES.data.packs, V = ES.ex.voices;
    const first = Object.keys(P).filter((n) => P[n].stage === 'first'), cast = E.items.voices.cast();
    let checked = 0, meetWithIntro = 0, compares = 0;
    for (const phase of ['first', 'all']) {
      const loaded = new Set(first.concat(E.packsNeeded(['voices'], { phase: phase === 'first' ? 'first' : null })));
      const st = fakeLoader(ES, loaded), bad = [];
      const now = T0 + (phase === 'all' ? 9 * DAY : 0);
      const lr = E.learner.create(phase === 'all' ? { n: 400, d0: new Date(T0).toDateString() } : null, () => now);
      lr.state.seed = 'h1b';
      E.learner = lr;
      for (let s = 0; s < 90; s++) {
        const task = ['meet', 'who', 'find'][s % 3], rng = ES.core.rng('h1b:' + phase + ':' + s);
        const dials = {};
        E.dials.voices.forEach((d) => { if (!d.requires) dials[d.id] = d.comfort; });
        let t = null;
        try { t = E.items.voices.make(rng, { dials, focus: Object.keys(dials)[0] }, { learner: lr, packs: phase, playerSeed: 'p' + (s % 5), met: cast.slice(0, 6 + (s % 12)), task }); }
        catch (e) { continue; }
        V.prepare(t);
        checked++;
        if (task === 'meet' && t.audio.parts.length > 1) meetWithIntro++;
        compares += ((t.feedback && t.feedback.replays) || []).filter((r) => /^Compare/.test(r.label || '')).length;
        E.packs.clipsOf(t).forEach((id) => { const c = M[id]; if (c && !loaded.has(c.pack)) bad.push(task + ' ' + id + ' (' + c.pack + ')'); });
      }
      // the tutorial's meet and who steps run the same hook
      V.tutorial.steps.forEach((step, k) => {
        if (step.kind !== 'practice' && step.kind !== 'demo') return;
        const t = V.tutorialTrial(step, k, ES.core.rng('h1b-tut:' + phase + ':' + k));
        if (!t) return;
        checked++;
        E.packs.clipsOf(t).forEach((id) => { const c = M[id]; if (c && !loaded.has(c.pack)) bad.push('tutorial ' + id + ' (' + c.pack + ')'); });
      });
      assert.deepEqual(bad.slice(0, 6), [], phase + ': ' + bad.length + ' clips outside the packs loaded for the set');
      assert.ok(st.calls > 0, phase + ': the hooks ask the loader');
    }
    delete ES.core.loader;
    assert.ok(checked >= 150, 'trials checked: ' + checked);
    assert.ok(meetWithIntro > 0 && compares > 0, 'the hooks still add what is loaded: ' + meetWithIntro + ' meet introductions, ' + compares + ' compare replays');
  },
  'L2b: the own-voices practice crowd comes only from loaded packs'(ES, assert) {
    if (ES.data.__fixture) return;
    // voices-own.js needs a DOM to run; its pool rule is the one here: drawableOf, sentences else phrases
    const X = ES.engine.items.data, P = ES.data.packs, M = ES.data.manifest.clips;
    const loaded = new Set(Object.keys(P).filter((n) => P[n].stage === 'first'));
    fakeLoader(ES, loaded);
    let n = 0;
    X.idx().voices.forEach((v) => {
      let c = X.drawableOf(v, 'sentence'); if (!c.length) c = X.drawableOf(v, 'phrase');
      c.forEach((id) => { n++; assert.ok(loaded.has(M[id].pack), id + ' in ' + M[id].pack); });
    });
    delete ES.core.loader;
    assert.ok(n > 20, 'a crowd is still possible on a first day: ' + n + ' clips');
    const src = readSrc();
    assert.ok(/drawableOf\(v, k\)/.test(src) && !/X\.kindsOf\(v, 'sentence'\); if \(!c\.length\) c = X\.kindsOf/.test(src), 'voices-own.js draws its pool through drawableOf');
  }
};

import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../sim/load.mjs';
function readSrc() { return fs.readFileSync(path.join(ROOT, 'js', 'ex', 'voices-own.js'), 'utf8'); }
