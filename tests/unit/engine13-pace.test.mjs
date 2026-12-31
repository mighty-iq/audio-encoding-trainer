// Earshot 1.3, the engine stops waiting (docs/dev/PLAN-v1.3.md P1 to P4; docs/research/v1.3/R22-speed.md §4, §5;
// RV13-contracts K9, K37): a stage's training day is a day whose amount holds 40 items, one of them opens the next stage,
// Crowd in headphones trains more than direction, Strange voices starts with three families, a second dial where the first
// is at its end, a new exercise starts near the player. Every test here failed on the commit before its repair.
// Run: node tests/unit/run.mjs engine13-pace
import { loadEngine } from '../sim/load.mjs';
import { learnerWith, playSet } from './engine13.test.mjs';

const T0 = Date.UTC(2026, 0, 5, 17), DAY = 864e5;
let REAL = null;
const real = () => (REAL = REAL || loadEngine({ realData: true }));      // the built sounds (Conversation has no small test set)
const fresh = (E, seed = 'pace') => { const box = { t: T0 }, lr = E.learner.create(null, () => box.t); lr.state.seed = seed; lr.state.assign = { schedule: 'blocked-first', amount: 40, at: T0 }; return { lr, box }; };
/** Two right of three, in turn. */
const most = (t, k) => k % 3 !== 2;

export const tests = [
  { name: 'P1b, P4: in Echo and Conversation a day of 40 items (20 answers) opens the next stage after one night; a day with fewer does not', fn(ES, assert) {
    for (const ex of ['echo', 'conversation']) {
      const E = (ex === 'echo' ? ES : real()).engine;
      const { lr, box } = fresh(E, 'stage:' + ex), stage = () => E.stage.record(lr, ex, ex, 'focus').s;
      playSet(E, lr, ex, { trials: 10, seed: 'a' }, most);
      assert.equal(E.dose.today(ex, { learner: lr, now: box.t }).scored, 20, ex + ': an answer counts two items');
      box.t = T0 + DAY; playSet(E, lr, ex, { trials: 10, seed: 'b' }, most);
      assert.equal(stage(), 'blocked', ex + ': 20 items are no training day');
      playSet(E, lr, ex, { trials: 10, seed: 'c' }, most);
      assert.equal(stage(), 'blocked', ex + ': never before a night');
      box.t = T0 + 2 * DAY; const r = playSet(E, lr, ex, { trials: 10, seed: 'd' }, most).rec;
      assert.equal(stage(), 'runs', ex + ': the day of 40 items opened the next stage');
      assert.equal(r.stage, 'runs'); assert.equal(r.push, 'variety', 'a set that widens says so (K1: push keeps its meaning)');
    }
  } },
  { name: 'P1b, K37: what the day\'s amount counts outside the flow (Seek\'s Trace boards) counts for the stage; a Storm day and another day\'s practice do not', fn(ES, assert) {
    const E = ES.engine, { lr, box } = fresh(E, 'boards');
    // a Seek day as the app plays it: sets of four boards (noted by the view, three items each) and two search scenes
    for (let i = 0; i < 3; i++) { E.dose.note(lr, 'seek', 's', 4); playSet(E, lr, 'seek', { trials: 2, seed: 'k' + i }); }
    assert.equal(E.dose.today('seek', { learner: lr, now: box.t }).scored, 54);
    box.t = T0 + DAY; playSet(E, lr, 'seek', { trials: 2, seed: 'k9' });
    assert.equal(E.stage.record(lr, 'seek', 'seek', 'focus').s, 'runs', '54 items with the boards, 18 without them');
    const { lr: l2, box: b2 } = learnerWith(E, ['crowd'], T0, 'storm');
    l2.state.stage = { 'crowd|focus': { s: 'runs', since: '', d: '', days: 0, n: 100, back: 0, sw: { sn: 0, ss: 0, rn: 0, rs: 0 }, at: 1 } };
    l2.state.days = { crowd: [[new Date(T0 - 9 * DAY).toDateString(), 40, 0, 'other']] };
    const s = playSet(E, l2, 'crowd', { trials: 40, mode: 'storm', seed: 'st' });
    assert.ok(s.sc.set.scn && s.sc.set.scn.storm, 'a real Storm set');
    const rec = l2.state.stage['crowd|focus'];
    assert.equal(rec.d, '', 'a Storm set leaves the stage\'s day alone');
    b2.t = T0 + DAY; playSet(E, l2, 'crowd', { trials: 8, seed: 'e' });
    assert.equal(rec.days, 0, 'the 40 answers of the Storm day are no training day of the stage'); assert.equal(rec.d, new Date(b2.t).toDateString());
  } },
  { name: 'P4: blocked, runs and random follow each other a training day and a night apart, with the same checks', fn(ES, assert) {
    const E = ES.engine, { lr, box } = fresh(E, 'gate'), seen = [];
    for (let d = 0; d < 4; d++) { box.t = T0 + d * DAY; for (let i = 0; i < 2; i++) { const r = playSet(E, lr, 'far', { trials: 20, seed: d + ':' + i }, most).rec; if (!i) seen.push(r.stage); box.t += 6e5; } }
    assert.deepEqual(seen.slice(0, 3), ['blocked', 'runs', 'runs'], 'the first day of runs is not judged');
    const rec = E.stage.record(lr, 'far', 'far', 'focus'), sw = E.stage.switchCost(rec);
    assert.equal(seen[3], sw.s <= E.stage.GATE.swMax && sw.n >= E.stage.GATE.swMinN && E.stage.flatOrImproving(lr, 'far') ? 'random' : 'runs', 'random only by the measured switch cost and a level that holds: ' + JSON.stringify(sw));
    // a high switch cost still keeps the runs
    const { lr: l2, box: b2 } = fresh(E, 'gate2'); l2.state.stage = { 'far|focus': { s: 'runs', since: '', d: new Date(T0 - DAY).toDateString(), days: 3, n: 200, back: 0, sw: { sn: 60, ss: -12, rn: 200, rs: 0 }, at: 1 } };
    l2.state.days = { far: [[new Date(T0 - DAY).toDateString(), 40, 0, 'other']] }; l2.state.lvl = { far: [['a', 0], ['b', 0.2], ['c', 0.3]] };
    assert.equal(playSet(E, l2, 'far', { trials: 8, seed: 'x' }, most).rec.stage, 'runs'); void b2;
  } },
  { name: 'P1c: Crowd with headphones trains its other dials from the first set, with the scenes rotating; its context still starts with one condition a set', fn(ES, assert) {
    const E = ES.engine, dials = {}, rot = new Set();
    for (let i = 0; i < 12; i++) {
      const { lr } = fresh(E, 'hp' + i); lr.state.assign.schedule = i % 2 ? 'serial-first' : 'blocked-first';
      const { out, rec } = playSet(E, lr, 'crowd', { trials: 24, headphones: true, seed: 'hp' + i }, most);
      assert.equal(rec.stage, 'blocked');
      out.filter((t) => !t.setting.warmup && !t.setting.anchor).forEach((t) => { dials[t.setting.focus] = (dials[t.setting.focus] || 0) + 1; rot.add(t.setting.rotate); });
      assert.equal(new Set(out.filter((t) => !t.setting.warmup).map((t) => t.setting.cond.id)).size, 1, 'one condition a set');
    }
    assert.ok(Object.keys(dials).filter((d) => d !== 'space').length >= 1, 'only ' + JSON.stringify(dials));
    assert.ok(!rot.has(false), 'scenes rotate as without headphones');
  } },
  { name: 'P4: Strange voices takes a third family once two hold, at the first width of variety', fn(ES, assert) {
    const E = ES.engine, { lr } = fresh(E, 'fam');
    ['accent', 'fast'].forEach((f) => { lr.state.cond['strange:' + f + ':x'] = { n: 20, acc: 0.8, at: T0 }; });
    lr.state.recent.strange = Array(10).fill(1);
    const pick = () => E.controller.chooseFamily('strange', { learner: lr, rng: ES.core.rng('f'), set: {} }, 'edge');
    assert.equal(lr.state.breadth.strange, undefined, 'variety still at its start (0.2)');
    const third = pick();
    assert.ok(!['accent', 'fast'].includes(third), 'the next family, not ' + third);
    lr.state.recent.strange = Array(10).fill(0);
    assert.ok(['accent', 'fast'].includes(pick()), 'not while the last answers do not hold');
    lr.state.cond['strange:' + third + ':x'] = { n: 20, acc: 0.8, at: T0 }; lr.state.recent.strange = Array(10).fill(1);
    assert.ok(['accent', 'fast', third].includes(pick()), 'a fourth waits for a wider variety');
  } },
  { name: 'P3: a dial never met starts at 0.7 of the player\'s standing on the dials met, shrunk by how sure that is; without data at the average player; live dials never', fn(ES, assert) {
    const E = ES.engine, { lr } = fresh(E, 'share'), far = E.dialDef('far', 'dist'), set = (ex, id, z, k, n = 30) => { const d = E.dialDef(ex, id); lr.state.dials[ex + '.' + id] = { m: d.prior.m + d.dir * z * d.prior.s, s: k * d.prior.s, n, at: T0 }; };
    assert.equal(lr.post('far', far).m, far.prior.m); assert.equal(lr.standing(), 0);
    set('crowd', 'tmr', 1.5, 0.3); set('crowd', 'similar', 1.5, 0.3);
    const w = 2 * (1 - 0.09), z = 0.7 * 1.5 * w / (w + 1), p = lr.post('far', far);
    assert.ok(Math.abs((p.m - far.prior.m) * far.dir / far.prior.s - z) < 1e-9, 'start ' + p.m); assert.equal(p.n, 0); assert.equal(p.prior, true, 'still a dial not met');
    assert.equal(p.s, far.prior.s, 'as wide as any start');
    set('echo', 'snr', -9, 0.3, 4); assert.ok(Math.abs(lr.standing() - z) < 1e-9, 'fewer than 8 answers say nothing');
    assert.ok(Math.abs(lr.startOf('far', far) - p.m) < 1e-9); assert.equal(lr.startOf('crowd', E.dialDef('crowd', 'talkers')), E.dialDef('crowd', 'talkers').prior.m, 'an exercise\'s own dials are not its start');
    const live = (E.dials.crowd || []).find((d) => d.live); if (live) assert.equal(lr.post('crowd', live).m, live.prior.m);
    set('crowd', 'tmr', -1.2, 0.3); set('crowd', 'similar', -1.2, 0.3); assert.ok(lr.standing() < -0.5, 'a weaker player starts easier');
  } },
  { name: 'P3: while every answer at the limit was right the estimates stay wide; the first miss ends it', fn(ES, assert) {
    const E = ES.engine, climb = (ok) => { const { lr } = learnerWith(E, ['far'], T0, 'wide'); playSet(E, lr, 'far', { trials: 16, seed: 'w', focus: 'noise' }, ok); return lr.state.dials['far.noise']; }, d = E.dialDef('far', 'noise');
    const all = climb(() => true), one = climb((t, k) => k !== 4), move = (r) => d.dir * (r.m - d.prior.m) / d.prior.s;
    assert.ok(all.s > 0.6 * d.prior.s, 'wide: ' + all.s / d.prior.s); assert.ok(one.s < all.s, 'narrower after a miss');
    const was = E.model.wide; E.model.wide = 0; const slow = climb(() => true); E.model.wide = was;
    assert.ok(move(all) > move(slow) + 0.3, 'climbs faster: ' + move(all) + ' against ' + move(slow));
  } },
  { name: 'P3, K9: on the first two days a held step stops at the average level, or at the player\'s start by the other exercises where that is harder', fn(ES, assert) {
    const E = ES.engine, top = (z) => { const { lr } = fresh(E, 'cap'); if (z) ['far.noise', 'far.dist', 'echo.snr', 'repair.gap'].forEach((k) => { const [ex, id] = k.split('.'), d = E.dialDef(ex, id); lr.state.dials[k] = { m: d.prior.m + d.dir * z * d.prior.s, s: 0.3 * d.prior.s, n: 60, at: T0 }; });
      let mx = 0; for (let i = 0; i < 3; i++) playSet(E, lr, 'crowd', { trials: 16, seed: 'c' + i, focus: 'similar' }).out.forEach((t) => { if (!t.setting.warmup && !t.setting.anchor) mx = Math.max(mx, t.setting.dials.similar); }); return mx; };
    const m = Math.floor(E.dialDef('crowd', 'similar').prior.m);
    assert.equal(top(0), m, 'a beginner, whatever the answers of the day'); assert.equal(top(-1.2), m, 'never below the average level');
    assert.ok(top(2.2) > m, 'a strong player starts higher');
  } }
];
