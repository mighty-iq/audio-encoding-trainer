// A3 fresh items (PLAN-v1.1 A3; fix-2, the lead's list (A)): per player and exercise the items heard (learner
// `items`), the preference for items never heard and else the least recently heard quarter (a spacing window of three
// quarters of the candidates); and R14's uniform draw inside one voice's Far sentences (the generators no longer
// prefer unheard items inside a crossed set).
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
  // R14 (fix3-items, requests 2026-12-04 01:57 UTC): inside a crossed set the answer is drawn uniformly, so a player who
  // remembers which answers a cue has had gains nothing; the least-recently-heard rotation that this test once checked
  // for Far (A3) would let "the one not heard with this cue yet" win, and A3's 25 % target was withdrawn by R14.
  { name: 'R14: within one voice, Far sentences come up about equally often (χ² over a few hundred draws)', fn(ES0, assert) {
    const R = real(); if (!R) return;
    const E = R.engine, C = E.items.common, by = {};
    for (let s = 0; s < 3000; s++) {
      const rng = R.core.rng('a3chi:' + s), dl = {};
      E.dials.far.forEach((d) => { if (!d.live) dl[d.id] = d.kind === 'ord' ? Math.floor(rng.next() * (d.max + 1)) : d.min; });
      let t;
      try { t = E.items.far.make(rng.fork('m'), { dials: dl, focus: 'dist' }, { breadth: 1, playerSeed: 'chi' + (s % 40), packs: 'all' }); } catch (e) { continue; }
      if (!t || !t.meta || !t.meta.voices || t.meta.catch) continue;
      const v = t.meta.voices[0], k = C.norm(t.meta.text);
      (by[v] = by[v] || {})[k] = (by[v][k] || 0) + 1;
    }
    // the voice drawn most often among voices with at least four sentences
    const vs = Object.keys(by).filter((v) => Object.keys(by[v]).length >= 4).sort((a, b) => Object.values(by[b]).reduce((x, y) => x + y, 0) - Object.values(by[a]).reduce((x, y) => x + y, 0));
    if (!vs.length) { console.log('    skipped: no voice with four Far sentences'); return; }
    const counts = Object.values(by[vs[0]]), n = counts.reduce((x, y) => x + y, 0), k = counts.length, e = n / k;
    const chi2 = counts.reduce((a, o) => a + (o - e) * (o - e) / e, 0), df = k - 1;
    const crit = df * Math.pow(1 - 2 / (9 * df) + 3.09 * Math.sqrt(2 / (9 * df)), 3);   // p = 0.001 (Wilson–Hilferty)
    console.log('    R14 Far, voice ' + vs[0] + ': ' + n + ' draws over ' + k + ' sentences, χ² ' + chi2.toFixed(1) + ' (df ' + df + ', critical ' + crit.toFixed(1) + ')');
    assert.ok(n >= 100, 'draws for the voice: ' + n);
    assert.ok(chi2 < crit, 'sentences drawn unevenly: χ² ' + chi2.toFixed(1) + ' ≥ ' + crit.toFixed(1));
  } }
];
