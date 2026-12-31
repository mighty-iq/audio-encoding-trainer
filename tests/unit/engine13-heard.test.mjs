// Earshot 1.3 P8: a talk or a recorded sentence that memory could answer counts again after a wait (docs/dev/PLAN-v1.3.md P8;
// RV13-contracts K2, K22, K27, K43): 28 days after its last hearing, then twice that, doubling; in Conversation once two thirds
// of the talks were heard since; a hearing that does not count starts the wait again. Run: node tests/unit/run.mjs engine13-heard
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from '../sim/load.mjs';
import { playSet } from './engine13.test.mjs';

const T0 = Date.UTC(2026, 0, 5, 17), DAY = 864e5, HERE = path.dirname(fileURLToPath(import.meta.url));
let REAL = null;
const real = () => (REAL = REAL || loadEngine({ realData: true }));
const player = (E, seed) => { const box = { t: T0 }, lr = E.learner.create(null, () => box.t); lr.state.seed = seed; lr.state.first = T0 - 20 * DAY; lr.state.assign = { schedule: 'blocked-first', amount: 40, at: 0 }; return { lr, box }; };

export const tests = [
  { name: 'P8: Conversation\'s talks count on the first hearing, again after 28 days, then after 56 more, once two thirds of the stock were heard since; rows carry the days', fn(ES0, assert) {
    const E = real().engine, P = E.items.convPick, C = E.items.common, K = P.content().list, { lr, box } = player(E, 'p8'), ctx = { learner: lr }, hear = (e, counted) => C.noteItem(lr, 'conversation', P.itemKey(e), undefined, { dated: true, counted });
    const need = Math.ceil(2 / 3 * K.length), e = K[0], ok = () => P.memory(ctx)[e.id];
    assert.ok(ok().ok && ok().ret === null); hear(e, true); assert.ok(!ok().ok, 'heard today');
    box.t = T0 + 40 * DAY; assert.ok(!ok().ok, 'the wait is over, but nothing was heard since');
    K.slice(1, need).forEach((x) => hear(x, true)); assert.ok(!ok().ok, 'one talk short'); hear(K[need], true); assert.ok(ok().ok); assert.equal(ok().ret, 40);
    // the return counts: the next wait is 56 days
    hear(e, true); box.t += 55 * DAY; K.slice(1, need + 1).forEach((x) => hear(x, false)); assert.ok(!ok().ok, '55 days after its second counted hearing'); box.t += DAY; assert.ok(ok().ok, '56 days');
    // a hearing that does not count starts the wait again and does not lengthen it
    hear(e, false); box.t += 55 * DAY; K.slice(1, need + 1).forEach((x) => hear(x, false)); assert.ok(!ok().ok); box.t += DAY; assert.ok(ok().ok);
    // 27 against 28 days
    const q = player(E, 'p8b'), f = K[1]; C.noteItem(q.lr, 'conversation', P.itemKey(f), undefined, { dated: true, counted: true }); K.slice(2, need + 3).forEach((x) => C.noteItem(q.lr, 'conversation', P.itemKey(x), undefined, { dated: true, counted: true }));
    q.box.t = T0 + 27 * DAY; assert.ok(!P.memory({ learner: q.lr })[f.id].ok); q.box.t = T0 + 28 * DAY; assert.ok(P.memory({ learner: q.lr })[f.id].ok);
  } },
  { name: 'P8, K2, K43: a planned set holds only talks that count, however few; fresh() and freshFrom() say how many and from when; by hand a set goes on without moving a threshold', fn(ES0, assert) {
    const E = real().engine, P = E.items.convPick, K = P.content().list, { lr, box } = player(E, 'p8set'), F = E.items; let n = 0, bad = 0, sets = 0;
    while (F.fresh('conversation', box.t, { learner: lr }) > 0) { const r = playSet(E, lr, 'conversation', { trials: 10, role: 'other', seed: 's' + sets++ }); n += r.out.length; bad += r.out.filter((t) => t.meta.memoryPossible).length; assert.ok(r.out.length <= 10); if (sets % 2 === 0) box.t += DAY; }
    assert.equal(n, K.length, 'the whole stock once'); assert.equal(bad, 0);
    const last = box.t, from = F.freshFrom('conversation', last, { learner: lr });
    assert.ok(from > last && from <= T0 + 29 * DAY, 'five talks again on ' + new Date(from).toISOString());
    assert.ok(F.fresh('conversation', from - DAY, { learner: lr }) < 5); assert.ok(F.fresh('conversation', from + 3600000, { learner: lr }) >= 5);
    const by = playSet(E, lr, 'conversation', { trials: 6, seed: 'hand' }); assert.equal(by.out.length, 6); assert.ok(by.out.every((t) => t.meta.memoryPossible && t.meta.ret !== null));
    box.t = from + 3600000; const k = F.fresh('conversation', box.t, { learner: lr }), back = playSet(E, lr, 'conversation', { trials: 10, role: 'other', seed: 'back' });
    assert.equal(back.out.length, Math.min(10, k)); assert.ok(back.out.every((t) => !t.meta.memoryPossible && t.meta.ret >= 28), 'returns that count');
    const row = E.features.row(back.out[0], E.score(back.out[0], { picks: [] }), box.t); assert.equal(E.features.col(row, 'ret'), back.out[0].meta.ret); assert.equal(E.features.col(E.features.row(by.out[0], E.score(by.out[0], { picks: [] }), 1).slice(0, 30), 'ret'), null);
  } },
  { name: 'P8: Strange voices\' recorded sentences follow the days alone, those that count come first', fn(ES0, assert) {
    const E = real().engine, C = E.items.common, { lr, box } = player(E, 'p8nat'), make = (s) => E.items.strange.make(real().core.rng('n' + s), { dials: { fast: 1 }, focus: 'fast' }, { breadth: 1, playerSeed: 'x', natural: true, learner: lr, set: {} });
    const t = make(1); assert.ok(t.meta.natural && t.meta.memoryPossible === false && t.meta.ret === null);
    C.noteItem(lr, 'strange', C.itemKeyOf(t), undefined, { dated: true, counted: true });
    for (let i = 0; i < 40; i++) { const x = make('a' + i); assert.notEqual(x.meta.text, t.meta.text, 'while others count, a heard one waits'); }
    const all = {}; for (let i = 0; i < 4000 && Object.keys(all).length < 400; i++) { const x = make('b' + i); if (x.meta.memoryPossible) break; if (!all[x.meta.text]) { all[x.meta.text] = 1; C.noteItem(lr, 'strange', C.itemKeyOf(x), undefined, { dated: true, counted: true }); } }
    assert.equal(make('c').meta.memoryPossible, true, 'all heard today'); box.t += 28 * DAY; const y = make('d'); assert.equal(y.meta.memoryPossible, false); assert.equal(y.meta.ret, 28);
  } },
  { name: 'P8: a save of 1.2.1 gets its days from the count and the day tally; loading keeps days and counts and drops junk', fn(ES0, assert) {
    const E = real().engine, C = E.items.common, P = E.items.convPick, day = (i) => new Date(T0 + i * DAY).toDateString(), K = P.content().list;
    const k = {}; K.slice(0, 40).forEach((e, i) => { k[C.itemHash(P.itemKey(e))] = i + 1; });
    const box = { t: T0 + 60 * DAY }, lr = E.learner.create({ v: 3, days: { conversation: [[day(0), 40, 0, 'other'], [day(9), 40, 0, 'other']] }, items: { conversation: { n: 40, k, at: T0 + 9 * DAY } } }, () => box.t), m = P.memory({ learner: lr });
    assert.equal(m[K[0].id].ret, 60); assert.equal(m[K[19].id].ret, 60); assert.equal(m[K[20].id].ret, 51); assert.equal(m[K[39].id].c, 1);
    const l2 = E.learner.create({ v: 4, items: { conversation: { n: 3, k: { ab: 3 }, d: { ab: 20500, 'x y': 1, cd: 'q' }, c: { ab: 2 }, at: 1 }, far: { n: 1, k: { ab: 1 }, at: 1 } } }, () => T0);
    assert.deepEqual(JSON.parse(JSON.stringify(l2.state.items)), { conversation: { n: 3, k: { ab: 3 }, at: 1, d: { ab: 20500 }, c: { ab: 2 } }, far: { n: 1, k: { ab: 1 }, at: 1 } });
    const save = JSON.parse(fs.readFileSync(path.join(HERE, 'core-save121.json'), 'utf8')), rec = JSON.parse(save.storage['earshot.v1.learner']).rec, l3 = E.learner.create(rec, () => rec.first + 90 * DAY);
    assert.ok(E.items.fresh('conversation', rec.first + 90 * DAY, { learner: l3 }) > 0);
  } }
];
