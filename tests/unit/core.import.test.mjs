// A backup meets a record with a life of its own (js/core/store-import.js; RV121b play H1, code I-1 to I-8): six weeks in
// the browser and a first evening in the new home-screen app, either way round; two devices in turn; an older backup of
// the same record; a window that still holds the record from before the import; seasons. Invented players. MIT licence.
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
      recent: { crowd: [1, 1, 0, 1], far: [1, 0, 1] }, edge: { crowd: [1, 0, 1] }, breadth: { crowd: 0.7, far: 0.5 }, bday: { crowd: 'Fri Oct 30 2026' }, live: { crowd: { voice: 'Tue Oct 06 2026' } }, n: 3600, first: T0,
      assign: { schedule: 'serial-first', amount: 80, at: T0 }, sit: { d: 'Sat Oct 31 2026', at },
      scn: { crowd: { at, d: 'Fri Oct 30 2026', k: { swell: 'Tue Oct 06 2026', join: 'Thu Oct 08 2026' }, sw: { l: 2 } } },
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
      recent: { crowd: [1, 1, 1], far: [0, 0] }, edge: { crowd: [1] }, breadth: { crowd: 0.2, far: 0.2 }, n: 100, first: at,
      assign: { schedule: 'blocked-first', amount: 40, at }, sit: { d: 'Mon Nov 02 2026', at }, scn: { crowd: { at, d: '', k: {}, sw: { l: 0 } } },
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
/** The records of a device as text: keys in one order, without the mark an import leaves. */
const text = (d) => JSON.stringify([d.store.peek('learner'), d.store.peek('game')], (k, v) => (k === 'imp' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));

export const tests = {
  async 'six weeks in the browser, one evening in the app, then the import: the weeks lead, the evening is kept'(ES0, assert, env) {
    const old = await device(env, weeks()), app = await device(env, evening());
    const second = env.spawn({ storage: app.st }).ES;                       // another window of the app, in a set
    await second.core.store.init();
    const state = second.core.store.get('learner');
    assert.equal(app.store.importAll(JSON.stringify(old.store.exportAll())).ok, true);
    const check = (L, when) => {
      assert.deepEqual(m(L.dials), { 'crowd.tmr': -4.74, 'crowd.similar': 2.41, 'far.noise': 2.8, 'strange.accent': 0.54, 'echo.snr': 2.89 }, 'the estimates of the weeks, ' + when);
      assert.deepEqual([L.stage['crowd|focus'].s, L.stage['far|focus'].s, L.stage['strange|focus'].s], ['random', 'random', 'runs'], 'the stages that were reached, ' + when);
      assert.equal(L.stage['strange|talker'].s, 'blocked', 'what only the app has stays');
      assert.equal(L.cond['crowd:base'].n, 300);
      assert.deepEqual([L.recent.crowd, L.edge.crowd, L.breadth.crowd], [[1, 1, 0, 1], [1, 0, 1], 0.7]);
      assert.deepEqual([L.fmt.crowd.s, L.ep.crowd.n, L.trace.seek.ceil, L.ev.crowd.r], [2, 40, 2, 3]);
      assert.deepEqual([L.seed, L.assign.schedule, L.first, L.best['crowd.similar']], ['pold', 'serial-first', T0, 1.2], 'what is held out, the schedule, the first day, the best, ' + when);
    };
    check(app.store.peek('learner'), 'after the import');
    assert.equal(app.store.peek('learner').sit.d, 'Mon Nov 02 2026', 'the last sitting is the newer one');
    assert.deepEqual(app.store.peek('log').sessions.map((s) => s.id), ['w1', 'w2', 'a1'], 'every session of both');
    assert.deepEqual(app.store.peek('learner').days.crowd.map((d) => d[0]), ['Sat Oct 31 2026', 'Mon Nov 02 2026'], 'the training days of both');
    const sea = app.store.peek('game').season;
    assert.deepEqual([sea.goal, sea.start], ['crowd', T0 + 2 * DAY], 'the season keeps its goal and its first day');
    // the other window answers one more question from the evening's state and saves it: the weeks stay
    state.dials['far.noise'] = dial(-1.5, 9, T0 + 43 * DAY, 2);
    const heard = [];
    second.hooks.on('store:changed', (ev) => heard.push(ev.key + ' ' + ev.source));
    second.core.store.set('learner', state);
    check(app.store.peek('learner'), 'after an answer in a window that has not met the import');
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(heard, ['learner local', 'learner remote'], 'its save met the import before the storage event: the window is told all the same');
  },
  async 'the other way round: the evening\'s backup into the six weeks changes no estimate and adds its session'(ES0, assert, env) {
    const old = await device(env, weeks()), app = await device(env, evening()), backup = JSON.stringify(app.store.exportAll());
    assert.equal(old.store.importAll(backup).ok, true);
    const L = old.store.peek('learner'), W = weeks().learner;
    assert.deepEqual(m(L.dials), m(W.dials));
    assert.deepEqual([L.stage['crowd|focus'].s, L.stage['far|focus'].s, L.stage['strange|focus'].s], ['random', 'random', 'runs']);
    assert.deepEqual([L.recent.crowd, L.breadth.crowd, L.fmt.crowd.s, L.trace.seek.ceil, L.seed], [W.recent.crowd, 0.7, 2, 2, 'pold']);
    assert.deepEqual(old.store.peek('log').sessions.map((s) => s.id), ['w1', 'w2', 'a1']);
    assert.deepEqual([old.store.peek('game').season.goal, old.store.peek('game').season.start], ['crowd', T0 + 2 * DAY]);
    const once = text(old);
    old.store.importAll(backup);
    assert.equal(text(old), once, 'the same backup again changes nothing');
  },
  async 'two devices in turn: the newer one leads from half of the other\'s answers on; what was reached stays'(ES0, assert, env) {
    const old = await device(env, weeks()), now = evening(), t = T0 + 60 * DAY;
    Object.assign(now.learner.dials, { 'crowd.similar': dial(1.6, 109, t), 'crowd.tmr': dial(-6, 250, t), 'far.noise': dial(1, 150, t) });
    now.learner.stage['crowd|focus'] = { s: 'runs', days: 1, n: 500, back: 1, at: t };                    // a step back from random
    now.learner.stage['far|focus'] = { s: 'runs', days: 1, n: 300, back: 0, at: t };                      // on its way up
    now.learner.stage['echo|focus'] = { s: 'runs', days: 0, n: 30, back: 0, at: t };                      // where this schedule starts
    now.learner.dials['echo.snr'] = dial(5, 30, t);
    now.learner.best = { 'crowd.similar': 9, 'crowd.tmr': 1.5 };
    now.learner.fmt.crowd = { s: 1, d: '', k: 2, n6: 9, nt: 0, at: t };
    now.learner.scn.crowd = { at: t, d: 'Fri Nov 20 2026', k: { join: 'Thu Nov 19 2026', retro: 'Fri Nov 20 2026' }, sw: { l: 1 } };
    old.store.update('learner', (L) => { L.stage['echo|focus'] = { s: 'blocked', days: 0, n: 216, at: T0 + 30 * DAY }; L.best['crowd.tmr'] = 1.1; });
    const phone = await device(env, now);
    assert.equal(phone.store.importAll(JSON.stringify(old.store.exportAll())).ok, true);
    const L = phone.store.peek('learner');
    assert.deepEqual([L.dials['crowd.similar'].m, L.dials['crowd.tmr'].m, L.dials['far.noise'].m, L.dials['echo.snr'].m], [2.41, -6, 1, 2.89], '109 of 220 answers do not lead, 250 of 411 do');
    assert.deepEqual(['crowd', 'far', 'echo'].map((e) => L.stage[e + '|focus'].s), ['runs', 'random', 'blocked'], 'a step back stays, a stage below the one reached does not count, nor does a start');
    assert.deepEqual(L.recent.crowd, [1, 1, 1], 'the last answers go with the exercise: 359 of 631');
    assert.deepEqual([L.breadth.crowd, L.fmt.crowd.s], [0.7, 2], 'breadth and answer step stay reached');
    assert.deepEqual([L.scn.crowd.k, L.scn.crowd.sw.l, L.scn.crowd.d], [{ join: 'Thu Oct 08 2026', retro: 'Fri Nov 20 2026', swell: 'Tue Oct 06 2026' }, 1, 'Fri Nov 20 2026'], 'every kind of change of both');
    assert.deepEqual([L.best['crowd.similar'], L.best['crowd.tmr']], [1.2, 1.5], 'a best from too few answers does not count');
    assert.equal(old.store.importAll(JSON.stringify((await device(env, now)).store.exportAll())).ok, true);
    assert.equal(text(old), text(phone), 'the same from the other side');
    // the phone was there first, so its seed stays: a window of it that has not met the import is told apart all the same
    now.learner.first = T0 - 9 * DAY;
    const first = await device(env, now), second = env.spawn({ storage: first.st }).ES;
    await second.core.store.init();
    const state = second.core.store.get('learner');
    first.store.importAll(JSON.stringify((await device(env, weeks())).store.exportAll()));
    assert.equal(first.store.peek('learner').seed, 'pnew');
    state.dials['strange.accent'] = dial(5.9, 5, t + 60000, 2.4);
    second.core.store.set('learner', state);
    const L2 = first.store.peek('learner');
    assert.deepEqual([L2.dials['crowd.similar'].m, L2.dials['strange.accent'].m, L2.dials['crowd.tmr'].m, L2.breadth.crowd, L2.stage['far|focus'].s], [2.41, 0.54, -6, 0.7, 'random']);
  },
  async 'an older backup of the same record changes nothing that has moved on, and an empty one takes everything'(ES0, assert, env) {
    const cafe = (n) => ({ cafe: { open: T0, best: n, bestAt: T0 + n * DAY, h: Array.from({ length: n }, (x, i) => [T0 + (i + 1) * DAY, i + 1]) } });
    const a = await device(env, { ...weeks(), game: { venues: cafe(2) } }), backup = JSON.stringify(a.store.exportAll()), t = T0 + 45 * DAY;
    a.store.update('game', (g) => { g.venues = cafe(5); });
    a.store.update('learner', (L) => {
      L.breadth.far = 0.6; L.stage['far|focus'].days = 5;                                                  // a set of Far that was passed over: no answer
      L.dials['crowd.similar'] = dial(2.1, 260, t); L.stage['strange|focus'] = { s: 'random', days: 0, n: 260, at: t };
      L.stage['crowd|focus'].n += 60; L.stage['crowd|focus'].days = 4;                                    // it only counted on
      L.recent.crowd = [0, 1, 1]; L.breadth.crowd = 0.5; L.sit = { d: 'Thu Nov 05 2026', at: t };
    });
    const L0 = JSON.stringify(a.store.get('learner'));
    assert.equal(a.store.importAll(backup).ok, true);
    assert.equal(JSON.stringify(a.store.get('learner')), L0);
    // and the newer state into the older one brings everything, also what has no time of its own
    a.store.update('learner', (L) => { L.n += 40; L.conf = { mila: ['mina', 'lila'] }; });
    const o = await device(env, {});
    o.store.importAll(backup); o.store.update('learner', (L) => { L.conf = { mila: ['mina'] }; });
    assert.equal(o.store.importAll(JSON.stringify(a.store.exportAll())).ok, true);
    assert.deepEqual([o.store.get('learner').conf, o.store.get('learner').breadth.far], [{ mila: ['mina', 'lila'] }, 0.6]);
    assert.deepEqual(a.store.get('game').venues, cafe(5), 'a venue keeps its best and its visits');
    const c = await device(env, { game: { venues: { cafe: { open: T0 + 9 * DAY, best: 9, bestAt: T0 + 60 * DAY, h: [[T0 + 60 * DAY, 9]] } } } });
    assert.equal(c.store.importAll(JSON.stringify(a.store.exportAll())).ok, true);
    const v = c.store.get('game').venues.cafe;
    assert.deepEqual([v.open, v.best, v.h.length, v.h[5][1]], [T0, 5, 6, 9], 'two devices: the first opening, the best of the many visits, and every visit');
    const b = await device(env, {});
    assert.equal(b.store.importAll(backup).ok, true);
    assert.deepEqual(m(b.store.peek('learner').dials), m(weeks().learner.dials));
  },
  async 'seasons: every finished one keeps its card, the running one comes after them'(ES0, assert, env) {
    const card = (i, d) => ({ i, start: T0 + d * DAY, end: T0 + (d + 42) * DAY, at: T0 + (d + 42) * DAY, marks: d, goal: null });
    const run = (i, d, goal) => ({ i, start: T0 + d * DAY, at: T0 + d * DAY, goal: goal || null });
    const join = async (here, backup) => {
      const a = await device(env, { game: here }), b = await device(env, { game: backup });
      a.store.importAll(JSON.stringify(b.store.exportAll()));
      const once = JSON.stringify(a.store.peek('game'));
      a.store.importAll(JSON.stringify(b.store.exportAll()));
      assert.equal(JSON.stringify(a.store.peek('game')), once, 'a second time changes nothing');
      const g = a.store.peek('game');
      return [Object.keys(g.seasons).map((i) => i + ':' + (g.seasons[i].i === +i) + ':' + (g.seasons[i].start - T0) / DAY), g.season && [g.season.i, (g.season.start - T0) / DAY], g.keep && g.keep.season];
    };
    const web = { seasons: { 1: card(1, 0) }, season: null, keep: { at: T0 + 43 * DAY, offered: true, season: 1 } }, app = { seasons: {}, season: run(1, 43) };
    assert.deepEqual(await join(app, web), [['1:true:0'], [2, 43], 1]);
    assert.deepEqual(await join(web, app), [['1:true:0'], [2, 43], 1]);
    const app2 = { seasons: { 1: card(1, 43) }, season: run(2, 86), keep: { at: T0 + 85 * DAY, offered: true, season: 1 } };
    assert.deepEqual(await join(app2, web), [['1:true:0', '2:true:43'], [3, 86], 2], 'two first seasons: numbered by date');
    assert.deepEqual(await join(web, app2), [['1:true:0', '2:true:43'], [3, 86], 2]);
    assert.deepEqual(await join({ seasons: {}, season: run(1, 0, { id: 'g' }) }, web), [['1:true:0'], null, 1], 'finished on the other device: not running any more');
    assert.deepEqual(await join({ season: run(1, 10) }, { season: run(1, 3) }), [[], [1, 3], null], 'two running ones: the one that began first');
    assert.deepEqual(await join({ season: run(1, 10, { id: 'g' }) }, { season: run(1, 3) }), [[], [1, 10], null], 'or the one with a goal');
  },
  async 'an older backup takes nothing of the game back: venues, known voices, the week\'s Night Out'(ES0, assert, env) {
    const day = (d) => T0 + d * DAY, marks = (n) => Object.fromEntries(Array.from({ length: n }, (x, i) => [i, { marks: '1101', at: day(i) }]));
    const older = { cast: { ana: { met: day(1), n: 9, id: 4, at: day(3) } }, weekly: { w1: { v: 1, stops: marks(2), done: 0, practice: [], at: day(1) } } };
    const now = { cast: { ana: { met: day(1), n: 30, id: 14, at: day(9), nKnown: 21 }, ben: { met: day(8), n: 2, id: 1, at: day(8) } },
      weekly: { w1: { v: 1, stops: marks(4), done: day(6), practice: [{ k: 1, marks: '1111', at: day(7) }], at: day(1) } } };
    const a = await device(env, { game: older }), backup = JSON.stringify(a.store.exportAll());
    a.store.set('game', Object.assign(a.store.get('game'), now));
    a.store.importAll(backup);
    assert.deepEqual([a.store.get('game').cast, a.store.get('game').weekly], [now.cast, now.weekly]);
    // another device's first evening into it, and the other way round
    const b = await device(env, { game: { cast: { ana: { met: day(40), n: 3, id: 2, at: day(40) } }, weekly: { w1: { v: 1, stops: marks(1), done: 0, practice: [], at: day(40) } } } });
    const other = JSON.stringify(b.store.exportAll());
    b.store.importAll(JSON.stringify(a.store.exportAll())); a.store.importAll(other);
    for (const d of [a, b]) {
      const g = d.store.get('game');
      assert.deepEqual([g.cast.ana.met, g.cast.ana.n, g.cast.ana.id, g.cast.ana.nKnown, g.weekly.w1.done], [day(1), 30, 14, 21, day(6)]);
    }
    // two windows of one record, one visit each at the same moment of the merge: the best that was set stays (late review L-a)
    const { venue } = a.ES.game.migrate.rules, h = [[day(1), 4], [day(2), 3]];
    const x = { open: day(1), best: 0, bestAt: day(3), h: h.concat([[day(3), 0]]) }, y = { open: day(1), best: 3, bestAt: day(2), h: h.concat([[day(4), 3]]) };
    [venue(x, y), venue(y, x)].forEach((v) => assert.deepEqual([v.best, v.bestAt, v.h.length], [0, day(3), 4]));
  },
  async 'an unlocked kind that came in stays used up: the merge on saving does not bring its key back'(ES0, assert, env) {
    const a = await device(env, { learner: { ...weeks().learner, unlock: { crowd: 'pace', far: 'voice' } } });
    const L = a.store.get('learner');
    L.live.crowd.pace = 'Sun Nov 01 2026'; delete L.unlock.crowd;
    a.store.set('learner', L);
    assert.deepEqual(a.store.peek('learner').unlock, { far: 'voice' });
    // the next one, unlocked meanwhile on another state of the record, is not lost with it
    const older = a.store.get('learner'), newer = a.store.get('learner');
    older.unlock.crowd = 'pace'; delete older.live.crowd.pace; newer.unlock.crowd = 'swell';
    const { mergeLearner } = a.ES.core.storeSchema;
    assert.deepEqual([mergeLearner(older, newer).unlock.crowd, mergeLearner(newer, older).unlock.crowd], ['swell', 'swell']);
  },
  'who leads: the newer side from half of the other\'s answers on, else the other'(ES, assert) {
    const { leads, stage, rung } = ES.core.storeSchema.IMPORT, x = (n, at) => ({ n, at });
    assert.deepEqual([leads(x(109, 2), x(220, 1)), leads(x(110, 2), x(220, 1)), leads(x(220, 1), x(109, 2)), leads(x(220, 1), x(110, 2))], [false, true, true, false]);
    assert.deepEqual([leads(x(5, 1), x(5, 1)), leads(x(5, 1), x(6, 1)), leads(x(6, 1), x(5, 1))], [false, false, true], 'at one moment: the one with more answers, in a tie the second');
    const s = (st, n, at, back = 0) => ({ s: st, n, at, back }), pick = (a, b) => [stage(a, b).s, stage(b, a).s];
    assert.deepEqual(pick(s('blocked', 38, 2), s('random', 764, 1)), ['random', 'random']);
    assert.deepEqual(pick(s('runs', 400, 2), s('random', 764, 1)), ['random', 'random'], 'on its way up');
    assert.deepEqual(pick(s('runs', 400, 2, 1), s('random', 764, 1)), ['runs', 'runs'], 'a step back that came later');
    assert.deepEqual(pick(s('runs', 400, 1, 1), s('random', 764, 2)), ['random', 'random'], 'and up again since');
    assert.deepEqual(pick(s('runs', 36, 2), s('blocked', 216, 1)), ['blocked', 'blocked'], 'where another schedule starts');
    const e = (r, at, h = [], sh = 0) => ({ r, n: 5, at, h: h.map((x) => [1, 0.8, x]), sh }), high = (a, b) => [rung(a, b).r, rung(b, a).r];
    assert.deepEqual(high(e(3, 1, [1, 2, 3]), e(1, 2, [1, 1])), [3, 3], 'surprises: the rung that was reached');
    assert.deepEqual(high(e(3, 1, [1, 2, 3]), e(1, 2, [1, 2, 1])), [1, 1], 'a step down that came later stays');
    assert.deepEqual(high(e(3, 1, [1, 2, 3]), e(1, 5, [], 4)), [1, 1], 'also after a stop');
    assert.deepEqual(high(e(3, 9, [1, 2, 3]), e(1, 5, [2], 4)), [3, 3], 'but not one from before');
  }
};
