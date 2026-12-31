// The player's mix (1.3, js/engine/mix.js): the record, its limits, the goals and the key.
// Run: node tests/unit/run.mjs engine-mix
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';

const MIX = 'js/engine/mix.js';
/** The engine with mix.js (the default loader of the engine's tests may not list it yet). */
export function setup() { return loadEngine({ files: ENGINE_FILES.includes(MIX) ? ENGINE_FILES : ENGINE_FILES.concat([MIX]) }); }

const T = 1767250000000;

export const tests = [
  { name: 'no record means everything on; clean() gives a valid record or null and never touches what it is given', fn(ES, assert) {
    const M = ES.engine.mix, X = ES.engine.exercises;
    for (const bad of [undefined, null, 0, 'x', [], [1], {}, { v: 1 }, { ex: null }, { ex: [] }, { ex: 'crowd' }]) assert.equal(M.clean(bad), null, JSON.stringify(bad));
    for (const s of [undefined, null, {}, { mix: null }, { mix: { ex: 3 } }]) assert.deepEqual(M.of(s), { v: 1, ex: {}, goal: 'all', at: 0 });
    X.forEach((ex) => assert.equal(M.state(null, ex), 'on'));
    assert.deepEqual(M.on(null, ['far', 'crowd']), ['far', 'crowd']);
    assert.deepEqual(M.on(undefined), X);
    const raw = { v: 1, ex: { crowd: 'more', seek: 'off', far: 'on', echo: 7, __proto__x: 'off' }, goal: 'loud', at: T, asked: 5 }, copy = JSON.stringify(raw);
    const c = M.clean(raw);
    assert.equal(JSON.stringify(raw), copy, 'the input is left alone');
    assert.deepEqual(c, { v: 1, ex: { crowd: 'more', seek: 'off' }, goal: 'own', at: T }, 'an exercise that is on is not listed; the goal follows the switches');
    assert.deepEqual(M.clean(c), c, 'cleaning twice changes nothing');
    assert.deepEqual(M.of({ mix: raw }), c);
    assert.equal(M.clean({ ex: {}, at: 'x' }).at, 0);
  } },
  { name: 'an exercise this version does not know stays in the record and counts for nothing', fn(ES, assert) {
    const M = ES.engine.mix;
    const m = M.clean({ v: 1, ex: { hum: 'more', dance: 'off', crowd: 'more', far: 'more' }, at: T });
    assert.deepEqual(m.ex, { hum: 'more', dance: 'off', crowd: 'more', far: 'more' }, 'two known ones may still be More');
    assert.equal(M.key(m), 'more:crowd,far');
    const s = M.set(m, 'seek', 'off', T + 1).mix;
    assert.equal(s.ex.hum, 'more'); assert.equal(s.ex.dance, 'off');
    assert.deepEqual(M.goal(m, 'loud', T).ex, { hum: 'more', dance: 'off', crowd: 'more', conversation: 'more' });
    assert.equal(M.goal(M.clean({ ex: { hum: 'off' } }), 'all', T).goal, 'all', 'an unknown one that is off does not make the mix the player’s own');
    assert.deepEqual(M.more(m), ['crowd', 'far']);
    assert.deepEqual(M.set(m, 'hum', 'on', T), { mix: m, refused: null, holding: [] }, 'nor can it be switched here');
  } },
  { name: 'limits: at most two More, at least two on; a refusal names who holds the places and changes nothing', fn(ES, assert) {
    const M = ES.engine.mix, X = ES.engine.exercises;
    let r = M.set(null, 'far', 'more', T);
    assert.deepEqual([r.refused, r.holding, r.mix.ex, r.mix.at], [null, [], { far: 'more' }, T]);
    r = M.set(r.mix, 'crowd', 'more', T + 1);
    const two = r.mix;
    r = M.set(two, 'echo', 'more', T + 2);
    assert.equal(r.refused, 'more'); assert.deepEqual(r.holding, ['crowd', 'far'], 'the two in the app’s order'); assert.deepEqual(r.mix, two);
    // one that is More already, or goes back to On, is no third
    assert.equal(M.set(two, 'far', 'more', T + 2).refused, null);
    assert.deepEqual(M.set(two, 'far', 'on', T + 3).mix.ex, { crowd: 'more' });
    // Off straight to More counts as a More too
    const off = M.set(two, 'seek', 'off', T + 4).mix;
    assert.equal(M.set(off, 'seek', 'more', T + 5).refused, 'more');
    // down to two
    let m = null; const left = X.slice(-2);
    X.slice(0, -2).forEach((ex) => { const q = M.set(m, ex, 'off', T); assert.equal(q.refused, null, ex); m = q.mix; });
    assert.deepEqual(M.on(m), left);
    r = M.set(m, left[0], 'off', T);
    assert.equal(r.refused, 'on'); assert.deepEqual(r.holding, left); assert.deepEqual(r.mix, m);
    assert.equal(M.set(m, left[0], 'more', T).refused, null, 'one of the last two may be More');
    assert.equal(M.set(M.set(m, left[0], 'more', T).mix, left[0], 'off', T).refused, 'on', 'and still not Off');
    // damaged records come back inside the limits, the same way every time
    const wild = M.clean({ ex: Object.fromEntries(X.map((ex) => [ex, 'off'])) });
    assert.deepEqual(M.on(wild), X.slice(0, 2));
    const greedy = M.clean({ ex: Object.fromEntries(X.map((ex) => [ex, 'more'])) });
    assert.deepEqual(M.more(greedy), X.slice(0, 2));
    assert.deepEqual(M.set(null, 'nope', 'off', T).mix.ex, {});
    assert.deepEqual(M.set(null, 'far', 'less', T).mix.ex, {});
  } },
  { name: 'goals set More and never Off; the goal shown is the one whose switches the mix equals', fn(ES, assert) {
    const M = ES.engine.mix;
    assert.deepEqual(M.GOALS.map((g) => [g.id, g.name, g.more]), [['loud', 'Loud places', ['crowd', 'conversation']], ['far', 'Far away', ['far']], ['accents', 'Accents', ['strange']],
      ['names', 'Names and details', ['echo', 'conversation']], ['all', 'Everything', []]]);
    M.GOALS.forEach((g) => {
      const m = M.goal(null, g.id, T);
      assert.equal(m.goal, g.id); assert.equal(m.at, T); assert.deepEqual(M.more(m).sort(), g.more.slice().sort());
      assert.ok(!Object.values(m.ex).includes('off'), g.id);
      assert.ok(g.more.length <= M.MAX_MORE && g.more.every((ex) => ES.engine.exercises.includes(ex)));
    });
    // what is off stays off, but for what the goal wants
    let m = M.set(M.set(null, 'seek', 'off', T).mix, 'echo', 'off', T).mix;
    m = M.goal(m, 'names', T);
    assert.deepEqual(m.ex, { seek: 'off', echo: 'more', conversation: 'more' });
    assert.equal(m.goal, 'names', 'an exercise that is off does not hide the goal');
    m = M.goal(m, 'far', T);
    assert.deepEqual(m.ex, { seek: 'off', far: 'more' }, 'what was More goes back to On');
    // "Everything" only when nothing is More and nothing is Off
    m = M.goal(m, 'all', T);
    assert.deepEqual([m.ex, m.goal], [{ seek: 'off' }, 'own']);
    assert.equal(M.set(m, 'seek', 'on', T).mix.goal, 'all');
    // by hand
    m = M.set(null, 'crowd', 'more', T).mix; assert.equal(m.goal, 'own');
    m = M.set(m, 'conversation', 'more', T).mix; assert.equal(m.goal, 'loud');
    m = M.set(m, 'crowd', 'on', T).mix; assert.equal(m.goal, 'own');
    assert.deepEqual(M.goal(m, 'nope', T), m, 'an unknown goal changes nothing');
  } },
  { name: 'key(): empty for the empty mix, else the same text for the same switches in any order', fn(ES, assert) {
    const M = ES.engine.mix;
    assert.equal(M.key(null), ''); assert.equal(M.key({ ex: {} }), ''); assert.equal(M.key(M.goal(null, 'all', T)), '');
    assert.equal(M.key({ ex: { seek: 'off' } }), 'off:seek');
    const a = M.set(M.set(M.set(null, 'crowd', 'more', 1).mix, 'seek', 'off', 2).mix, 'conversation', 'more', 3).mix;
    const b = M.set(M.set(M.set(null, 'conversation', 'more', 4).mix, 'crowd', 'more', 5).mix, 'seek', 'off', 6).mix;
    assert.equal(M.key(a), 'more:conversation,crowd;off:seek'); assert.equal(M.key(b), M.key(a));
  } },
  { name: 'on(): the exercises that are on in the order given, none when none of them can run here', fn(ES, assert) {
    const M = ES.engine.mix, m = { ex: { crowd: 'off', echo: 'more' } };
    assert.deepEqual(M.on(m, ['voices', 'crowd', 'echo']), ['voices', 'echo']);
    assert.deepEqual(M.more(m, ['voices', 'crowd', 'echo']), ['echo']);
    assert.deepEqual(M.on(m, ['crowd']), []);
    assert.deepEqual(M.on(m, []), []);
  } },
  { name: 'NOUN names one trial of every exercise, one and many, in words no screen forbids', fn(ES, assert) {
    const M = ES.engine.mix;
    assert.deepEqual(Object.keys(M.NOUN).sort(), ES.engine.exercises.slice().sort());
    Object.values(M.NOUN).forEach((n) => { assert.equal(n.length, 2); n.forEach((w) => assert.ok(/^[a-z]+$/.test(w) && !/trial|item|slot|block/.test(w), w)); });
    assert.deepEqual([M.NOUN.crowd[1], M.NOUN.conversation[1], M.NOUN.seek[0]], ['calls', 'talks', 'board']);
  } }
];
