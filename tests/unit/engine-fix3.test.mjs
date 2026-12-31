// fix3-engine (brief docs/dev/briefs/fix3-engine.md): typed slots keep B9's floor where the tapped step has it and the
// typed offset may go below 0 (RV11-science M4); trials memory could answer train but are no evidence (R14 c); a
// sitting across midnight is one training day, day rows are found by their day and a clock that goes back counts no
// day twice (RV11-science L8, RV11-code L3, L4); a new player's first session opens with Crowd (FRESH-A-11 M4); held
// steps on the first two days and after repeated misses, entering live kinds and their labels (RV11-play P1, P2, P12).
// Run: node tests/unit/run.mjs engine-fix3
import { loadEngine } from '../sim/load.mjs';

const DAY = 86400000;
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }
const local = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi || 0).getTime();     // day keys are local calendar days
const crowdSlots = () => [
  { label: 'Word', answer: 'fish', options: ['fish', 'rake', 'mouse', 'key'], foils: { rake: 'masker', mouse: 'masker', key: 'random' } },
  { label: 'Number', answer: 'six', options: ['six', 'two', 'five', 'seven'], foils: { two: 'masker', five: 'masker', seven: 'number' } }];

export const tests = [
  { name: 'M4: a typed slot keeps B9\'s floor where it holds other voices\' words (and Voices\' tapped floor); else typedGamma', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => Date.UTC(2026, 0, 5, 17)), A = E.answers.P;
    const [w, n] = crowdSlots();
    assert.equal(lr.typedFloor('crowd', w), 1 / 3, 'two other voices: 1/(1 + 2)');
    assert.equal(lr.typedFloor('crowd', n), 1 / 3);
    assert.equal(lr.typedFloor('far', { answer: 'nail', options: ['nail', 'mail', 'cab', 'cap'], foils: { mail: 'neighbour', cab: 'random', cap: 'random' } }), A.typedGamma, 'no other voice: typedGamma');
    assert.equal(lr.typedFloor('voices', { answer: 'Rosa', options: ['Rosa', 'Ivan', 'Tess', 'Theo', 'Omar', 'Kai'], foils: {} }), 1 / 6, 'Voices keeps its tapped floor');
    assert.equal(lr.typedGammaOf('crowd', { tmr: 0, talkers: 1 }), lr.gammaOf('crowd', { tmr: 0, talkers: 1 }), 'plans for typed Crowd use B9');
    assert.equal(lr.typedGammaOf('far', { dist: 1 }), A.typedGamma);
    // the learner predicts a typed Crowd trial with B9's floor, not 0.02
    const trial = { ex: 'crowd', setting: { dials: { tmr: 0, talkers: 2 } }, question: { answered: 'type', slots: crowdSlots() }, meta: { ctxKey: 'crowd' } };
    const f = lr.featuresOf(trial);
    assert.equal(f.fmt, 'type'); assert.ok(Math.abs(f.typedG - 1 / 3) < 1e-9, 'typedG ' + f.typedG);
    assert.ok(lr.predict('crowd', { tmr: 0, talkers: 2 }, f) > lr.predict('crowd', { tmr: 0, talkers: 2 }, Object.assign({}, f, { typedG: A.typedGamma })));
  } },
  { name: 'M4: the typed offset follows what typed trials show, also below 0 (typed no harder than tapped)', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => Date.UTC(2026, 0, 5, 17));
    for (let i = 0; i < 200; i++) E.answers.learnFmt(lr, 'crowd', 'type', 0.6, 1);
    const z = E.answers.fmtZ(lr, 'crowd', 'type');
    assert.ok(z < 0 && z >= E.answers.P.zMin.type, 'zt ' + z);
    const back = E.learner.create(JSON.parse(JSON.stringify(lr.state)));
    assert.equal(back.state.fmt.crowd.zt, z, 'a negative offset survives a reload');
    for (let i = 0; i < 200; i++) E.answers.learnFmt(lr, 'crowd', 'six', 0.6, 1);
    assert.equal(E.answers.fmtZ(lr, 'crowd', 'six'), 0, 'six options never easier than four');
  } },
  { name: 'R14 c: a memory-possible trial trains and is logged but moves no threshold, format offset, response time or focus count', fn(ES, assert) {
    const E = ES.engine;
    let now = Date.UTC(2026, 0, 5, 17);
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'mem';
    // a trial from the learner's view: no update, but the trial and its condition are counted
    const spec = { ex: 'far', setting: { dials: { dist: 2, rt60: 1, noise: 0 }, focus: 'dist' }, question: { slots: [{ answer: 'a', options: ['a', 'b'] }] }, meta: { ctxKey: 'far', cond: 'room:small', memoryPossible: true } };
    for (let i = 0; i < 4; i++) E.learner.create(null, () => now);
    const n0 = lr.state.n, d0 = JSON.stringify(lr.state.dials);
    const u = lr.update(spec, { prop: 1, slots: [{ correct: true }] });
    assert.equal(u.skipped, 'memory'); assert.equal(JSON.stringify(lr.state.dials), d0); assert.equal(lr.state.n, n0 + 1);
    assert.equal(lr.state.cond['far:room:small'].n, 1, 'the condition was heard');
    assert.equal((lr.state.recent.far || []).length, 0, 'no accuracy record');
    // through the flow: every trial memory-possible → nothing learned, the set says how many
    const synth = (ex, setting, ctx, sc) => { const sp = E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx); sp.meta.memoryPossible = true; return sp; };
    const sc = E.flow.start('crowd', { learner: lr, mode: 'edge', seed: 'mem1', synth, trials: 8 });
    const before = JSON.stringify(lr.state.dials), fmt0 = JSON.stringify(lr.state.fmt || {});
    let sp, k = 0;
    while ((sp = E.flow.next(sc))) { E.flow.answer(sc, sp, { picks: sp.question.slots.map((s) => s.answer), rt: 1500 + 10 * k++ }); now += 7000; }
    const rec = E.flow.end(sc);
    assert.equal(JSON.stringify(lr.state.dials), before, 'no threshold moved');
    assert.equal(JSON.stringify(lr.state.fmt || {}), fmt0, 'no format offset moved');
    assert.ok(!((lr.state.rt || {}).crowd || []).length, 'no response time kept');
    assert.equal(rec.memory, rec.n, 'the set record counts them'); assert.deepEqual(rec.foci, {}, 'no focus count');
    assert.ok((lr.state.days.crowd || [])[0][1] >= 8, 'they count toward the day\'s amount');
  } },
  { name: 'L8/L4: a sitting across midnight is one training day; a pause over 45 minutes starts a new one; the set logs its day', fn(ES, assert) {
    const E = ES.engine;
    let now = local(2026, 0, 5, 23, 40);
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'night';
    const day1 = new Date(now).toDateString();
    // 20 trials before midnight, 30 after, in one sitting
    let total = 0;
    for (let set = 0; set < 3; set++) {
      const sc = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'n' + set, trials: [20, 15, 15][set] });
      let sp;
      while ((sp = E.flow.next(sc))) { E.flow.answer(sc, sp, { picks: sp.question.slots.map((s) => s.answer) }); now += 40000; total++; }
      const rec = E.flow.end(sc);
      assert.equal(rec.day, day1, 'set ' + set + ' counts on the sitting\'s day');
    }
    assert.ok(new Date(now).toDateString() !== day1, 'the sitting went past midnight');
    const rows = lr.state.days.far;
    assert.equal(rows.length, 1, 'one day row: ' + JSON.stringify(rows)); assert.equal(rows[0][0], day1); assert.equal(rows[0][1], total);
    const rec0 = lr.state.stage['far|focus'];
    assert.equal(rec0.d, day1); assert.equal(rec0.s, 'blocked');
    // after a 50-minute pause the next set is a new day
    now += 50 * 60000;
    const day2 = new Date(now).toDateString();
    const sc2 = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'n9', trials: 4 });
    let sp2; while ((sp2 = E.flow.next(sc2))) { E.flow.answer(sc2, sp2, { picks: sp2.question.slots.map((s) => s.answer) }); now += 7000; }
    assert.equal(E.flow.end(sc2).day, day2);
    assert.deepEqual(lr.state.days.far.map((r) => r[0]), [day1, day2]);
    // 1.3 K37, P4: the stage reads the day's amount, and one training day opens the next stage
    assert.equal(lr.state.stage['far|focus'].s, 'runs', 'the first day (50 items ≥ 40, both sides of midnight) counted');
    assert.equal(lr.state.stage['far|focus'].since, day2); assert.equal(lr.state.stage['far|focus'].days, 0, 'once');
  } },
  { name: 'L3: a clock that goes back finds the day\'s row by its day and never counts a day twice', fn(ES, assert) {
    const E = ES.engine;
    let now = local(2026, 0, 6, 10, 0);
    const lr = E.learner.create(null, () => now), D = E.dose;
    D.note(lr, 'far', 's', 30); const d6 = new Date(now).toDateString();
    now = local(2026, 0, 7, 10, 0); D.note(lr, 'far', 's', 5); const d7 = new Date(now).toDateString();
    // westward travel: the local date is the 6th again
    now = local(2026, 0, 6, 22, 0); D.note(lr, 'far', 's', 12);
    assert.deepEqual(lr.state.days.far.map((r) => [r[0], r[1]]), [[d6, 42], [d7, 5]], 'the 6th found by its day, rows in order');
    assert.deepEqual(D.trainingDays(lr, 'far', 40), [d6]);
    assert.ok(D.trainedToday(lr).indexOf('far') >= 0);
    // a stage record never rolls back to an earlier day
    const rec = { s: 'blocked', d: d7, days: 0, n: 45 };
    const roll = E.stage.record(lr, 'far', 'far', 'focus');
    Object.assign(roll, rec);
    lr.state.sit = null;
    E.stage.after({ lr, set: { sched: { ck: 'far', kinds: {} } }, ex: 'far', learn: true, day: d6 }, { setting: {}, meta: {} }, { prop: 1 });
    assert.equal(roll.d, d7, 'stays on the 7th'); assert.equal(roll.days, 0, 'no extra training day, though the 6th holds 42 items'); assert.equal(roll.n, 46);
  } },
  { name: 'RV11-play P1: a beginner\'s held steps stay at the prior mean on the first two days; a blocked set steps down after 4 misses in 6', fn(ES, assert) {
    const E = ES.engine;
    let now = local(2026, 0, 5, 18, 0);
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'p1'; lr.state.assign = { schedule: 'blocked-first', amount: 40, at: now };
    let maxSim = 0;
    for (let set = 0; set < 3; set++) {
      const sc = E.flow.start('crowd', { learner: lr, mode: 'edge', seed: 'p1:' + set, trials: 24 });
      let sp;
      while ((sp = E.flow.next(sc))) { if (!sp.setting.warmup && !sp.setting.anchor) maxSim = Math.max(maxSim, sp.setting.dials.similar || 0); E.flow.answer(sc, sp, { picks: sp.question.slots.map((x) => x.answer) }); now += 7000; }
      E.flow.end(sc);
    }
    assert.ok(maxSim <= Math.floor(E.dialDef('crowd', 'similar').prior.m), 'held voice similarity on day 1: ' + maxSim);
    // later: a held step the player keeps missing comes down
    for (let d = 1; d <= 3; d++) E.dose.note(lr, 'crowd', 's', 40, new Date(local(2026, 0, 5 + d, 18, 0)).toDateString());
    now = local(2026, 0, 9, 18, 0);
    // (a stage still blocked, its look at the gates done today: since 1.3 one training day opens the next stage)
    Object.assign(E.stage.record(lr, 'crowd', 'crowd', 'focus'), { s: 'blocked', d: new Date(now).toDateString(), days: 0 });
    const sc2 = E.flow.start('crowd', { learner: lr, mode: 'edge', seed: 'p1:miss', trials: 24, focus: 'similar' });
    let sp2, first = null, wrong = (sl) => sl.options.find((o) => o !== sl.answer);
    while ((sp2 = E.flow.next(sc2))) {
      if (!sp2.setting.warmup && !sp2.setting.anchor && first === null) first = sp2.setting.dials.similar;
      E.flow.answer(sc2, sp2, { picks: sp2.question.slots.map(wrong) }); now += 7000;
    }
    const run = sc2.set.run;
    assert.ok(first === 0 || (run && run.down >= 1), 'stepped down from ' + first + ': ' + JSON.stringify(run && { level: run.level, down: run.down, len: run.len }));
  } },
  { name: 'RV11-play P2/P12: an entering live kind starts at its first moving step, never "none"; plain names for conditions', fn(ES, assert) {
    const E = ES.engine;
    let now = local(2026, 0, 20, 18, 0);
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'p2'; lr.state.first = now - 20 * DAY; lr.state.unlock = { crowd: 'swell' };
    const sc = E.flow.start('crowd', { learner: lr, mode: 'edge', seed: 'p2', trials: 20 });
    assert.equal(sc.set.sched.entered, 'swell');
    let sp, n = 0, still = 0;
    while ((sp = E.flow.next(sc))) {
      const c = sp.setting.cond;
      assert.ok(!c || !/none/.test(c.label || ''), 'label ' + (c && c.label));
      if (!sp.setting.warmup && !sp.setting.anchor) { n++; if (!(sp.setting.dials.swell >= 1)) still++; }
      E.flow.answer(sc, sp, { picks: sp.question.slots.map((x) => x.answer) }); now += 7000;
    }
    assert.ok(n > 0 && still === 0, still + ' of ' + n + ' trials of the entry set at step 0');
    const d = E.dialDef('crowd', 'swell');
    assert.equal(E.stage.condOf('crowd', 'swell', 0).label, '', 'no label at step 0');
    assert.ok(/3 dB/.test(E.stage.condOf('crowd', 'swell', 1).label));
    assert.equal(E.stage.FAMILY.accent, 'Voice from another language');
    assert.ok(d && d.min === 0);
  } },
  { name: 'FRESH-A M4: a new player\'s first session opens with Crowd, then Far and Strange voices', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine;
    const now = Date.UTC(2026, 0, 5, 17), lr = E.learner.create(null, () => now);
    lr.state.seed = 'first';
    const plan = E.planner.session({ learner: lr, log: { sessions: [] }, now, mode: 'edge', minutes: 15, rng: ES.core.rng('first') });
    const order = []; plan.sets.forEach((s) => { if (order.indexOf(s.exId) < 0) order.push(s.exId); });
    assert.equal(plan.sets[0].exId, 'crowd', JSON.stringify(plan.sets.map((s) => s.exId)));
    assert.deepEqual(order, ['crowd', 'far', 'strange'].filter((ex) => order.indexOf(ex) >= 0).slice(0, order.length));
    assert.ok(plan.sets[0].newEx, 'the first set is the new exercise\'s');
  } }
];
