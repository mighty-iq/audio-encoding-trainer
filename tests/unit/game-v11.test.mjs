// Game layer 1.1 (CONTRACTS-v1.1 §9; plan C1–C8, B8): the game record v2 and its migration, marks and the Earshot level,
// the measuring week and careful personal bests, yardsticks, seasons, the weekly plan and its gift, the variety recap,
// surprise firsts and encores, and the "how sure were you?" tap. The daily minute, ghosts and crew cards are in
// game-daily.test.mjs; the calibration sims in game-calib.test.mjs. Run: node tests/unit/run.mjs game-v11
import fs from 'node:fs';
import path from 'node:path';
import { spawnGame, trainDial, logTrials } from './game-env.mjs';
import { ROOT } from './game-load.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;
function setDial(ES, key, m, s, n) { const L = ES.engine.learner; L.state.dials[key] = { m, s, n, at: Date.now() }; if (L.save) L.save(); }
let T = Date.now();                                 // trial rows are keyed by (time, exercise): one clock, no collisions
function heard(ES, ex, dial, levels, ok = 1) { logTrials(ES, levels.map((x) => [++T, ex, dial, x, ok, ok, 0])); }
function v1Start(ES, ex, t0) { ES.game.core.update((r) => { r.start[ex] = { at: t0, day: '2026-01-01', v1: true, last: t0 }; }); }

export const tests = {
  async 'record v3: a 1.0 game record loads without loss, its starts come from the log, and the store writes v3'(ES0, assert, env) {
    const storage = env.makeStorage(), t0 = Date.UTC(2026, 10, 1, 18);
    const v1 = { v: 1, venues: { cafe: { open: t0, best: 4, h: [[t0, 4]] } }, cast: { 'kokoro.af_alloy': { met: t0, n: 3, id: 1, at: t0 } },
      badges: { 'crowd.tmr@6': t0 }, pbs: {}, weekly: { '2026-W45': { v: 1, stops: { 0: { marks: '110100', at: t0 } } } }, last: { crowd: { tmr: { m: 2, s: 1, n: 30 } } } };
    const log = { v: 1, sessions: [{ id: 'a', start: t0, end: t0 + 6e5, sets: [{ ex: 'crowd', n: 20, correct: 14 }, { ex: 'far', n: 0 }] },
      { id: 'b', start: t0 + DAY, end: t0 + DAY + 6e5, sets: [{ ex: 'far', n: 18, correct: 10 }, { ex: 'echo', n: 5, learn: false }] }] };
    storage.setItem('earshot.v1.game', JSON.stringify({ rev: 1, at: t0, by: 't', rec: v1 }));
    storage.setItem('earshot.v1.log', JSON.stringify({ rev: 1, at: t0, by: 't', rec: log }));
    const ES = await spawnGame(env, { storage });
    const g = ES.core.store.get('game');
    assert.equal(g.v, 3);
    ['venues', 'cast', 'badges', 'weekly', 'last'].forEach((k) => assert.deepEqual(g[k], v1[k], k + ' kept'));
    assert.deepEqual(Object.keys(g.start).sort(), ['crowd', 'far'], 'a fixed-item set and an empty set start nothing');
    assert.equal(g.start.crowd.at, t0); assert.equal(g.start.far.at, t0 + DAY); assert.equal(g.start.crowd.v1, true);
    ['base', 'marks', 'yard', 'seasons', 'daily', 'firsts', 'variety'].forEach((k) => assert.deepEqual(g[k], {}, k));
    assert.deepEqual(g.sure, []);
    assert.equal(ES.game.marks.measuring(g, 'crowd', Date.now()).on, false, 'a 1.0 player’s measuring week is long over');
    ES.game.core.update((r) => { r.marks['r:crowd.tmr@3'] = { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@3', p: ['2026-11-02', '2026-11-03'], n: 40, at: t0, c: t0 + 2 * DAY }; });
    const raw = JSON.parse(storage.getItem('earshot.v1.game'));
    assert.equal(raw.rec.v, 3, 'written as v3');
    const back = ES.core.store.exportAll();
    const ES2 = await spawnGame(env);
    ES2.core.store.importAll(back);
    assert.deepEqual(ES2.core.store.get('game').marks, ES.core.store.get('game').marks, 'export and import round-trip the v2 fields');
  },
  async 'R16 migration: a 1.1 record (v2) keeps its confirmed marks, still counted, and drops passes not yet confirmed'(ES0, assert, env) {
    const storage = env.makeStorage(), t0 = Date.UTC(2026, 11, 1, 18);
    const v2 = { v: 2, venues: {}, cast: {}, badges: { 'crowd.tmr@6': t0 }, pbs: {}, weekly: {}, last: {}, start: { crowd: { at: t0 - 9 * DAY, day: '2026-11-22', done: t0 - DAY, last: t0 } },
      base: { 'crowd.tmr': { m: 5, s: 2, n: 60, at: t0 - DAY } }, yard: {}, seasons: {}, daily: {}, firsts: {}, variety: {}, sure: [],
      marks: { 'r:crowd.tmr@6': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@6', p: ['2026-11-30', '2026-12-01'], n: 80, at: t0 - 2 * DAY, c: t0 },
        'r:crowd.tmr@3': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@3', p: ['2026-12-01'], n: 80, at: t0 },
        'd:crowd.tmr#1': { kind: 'dial', ex: 'crowd', ck: 'crowd', dial: 'tmr', k: 1, p: ['2026-12-01'], n: 80, at: t0 } } };
    storage.setItem('earshot.v1.game', JSON.stringify({ rev: 1, at: t0, by: 't', rec: v2 }));
    const ES = await spawnGame(env, { storage }), g = ES.core.store.get('game');
    assert.equal(g.v, 3);
    assert.equal(g.marks['r:crowd.tmr@6'].c, t0, 'a confirmed mark is never taken away');
    assert.ok(!g.marks['r:crowd.tmr@6'].start, 'and it still counts');
    assert.deepEqual(g.marks['r:crowd.tmr@3'].p, [], 'a pass under the old rules is dropped');
    assert.deepEqual(g.marks['d:crowd.tmr#1'].p, []);
    assert.deepEqual(g.base, v2.base, 'the dial starts stay: their careful values are the start from now on');
    assert.equal(ES.game.marks.level(g, t0).level, 1);
  },
  'record v2: two tabs merge their marks, days, seasons and plans without losing either side'(ES, assert) {
    const SC = ES.core.storeSchema, base = ES.game.migrate.blank();
    const a = JSON.parse(JSON.stringify(base)), b = JSON.parse(JSON.stringify(base));
    a.marks.x = { kind: 'rung', p: ['2026-11-01'], n: 10, at: 1 };
    b.marks.x = { kind: 'rung', p: ['2026-11-02'], n: 14, at: 2, c: 5 };
    a.marks.y = { kind: 'dial', p: ['2026-11-01'], n: 3, at: 1 };
    a.daily['2026-11-03'] = { ex: 'crowd', marks: '1100', at: 10, practice: [] };
    b.daily['2026-11-03'] = { ex: 'crowd', marks: '1111', at: 12, practice: [{ at: 13, marks: '1111' }] };
    a.season = { i: 1, start: 1, at: 3, goal: { id: 'wide' } }; b.season = { i: 2, start: 50, at: 50 };
    a.plan = { n: 3, at: 5 }; b.plan = { n: 5, at: 9 };
    a.start.crowd = { at: 5, last: 20 }; b.start.crowd = { at: 3, last: 9 };
    a.sure = [[1, 'crowd', 0.5, 0.6]]; b.sure = [[2, 'far', 0.75, 0.7]];
    const m = SC.mergeRecord('game', base, a, b, { oursNewer: true });
    assert.deepEqual(m.marks.x.p, ['2026-11-01', '2026-11-02']); assert.equal(m.marks.x.c, 5); assert.equal(m.marks.x.n, 14);
    assert.ok(m.marks.y, 'a mark only one side has stays');
    assert.equal(m.daily['2026-11-03'].marks, '1100', 'the first run of the day stays the card'); assert.equal(m.daily['2026-11-03'].practice.length, 1);
    assert.equal(m.season.i, 2, 'the later chapter'); assert.equal(m.plan.n, 5, 'the newer plan');
    assert.deepEqual(m.start.crowd, { at: 3, last: 20 }, 'earliest start, latest set');
    assert.equal(m.sure.length, 2);
  },
  async 'C3: the measuring week holds marks and bests; its end confirms what week one showed on two days'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, now = Date.now();
    const entry = () => ({ ex: 'crowd', n: 20, correct: 16, ctxKey: 'crowd', focus: 'tmr', foci: { tmr: 20 } });
    trainDial(ES, 'crowd', 'tmr', { tmr: 3, talkers: 0, similar: 0 }, Array(40).fill(1));
    const n1 = ES.game.record.settle({ set: entry(), index: 0, results: [] }, { plan: {}, now });
    assert.ok(n1.measuring && /Measuring your start in Crowd until/.test(n1.measuring.text), JSON.stringify(n1.measuring));
    assert.deepEqual(n1.marks, []); assert.equal(n1.pbs.length, 0);
    trainDial(ES, 'crowd', 'tmr', { tmr: 3, talkers: 0, similar: 0 }, Array(10).fill(1));
    const n2 = ES.game.record.settle({ set: entry(), index: 1, results: [] }, { plan: {}, now: now + 2 * DAY });
    assert.deepEqual(n2.marks, [], 'two days in the measuring week: passes kept, nothing confirmed');
    const g = ES.core.store.get('game'), held = Object.keys(g.marks).filter((id) => g.marks[id].p.length >= 2);
    assert.ok(held.length >= 1, 'passes on two days: ' + JSON.stringify(g.marks));
    trainDial(ES, 'crowd', 'tmr', { tmr: 3, talkers: 0, similar: 0 }, Array(10).fill(1));
    const n3 = ES.game.record.settle({ set: entry(), index: 2, results: [] }, { plan: {}, now: now + 8 * DAY });
    assert.ok(n3.started && /start in Crowd is measured/.test(n3.started.text) && /growth/.test(n3.started.text), JSON.stringify(n3.started));
    // R16: what week one showed on two days is the start: confirmed and shown as where you started, never counted
    assert.deepEqual(n3.marks, [], 'no mark of growth yet');
    assert.ok(n3.startMarks.length >= held.length && n3.startMarks.every((m) => m.start && (m.kind === 'rung' || m.kind === 'venue')), JSON.stringify(n3.startMarks));
    const g3 = ES.core.store.get('game');
    assert.equal(MK.level(g3, now + 8 * DAY).level, 0);
    assert.equal(MK.level(g3, now + 8 * DAY).started, n3.startMarks.length);
    assert.equal(MK.startMarks(g3).length, n3.startMarks.length);
  },
  async 'C1: a rung needs new trials of its dial on the second day; without a start it is where you started'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now();
    v1Start(ES, 'crowd', t - 30 * DAY);
    setDial(ES, 'crowd.tmr', -2, 1, 40); heard(ES, 'crowd', 'tmr', [6, 3, 0]);
    const r = ES.game.migrate.blank(); r.start.crowd = { at: t - 30 * DAY, v1: true, done: 1 };
    assert.deepEqual(MK.check(r, 'crowd', 'crowd', t), []);
    assert.deepEqual(MK.check(r, 'crowd', 'crowd', t + DAY), [], 'no new trials of the dial: the second day does not count');
    setDial(ES, 'crowd.tmr', -2, 1, 46);
    const got = MK.check(r, 'crowd', 'crowd', t + DAY);
    assert.ok(got.some((m) => m.id === 'r:crowd.tmr@0') && got.some((m) => m.id === 'r:crowd.tmr@6'), got.map((m) => m.id).join());
    // R16: the dial has no start yet (fewer than 50 updates), so what it shows is where the player started
    assert.ok(got.every((m) => m.start), 'start marks: ' + JSON.stringify(got));
    setDial(ES, 'crowd.tmr', 10, 1, 60);                    // a bad day: the estimate falls far back
    assert.equal(MK.level(r, t + 2 * DAY).level, 0, 'the start is never counted');
    assert.equal(MK.startMarks(r).length, got.length, 'and never lost');
    assert.ok(r.badges['crowd.tmr@0'], 'a confirmed rung is a milestone too');
  },
  async 'R16: a later rung counts only with a step of growth over the frozen start, read through a window of fixed size'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    r.start.crowd = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    r.base['crowd.tmr'] = { m: 5, s: 2, n: 50, at: t - 20 * DAY };   // careful start +7.56 dB: 9 dB is the start, 6 dB beyond it
    heard(ES, 'crowd', 'tmr', [9, 6, 3, 0]);
    // no growth, only more trials: the estimate's own SD shrinks to 0.5 dB (the old rule passed 6 dB at 5 + 0.64)
    setDial(ES, 'crowd.tmr', 5, 0.5, 400);
    assert.ok(ES.game.milestones.reached('crowd', 'tmr', 6), 'the careful claim alone reaches 6 dB');
    MK.check(r, 'crowd', 'crowd', t); setDial(ES, 'crowd.tmr', 5, 0.5, 420);
    let got = MK.check(r, 'crowd', 'crowd', t + DAY);
    assert.deepEqual(got.filter((m) => !m.start).map((m) => m.id), [], 'precision alone earns no mark');
    assert.deepEqual(got.filter((m) => m.start).map((m) => m.id), ['r:crowd.tmr@9'], 'the start’s rung is shown, not counted');
    const w = MK.windowOf('crowd', ES.engine.dialDef('crowd', 'tmr'), 'crowd', r.base['crowd.tmr']);
    assert.ok(Math.abs(w.s - 2) < 1e-9, 'the window reads no finer than the start: ' + w.s);
    // growth: the estimate moves 4 dB harder; the window's careful value (1 + 2.56 = 3.56 dB) passes 6 dB, not 3 dB
    setDial(ES, 'crowd.tmr', 1, 0.5, 440);
    assert.deepEqual(MK.check(r, 'crowd', 'crowd', t + 2 * DAY).filter((m) => !m.start), [], 'one day is not enough');
    setDial(ES, 'crowd.tmr', 1, 0.5, 460);
    got = MK.check(r, 'crowd', 'crowd', t + 3 * DAY).filter((m) => !m.start).map((m) => m.id);
    assert.ok(got.includes('r:crowd.tmr@6') && !got.includes('r:crowd.tmr@3'), got.join());
    assert.equal(MK.level(r, t + 3 * DAY).level, got.length);
    assert.ok(MK.confirmed(r).every((m) => !m.start) && MK.startMarks(r).length === 1);
  },
  async 'C2: steps beyond the start need a start (≥ 50 updates) and a careful gain; the meter shows the next mark'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    r.start.far = { at: t - 20 * DAY, v1: true, done: 1, last: t };
    setDial(ES, 'far.dist', 3, 0.6, 30); heard(ES, 'far', 'dist', [1, 2, 3, 4, 5, 6, 7]);
    MK.noteSet(r, 'far', 'far', t);
    assert.equal(r.base['far.dist'], undefined, 'too few updates for a start');
    setDial(ES, 'far.dist', 3, 0.6, 55);
    MK.noteSet(r, 'far', 'far', t);
    assert.deepEqual(r.base['far.dist'], { m: 3, s: 0.6, n: 55, at: t });
    setDial(ES, 'far.dist', 4, 0.6, 70);                    // +1 level: careful gain 1 − 1.28·√(0.63² + 0.6²) ≈ −0.11 → no step yet
    assert.equal(MK.check(r, 'far', 'far', t + DAY).filter((m) => m.kind === 'dial').length, 0);
    const met = MK.meters(r, t + DAY).find((x) => x.ex === 'far');
    assert.ok(met.next && met.next.goal && met.next.frac >= 0 && met.next.frac <= 1, JSON.stringify(met.next));
    setDial(ES, 'far.dist', 5.2, 0.6, 80);                  // +2.2: careful ≈ 1.09 (the window's SD 0.6·√(55/50)) → two half-level steps
    MK.check(r, 'far', 'far', t + 2 * DAY);
    setDial(ES, 'far.dist', 5.2, 0.6, 90);
    const conf = MK.check(r, 'far', 'far', t + 3 * DAY).filter((m) => m.kind === 'dial');
    assert.deepEqual(conf.map((m) => m.id), ['d:far.dist#1', 'd:far.dist#2']);
    // C11-01: a step on an ordinal dial is half a level, and the words say so
    assert.equal(conf[0].text, 'Distance: half a level beyond your start');
    assert.equal(conf[1].text, 'Distance: one level beyond your start');
    const dd = ES.engine.dialDef('far', 'dist'), db = ES.engine.dialDef('crowd', 'tmr');
    assert.deepEqual([1, 2, 3, 4, 5].map((k) => MK.stepWords(dd, k)), ['half a level', 'one level', '1.5 levels', 'two levels', '2.5 levels']);
    assert.deepEqual([1, 2].map((k) => MK.stepWords(db, k)), ['1.5 dB', '3 dB']);
    assert.ok(MK.meters(r, t + 3 * DAY).find((x) => x.ex === 'far').marks >= 2);
  },
  async 'D9: a dial’s stress steps (pace ±50 % and beyond) count toward no mark, best or next mark (fix-2, lead’s list B)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    ES.engine.installLive && ES.engine.installLive();
    const d = ES.engine.dialDef('crowd', 'pace');
    assert.ok(d && d.stressFrom === 3 && MK.countTop(d) === 2, 'Crowd’s pace: steps 3–5 are stress tests');
    r.start.crowd = { at: t - 20 * DAY, v1: true, done: 1, last: t };
    r.base = { 'crowd.pace': { m: 1, s: 0.2, n: 60, at: t - 10 * DAY } };
    setDial(ES, 'crowd.pace', 4.6, 0.2, 90); heard(ES, 'crowd', 'pace', [1, 2, 3, 4, 5]);
    const G = MK.gainOf('crowd', d, 'crowd', r.base['crowd.pace']);
    assert.ok(Math.abs(G.g - 1) < 1e-9, 'the gain stops at ±35 % (one level above the start): ' + G.g);
    MK.check(r, 'crowd', 'crowd', t); setDial(ES, 'crowd.pace', 4.6, 0.2, 100);
    const conf = MK.check(r, 'crowd', 'crowd', t + DAY).filter((m) => m.kind === 'dial' && m.dial === 'pace');
    assert.deepEqual(conf.map((m) => m.k), [1, 2], 'two half-level marks up to ±35 %, none from the stress steps');
    const met = MK.meters(r, t + DAY).find((x) => x.ex === 'crowd');
    assert.ok(!met.next || met.next.dial !== 'pace', 'no next mark in the stress steps: ' + JSON.stringify(met.next));
    const pb = MK.bests(r, { ex: 'crowd', n: 20, focus: 'pace', foci: { pace: 20 } }, 'crowd', 'crowd', t + 2 * DAY);
    assert.ok(r.pbs['crowd.pace'] <= 2 + 1e-9 && pb.every((x) => x.m <= 2 + 1e-9), 'bests stop at ±35 %: ' + r.pbs['crowd.pace']);
  },
  async 'C2: a meter also aims at the next rung beyond the start, on the window’s careful scale (R16)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    r.start.crowd = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    r.base['crowd.tmr'] = { m: 8, s: 1, n: 50, at: t - 20 * DAY };      // careful start +9.28 dB
    setDial(ES, 'crowd.tmr', 3, 1, 90); heard(ES, 'crowd', 'tmr', [9, 6, 3]);       // window careful +4.28 dB: past 6 dB, short of 3 dB
    ['r:crowd.tmr@9', 'r:crowd.tmr@6'].forEach((id) => { r.marks[id] = { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: id.slice(2), p: [], c: t }; });
    const c = MK.rungCands(r, 'crowd', r.marks).find((x) => x.dial === 'tmr');
    assert.equal(c.rung, 'crowd.tmr@3', JSON.stringify(c));
    assert.ok(Math.abs(c.frac - (6 - 4.28) / 3) < 0.01, 'from the last confirmed rung (6 dB) to the next (3 dB): ' + c.frac);
    assert.equal(c.label, 'Tuning in'); assert.ok(/3 dB apart/.test(c.goal), c.goal);
    assert.ok(/9\.5 dB|9 dB/.test(c.startText), 'the start on its careful side: ' + c.startText);
    const m = MK.meters(r, t).find((x) => x.ex === 'crowd');
    assert.ok(m.next && m.next.frac >= c.frac, 'the meter aims at the nearest mark: ' + JSON.stringify(m.next));
    // a rung within the start is never a next mark
    r.base['crowd.tmr'] = { m: 2, s: 1, n: 50, at: t - 20 * DAY };      // careful start +3.28 dB: 9 and 6 dB are the start
    delete r.marks['r:crowd.tmr@9']; delete r.marks['r:crowd.tmr@6'];
    const c2 = MK.rungCands(r, 'crowd', r.marks).find((x) => x.dial === 'tmr');
    assert.ok(c2 && c2.rung === 'crowd.tmr@3' && c2.frac === 0, 'the first rung beyond the start, not reached: ' + JSON.stringify(c2));
  },
  async 'D8 + C1/C2: Seek’s meter and marks come from the Trace (tracking error, ceilings finished, yardstick boards)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    let meter = { boards: 10, finished: 6, ceil: 1, low: 1, corners: 2, recent: 1.2, recentN: 5, yard: [1.6, 1.5, 1.1, 1.0], yardFirst: 1.55, yardNow: 1.05, yardN: 4 };
    ES.ex = ES.ex || {}; ES.ex.seek = { meter: () => meter };
    r.start.seek = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    const res = [{ focus: 'ceil', level: 3, correct: true }, { focus: 'ceil', level: 1, correct: true }, { focus: 'ceil', level: -1, correct: false }, { focus: 'snr', level: 4, correct: true }];
    assert.deepEqual(MK.check(r, 'seek', 'seek', t, null, { results: res }), []);
    meter = Object.assign({}, meter, { finished: 8, yard: [1.6, 1.5, 1.1, 1.0, 1.05], yardN: 5 });
    const got = MK.check(r, 'seek', 'seek', t + DAY, null, { results: res }).map((m) => m.id);
    assert.ok(got.includes('t:seek@6') && got.includes('t:seek@3') && !got.includes('t:seek@0'), got.join());
    assert.ok(got.includes('ty:seek#1'), 'the yardstick boards’ error fell by a careful 15 %: ' + got.join());
    const d = MK.describe('t:seek@3', r.marks['t:seek@3']);
    assert.equal(d.text, 'Trace: a board finished with the voice at +3 dB on its path');
    const m = MK.meters(r, t + DAY).find((x) => x.ex === 'seek');
    assert.equal(m.trace.recent, 1.2); assert.equal(m.next.rung, 't:seek@0');
    assert.ok(Math.abs(m.next.frac - (3 - 1) / 3) < 1e-6, 'from the last confirmed ceiling (+3 dB) to the next (0 dB): ' + m.next.frac);
    delete ES.ex.seek;
  },
  'C1: the ± band widens with time away from a family and never lowers the level (Glicko-style)'(ES, assert) {
    const MK = ES.game.marks, t = Date.UTC(2026, 10, 20), r = ES.game.migrate.blank();
    for (let k = 1; k <= 8; k++) r.marks['r:crowd.x@' + k] = { kind: 'rung', ex: 'crowd', c: t, p: [] };
    r.marks['r:far.x@1'] = { kind: 'rung', ex: 'far', c: t, p: [] };
    r.start.crowd = { at: t - 30 * DAY, last: t }; r.start.far = { at: t - 30 * DAY, last: t };
    const now = MK.level(r, t), wk = (w) => MK.level(r, t + w * 7 * DAY);
    assert.equal(now.level, 9); assert.equal(now.band, 1);
    assert.equal(wk(1).band, 1, 'a week away is the grace week');
    assert.equal(wk(4).band, 2); assert.equal(wk(9).band, 3); assert.equal(wk(17).band, 4);
    [1, 4, 9, 17].forEach((w) => assert.equal(wk(w).level, 9, 'the number stays'));
    r.start.crowd.last = t + 9 * 7 * DAY;                     // Crowd trained again: only Far's share is away
    assert.equal(MK.level(r, t + 9 * 7 * DAY).band, 1);
    assert.equal(MK.level(ES.game.migrate.blank(), t).band, 0, 'no marks, no band');
  },
  async 'C3: personal bests only on the careful value, after the start, for the set’s main dial, by 2 dB or a level'(ES0, assert, env) {
    const ES = await spawnGame(env), t = Date.now();
    v1Start(ES, 'crowd', t - 30 * DAY);
    heard(ES, 'crowd', 'tmr', [9, 6, 3, 0]);
    const entry = (focus) => ({ ex: 'crowd', n: 20, correct: 15, pb: true, pbs: [{ dial: focus, m: 1 }], ctxKey: 'crowd', focus, foci: { [focus]: 20 } });
    setDial(ES, 'crowd.tmr', 6, 1, 60);
    const e1 = entry('tmr'); ES.game.record.settle({ set: e1, index: 0, results: [] }, { plan: {}, now: t });
    assert.equal(e1.pb, false, 'the engine’s best is replaced: the first careful value is the bar'); assert.deepEqual(e1.pbs, []);
    setDial(ES, 'crowd.tmr', 5, 1, 70);
    const e2 = entry('tmr'); ES.game.record.settle({ set: e2, index: 1, results: [] }, { plan: {}, now: t + DAY });
    assert.equal(e2.pb, false, '1 dB is not enough');
    setDial(ES, 'crowd.tmr', 3.5, 1, 80);
    const e3 = entry('tmr'); ES.game.record.settle({ set: e3, index: 2, results: [] }, { plan: {}, now: t + 2 * DAY });
    assert.equal(e3.pb, true); assert.equal(e3.pbs[0].dial, 'tmr'); assert.equal(e3.pbs[0].careful, true);
    assert.equal(e3.pbs[0].m, Math.round((3.5 + 1.28 * 1) * 100) / 100, 'the careful value, m − 1.28 SD in the harder direction');
    const e4 = entry('talkers'); e4.foci = { talkers: 15, tmr: 5 };
    setDial(ES, 'crowd.tmr', 0, 1, 90);
    ES.game.record.settle({ set: e4, index: 3, results: [] }, { plan: {}, now: t + 3 * DAY });
    assert.equal(e4.pb, false, 'only the set’s main dial');
    const e5 = Object.assign(entry('tmr'), { learn: false });
    ES.game.record.settle({ set: e5, index: 4, results: [] }, { plan: { kind: 'weekly' }, now: t + 4 * DAY });
    assert.equal(e5.pb, false, 'fixed-item sets set no best');
  },
  async 'C2 yardsticks: due after the measuring week, fixed settings with fresh items, learn:false; two passing runs make a mark'(ES0, assert, env) {
    const ES = await spawnGame(env), Y = ES.game.yardstick, t = Date.now();
    let r = ES.core.store.get('game');
    assert.deepEqual(Y.due(r, t), [], 'nothing before any training');
    ES.game.core.update((g) => { g.start.crowd = { at: t - 3 * DAY, last: t }; });
    assert.deepEqual(Y.due(ES.core.store.get('game'), t), [], 'not in the measuring week');
    ES.game.core.update((g) => { g.start.crowd = { at: t - 9 * DAY, last: t, done: t }; });
    const d = Y.due(ES.core.store.get('game'), t);
    assert.deepEqual(d.map((x) => x.ex), ['crowd']); assert.equal(d[0].first, true);
    ES.game.core.update((g) => { g.yard.crowd = { tier: 0, runs: [] }; });       // tier choice: its own test below
    const p = Y.plan('crowd'), set = p.sets[0];
    assert.equal(set.yard.tier, 0);
    assert.equal(set.kind, 'yardstick'); assert.equal(set.learn, false); assert.equal(p.learn, false); assert.equal(set.trials, Y.TRIALS.crowd);
    const a = set.make(0), b = set.make(1), again = set.make(0);
    assert.deepEqual(a, again, 'the same trial when asked again within a run');
    [a, b].forEach((x) => {
      assert.equal(x.setting.yardstick, true); assert.equal(x.meta.yardstick, true); assert.equal(x.setting.learn, false); assert.equal(x.meta.learn, false);
      Object.entries(Y.TIERS.crowd[set.yard.tier]).forEach(([k, v]) => assert.equal(x.setting.dials[k], v, k));
      (x.audio.parts || []).forEach((pp) => assert.ok(!pp.live || !pp.live.floor, 'no live movement on a yardstick'));
    });
    const res = (k, n) => Array.from({ length: n }, (_, i) => ({ correct: i < k, prop: i < k ? 1 : 0, slots: 2 }));
    const plan = { kind: 'yardstick', yard: set.yard };
    let n1; ES.game.core.update((g) => { n1 = Y.onSet(g, plan, res(5, 12), t); });
    assert.ok(/first at this setting/.test(n1.text), n1.text);
    assert.deepEqual(Y.due(ES.core.store.get('game'), t + 5 * DAY), [], 'next one in about two weeks');
    assert.equal(Y.due(ES.core.store.get('game'), t + 13 * DAY).length, 1);
    let n2; ES.game.core.update((g) => { n2 = Y.onSet(g, plan, res(11, 12), t + 14 * DAY); });
    assert.ok(/22 of 24 right at the same setting \(first time: 10 of 24\)/.test(n2.text), n2.text);
    assert.deepEqual(n2.marks, [], 'one passing run is not a mark');
    let n3; ES.game.core.update((g) => { n3 = Y.onSet(g, plan, res(11, 12), t + 28 * DAY); });
    assert.ok(n3.marks.length >= 1 && n3.marks.every((m) => m.kind === 'yard'), JSON.stringify(n3));
    assert.ok(/Next time the yardstick moves one step harder/.test(n3.text), 'two runs ≥ 85 % move the tier up');
    assert.equal(ES.core.store.get('game').yard.crowd.tier, set.yard.tier + 1);
  },
  async 'C2 yardsticks: the first run picks the hardest tier where the model expects at least 55 % right'(ES0, assert, env) {
    const ES = await spawnGame(env), Y = ES.game.yardstick;
    setDial(ES, 'crowd.tmr', 14, 2, 30); setDial(ES, 'crowd.talkers', -1, 0.5, 30); setDial(ES, 'crowd.similar', -1, 0.5, 30);
    assert.equal(Y.chooseTier('crowd'), 0, 'a weaker start: the easiest tier');
    setDial(ES, 'crowd.tmr', -8, 1, 60); setDial(ES, 'crowd.talkers', 4, 0.5, 60); setDial(ES, 'crowd.similar', 4, 0.5, 60);
    assert.equal(Y.chooseTier('crowd'), Y.TIERS.crowd.length - 1, 'a strong start: the hardest tier');
    Object.keys(Y.TIERS).forEach((ex) => Y.TIERS[ex].forEach((t, i) => assert.ok(Y.tierText(ex, i).length > 3, ex + ' tier ' + i)));
    assert.ok(Y.TIERS.crowd.every((t) => t.tmr >= 0), 'Crowd never below 0 dB (R4)');
  },
  async 'C4 seasons: a chapter of six weeks with a goal from three; its card at the end; nothing resets'(ES0, assert, env) {
    const ES = await spawnGame(env), S = ES.game.season, MK = ES.game.marks, t = Date.now();
    let line;
    ES.game.core.update((r) => { r.start.crowd = { at: t, last: t }; line = S.onSet(r, { ex: 'crowd', now: t }); });
    assert.ok(/Season 1 starts/.test(line.line.text));
    let cur = S.current(ES.core.store.get('game'), t + DAY);
    assert.equal(cur.i, 1); assert.equal(cur.daysLeft, 41); assert.equal(cur.opts.length, 3); assert.equal(cur.goal, null);
    const grow = cur.opts.find((o) => o.kind === 'grow');
    ES.game.core.update((r) => { assert.ok(S.pick(r, grow.id, t + DAY)); });
    ES.game.core.update((r) => {
      for (let k = 1; k <= 3; k++) r.marks['r:' + grow.ex + '.x@' + k] = { kind: 'rung', ex: grow.ex, c: t + 2 * DAY, p: [] };
      line = S.onSet(r, { ex: grow.ex, now: t + 3 * DAY });
    });
    assert.ok(line && /Season goal reached/.test(line.line.text), JSON.stringify(line));
    const lv = MK.level(ES.core.store.get('game'), t + 43 * DAY).level;
    let card;
    ES.game.core.update((r) => { card = S.close(r, t + 43 * DAY); });
    assert.equal(card.i, 1); assert.equal(card.marks, 3); assert.equal(card.goal.done, true);
    const after = ES.core.store.get('game');
    assert.equal(after.season, null); assert.ok(after.seasons[1]); assert.ok(after.keep && after.keep.offered, 'B8: a lighter rhythm is offered');
    assert.equal(MK.level(after, t + 43 * DAY).level, lv, 'nothing resets: the level carries over');
    const txt = S.shareText(card, { nickname: 'Owl' });
    assert.ok(/Season 1 · Owl/.test(txt) && /discord\.gg\/chmr/.test(txt) && /3 marks confirmed/.test(txt), txt);
    ES.game.core.update((r) => { line = S.onSet(r, { ex: 'crowd', now: t + 50 * DAY }); });
    assert.ok(/Season 2 starts/.test(line.line.text));
  },
  async 'B8 keep it: after a season, a Lab re-check is due 4–6 weeks after the last sitting'(ES0, assert, env) {
    const ES = await spawnGame(env), S = ES.game.season, t = Date.now();
    ES.game.core.update((r) => { r.start.crowd = { at: t - 60 * DAY, last: t }; });
    assert.equal(S.recheck(ES.core.store.get('game'), t + 30 * DAY), null, 'no finished season: nothing');
    ES.game.core.update((r) => { r.seasons[1] = { i: 1 }; r.keep = { at: t, offered: true }; });
    const g = ES.core.store.get('game');
    assert.equal(S.recheck(g, t + 20 * DAY), null);
    const due = S.recheck(g, t + 30 * DAY);
    assert.ok(due && due.due && !due.late && due.weeks === 4, JSON.stringify(due));
    assert.equal(S.recheck(g, t + 50 * DAY).late, true);
  },
  async 'C5 the weekly plan: this week’s count and cumulative counts only; a gift after a week below the plan'(ES0, assert, env) {
    const ES = await spawnGame(env), R = ES.game.rhythm;
    const mon = (w) => { const d = new Date(2026, 10, 2 + 7 * w, 18); return d.getTime(); };     // Mondays, local time
    const sess = (t) => ({ id: 's' + t, start: t, end: t + 6e5, answered: 20, sets: [{ ex: 'crowd', n: 20 }] });
    const log = { sessions: [sess(mon(0)), sess(mon(0) + DAY), sess(mon(0) + 2 * DAY), sess(mon(1)), sess(mon(2)), sess(mon(2) + DAY), sess(mon(2) + 2 * DAY)] };
    let st = R.status(ES.core.store.get('game'), mon(2) + 3 * DAY, log);
    assert.equal(st.set, false); assert.equal(st.n, R.SUGGEST); assert.equal(st.done, 3); assert.equal(st.total, 7);
    assert.equal(R.giftDue(ES.core.store.get('game'), mon(2), { sessions: log.sessions.slice(0, 4) }), null, 'no plan: one sitting last week is not a missed week');
    assert.ok(R.giftDue(ES.core.store.get('game'), mon(3), { sessions: log.sessions.slice(0, 3) }), 'no plan: a week with no sitting is');
    ES.game.core.update((r) => R.setPlan(r, 3, mon(0) - DAY));
    st = R.status(ES.core.store.get('game'), mon(2) + 3 * DAY, log);
    assert.equal(st.n, 3); assert.equal(st.left, 0); assert.equal(st.metWeeks, 2, 'weeks with the plan met, in all (never in a row)');
    assert.equal(R.giftDue(ES.core.store.get('game'), mon(1) + 3 * DAY, log), null, 'last week met the plan: no gift');
    const g2 = R.giftDue(ES.core.store.get('game'), mon(2), { sessions: log.sessions.slice(0, 4) });
    assert.ok(g2 && g2.voice && g2.voice.id && g2.voice.name, 'a week below the plan: a real voice to meet ' + JSON.stringify(g2));
    ES.game.core.update((r) => R.give(r, g2, mon(2)));
    assert.ok(ES.core.store.get('game').cast[g2.voice.id].met, 'met in the cast record');
    assert.ok((ES.engine.learner.state.cast || {})[g2.voice.id] >= 1, 'met for the engine (noteMet)');
    assert.equal(R.giftDue(ES.core.store.get('game'), mon(2) + 3600e3, { sessions: log.sessions.slice(0, 4) }), null, 'one gift per return');
  },
  async 'C7: the weekly variety recap counts voices, rooms, kinds of noise and conditions from the trials'(ES0, assert, env) {
    const ES = await spawnGame(env), RC = ES.game.recap, t = Date.now();
    const clips = Object.keys(ES.data.manifest.clips).filter((id) => ES.data.manifest.clips[id].voice).slice(0, 4);
    const tr = (i, room) => ({ ex: 'far', setting: { cond: { label: i % 2 ? 'Distance' : 'Room noise' } }, meta: { voices: [ES.data.manifest.clips[clips[i]].voice] },
      audio: { parts: [{ clip: clips[i], role: 'target' }], beds: [{ kind: i % 2 ? 'ssn' : 'babble' }], room } });
    RC._reset();
    RC.noteTrial(tr(0, { size: 'small', rt60: 0.4 }), {}, t); RC.noteTrial(tr(1, { size: 'large', rt60: 1.3 }), {}, t); RC.noteTrial(tr(2, { ir: 'rir.office' }), {}, t);
    ES.game.core.update((r) => RC.flush(r));
    const wk = ES.core.util.weekKey(t), rc = RC.recap(ES.core.store.get('game'), wk);
    assert.equal(rc.rooms, 3); assert.equal(rc.noise, 2); assert.equal(rc.conds, 2); assert.ok(rc.voices >= 1);
    assert.ok(/3 rooms/.test(rc.text) && /2 kinds of noise/.test(rc.text) && !/in a row|streak/.test(rc.text), rc.text);
  },
  async 'C7: a surprise first is a real first, beyond the start, after the measuring week, one a session'(ES0, assert, env) {
    const ES = await spawnGame(env), RC = ES.game.recap, r = ES.game.migrate.blank();
    r.base['far.dist'] = { m: 3, s: 0.5, n: 60, at: 1 };
    heard(ES, 'far', 'dist', [2, 3, 4]);
    const res = (lv) => [{ correct: true, focus: 'dist', level: lv }];
    assert.deepEqual(RC.surprise(r, { ex: 'far', ck: 'far', measuring: true, sid: 'a' }, res(6)), [], 'not in the measuring week');
    assert.equal(r.firsts['far.dist'], 6, 'the hardest right answer is still noted');
    assert.deepEqual(RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'a' }, res(5)), [], 'not harder than before');
    const f = RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'a' }, res(7));
    assert.equal(f.length, 1); assert.ok(/^A first: right with the voice 11 m away \(Far\)/.test(f[0].text), f[0].text);
    assert.deepEqual(RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'a' }, res(8)), [], 'one a session');
  },
  async 'C7 + R16: a venue mastered without growth over the start is where you started; after growth it counts'(ES0, assert, env) {
    const ES = await spawnGame(env), RC = ES.game.recap, t = Date.now(), r = ES.game.migrate.blank();
    r.venues.cafe = { open: 1 };
    setDial(ES, 'crowd.tmr', -6, 0.5, 80); heard(ES, 'crowd', 'tmr', [6, 3, 0]);
    ['talkers', 'similar'].forEach((k) => setDial(ES, 'crowd.' + k, 3, 0.4, 60));
    RC.venueMarks(r, { ex: 'crowd', now: t, measuring: false });
    setDial(ES, 'crowd.tmr', -6, 0.5, 90);
    const m1 = RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false });
    assert.deepEqual(m1.map((m) => m.id), ['v:cafe']);
    assert.ok(m1[0].start && r.marks['v:cafe'].start, 'no start for the dial yet: the mastery is where the player started');
    assert.equal(ES.game.marks.level(r, t + 2 * DAY).level, 0);
  },
  async 'C7: a mastered venue is a mark, then its encore opens with its own mark'(ES0, assert, env) {
    const ES = await spawnGame(env), RC = ES.game.recap, t = Date.now(), r = ES.game.migrate.blank();
    r.venues.cafe = { open: 1 };
    r.base['crowd.tmr'] = { m: 6, s: 0.5, n: 60, at: t - 20 * DAY };    // R16: a start well behind today's −6 dB: growth
    setDial(ES, 'crowd.tmr', -6, 0.5, 80); heard(ES, 'crowd', 'tmr', [6, 3, 0]);
    ['talkers', 'similar'].forEach((k) => setDial(ES, 'crowd.' + k, 3, 0.4, 60));
    assert.deepEqual(RC.venueMarks(r, { ex: 'crowd', now: t, measuring: false }), []);
    assert.deepEqual(RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false }), [], 'the second day needs new trials');
    setDial(ES, 'crowd.tmr', -6, 0.5, 90);
    const m1 = RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false });
    assert.deepEqual(m1.map((m) => m.id), ['v:cafe'], JSON.stringify(m1));
    assert.ok(/encore opens/.test(m1[0].text));
    const enc = RC.encoreCond('cafe');
    assert.equal(enc.pin.similar, 1); assert.equal(enc.dial, 'tmr');
    // RV11-play P3: one estimate confirms no whole line at once: without a set at the café the encore waits a day
    assert.ok(!r.marks['e:cafe'], 'one pass a day per line of venues');
    RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false, venue: 'cafe' });
    assert.ok(r.marks['e:cafe'] && r.marks['e:cafe'].p.length === 1 && !r.marks['e:cafe'].c, 'a set at the café passes its encore the same day');
    setDial(ES, 'crowd.tmr', -6, 0.5, 100);
    const m3 = RC.venueMarks(r, { ex: 'crowd', now: t + 2 * DAY, measuring: false });
    assert.deepEqual(m3.map((m) => m.id), ['e:cafe']);
    assert.ok(/Encore mastered at the café, with a same-sex voice beside you/.test(m3[0].text), m3[0].text);
    assert.equal(ES.game.marks.level(r, t + 3 * DAY).level, 2);
  },
  'C2 how sure were you: about one session in three, compared with the result in words'(ES, assert) {
    const S = ES.game.sure;
    let n = 0; for (let i = 0; i < 300; i++) if (S.due('s' + i)) n++;
    assert.ok(n > 70 && n < 130, 'about a third: ' + n);
    const r = ES.game.migrate.blank();
    assert.equal(S.record(r, { ex: 'crowd', guess: 0.75, prop: 0.7, at: 1 }).text, 'You felt fairly sure and got 70 % right: your feeling matched your ear.');
    assert.ok(/^You felt very sure and got 50 % right: less than it felt/.test(S.record(r, { ex: 'crowd', guess: 0.9, prop: 0.5, at: 2 }).text));
    assert.ok(/^You felt mostly guessing and got 80 % right: more than it felt/.test(S.record(r, { ex: 'crowd', guess: 0.4, prop: 0.8, at: 3 }).text));
    assert.equal(S.summary(r).n, 3);
  },
  'no counter of days or weeks in a row in any game file (C5; the owner’s rule)'(ES, assert) {
    const dir = path.join(ROOT, 'js', 'game');
    fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
      const src = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');
      const strings = src.match(/'[^'\n]*'|"[^"\n]*"/g) || [];
      strings.forEach((s) => assert.ok(!/in a row|consecutive|streak|days running|weeks running|don.t break/i.test(s), f + ': ' + s));
    });
  }
};
