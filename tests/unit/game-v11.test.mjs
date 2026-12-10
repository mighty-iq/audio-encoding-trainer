// Game layer 1.1 (CONTRACTS-v1.1 §9; plan C1–C8, B8): the game record v2 and its migration, marks and the Earshot level,
// the measuring week and careful personal bests, yardsticks, seasons, the weekly plan and its gift, the variety recap,
// surprise firsts and encores, and the "how sure were you?" tap. The daily minute, ghosts and crew cards are in
// game-daily.test.mjs; the calibration sims in game-calib.test.mjs. Run: node tests/unit/run.mjs game-v11
import fs from 'node:fs';
import path from 'node:path';
import { spawnGame, trainDial, logTrials, windowRows } from './game-env.mjs';
import { ROOT } from './game-load.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;
function setDial(ES, key, m, s, n) { const L = ES.engine.learner; L.state.dials[key] = { m, s, n, at: Date.now() }; if (L.save) L.save(); }
let T = Date.now();                                 // trial rows are keyed by (time, exercise): one clock, no collisions
function heard(ES, ex, dial, levels, ok = 1) { logTrials(ES, levels.map((x) => [++T, ex, dial, x, ok, ok, 0])); }
function v1Start(ES, ex, t0) { ES.game.core.update((r) => { r.start[ex] = { at: t0, day: '2026-01-01', v1: true, last: t0 }; }); }

export const tests = {
  async 'record v5: a 1.0 game record loads without loss, its starts come from the log, and the store writes v5'(ES0, assert, env) {
    const storage = env.makeStorage(), t0 = Date.UTC(2026, 10, 1, 18);
    const v1 = { v: 1, venues: { cafe: { open: t0, best: 4, h: [[t0, 4]] } }, cast: { 'kokoro.af_alloy': { met: t0, n: 3, id: 1, at: t0 } },
      badges: { 'crowd.tmr@6': t0 }, pbs: {}, weekly: { '2026-W45': { v: 1, stops: { 0: { marks: '110100', at: t0 } } } }, last: { crowd: { tmr: { m: 2, s: 1, n: 30 } } } };
    const log = { v: 1, sessions: [{ id: 'a', start: t0, end: t0 + 6e5, sets: [{ ex: 'crowd', n: 20, correct: 14 }, { ex: 'far', n: 0 }] },
      { id: 'b', start: t0 + DAY, end: t0 + DAY + 6e5, sets: [{ ex: 'far', n: 18, correct: 10 }, { ex: 'echo', n: 5, learn: false }] }] };
    storage.setItem('earshot.v1.game', JSON.stringify({ rev: 1, at: t0, by: 't', rec: v1 }));
    storage.setItem('earshot.v1.log', JSON.stringify({ rev: 1, at: t0, by: 't', rec: log }));
    const ES = await spawnGame(env, { storage });
    const g = ES.core.store.get('game');
    assert.equal(g.v, ES.game.migrate.V);   // 1.2: v6 (comp, storm), every earlier field kept
    ['venues', 'cast', 'badges', 'weekly', 'last'].forEach((k) => assert.deepEqual(g[k], v1[k], k + ' kept'));
    assert.deepEqual(Object.keys(g.start).sort(), ['crowd', 'far'], 'a fixed-item set and an empty set start nothing');
    assert.equal(g.start.crowd.at, t0); assert.equal(g.start.far.at, t0 + DAY); assert.equal(g.start.crowd.v1, true);
    ['base', 'marks', 'yard', 'seasons', 'daily', 'firsts', 'variety', 'gbuf', 'west'].forEach((k) => assert.deepEqual(g[k], {}, k));
    assert.deepEqual(g.sure, []); assert.deepEqual(g.tb, []); assert.deepEqual(g.flog, []);
    assert.equal(ES.game.marks.measuring(g, 'crowd', Date.now()).on, false, 'a 1.0 player’s measuring week is long over');
    ES.game.core.update((r) => { r.marks['r:crowd.tmr@3'] = { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@3', p: ['2026-11-02', '2026-11-03'], n: 40, at: t0, c: t0 + 2 * DAY }; });
    const raw = JSON.parse(storage.getItem('earshot.v1.game'));
    assert.equal(raw.rec.v, ES.game.migrate.V, 'written at the current version');
    const back = ES.core.store.exportAll();
    const ES2 = await spawnGame(env);
    ES2.core.store.importAll(back);
    assert.deepEqual(ES2.core.store.get('game').marks, ES.core.store.get('game').marks, 'export and import round-trip the v2 fields');
  },
  async 'R16 migration: a 1.1 record (v2) keeps its confirmed rungs, still counted, and drops passes not yet confirmed'(ES0, assert, env) {
    const storage = env.makeStorage(), t0 = Date.UTC(2026, 11, 1, 18);
    const v2 = { v: 2, venues: {}, cast: {}, badges: { 'crowd.tmr@6': t0 }, pbs: {}, weekly: {}, last: {}, start: { crowd: { at: t0 - 9 * DAY, day: '2026-11-22', done: t0 - DAY, last: t0 } },
      base: { 'crowd.tmr': { m: 5, s: 2, n: 60, at: t0 - DAY } }, yard: {}, seasons: {}, daily: {}, firsts: {}, variety: {}, sure: [],
      marks: { 'r:crowd.tmr@6': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@6', p: ['2026-11-30', '2026-12-01'], n: 80, at: t0 - 2 * DAY, c: t0 },
        'r:crowd.tmr@3': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@3', p: ['2026-12-01'], n: 80, at: t0 },
        'd:crowd.tmr#1': { kind: 'dial', ex: 'crowd', ck: 'crowd', dial: 'tmr', k: 1, p: ['2026-12-01'], n: 80, at: t0 } } };
    storage.setItem('earshot.v1.game', JSON.stringify({ rev: 1, at: t0, by: 't', rec: v2 }));
    const ES = await spawnGame(env, { storage }), g = ES.core.store.get('game');
    assert.equal(g.v, ES.game.migrate.V);   // 1.2: v6 (comp, storm), every earlier field kept
    assert.equal(g.marks['r:crowd.tmr@6'].c, t0, 'a confirmed rung is never taken away');
    assert.ok(ES.game.marks.counted(g.marks['r:crowd.tmr@6']), 'and it still counts');
    assert.deepEqual(g.marks['r:crowd.tmr@3'].p, [], 'a pass under the old rules is dropped');
    assert.deepEqual(g.marks['d:crowd.tmr#1'].p, []);
    assert.deepEqual(g.base, v2.base, 'the dial starts stay: their careful values are the start from now on');
    assert.equal(ES.game.marks.level(g, t0).level, 1);
  },
  async 'R16 second amendment: a v4 record keeps its confirmed rungs and masteries, keeps growth marks uncounted, clears open passes'(ES0, assert, env) {
    const storage = env.makeStorage(), t0 = Date.UTC(2026, 11, 2, 18);
    const v4 = { v: 4, venues: { cafe: { open: t0 - 9 * DAY } }, cast: {}, badges: {}, pbs: {}, weekly: {}, last: {}, start: { crowd: { at: t0 - 20 * DAY, day: '2026-11-12', done: t0 - 12 * DAY, last: t0 } },
      base: {}, yard: {}, seasons: {}, daily: {}, firsts: {}, variety: {}, sure: [], gbuf: { crowd: [[t0 - DAY, 'crowd', { tmr: 3 }, 'tmr', [], {}, 0.25, 1, 2]] },
      gstart: { crowd: { at: t0 - 12 * DAY, m: { 'crowd.tmr': 6 }, c0: 0, n: 100 } }, gseen: { crowd: 300 },
      marks: { 'r:crowd.tmr@6': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@6', p: ['2026-11-30', '2026-12-01'], n: 80, at: t0 - 2 * DAY, c: t0 - DAY },
        'r:crowd.tmr@3': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@3', p: ['2026-12-01'], wk: 1, n: 80, at: t0 },
        'v:cafe': { kind: 'venue', venue: 'cafe', ex: 'crowd', p: ['2026-11-29', '2026-12-01'], n: 70, at: t0 - 3 * DAY, c: t0 - DAY },
        'g:crowd#1': { kind: 'grow', ex: 'crowd', k: 1, p: ['2026-11-30', '2026-12-01'], n: 80, at: t0 - 2 * DAY, c: t0 - DAY } } };
    storage.setItem('earshot.v1.game', JSON.stringify({ rev: 1, at: t0, by: 't', rec: v4 }));
    const ES = await spawnGame(env, { storage }), g = ES.core.store.get('game'), MK = ES.game.marks;
    assert.equal(g.v, ES.game.migrate.V);   // 1.2: v6 (comp, storm), every earlier field kept
    assert.ok(g.gstart === undefined && g.gseen === undefined, 'the growth starts go');
    assert.equal(g.gbuf.crowd.length, 1, 'the window keeps its rows');
    assert.deepEqual(g.marks['r:crowd.tmr@3'].p, [], 'an open pass is cleared'); assert.ok(!g.marks['r:crowd.tmr@3'].wk);
    assert.ok(MK.counted(g.marks['r:crowd.tmr@6']) && MK.counted(g.marks['v:cafe']), 'a confirmed rung and mastery count');
    assert.ok(g.marks['g:crowd#1'] && !MK.counted(g.marks['g:crowd#1']), 'a growth mark stays in the record, not counted');
    assert.equal(MK.level(g, t0).level, 2);
    assert.deepEqual(MK.confirmed(g).map((m) => m.id).sort(), ['r:crowd.tmr@6', 'v:cafe']);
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
    // R16 second amendment: the window's rows join by time, the newer estimates win, Trace boards and firsts join
    const c = JSON.parse(JSON.stringify(base)), d = JSON.parse(JSON.stringify(base));
    const row = (t, y) => [t, 'crowd', { tmr: 3 }, 'tmr', [], {}, 0.25, y, 2];
    c.gbuf.crowd = [row(1, 1), row(2, 0)]; d.gbuf.crowd = [row(1, 1), row(2, 1), row(3, 0.5)];
    c.west.crowd = { at: 5, d: { 'crowd.tmr': { m: 2, s: 1, n: 30 } } }; d.west.crowd = { at: 9, d: { 'crowd.tmr': { m: 1, s: 1, n: 31 } } };
    c.tb = [[1, 3, 1], [4, 0, 1]]; d.tb = [[1, 3, 1], [2, -3, 0]];
    c.flog = [10, 30]; d.flog = [10, 20];
    const m2 = SC.mergeRecord('game', base, c, d, { oursNewer: true });
    assert.equal(m2.gbuf.crowd.length, 4, 'rows joined: ' + JSON.stringify(m2.gbuf.crowd));
    assert.equal(m2.west.crowd.at, 9, 'the newer window estimate');
    assert.deepEqual(m2.tb, [[1, 3, 1], [4, 0, 1]], 'the Trace boards of the side played last');
    assert.deepEqual(m2.flog, [10, 20, 30]);
  },
  async 'C3: the measuring week reads "measuring" and holds rungs and bests; its end confirms what week one showed on two days'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, now = Date.now();
    const entry = () => ({ ex: 'crowd', n: 20, correct: 16, ctxKey: 'crowd', focus: 'tmr', foci: { tmr: 20 } });
    const mixed = (n) => Array.from({ length: n }, (_, i) => (i % 4 === 3 ? 0 : 1));      // three in four right
    trainDial(ES, 'crowd', 'tmr', { tmr: 3, talkers: 0, similar: 0 }, mixed(40));
    const n1 = ES.game.record.settle({ set: entry(), index: 0, results: [] }, { plan: {}, now });
    assert.ok(n1.measuring && /Measuring your first week in Crowd until/.test(n1.measuring.text), JSON.stringify(n1.measuring));
    assert.deepEqual(n1.marks, []); assert.equal(n1.pbs.length, 0);
    const lv1 = MK.level(ES.core.store.get('game'), now);
    assert.ok(lv1.measuring && lv1.until === now + 7 * DAY, 'the level reads "measuring" until the week is over');
    // R16 second amendment: a later pass rests on mostly new trials (marks.P.renew: as many as the window held)
    trainDial(ES, 'crowd', 'tmr', { tmr: 3, talkers: 0, similar: 0 }, mixed(44));
    const n2 = ES.game.record.settle({ set: entry(), index: 1, results: [] }, { plan: {}, now: now + 2 * DAY });
    assert.deepEqual(n2.marks, [], 'two days in the measuring week: passes kept, nothing confirmed');
    const g = ES.core.store.get('game'), held = Object.keys(g.marks).filter((id) => g.marks[id].p.length >= 2);
    assert.ok(held.length >= 1, 'passes on two days: ' + JSON.stringify(g.marks) + ' window ' + JSON.stringify(g.west));
    assert.ok(held.every((id) => g.marks[id].wk === 1 && !g.marks[id].c));
    trainDial(ES, 'crowd', 'tmr', { tmr: 3, talkers: 0, similar: 0 }, mixed(90));
    const n3 = ES.game.record.settle({ set: entry(), index: 2, results: [] }, { plan: {}, now: now + 8 * DAY });
    assert.ok(n3.started && /first week in Crowd is measured: you handled \d+ rungs?/.test(n3.started.text), JSON.stringify(n3.started));
    assert.ok(!/improv|grow/.test(n3.started.text), 'a fact, no claim of improvement');
    assert.deepEqual(n3.marks, [], 'the week’s rungs are said once, in the started line');
    const g3 = ES.core.store.get('game'), lv3 = MK.level(g3, now + 8 * DAY);
    assert.ok(n3.started.marks >= held.length && lv3.level === n3.started.marks && !lv3.measuring, JSON.stringify(lv3));
    assert.ok(MK.confirmed(g3).every((m) => m.kind === 'rung'));
  },
  async 'C1: a rung needs new trials of its dial on the second day; every rung handled counts and none is taken away'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now();
    v1Start(ES, 'crowd', t - 30 * DAY);
    setDial(ES, 'crowd.tmr', -2, 1, 40); heard(ES, 'crowd', 'tmr', [6, 3, 0]);
    const r = ES.game.migrate.blank(); r.start.crowd = { at: t - 30 * DAY, v1: true, done: 1 };
    assert.deepEqual(MK.check(r, 'crowd', 'crowd', t), []);
    assert.deepEqual(MK.check(r, 'crowd', 'crowd', t + DAY), [], 'no new trials of the dial: the second day does not count');
    setDial(ES, 'crowd.tmr', -2, 1, 60);
    assert.deepEqual(MK.check(r, 'crowd', 'crowd', t + DAY), [], 'too few: a later pass needs as many new trials as the last one rested on');
    setDial(ES, 'crowd.tmr', -2, 1, 80);
    const got = MK.check(r, 'crowd', 'crowd', t + DAY);
    assert.ok(got.some((m) => m.id === 'r:crowd.tmr@0') && got.some((m) => m.id === 'r:crowd.tmr@6'), got.map((m) => m.id).join());
    setDial(ES, 'crowd.tmr', 10, 1, 200);                   // a bad day: the estimate falls far back
    assert.equal(MK.level(r, t + 2 * DAY).level, got.length, 'every rung handled counts, and none is taken away');
    assert.deepEqual(MK.confirmed(r).map((m) => m.id).sort(), got.map((m) => m.id).sort());
    assert.ok(r.badges['crowd.tmr@0'], 'a confirmed rung is a milestone too');
  },
  async 'R16 second amendment: through the window a rung needs recent trials that show it, not time played; no start is subtracted'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, K = ES.game.core, W = ES.game.window, t = Date.UTC(2026, 11, 1, 18), r = ES.game.migrate.blank();
    r.start.crowd = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    r.base['crowd.tmr'] = { m: 9, s: 1, n: 60, at: t - 20 * DAY };            // a start: nothing is subtracted from it
    heard(ES, 'crowd', 'tmr', [9, 6, 3, 0]);
    setDial(ES, 'crowd.tmr', -3, 0.2, 2000);                                 // a long history: a tight posterior at −3 dB
    const three = (n) => Array.from({ length: n }, (_, i) => (i % 4 === 3 ? 0 : 1));
    W.onSet(r, 'crowd', windowRows(ES, 'crowd', 'tmr', { tmr: 6, talkers: 0, similar: 0 }, three(60), t - 60), t);
    const w = r.west.crowd.d['crowd.tmr'];
    assert.ok(w && w.n === 60 && w.s > 0.3 && w.s < 4, 'the window reads the dial from its own trials: ' + JSON.stringify(w));
    const through = (now) => { K.useWindow(r.west.crowd.d); try { return MK.check(r, 'crowd', 'crowd', now); } finally { K.useWindow(null); } };
    through(t);
    setDial(ES, 'crowd.tmr', -3, 0.2, 2070);
    W.onSet(r, 'crowd', windowRows(ES, 'crowd', 'tmr', { tmr: 6, talkers: 0, similar: 0 }, three(70), t + DAY - 70), t + DAY);
    const got = through(t + DAY).map((m) => m.id), careful = w.m + MK.P.zw * w.s;
    assert.ok(got.includes('r:crowd.tmr@9'), 'the window shows 9 dB on the careful side (' + careful.toFixed(2) + ' dB): ' + got.join());
    assert.ok(!got.includes('r:crowd.tmr@3') && !got.includes('r:crowd.tmr@0'), 'the posterior’s −3 dB does not count: ' + got.join());
    assert.equal(MK.level(r, t + DAY).level, got.length, 'the start’s own rung counts too');
    const r2 = JSON.parse(JSON.stringify(r)), p0 = Object.assign({}, MK.P, { renew: 0 }); r2.marks = {};
    MK.check(r2, 'crowd', 'crowd', t, p0); setDial(ES, 'crowd.tmr', -3, 0.2, 2080);
    assert.ok(MK.check(r2, 'crowd', 'crowd', t + DAY, p0).some((m) => m.id === 'r:crowd.tmr@0'), 'control: read from the posterior, 0 dB would pass');
  },
  'C11-01: a step is half a level on an ordinal dial and 1.5 dB on a dB dial, and the words say so'(ES, assert) {
    const MK = ES.game.marks, dd = ES.engine.dialDef('far', 'dist'), db = ES.engine.dialDef('crowd', 'tmr');
    assert.deepEqual([1, 2, 3, 4, 5].map((k) => MK.stepWords(dd, k)), ['half a level', 'one level', '1.5 levels', 'two levels', '2.5 levels']);
    assert.deepEqual([1, 2].map((k) => MK.stepWords(db, k)), ['1.5 dB', '3 dB']);
    assert.equal(MK.describe('d:far.dist#2', { kind: 'dial', ex: 'far', ck: 'far', dial: 'dist', k: 2, c: 1 }).text, 'Distance: one level beyond your start', 'legacy step marks read right');
  },
  async 'D9: a dial’s stress steps (pace ±50 % and beyond) count toward no best (fix-2, lead’s list B)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    ES.engine.installLive && ES.engine.installLive();
    const d = ES.engine.dialDef('crowd', 'pace');
    assert.ok(d && d.stressFrom === 3 && MK.countTop(d) === 2, 'Crowd’s pace: steps 3–5 are stress tests');
    r.start.crowd = { at: t - 20 * DAY, v1: true, done: 1, last: t };
    r.base = { 'crowd.pace': { m: 1, s: 0.2, n: 60, at: t - 10 * DAY } };
    setDial(ES, 'crowd.pace', 4.6, 0.2, 90); heard(ES, 'crowd', 'pace', [1, 2, 3, 4, 5]);
    const pb = MK.bests(r, { ex: 'crowd', n: 20, focus: 'pace', foci: { pace: 20 } }, 'crowd', 'crowd', t + 2 * DAY);
    assert.ok(r.pbs['crowd.pace'] <= 2 + 1e-9 && pb.every((x) => x.m <= 2 + 1e-9), 'bests stop at ±35 %: ' + r.pbs['crowd.pace']);
  },
  async 'D8 + C1/C2: Seek’s meter and rungs come from the Trace (tracking error, ceilings finished in its last boards)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    let meter = { boards: 10, finished: 6, ceil: 1, low: 1, corners: 2, recent: 1.2, recentN: 5, yard: [1.6, 1.5, 1.1, 1.0], yardFirst: 1.55, yardNow: 1.05, yardN: 4 };
    ES.ex = ES.ex || {}; ES.ex.seek = { meter: () => meter };
    r.start.seek = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    const res = [{ focus: 'ceil', level: 3, correct: true }, { focus: 'ceil', level: 1, correct: true }, { focus: 'ceil', level: -1, correct: false }, { focus: 'snr', level: 4, correct: true }];
    assert.deepEqual(MK.check(r, 'seek', 'seek', t, null, { results: res }), []);
    meter = Object.assign({}, meter, { finished: 8, yard: [1.6, 1.5, 1.1, 1.0, 1.05], yardN: 5 });
    const got = MK.check(r, 'seek', 'seek', t + DAY, null, { results: res }).map((m) => m.id);
    assert.ok(got.includes('t:seek@6') && got.includes('t:seek@3') && !got.includes('t:seek@0'), got.join());
    assert.ok(!got.some((id) => /^ty:/.test(id)), 'yardstick boards are shown, not counted: ' + got.join());
    assert.equal(r.tb.length, 6); assert.equal(r.tbn, 6);
    const d = MK.describe('t:seek@3', r.marks['t:seek@3']);
    assert.equal(d.text, 'You finished Trace boards with the voice at +3 dB on the path');
    assert.equal(MK.level(r, t + DAY).level, 2, 'Trace ceilings are rungs of the level (R16, second amendment)');
    // a fixed window of the last boards: a lucky board among many misses makes no ceiling
    const r2 = ES.game.migrate.blank(); r2.start.seek = r.start.seek;
    const lucky = [{ focus: 'ceil', level: -6, correct: true }].concat(Array.from({ length: 9 }, () => ({ focus: 'ceil', level: -6, correct: false })));
    MK.check(r2, 'seek', 'seek', t, null, { results: lucky }); MK.check(r2, 'seek', 'seek', t + DAY, null, { results: lucky });
    assert.ok(!r2.marks['t:seek@-6'] || !r2.marks['t:seek@-6'].c, 'one board in ten finished is not a ceiling');
    const m = MK.meters(r, t + DAY).find((x) => x.ex === 'seek');
    assert.equal(m.trace.recent, 1.2, 'Seek’s meter shows the Trace');
    delete ES.ex.seek;
  },
  'C1: the ± band widens with time away from a family and never lowers the level (Glicko-style)'(ES, assert) {
    const MK = ES.game.marks, t = Date.UTC(2026, 10, 20), r = ES.game.migrate.blank();
    for (let k = 1; k <= 7; k++) r.marks['r:crowd.x@' + k] = { kind: 'rung', ex: 'crowd', c: t, p: [] };
    r.marks['v:cafe'] = { kind: 'venue', venue: 'cafe', ex: 'crowd', c: t, p: [] };
    r.marks['g:crowd#1'] = { kind: 'grow', ex: 'crowd', k: 1, c: t, p: [] };   // an earlier build's growth mark: not counted
    r.marks['r:far.x@2'] = { kind: 'rung', ex: 'far', c: t, p: [] };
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
  async 'C2 yardsticks: due after the measuring week, fixed settings with fresh items, learn:false; results side by side, no marks'(ES0, assert, env) {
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
    assert.deepEqual(n3.marks, [], 'facts side by side, never a mark (R16, second amendment)');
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
  async 'C4 seasons: a chapter of six weeks with a practice or variety goal from three; its card at the end; nothing resets'(ES0, assert, env) {
    const ES = await spawnGame(env), S = ES.game.season, MK = ES.game.marks, t = Date.now();
    let line;
    ES.game.core.update((r) => { r.start.crowd = { at: t, last: t }; line = S.onSet(r, { ex: 'crowd', now: t }); });
    assert.ok(/Season 1 starts/.test(line.line.text));
    let cur = S.current(ES.core.store.get('game'), t + DAY);
    assert.equal(cur.i, 1); assert.equal(cur.daysLeft, 41); assert.equal(cur.goal, null);
    // R16 second amendment: practice and variety goals (days trained, exercises, firsts), never growth
    assert.deepEqual(cur.opts.map((o) => o.kind), ['days', 'exercises', 'firsts']);
    assert.ok(cur.opts.every((o) => !/grow|improv|better/i.test(o.text)), JSON.stringify(cur.opts));
    ES.game.core.update((r) => { assert.ok(S.pick(r, 'firsts', t + DAY)); });
    ES.game.core.update((r) => {
      r.flog = [t - DAY, t + DAY, t + 2 * DAY, t + 3 * DAY];                          // a first before the season does not count
      r.marks['r:crowd.tmr@9'] = { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@9', c: t + 2 * DAY, p: [] };
      r.marks['r:crowd.tmr@6'] = { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@6', c: t + 3 * DAY, p: [] };
      r.marks['g:crowd#1'] = { kind: 'grow', ex: 'crowd', k: 1, c: t + 2 * DAY, p: [] };   // an earlier build's mark: not a season rung
      line = S.onSet(r, { ex: 'crowd', now: t + 3 * DAY });
    });
    assert.ok(line && /Season goal reached/.test(line.line.text), JSON.stringify(line));
    const lv = MK.level(ES.core.store.get('game'), t + 43 * DAY).level;
    let card;
    ES.game.core.update((r) => { card = S.close(r, t + 43 * DAY); });
    assert.equal(card.i, 1); assert.equal(card.marks, 2); assert.equal(card.goal.done, true); assert.equal(card.goal.have, 3);
    const after = ES.core.store.get('game');
    assert.equal(after.season, null); assert.ok(after.seasons[1]); assert.ok(after.keep && after.keep.offered, 'B8: a lighter rhythm is offered');
    assert.equal(MK.level(after, t + 43 * DAY).level, lv, 'nothing resets: the level carries over');
    const txt = S.shareText(card, { nickname: 'Owl' });
    assert.ok(/Season 1 · Owl/.test(txt) && /discord\.gg\/chmr/.test(txt) && /2 rungs handled/.test(txt), txt);
    ES.game.core.update((r) => { line = S.onSet(r, { ex: 'crowd', now: t + 50 * DAY }); });
    assert.ok(/Season 2 starts/.test(line.line.text));
  },
  'C4 season goals: days trained and exercises trained come from sittings (complete sets) in the season'(ES, assert) {
    const S = ES.game.season, t = Date.UTC(2026, 10, 2, 18), set = (ex, n, extra) => Object.assign({ ex, n }, extra || {});
    const log = { sessions: [
      { id: 'a', start: t, end: t + 6e5, answered: 20, sets: [set('crowd', 20), set('far', 20)] },
      { id: 'b', start: t + 3e6, end: t + 4e6, answered: 20, sets: [set('echo', 20)] },                    // the same day
      { id: 'c', start: t + DAY, end: t + DAY + 6e5, answered: 12, sets: [set('crowd', 12, { kind: 'weekly' })] },
      { id: 'd', start: t + 2 * DAY, end: t + 2 * DAY + 6e5, answered: 20, sets: [set('voices', 20)] },
      { id: 'e', start: t - DAY, end: t - DAY + 6e5, answered: 20, sets: [set('repair', 20)] }] };          // before the season
    const pr = S.practice(t, t + 42 * DAY, log);
    assert.equal(pr.exercises, 4, 'crowd, far, echo, voices: a fixed-item set is no exercise trained');
    assert.ok(pr.days >= 2 && pr.days <= 3, 'days with a sitting: ' + pr.days);
    const r = ES.game.migrate.blank(); r.season = { i: 1, start: t, at: t, goal: S.goalOptions()[1], opts: S.goalOptions() };
    const g = S.goalProgress(r, r.season, t + 3 * DAY, log);
    assert.equal(g.have, 4); assert.equal(g.need, S.P.goalExercises); assert.equal(g.done, g.have >= g.need);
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
    const f = RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'a', now: 1234 }, res(7));
    assert.equal(f.length, 1); assert.ok(/^A first: right with the voice 11 m away \(Far\)/.test(f[0].text), f[0].text);
    assert.deepEqual(r.flog, [1234], 'the firsts log feeds the season goal');
    assert.deepEqual(RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'a' }, res(8)), [], 'one a session');
  },
  async 'C7: a mastered venue is a rung of the level, then its encore opens with its own'(ES0, assert, env) {
    const ES = await spawnGame(env), RC = ES.game.recap, t = Date.now(), r = ES.game.migrate.blank();
    r.venues.cafe = { open: 1 };
    setDial(ES, 'crowd.tmr', -6, 0.5, 80); heard(ES, 'crowd', 'tmr', [6, 3, 0]);
    ['talkers', 'similar'].forEach((k) => setDial(ES, 'crowd.' + k, 3, 0.4, 60));
    assert.deepEqual(RC.venueMarks(r, { ex: 'crowd', now: t, measuring: false }), []);
    assert.deepEqual(RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false }), [], 'the second day needs new trials');
    setDial(ES, 'crowd.tmr', -6, 0.5, 170);                    // a later pass rests on as many new trials (marks.P.renew)
    const m1 = RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false });
    assert.deepEqual(m1.map((m) => m.id), ['v:cafe'], JSON.stringify(m1));
    assert.ok(/encore opens/.test(m1[0].text));
    const enc = RC.encoreCond('cafe');
    assert.equal(enc.pin.similar, 1); assert.equal(enc.dial, 'tmr');
    // RV11-play P3: one estimate confirms no whole line at once: without a set at the café the encore waits a day
    assert.ok(!r.marks['e:cafe'], 'one pass a day per line of venues');
    RC.venueMarks(r, { ex: 'crowd', now: t + DAY, measuring: false, venue: 'cafe' });
    assert.ok(r.marks['e:cafe'] && r.marks['e:cafe'].p.length === 1 && !r.marks['e:cafe'].c, 'a set at the café passes its encore the same day');
    setDial(ES, 'crowd.tmr', -6, 0.5, 350);
    const m3 = RC.venueMarks(r, { ex: 'crowd', now: t + 2 * DAY, measuring: false });
    assert.deepEqual(m3.map((m) => m.id), ['e:cafe']);
    assert.ok(/Encore mastered at the café, with a same-sex voice beside you/.test(m3[0].text), m3[0].text);
    assert.equal(ES.game.marks.level(r, t + 3 * DAY).level, 2, 'a mastery and its encore count (R16, second amendment)');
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
