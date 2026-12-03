// Earshot 1.1 engine follow-ups (brief m4-engine part 1): R7 recorded beds (least-heard stretch per player, about 45 %
// of Far and Echo trials, the record and its counts) and D1 first days (only 'first' packs, packsNeeded). Fixture,
// and the data as built where packs and beds matter. Run: node tests/unit/run.mjs engine-follow
import { loadEngine } from '../sim/load.mjs';

const T0 = Date.UTC(2026, 0, 5, 17), DAY = 86400000;
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }
const stage = (ES, id) => ES.data.packs[ES.data.manifest.clips[id].pack].stage;

export const tests = [
  { name: 'R7 beds: the least-heard stretch first, counts per half-second over three weeks, a cap that stands in live noise', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, B = E.items.beds;
    let now = T0;
    const lr = E.learner.create(null, () => now), rng = ES.core.rng('r7');
    const cands = B.candidates(['cafe']);
    if (!cands.length) return;
    const id = cands[0].id, ctx = { learner: lr };
    // a fresh player: any stretch; after hearing one stretch it is avoided while others are unheard
    const a = B.pick(rng.fork('a'), { ctx, kinds: ['cafe'], secs: 4 });
    assert.ok(a && typeof a.offset === 'number');
    B.note(lr, { dur: 4, beds: [{ kind: 'ambience', bed: a.id, offset: a.offset, db: -10 }] }, 1);
    const tot = B.totals(lr, a.id, now), heardBins = tot.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    assert.ok(heardBins.length >= 8 && heardBins.length <= 10, 'a 4-s stretch touches 8–10 half-seconds: ' + heardBins.length);
    for (let s = 0; s < 40; s++) {
      const b = B.pick(rng.fork('b' + s), { ctx, kinds: ['cafe'], secs: 4 });
      if (b.id !== a.id) continue;
      const bins = [Math.floor(b.offset / 0.5)];
      assert.ok(!heardBins.includes(bins[0]), 'a heard stretch is not drawn again while unheard ones exist');
    }
    // the record rolls by calendar week: three weeks later the hearings are gone
    now = T0 + 22 * DAY;
    assert.equal(B.totals(lr, a.id, now).reduce((x, y) => x + y, 0), 0, 'counts older than three weeks drop out');
    // the cap: when every stretch of every candidate has been heard CAP times, no recording plays
    now = T0;
    const one = { learner: E.learner.create(null, () => now) };
    B.candidates(['hum']).forEach((c) => {
      const n = Math.round(ES.data.manifest.clips[c.id].dur / 0.5);
      for (let k = 0; k < B.P.CAP; k++) for (let i = 0; i < n; i += 4) B.note(one.learner, { dur: 2, beds: [{ kind: 'ambience', bed: c.id, offset: i * 0.5, db: 0 }] }, 1);
    });
    assert.equal(B.pick(rng.fork('cap'), { ctx: one, kinds: ['hum'], secs: 3 }), null, 'every stretch heard enough: live noise stands in');
    // a record survives load (v2 learner map)
    const copy = E.learner.create(JSON.parse(JSON.stringify(lr.state)), () => now);
    assert.deepEqual(copy.state.bedx, lr.state.bedx);
  } },
  { name: 'R7 Far and Echo: a recording on about 45 % of trials; flow counts the trial and the with-words replay after a miss', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine;
    let now = T0;
    const lr = E.learner.create(null, () => now);
    lr.state.n = 50; lr.state.d0 = 'x';            // not a first day: every pack in play
    for (const ex of ['far', 'echo']) {
      const sc = E.flow.start(ex, { learner: lr, mode: 'edge', seed: 'r7f:' + ex, trials: 200 });
      let spec, rec = 0, n = 0, before = 0;
      while ((spec = E.flow.next(sc))) {
        const played = E.items.beds.played(spec.audio);
        if (played.length) rec++;
        n++;
        const miss = n % 3 === 0, picks = spec.question.slots.map((sl) => (miss ? sl.options.find((o) => o !== sl.answer) : sl.answer));
        const sumBefore = played.length ? E.items.beds.totals(lr, played[0].id, now).reduce((x, y) => x + y, 0) : 0;
        E.flow.answer(sc, spec, { picks });
        if (played.length) {
          const after = E.items.beds.totals(lr, played[0].id, now).reduce((x, y) => x + y, 0);
          assert.ok(after > sumBefore, 'the stretch is counted');
          before++;
        }
        now += 9000;
      }
      assert.ok(n === 200 && rec >= 60 && rec <= 110, ex + ': recordings on ' + rec + ' of ' + n + ' trials (45 % offered; the cap may take a few)');
    }
  } },
  { name: 'D1 first day: only packs staged first (Far, Crowd, Strange, Seek, Voices); from the second day every pack; packsNeeded', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, P = ES.data.packs;
    let now = T0;
    const lr = E.learner.create(null, () => now);
    assert.equal(E.packs.phase(lr), 'first', 'a new player starts in the first phase');
    const plan = E.planner.session({ learner: lr, log: { sessions: [] }, now, mode: 'edge', minutes: 15, rng: ES.core.rng('d1') });
    assert.equal(plan.phase, 'first');
    assert.ok(plan.sets.length && plan.sets.every((s) => ['far', 'crowd', 'strange', 'seek', 'voices'].includes(s.exId)), plan.sets.map((s) => s.exId).join());
    assert.ok(plan.packs.length && plan.packs.every((p) => P[p].stage === 'first'), 'first-day packs: ' + plan.packs);
    assert.deepEqual(E.packs.runnable(E.exercises, 'first').sort(), ['crowd', 'far', 'seek', 'strange', 'voices']);
    for (const ex of E.exercises) {
      const sc = E.flow.start(ex, { learner: lr, mode: 'edge', seed: 'd1:' + ex, trials: 12 });
      let spec;
      while ((spec = E.flow.next(sc))) {
        E.flow.clipsOf(spec).forEach((id) => assert.equal(stage(ES, id), 'first', ex + ' plays ' + id + ' on the first day'));
        E.flow.answer(sc, spec, { picks: spec.question.slots.map((s) => s.answer) });
        now += 8000;
      }
    }
    // a tutorial on the first day (no flow, no ctx.packs) takes the app learner's phase (a new player: first)
    const t = E.items.far.make(ES.core.rng('tut'), { dials: { dist: 0, rt60: 0, noise: 24 }, focus: 'dist', anchor: true, warmup: true }, { tutorial: true });
    E.flow.clipsOf(t).forEach((id) => assert.equal(stage(ES, id), 'first', 'tutorial clip ' + id));
    assert.equal(lr.state.d0, new Date(T0).toDateString(), 'the first day is stamped');
    assert.equal(E.packs.phase(lr), 'first', 'still the first day');
    now = T0 + DAY;
    assert.equal(E.packs.phase(lr), null, 'the second day plays every pack');
    const plan2 = E.planner.session({ learner: lr, log: { sessions: [] }, now, mode: 'edge', minutes: 15, rng: ES.core.rng('d1b') });
    assert.equal(plan2.phase, 'all');
    const exs = new Set(plan2.sets.map((s) => s.exId));
    plan2.packs.forEach((p) => assert.ok(P[p].stage !== 'lab' && P[p].exercises.some((ex) => exs.has(ex)), p));
    // later material is drawn from the second day (natural voices, measured rooms, later packs)
    let later = 0;
    const sc2 = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'd1:later', trials: 40, breadth: 1 });
    let sp;
    while ((sp = E.flow.next(sc2))) { if (E.flow.clipsOf(sp).some((id) => stage(ES, id) === 'later')) later++; E.flow.answer(sc2, sp, { picks: sp.question.slots.map((s) => s.answer) }); now += 9000; }
    assert.ok(later > 10, 'Far draws later packs from day 2: ' + later);
    // a 1.0 player (trials before 1.1) never has a first phase
    const old = E.learner.create({ n: 300, dials: {} }, () => now);
    assert.equal(E.packs.phase(old), null);
    assert.deepEqual(E.packsNeeded(['lab']), ['probe', 'probe-open']);
    assert.ok(E.packsNeeded(['voices'], { phase: null }).includes('cast') && !E.packsNeeded(['voices'], { phase: 'first' }).includes('cast'));
  } }
];
