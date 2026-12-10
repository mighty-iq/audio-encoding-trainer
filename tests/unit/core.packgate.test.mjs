// The pack gate's list (js/ui/packgate.js; RV11-code H1, brief docs/dev/briefs/fix3-core.md): before a set, the packs
// its exercise needs in the set's phase (ES.engine.packsNeeded) joined with a fixed-item set's clipPacks (js/game), or
// the packs its fixed trials play when it names none. Engine and data as built, the real loader with the 'first' packs
// present (what index.html brings). Run: node tests/unit/run.mjs core.packgate
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';

export function setup() {
  const ES = loadEngine({ realData: true, files: ENGINE_FILES.concat(['js/core/util.js', 'js/core/loader.js', 'js/ui/packgate.js']) });
  if (ES.data.__fixture) return ES;
  Object.keys(ES.data.packs).forEach((n) => { if (ES.data.packs[n].stage === 'first') ES.packs[n] = {}; });
  return ES;
}

export const tests = {
  'needed: a planner set reads its packsNeeded in its phase; a first-day set only first packs and its own': (ES, assert) => {
    if (ES.data.__fixture) return;
    const G = ES.ui.packGate, E = ES.engine, P = ES.data.packs;
    assert.deepEqual(G.needed({ exId: 'far', plan: { packs: 'all' } }), E.packsNeeded(['far'], { phase: null }));
    assert.ok(G.needed({ exId: 'conversation', plan: { packs: 'all' } }).includes('beds'), "Conversation's recordings");
    const f = G.needed({ exId: 'far', plan: { packs: 'first' } });
    assert.ok(f.length && f.every((n) => P[n].stage === 'first'), 'first day: ' + f);
    assert.deepEqual(G.missing({ exId: 'far', plan: { packs: 'first' } }), [], 'nothing to load on a first day');
    // a list: the union, and 'first' wins over 'all'
    const both = G.needed([{ exId: 'far', plan: { packs: 'all' } }, { exId: 'echo', plan: { packs: 'all' } }]);
    E.packsNeeded(['far', 'echo'], { phase: null }).forEach((n) => assert.ok(both.includes(n), n));
    // an exercise id alone (a tutorial): the app learner's phase; a new learner is on its first day
    assert.equal(E.packs.phase(E.learner), 'first');
    assert.deepEqual(G.needed('repair'), E.packsNeeded(['repair'], { phase: 'first' }));
    assert.ok(!G.needed('repair').includes('repair'), "a first-day Repair plays the 'first' material");
  },
  // 1.2 B-14: a fixed set needs exactly its own packs, never its exercise's whole list
  'needed: a fixed set reads only its clipPacks (known names only); missing leaves out what is in': (ES, assert) => {
    if (ES.data.__fixture) return;
    const G = ES.ui.packGate, E = ES.engine;
    const set = { exId: 'crowd', n: 7, plan: { packs: 'all', clipPacks: ['cast', 'echo', 'no-such-pack', 'cast'] } };
    const got = G.needed(set), want = ['cast', 'echo'];
    assert.deepEqual(got, want);
    assert.ok(!got.includes('beds') && E.packsNeeded(['crowd'], { phase: null }).some((n) => !got.includes(n)), 'none of Crowd’s other packs');
    assert.deepEqual(got.slice().sort(), got, 'sorted');
    const miss = G.missing(set);
    miss.forEach((n) => assert.ok(!ES.core.loader.present(n), n + ' is not in yet'));
    assert.ok(miss.includes('cast'), 'cast to load: ' + miss);
    ES.packs.cast = {};
    assert.ok(!G.missing(set).includes('cast'), 'a pack that arrived is not missing');
    delete ES.packs.cast;
  },
  'needed: a fixed set without clipPacks gets exactly the packs its trials play, made once': (ES, assert) => {
    if (ES.data.__fixture) return;
    const G = ES.ui.packGate, E = ES.engine;
    let calls = 0;
    const trials = [];
    for (let i = 0; i < 6; i++) {
      const t = E.items.far.make(ES.core.rng('fixed:' + i), { dials: { dist: 3, rt60: 3, noise: 6 }, focus: 'dist' }, { breadth: 1, playerSeed: 'g', learner: E.learner, packs: 'all' });
      trials.push(t);
    }
    const plan = { packs: 'all', trials: 6, make(i) { calls++; return JSON.parse(JSON.stringify(trials[i])); } };
    const set = { exId: 'far', n: 6, plan };
    const want = Array.from(new Set(E.packs.packsOf(trials))).sort();
    assert.deepEqual(G.needed(set), want);
    assert.equal(calls, 6, 'every trial made once');
    G.needed(set); G.missing(set);
    assert.equal(calls, 6, 'kept for the set');
  }
};
