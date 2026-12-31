// Earshot 1.3, from the backlog: C-07 (the words of a surprise trial that no sound touched are evidence for the learner, and for
// nothing else), C-08 (what a surprise costs never lowers a run's held step or a set's caps), C-12 (a Trace board given up at
// the start is a miss without a tracking error). RV13-contracts K22, K26. Run: node tests/unit/run.mjs engine13-events
import { learnerWith } from './engine13.test.mjs';

const T0 = Date.UTC(2026, 0, 5, 17);
const copy = (x) => JSON.parse(JSON.stringify(x));

export const tests = [
  { name: 'C-07: the clear words of an event trial move the threshold as those of a plain one; the accuracy records and a trial without clear words do not', fn(ES, assert) {
    const E = ES.engine, trial = (tags, right, how) => {
      const { lr } = learnerWith(E, ['far'], T0, 'c07'), sc = E.flow.start('far', { learner: lr, seed: 'c07', trials: 20 }); let t;
      for (let i = 0; i < 3; i++) { t = E.flow.next(sc); E.flow.answer(sc, t, { picks: t.question.slots.map((s) => s.answer) }); }
      t = E.flow.next(sc); assert.ok(!t.setting.warmup && t.question.slots.length === 2);
      if (tags) { t.meta.ev = { rung: 1, cost: 0, list: [{ kind: 'horn', at: 1, end: 1.4, db: 0 }] }; t.meta.tags = tags; }
      const was = copy(lr.state), a = E.flow.answer(sc, t, Object.assign({ picks: t.question.slots.map((s, i) => (right[i] ? s.answer : s.options.find((o) => o !== s.answer))) }, how)), id = 'far.' + t.setting.focus;
      return { a, was, now: copy(lr.state), id, m: lr.state.dials[id].m };
    };
    const plain = trial(null, [1, 1]), all = trial(['clear', 'clear'], [1, 1]);
    assert.ok(all.a.update.updated.length === 1 && Math.abs(all.m - plain.m) < 1e-9, 'both words clear: as a plain trial, ' + all.m + ' and ' + plain.m);
    assert.deepEqual([all.now.recent, all.now.edge], [all.was.recent, all.was.edge], 'no accuracy record'); assert.deepEqual(all.now.rt, all.was.rt);
    const half = trial(['clear', 'after'], [1, 0]), miss = trial(['after', 'clear'], [1, 0]), one = trial(['clear', 'after'], [1, 1]);
    assert.ok(Math.abs(half.m - one.m) < 1e-9, 'the word after the sound tells nothing'); assert.notEqual(half.m, miss.m);
    assert.deepEqual(trial(['during', 'after'], [1, 1]).a.update.updated, []);
    const again = trial(['clear', 'clear'], [1, 1], { act: 'again' }); assert.deepEqual(again.a.update.updated, [], 'heard again: another sound than the plan\'s');
    assert.equal(E.evidence ? E.evidence({ meta: { ev: { list: [1] } } }) : false, false, 'the level and the game leave it out as before');
  } },
  { name: 'C-08: a trial planned with a sudden event leaves the run\'s held step and the set\'s caps as they are', fn(ES, assert) {
    const E = ES.engine, cost0 = E.events.cost, run = (ev, anchor) => {
      const { lr } = learnerWith(E, ['crowd'], T0, 'c08'); let k = 0; E.dials.crowd.filter((d) => !d.live).forEach((d) => { lr.state.dials['crowd.' + d.id] = { m: d.prior.m - d.dir * 0.4 * d.prior.s, s: 0.3 * d.prior.s, n: 60, at: T0 }; });
      const set = { __flow: true, i: 5, warm: 0, sinceAnchor: anchor ? 9 : 0, anchorGap: 4, misses: 0, kind: 'normal', capLevels: true, sched: { stage: 'blocked', ck: 'crowd', kinds: {}, push: 'variety', rises: [] },
        run: { dial: 'similar', level: 2, len: 1e9, left: 1e9, n: 1, review: false, family: null } };
      E.events.cost = () => (ev ? 0.17 : 0); try { const d = E.controller.next('crowd', { learner: lr, rng: ES.core.rng('c08' + k), set, mode: 'edge' }); return { set, d }; } finally { E.events.cost = cost0; } };
    for (const anchor of [false, true]) {
      const ev = run(true, anchor);
      assert.ok(ev.d.dials.similar < 2, 'the trial itself is eased: ' + JSON.stringify(ev.d.dials)); assert.equal(ev.set.run.level, 2, 'the held step stays');
      assert.deepEqual(Object.keys(ev.set.caps || {}), [], 'no cap from an event trial');
    }
  } },
  { name: 'C-12: a board given up at the start ring is a miss and enters neither the history nor the yardsticks; stored ones go at load, finished and walked ones stay', fn(ES, assert) {
    const T = ES.engine.items.seek.trace, b = { ceil: 3, corners: 1, cue: 'level', yard: false, practice: false }, st = T.fresh(), still = { finished: false, err: 0.02, prog: 0.01, len: 6, worst: 0.1, ms: 4000 };
    const a = T.after(st, b, still, T0).st; assert.equal(a.h.length, 0); assert.deepEqual([a.n, a.miss], [1, 1], 'still a miss');
    const y = T.after(st, Object.assign({}, b, { yard: true }), still, T0).st; assert.equal(y.y.length, 0); assert.equal(y.h.length, 0);
    assert.equal(T.after(st, b, { finished: false, err: 0.4, prog: 0.3, len: 6, worst: 0.9, ms: 9000 }, T0).st.h.length, 1, 'walked, then given up');
    assert.equal(T.after(st, b, { finished: true, err: 0.02, prog: 1, len: 6, worst: 0.1, ms: 9000 }, T0).st.h.length, 1);
    const c = T.clean(Object.assign(copy(st), { h: [[1, 2, 3, 1, 0, 0, 0], [2, 2, 3, 1, 1, 0, 0], [3, 40, 3, 1, 0, 0, 0]], y: [[1, 0, 0], [2, 60, 1]] })); assert.deepEqual(copy(c.h.map((r) => r[0])), [2, 3]); assert.deepEqual(copy(c.y.map((r) => r[0])), [2]);
  } }
];
