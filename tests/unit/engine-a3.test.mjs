// A3 fresh items (PLAN-v1.1 A3; fix-2, the lead's list (A)): per player and exercise the items heard (learner
// `items`), the preference for items never heard and else the least recently heard quarter (a spacing window of three
// quarters of the candidates), and a Far player on the data as built hearing new sentences before any comes back.
// The week-4 replay rates per exercise are a sim report: node tests/sim/items.mjs. Run: node tests/unit/run.mjs engine-a3
import { loadEngine } from '../sim/load.mjs';

const T0 = Date.UTC(2026, 11, 1, 17);
export function setup() { return loadEngine(); }
let REAL;
function real() { if (REAL === undefined) { const R = loadEngine({ realData: true }); REAL = R.data.manifest && !R.data.__fixture ? R : null; } return REAL; }

export const tests = [
  { name: 'freshItems: never-heard first, then the least recently heard quarter; unchanged without a record or in a tutorial', fn(ES, assert) {
    const E = ES.engine, C = E.items.common, lr = E.learner.create(null, () => T0);
    const items = Array.from({ length: 12 }, (_, i) => ({ id: 'i' + i, text: 'Sentence number ' + i }));
    const key = (it) => it.text, ctx = { learner: lr };
    assert.equal(C.freshItems(items, key, ctx, 'far'), items, 'no record: the list as given');
    for (let i = 0; i < 9; i++) C.noteItem(lr, 'far', C.norm(items[i].text));
    assert.deepEqual(C.freshItems(items, key, ctx, 'far').map((x) => x.id), ['i9', 'i10', 'i11'], 'the three never heard');
    for (let i = 9; i < 12; i++) C.noteItem(lr, 'far', C.norm(items[i].text));
    assert.deepEqual(C.freshItems(items, key, ctx, 'far').map((x) => x.id), ['i0', 'i1', 'i2'], 'all heard: the least recently heard quarter');
    C.noteItem(lr, 'far', C.norm(items[0].text));
    assert.deepEqual(C.freshItems(items, key, ctx, 'far').map((x) => x.id), ['i1', 'i2', 'i3'], 'a hearing moves an item to the back');
    assert.equal(C.freshItems(items, key, { learner: lr, tutorial: true }, 'far'), items, 'tutorials take the list as given');
    assert.equal(C.freshItems(items, key, ctx, 'seek'), items, 'exercises outside A3 take the list as given');
    assert.equal(lr.state.items.far.n, 13);
  } },
  { name: 'the record: capped per exercise (oldest out), cleaned on load, kept through save and load', fn(ES, assert) {
    const E = ES.engine, C = E.items.common, lr = E.learner.create(null, () => T0);
    for (let i = 0; i < C.FRESH.cap + 50; i++) C.noteItem(lr, 'repair', 'item ' + i);
    const r = lr.state.items.repair;
    assert.equal(Object.keys(r.k).length, C.FRESH.cap);
    assert.equal(r.k[C.itemHash('item 0')], undefined, 'the oldest hearing is dropped');
    assert.equal(r.k[C.itemHash('item ' + (C.FRESH.cap + 49))], C.FRESH.cap + 50);
    const back = E.learner.create(JSON.parse(JSON.stringify(lr.state)), () => T0);
    assert.deepEqual(back.state.items.repair, r, 'kept through save and load');
    const junk = E.learner.create({ v: 2, n: 0, dials: {}, items: { far: { n: 'x' }, echo: { n: 3, k: { 'bad key!': 1, ok1: 2, neg: -4 } } } }, () => T0);
    assert.equal(junk.state.items.far, undefined, 'a record without a count is dropped');
    assert.deepEqual(junk.state.items.echo.k, { ok1: 2 }, 'bad keys and values are dropped');
  } },
  { name: 'a Far player on the data as built hears every reachable sentence before one comes back, and returns are spaced', fn(ES0, assert) {
    const R = real(); if (!R) return;
    const E = R.engine, C = E.items.common;
    let now = T0;
    const lr = E.learner.create(null, () => now); lr.state.seed = 'a3far';
    // every voice allowed (variety 1: each sentence is recorded by one voice), so the whole pool is reachable; 20 trials a day
    lr.state.breadth.far = 1;
    const seen = [];
    let catches = 0;
    for (let day = 0; day < 12; day++) {
      const sc = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'a3:' + day, trials: 20, packs: 'all' });
      let t;
      while ((t = E.flow.next(sc))) {
        seen.push(C.itemKeyOf(t)); if (t.meta.catch) catches++;
        E.flow.answer(sc, t, { picks: t.question.slots.map((s) => s.answer), rt: 2000 });
        now += 9000;
      }
      E.flow.end(sc); now = T0 + (day + 1) * 864e5;
    }
    const pool = new Set(E.items.adapt.farItems().map((it) => C.norm(it.text))).size;
    const firstRepeat = seen.findIndex((k, i) => seen.indexOf(k) < i);
    assert.ok(firstRepeat < 0 || firstRepeat >= Math.min(pool, seen.length) - 25, 'first repeat at trial ' + firstRepeat + ' of a pool of ' + pool);
    // after the pool is spent, an item comes back only after most of the others
    const gaps = [];
    seen.forEach((k, i) => { const j = seen.lastIndexOf(k, i - 1); if (j >= 0) gaps.push(i - j); });
    const short = gaps.filter((g) => g < 0.5 * pool).length;
    console.log('    A3 Far (all voices): ' + seen.length + ' trials, first repeat at ' + firstRepeat + ', pool ' + pool + ', returns within half the pool ' + short + ' of ' + gaps.length);
    assert.ok(gaps.length === 0 || short / gaps.length < 0.1, 'returns spaced: ' + short + ' of ' + gaps.length + ' within half the pool');
    // every trial recorded, but a "not there" trial (its sentence left out) and none other
    assert.ok(lr.state.items.far && lr.state.items.far.n === seen.length - catches, 'every trial recorded: ' + (lr.state.items.far && lr.state.items.far.n) + ' of ' + seen.length + ' (' + catches + ' not there)');
  } }
];
