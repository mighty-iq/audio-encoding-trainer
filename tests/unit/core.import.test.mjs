// A backup meets a record with a life of its own (js/core/store-import.js; RV121b play H1): six weeks in the browser and
// a first evening in the new home-screen app, either way round; two devices in turn; an older backup of the same device.
// Invented players. MIT licence.
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store-import.js', 'js/core/store.js', 'js/game/migrate.js'];
const DAY = 86400000, T0 = 1790000000000;
const dial = (m, n, at, s = 0.7) => ({ m, s, n, at });
const session = (id, day) => ({ id, start: T0 + day * DAY, end: T0 + day * DAY + 900000, activeMs: 840000, mode: 'edge', sets: [{ ex: 'crowd', n: 24, correct: 18 }] });

/** Six weeks of training: Crowd and Far in the last stage of variety, Strange voices in runs. */
function weeks() {
  const at = T0 + 40 * DAY;
  return {
    learner: { dials: { 'crowd.tmr': dial(-4.74, 411, at), 'crowd.similar': dial(2.41, 220, at), 'far.noise': dial(2.8, 216, at), 'strange.accent': dial(0.54, 58, at), 'echo.snr': dial(2.89, 114, at) },
      cond: { 'crowd:base': { n: 300, acc: 0.79, at }, 'far:base': { n: 200, acc: 0.8, at } },
      stage: { 'crowd|focus': { s: 'random', days: 3, n: 764, at: T0 + 20 * DAY }, 'far|focus': { s: 'random', days: 4, n: 540, at: T0 + 18 * DAY }, 'strange|focus': { s: 'runs', days: 3, n: 200, at: T0 + 9 * DAY } },
      recent: { crowd: [1, 1, 0, 1], far: [1, 0, 1] }, edge: { crowd: [1, 0, 1] }, breadth: { crowd: 0.7, far: 0.5 },
      fmt: { crowd: { s: 2, d: '', k: 4, n6: 30, nt: 12, at } }, ep: { crowd: { n: 40, at, voice: 3 } }, trace: { seek: { v: 1, at, n: 40, ceil: 2 } },
      ev: { crowd: { r: 3, n: 80, at } }, days: { crowd: [['Sat Oct 31 2026', 48, 0, 'edge']] }, best: { 'crowd.similar': 1.2 }, seed: 'pold' },
    log: { sessions: [session('w1', 1), session('w2', 40)] },
    game: { season: { i: 1, start: T0 + 2 * DAY, at: T0 + 2 * DAY, goal: 'crowd' } }
  };
}
/** One evening in the app: a beginner's start in Crowd, Far and Strange voices, two days later. */
function evening() {
  const at = T0 + 42 * DAY;
  return {
    learner: { dials: { 'crowd.similar': dial(3.4, 32, at, 1.1), 'far.noise': dial(-1.39, 8, at, 2), 'strange.accent': dial(5.7, 4, at, 2.4) },
      cond: { 'crowd:base': { n: 38, acc: 0.9, at } },
      stage: { 'crowd|focus': { s: 'blocked', days: 0, n: 38, at }, 'far|focus': { s: 'blocked', days: 0, n: 12, at }, 'strange|focus': { s: 'blocked', days: 0, n: 8, at }, 'strange|talker': { s: 'blocked', days: 0, n: 8, at } },
      recent: { crowd: [1, 1, 1], far: [0, 0] }, edge: { crowd: [1] }, breadth: { crowd: 0.2, far: 0.2 },
      fmt: { crowd: { s: 0, d: '', k: 0, n6: 3, nt: 0, at } }, ep: { crowd: { n: 3, at, voice: 1 } }, trace: { seek: { v: 1, at, n: 2, ceil: 9 } },
      ev: {}, days: { crowd: [['Mon Nov 02 2026', 38, 0, 'edge']] }, best: { 'crowd.similar': 0.4 }, seed: 'pnew' },
    log: { sessions: [session('a1', 42)] },
    game: { season: { i: 1, start: T0 + 42 * DAY, at: T0 + 42 * DAY, goal: null } }
  };
}
async function device(env, records) {
  const st = env.makeStorage(), { ES } = env.spawn({ storage: st });
  await ES.core.store.init();
  Object.keys(records).forEach((k) => { ES.core.store.set(k, Object.assign({}, ES.core.store.get(k), records[k])); });
  return { ES, st, store: ES.core.store };
}
const m = (dials) => Object.fromEntries(Object.keys(dials).map((k) => [k, dials[k].m]));

export const tests = {
  async 'six weeks in the browser, one evening in the app, then the import: the weeks lead, the evening is kept'(ES0, assert, env) {
    const old = await device(env, weeks()), app = await device(env, evening());
    const rep = app.store.importAll(JSON.stringify(old.store.exportAll()));
    assert.equal(rep.ok, true);
    const check = (L, when) => {
      assert.deepEqual(m(L.dials), { 'crowd.tmr': -4.74, 'crowd.similar': 2.41, 'far.noise': 2.8, 'strange.accent': 0.54, 'echo.snr': 2.89 }, 'the estimates of the weeks, ' + when);
      assert.deepEqual([L.stage['crowd|focus'].s, L.stage['far|focus'].s, L.stage['strange|focus'].s], ['random', 'random', 'runs'], 'the stages that were reached, ' + when);
      assert.equal(L.stage['strange|talker'].s, 'blocked', 'what only the app has stays');
      assert.equal(L.cond['crowd:base'].n, 300);
      assert.deepEqual([L.recent.crowd, L.edge.crowd, L.breadth.crowd], [[1, 1, 0, 1], [1, 0, 1], 0.7]);
      assert.deepEqual([L.fmt.crowd.s, L.ep.crowd.n, L.trace.seek.ceil, L.ev.crowd.r], [2, 40, 2, 3]);
    };
    check(app.store.peek('learner'), 'after the import');
    assert.deepEqual(app.store.peek('log').sessions.map((s) => s.id), ['w1', 'w2', 'a1'], 'every session of both');
    assert.deepEqual(app.store.peek('learner').days.crowd.map((d) => d[0]), ['Sat Oct 31 2026', 'Mon Nov 02 2026'], 'the training days of both');
    const sea = app.store.peek('game').season;
    assert.deepEqual([sea.goal, sea.start], ['crowd', T0 + 2 * DAY], 'the season keeps its goal and its first day');
    // a second window of the app still holds the evening in memory and saves it: the weeks stay
    app.store.set('learner', Object.assign({}, app.store.get('learner'), { dials: evening().learner.dials, stage: evening().learner.stage }));
    check(app.store.peek('learner'), 'after a later save from the evening');
  },
  async 'the other way round: the evening\'s backup into the six weeks changes no estimate and adds its session'(ES0, assert, env) {
    const old = await device(env, weeks()), app = await device(env, evening());
    assert.equal(old.store.importAll(JSON.stringify(app.store.exportAll())).ok, true);
    const L = old.store.peek('learner'), W = weeks().learner;
    assert.deepEqual(m(L.dials), m(W.dials));
    assert.deepEqual([L.stage['crowd|focus'].s, L.stage['far|focus'].s, L.stage['strange|focus'].s], ['random', 'random', 'runs']);
    assert.deepEqual([L.recent.crowd, L.breadth.crowd, L.fmt.crowd.s, L.trace.seek.ceil], [W.recent.crowd, 0.7, 2, 2]);
    assert.deepEqual(old.store.peek('log').sessions.map((s) => s.id), ['w1', 'w2', 'a1']);
    assert.deepEqual([old.store.peek('game').season.goal, old.store.peek('game').season.start], ['crowd', T0 + 2 * DAY]);
  },
  async 'two devices in turn: the newer one leads once it rests on trials enough, also with a step back in variety'(ES0, assert, env) {
    const old = await device(env, weeks()), now = evening();
    now.learner.dials['crowd.similar'] = dial(1.6, 90, T0 + 60 * DAY);
    now.learner.dials['crowd.tmr'] = dial(-6, 250, T0 + 60 * DAY);
    now.learner.stage['crowd|focus'] = { s: 'runs', days: 1, n: 420, back: 1, at: T0 + 55 * DAY };
    const phone = await device(env, now);
    assert.equal(phone.store.importAll(JSON.stringify(old.store.exportAll())).ok, true);
    const L = phone.store.peek('learner');
    assert.deepEqual([L.dials['crowd.similar'].m, L.dials['crowd.tmr'].m], [1.6, -6], 'its own estimates');
    assert.equal(L.stage['crowd|focus'].s, 'runs', 'with at least half of the trials a step back stays one');
    assert.deepEqual([L.recent.crowd, L.breadth.crowd], [[1, 1, 1], 0.2], 'and what goes with them');
    assert.equal(L.dials['far.noise'].m, 2.8, 'but Far, with eight trials, follows the weeks');
  },
  async 'an older backup of the same device changes nothing that has moved on, and an empty record takes everything'(ES0, assert, env) {
    const a = await device(env, weeks()), backup = JSON.stringify(a.store.exportAll());
    a.store.update('learner', (L) => { L.dials['crowd.similar'] = dial(2.1, 260, T0 + 45 * DAY); L.stage['strange|focus'] = { s: 'random', days: 0, n: 260, at: T0 + 45 * DAY }; });
    assert.equal(a.store.importAll(backup).ok, true);
    assert.equal(a.store.peek('learner').dials['crowd.similar'].m, 2.1);
    assert.equal(a.store.peek('learner').stage['strange|focus'].s, 'random');
    const b = await device(env, {});
    assert.equal(b.store.importAll(backup).ok, true);
    assert.deepEqual(m(b.store.peek('learner').dials), m(weeks().learner.dials));
  },
  'who leads: the newer side with trials enough or half of the other\'s, else the other; the further stage'(ES, assert) {
    const { lead, stageLead, ENOUGH } = ES.core.storeSchema.IMPORT, x = (n, at) => ({ n, at });
    assert.equal(lead(x(32, 2), x(220, 1), ENOUGH.dial), 'backup');
    assert.equal(lead(x(60, 2), x(220, 1), ENOUGH.dial), 'ours');
    assert.equal(lead(x(10, 2), x(20, 1), ENOUGH.dial), 'ours');
    assert.equal(lead(x(220, 1), x(32, 2), ENOUGH.dial), 'ours');
    assert.equal(lead(x(220, 1), x(60, 2), ENOUGH.dial), 'backup');
    assert.equal(lead(x(5, 1), x(5, 1), ENOUGH.dial), 'backup', 'the same record twice');
    const s = (st, n, at, days = 0) => ({ s: st, n, at, days });
    assert.equal(stageLead(s('blocked', 38, 2), s('random', 764, 1)), 'backup');
    assert.equal(stageLead(s('runs', 400, 2), s('random', 764, 1)), 'ours');
    assert.equal(stageLead(s('random', 764, 1), s('blocked', 38, 2)), 'ours');
    assert.equal(stageLead(s('runs', 30, 2, 1), s('runs', 200, 1, 3)), 'backup', 'the same stage: more days on it');
  }
};
