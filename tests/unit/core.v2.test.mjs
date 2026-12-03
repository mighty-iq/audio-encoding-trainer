// Store v2 (Earshot 1.1; CONTRACTS-v1.1 §0, §3): learner, log and trials move to schema 2 through the engine's own
// steps (js/engine/migrate.js). A 1.0.0 save, the engine's 1.0.0 save of a 7-day player and a save written by the
// 1.0.1 build itself all load without loss (every v1 field as it was, the v2 additions on top), nothing is written
// back on load, their backups import whole, and the learner's 1.1 maps merge per key between two tabs.
import { SAVE_100, BACKUP_100, SAVE_101, BACKUP_101, SAVE_ENGINE10 } from './core-saves.mjs';
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/engine/migrate.js'];

const SAVES = { '1.0.0': SAVE_100, 'engine 1.0.0': SAVE_ENGINE10, '1.0.1': SAVE_101 };
const V1_LEARNER = ['dials', 'breadth', 'recent', 'edge', 'cond', 'path', 'best', 'plat', 'cast', 'n', 'seed'];
const V2_MAPS = ['days', 'stage', 'sched', 'lvl', 'live', 'mast', 'cseen', 'tvoice', 'bday', 'unlock', 'v1days'];
const recOf = (save, k) => save['earshot.v1.' + k] ? JSON.parse(save['earshot.v1.' + k]).rec : null;
function load(env, save) {
  const st = env.makeStorage();
  for (const [k, v] of Object.entries(save)) st.setItem(k, v);
  return { st, ...env.spawn({ storage: st }) };
}
/** The training days per exercise that a v1 log tells (sessions with answered sets; local calendar days). */
function daysOf(log) {
  const by = {};
  for (const s of (log && log.sessions) || []) for (const t of s.sets || []) {
    if (!(t.n > 0) || t.learn === false) continue;
    (by[t.ex] = by[t.ex] || new Set()).add(new Date(s.start).toDateString());
  }
  return Object.fromEntries(Object.entries(by).map(([ex, d]) => [ex, d.size]));
}

export const tests = {
  'schema versions: learner, log and trials are v2; the other records stay v1'(ES, assert) {
    const SC = ES.core.storeSchema;
    for (const k of ['learner', 'log', 'trials']) assert.equal(SC.current(k), 2, k);
    for (const k of ['profile', 'lab', 'game', 'diary', 'missions', 'session', 'playtest']) assert.equal(SC.current(k), 1, k);
    assert.equal(SC.migrate('learner', { v: 3 }).newer, true, 'a record from a newer schema is flagged');
  },
  async 'each earlier save loads without loss: v1 fields as written, v2 additions on top, storage not rewritten'(ES0, assert, env) {
    assert.ok(SAVE_101, 'the 1.0.1 fixture exists (tests/e2e/make_save101.py)');
    for (const [name, save] of Object.entries(SAVES)) {
      const { st, ES } = load(env, save);
      assert.deepEqual(await ES.core.store.init(), { mode: 'persistent', reason: 'ok' }, name);
      const s = ES.core.store.status();
      assert.ok(s.saved && !s.readOnly && !s.newerVersion, name + ': saved, writable');
      const lr = ES.core.store.get('learner'), lr1 = recOf(save, 'learner');
      assert.equal(lr.v, 2, name + ': learner v2');
      for (const f of V1_LEARNER) if (lr1[f] !== undefined) assert.deepEqual(lr[f], lr1[f], name + ': learner.' + f + ' kept');
      for (const f of V2_MAPS) assert.ok(lr[f] && typeof lr[f] === 'object' && !Array.isArray(lr[f]), name + ': learner.' + f + ' is a map');
      const log1 = recOf(save, 'log'), want = daysOf(log1);
      assert.deepEqual(lr.v1days, want, name + ': 1.0 training days per exercise, from the log');
      for (const ex of Object.keys(want)) assert.equal(lr.days[ex].length, Math.min(40, want[ex]), name + ': ' + ex + ' days');
      const log = ES.core.store.get('log');
      assert.equal(log.v, 2, name + ': log v2');
      assert.deepEqual(log.sessions.map((x) => x.id), log1.sessions.map((x) => x.id), name + ': every session kept');
      log.sessions.forEach((x, i) => x.sets.forEach((t, j) => {
        const t1 = log1.sessions[i].sets[j];
        for (const f of Object.keys(t1)) assert.deepEqual(t[f], t1[f], name + ': set field ' + f);
        assert.equal(t.heard, 0, name + ': sets gain heard: 0');
      }));
      const tr = ES.core.store.get('trials'), tr1 = recOf(save, 'trials'), W = ES.engine.features.ROW_V2.length;
      assert.equal(tr.v, 2, name + ': trials v2');
      if (tr1) {
        assert.equal(tr.rows.length, tr1.rows.length, name + ': every row kept');
        tr.rows.forEach((r, i) => { assert.equal(r.length, W, name + ': v2 row width'); assert.deepEqual(r.slice(0, 7), tr1.rows[i], name + ': the 7 v1 columns'); });
      }
      for (const k of Object.keys(save)) {
        const key = k.replace('earshot.v1.', '');
        if (!['learner', 'log', 'trials'].includes(key)) assert.deepEqual(ES.core.store.get(key), recOf(save, key), name + ': ' + key + ' unchanged');
      }
      for (const [k, v] of Object.entries(save)) assert.equal(st.getItem(k), v, name + ': ' + k + ' is not rewritten on load');
    }
  },
  async 'the first write stores v2; other records stay as they were'(ES0, assert, env) {
    const { st, ES } = load(env, SAVE_101);
    await ES.core.store.init();
    assert.equal(ES.core.store.update('learner', (r) => { r.n += 1; }), true);
    const env2 = JSON.parse(st.getItem('earshot.v1.learner'));
    assert.equal(env2.rec.v, 2);
    assert.ok(env2.rec.days && env2.rec.v1days, 'the v2 maps are saved');
    for (const k of ['log', 'trials', 'game']) if (SAVE_101['earshot.v1.' + k]) assert.equal(st.getItem('earshot.v1.' + k), SAVE_101['earshot.v1.' + k], k + ' untouched');
  },
  async 'a v1 record given to set() is migrated, not only stamped'(ES0, assert, env) {
    const { ES } = load(env, {});
    await ES.core.store.init();
    ES.core.store.set('log', { v: 1, sessions: [{ id: 'a', start: 1796000000000, end: 1796000060000, sets: [{ ex: 'crowd', n: 3, correct: 2 }] }] });
    ES.core.store.set('learner', { v: 1, n: 3, dials: { 'crowd.tmr': { m: 2, s: 3, n: 3, at: 1796000060000 } } });
    const lr = ES.core.store.get('learner');
    assert.equal(lr.v, 2);
    assert.deepEqual(lr.v1days, { crowd: 1 });
    assert.equal(ES.core.store.get('log').sessions[0].sets[0].heard, 0);
  },
  async 'backups from 1.0.0 and 1.0.1 import whole; the learner takes its days from the backup\u2019s own log'(ES0, assert, env) {
    for (const [name, b] of [['1.0.0', BACKUP_100], ['1.0.1', BACKUP_101]]) {
      const { ES } = env.spawn({ storage: env.makeStorage() });
      await ES.core.store.init();
      ES.core.store.set('log', { v: 2, sessions: [{ id: 'other', start: 1790000000000, end: 1790000060000, sets: [{ ex: 'echo', n: 5, correct: 1, heard: 0 }] }] });
      const res = ES.core.store.importAll(JSON.stringify(b));
      assert.equal(res.ok, true, name + ': ' + JSON.stringify(res));
      for (const k of Object.keys(b.records)) assert.ok(res.imported.includes(k), name + ': ' + k + ' imported');
      const lr = ES.core.store.get('learner');
      assert.equal(lr.v, 2, name);
      assert.deepEqual(lr.v1days, daysOf(b.records.log), name + ': days from the backup log, not the device log');
      assert.deepEqual(lr.dials, b.records.learner.dials, name + ': dials kept');
      assert.ok(ES.core.store.get('log').sessions.some((x) => x.id === 'other'), name + ': nothing on the device is deleted');
    }
  },
  'learner 1.1 maps merge per key (save over another tab, and the three-way merge)'(ES, assert) {
    const SC = ES.core.storeSchema;
    const d1 = 'Mon Nov 30 2026', d2 = 'Tue Dec 01 2026', d3 = 'Wed Dec 02 2026';
    const cur = { v: 2, n: 50, days: { crowd: [[d1, 40, 0, 'edge'], [d2, 20, 0, 'other']], far: [[d1, 40, 0, 'other']] },
      stage: { 'crowd|focus': { s: 'runs', at: 200, n: 90 } }, live: { crowd: { swell: d2 } }, cseen: { 'crowd:similar:1': 7 },
      mast: { 'crowd|similar:0': { days: [d1], done: d2, left: 4, ld: '' } }, first: 100, assign: { schedule: 'serial-first', amount: 40, at: 100 } };
    const inc = { v: 2, n: 48, days: { crowd: [[d2, 35, 8, 'other'], [d3, 10, 0, 'other']] },
      stage: { 'crowd|focus': { s: 'runs', at: 200, n: 70 } }, live: { crowd: { pace: d3 } }, cseen: { 'crowd:similar:1': 5 },
      mast: { 'crowd|similar:0': { days: [d1, d2], done: '', left: 0, ld: '' } }, first: 300, assign: { schedule: 'blocked-first', amount: 80, at: 500 } };
    const m = SC.mergeLearner(cur, inc);
    assert.deepEqual(m.days.crowd, [[d1, 40, 0, 'edge'], [d2, 35, 8, 'other'], [d3, 10, 0, 'other']], 'days: both tabs, the larger count per day');
    assert.deepEqual(m.days.far, [[d1, 40, 0, 'other']], 'days: an exercise only one side has stays');
    assert.equal(m.stage['crowd|focus'].n, 90, 'stage: same move, more trials');
    assert.deepEqual(m.live.crowd, { swell: d2, pace: d3 }, 'live kinds: union');
    assert.equal(m.cseen['crowd:similar:1'], 7, 'counts: max');
    assert.equal(m.mast['crowd|similar:0'].done, d2, 'a mastered level stays mastered');
    assert.equal(m.first, 100, 'the earliest first day');
    assert.equal(m.assign.schedule, 'serial-first', 'the B7 assignment is kept once made');
    const base = { v: 2, days: { crowd: [[d1, 40, 0, 'edge']] } };
    const ours = { v: 2, days: { crowd: [[d1, 40, 0, 'edge'], [d2, 12, 0, 'other']] } };
    const theirs = { v: 2, days: { crowd: [[d1, 40, 0, 'edge'], [d2, 30, 0, 'other']], echo: [[d2, 6, 0, 'other']] } };
    const r = SC.mergeRecord('learner', base, ours, theirs, { oursNewer: true });
    assert.deepEqual(r.days.crowd, [[d1, 40, 0, 'edge'], [d2, 30, 0, 'other']], 'three-way: per day, the larger count');
    assert.deepEqual(r.days.echo, [[d2, 6, 0, 'other']], 'three-way: the other tab’s exercise is kept');
  },
  'v1 learners merge as before (no 1.1 maps appear from nowhere)'(ES, assert) {
    const SC = ES.core.storeSchema;
    const m = SC.mergeLearner({ v: 1, n: 3, dials: {} }, { v: 1, n: 4, dials: {} });
    for (const f of V2_MAPS) assert.equal(m[f], undefined, f);
  },
  'the trial ring buffer keeps 3,000 rows and at most TRIALS_MAX_CHARS of them, the oldest going first'(ES, assert) {
    const SC = ES.core.storeSchema, wide = 'x'.repeat(480), rows = [];
    for (let i = 0; i < 3000; i++) rows.push([1796000000000 + i, 'far', 'dist', 3, 1, 1, 0, wide]);
    const r = SC.sanitizeRecord('trials', { v: 2, rows });
    assert.ok(JSON.stringify(r.rows).length <= SC.TRIALS_MAX_CHARS + 2, 'within the cap');
    assert.ok(r.rows.length > 1900 && r.rows.length < 3000, 'oldest dropped: ' + r.rows.length);
    assert.equal(r.rows[r.rows.length - 1][0], 1796000002999, 'the newest row stays');
    const small = SC.sanitizeRecord('trials', { v: 2, rows: rows.slice(0, 50).map((x) => x.slice(0, 7)) });
    assert.equal(small.rows.length, 50);
  },
  'compacted old sessions keep listen-only counts and learn:false'(ES, assert) {
    const SC = ES.core.storeSchema;
    const arr = [];
    for (let i = 0; i < SC.KEEP_FULL + 2; i++) arr.push({ id: 's' + i, start: i, end: i + 1, sets: [{ ex: 'strange', n: 20, correct: 12, heard: 16, voices: ['a'] }, { ex: 'crowd', n: 6, correct: 6, learn: false }] });
    const out = SC.compactLog(arr);
    assert.equal(out[0].c, 1);
    assert.equal(out[0].sets[0].heard, 16);
    assert.equal(out[0].sets[1].learn, false);
    assert.equal(out[0].sets[0].voices, undefined);
  }
};
