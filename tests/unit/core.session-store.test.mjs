// The running session kept for a reload (js/ui/session-store.js; RV M11) and, since fix round 3, the listen-only
// block a set still owes (RV11-code L2; brief docs/dev/briefs/fix3-core.md): the scored trials waiting for their block
// travel in the set's flow snapshot, so after a reload the block comes with the same items as without one.
// Engine and data as built; the store on an in-memory Storage. Run: node tests/unit/run.mjs core.session-store
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { makeStorage } from './run.mjs';

const T0 = Date.UTC(2026, 0, 12, 17), DAY = 86400000;
const CORE = ['js/core/util.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js'];

export function setup() {
  const ES = loadEngine({ realData: true, files: CORE.concat(ENGINE_FILES, ['js/ui/session-info.js', 'js/ui/session-store.js']) });
  ES.core.clock = ES.core.clock || { activeMs: () => 0 };
  return ES;
}
const answers = (spec) => ({ picks: spec.question.slots.map((s) => s.answer) });

export const tests = {
  async 'L2: a set reloaded between its scored trials and their listen-only block keeps the block'(ES, assert) {
    if (ES.data.__fixture) return;
    const E = ES.engine, F = E.flow, SS = ES.ui.sessionStore;
    await ES.core.store.init({ storage: makeStorage(), force: true });
    let now = T0 + 3 * DAY;
    const state = { n: 300, d0: new Date(T0).toDateString(), seed: 'l2' };
    const mk = () => E.learner.create(JSON.parse(JSON.stringify(state)), () => now);
    const opts = (lr) => ({ learner: lr, mode: 'edge', seed: 'l2:set', trials: 12, packs: 'all' });
    const texts = (blk) => (blk.items || []).map((it) => it.text);
    // A: no reload
    const lrA = mk();
    E.learner = lrA;
    const a = F.start('strange', opts(lrA));
    assert.ok(a.listenPlan && a.listenPlan.k >= 2, 'accent work owes listen-only blocks: ' + JSON.stringify(a.listenPlan));
    const k = a.listenPlan.k, cut = Math.max(1, k - 3);
    for (let i = 0; i < k; i++) { const sp = F.next(a); F.answer(a, sp, answers(sp)); now += 7000; }
    assert.ok(F.listenDue(a), 'a block is due after ' + k + ' scored trials');
    const blkA = F.listen(a);
    // B: the same set, saved and rebuilt after `cut` trials, as after a reload
    now = T0 + 3 * DAY;
    const lrB = mk();
    E.learner = lrB;
    const b = F.start('strange', opts(lrB)), results = [];
    for (let i = 0; i < cut; i++) { const sp = F.next(b); const out = F.answer(b, sp, answers(sp)); results.push({ correct: !!out.result.correct }); now += 7000; }
    assert.equal(b.blockSpecs.length, cut, 'scored trials wait for their block');
    const S = { id: 's-l2', start: now, mode: 'edge', demo: false, setIndex: 0, demoTmr: 6, rows: [], notes: [], kind: null, title: null,
      sets: [{ index: 0, exId: 'strange', n: 12, planned: 12, plan: { exId: 'strange', packs: 'all' }, results, activeStart: 0, sc: b }] };
    S.log = { id: S.id, start: S.start, end: S.start, activeMs: 0, mode: 'edge', sets: [] };
    SS.save(S);
    const rec = SS.load();
    assert.ok(rec && rec.id === 's-l2', 'the stored session is offered after a reload');
    const snap = rec.sets[0].snap;
    assert.ok(snap && Array.isArray(snap.blockSpecs) && snap.blockSpecs.length === cut, 'the snapshot keeps the waiting trials: ' + (snap && snap.blockSpecs && snap.blockSpecs.length));
    assert.ok(JSON.stringify(snap.blockSpecs).length < 1200 * cut, 'slim copies: ' + JSON.stringify(snap.blockSpecs).length + ' characters');
    const S2 = SS.rebuild(rec), b2 = F.resume(S2.sets[0].snap, { learner: lrB });
    assert.ok(b2 && b2.blockSpecs && b2.blockSpecs.length === cut, 'resumed with the waiting trials');
    for (let i = cut; i < k; i++) { const sp = F.next(b2); F.answer(b2, sp, answers(sp)); now += 7000; }
    assert.ok(F.listenDue(b2), 'the block is due after the reload too');
    const blkB = F.listen(b2);
    assert.equal(blkB.n, blkA.n, 'as many items');
    assert.deepEqual(texts(blkB), texts(blkA), 'the same items as without a reload');
    SS.clear('s-l2');
    assert.equal(SS.load(), null, 'cleared');
  }
};
