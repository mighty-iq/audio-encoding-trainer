// Store v2 (Earshot 1.1; CONTRACTS-v1.1 §0, §3): learner, log and trials move to schema 2 through the engine's own
// steps (js/engine/migrate.js). A 1.0.0 save, the engine's 1.0.0 save of a 7-day player and a save written by the
// 1.0.1 build itself all load without loss (every v1 field as it was, the v2 additions on top), nothing is written
// back on load, their backups import whole, and the learner's 1.1 maps merge per key between two tabs.
import { SAVE_100, BACKUP_100, SAVE_101, BACKUP_101, SAVE_ENGINE10 } from './core-saves.mjs';
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/engine/migrate.js'];

const SAVES = { '1.0.0': SAVE_100, 'engine 1.0.0': SAVE_ENGINE10, '1.0.1': SAVE_101 };
const V1_LEARNER = ['dials', 'breadth', 'recent', 'edge', 'cond', 'path', 'best', 'plat', 'cast', 'n', 'seed'];
const V2_MAPS = ['days', 'stage', 'sched', 'lvl', 'live', 'mast', 'cseen', 'tvoice', 'bday', 'unlock', 'v1days'];
// store v3 (1.2) raised the versions again; these tests check that 1.0 saves still load, at whatever is current
const SC3 = (k) => ({ learner: 4, log: 4, trials: 4, profile: 3 })[k] || 1;
/** A record as an earlier release stored it: the current one without what store v3 and v4 added (the profile's 1.2 settings;
    1.3: the mix, and session lengths in real minutes: 15 became 20). */
function asStored(ES, key) {
  const r = ES.core.store.get(key);
  if (key === 'profile') { r.v = 1; delete r.settings.surprise; delete r.settings.changes; delete r.settings.mix; if (r.settings.sessionMin === 20) r.settings.sessionMin = 15; }
  return r;
}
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
  'schema versions (store v4, 1.3): learner, log and trials 4, profile 3; the other core records stay 1'(ES, assert) {
    const SC = ES.core.storeSchema;
    for (const k of ['learner', 'log', 'trials']) assert.equal(SC.current(k), 4, k);
    assert.equal(SC.current('profile'), 3, 'profile');
    for (const k of ['lab', 'diary', 'missions', 'session', 'playtest', 'pressure', 'wild']) assert.equal(SC.current(k), 1, k);
    assert.equal(SC.migrate('learner', { v: 5 }).newer, true, 'a record from a newer schema is flagged');
  },
  async 'each earlier save loads without loss: v1 fields as written, v2 additions on top, storage not rewritten'(ES0, assert, env) {
    assert.ok(SAVE_101, 'the 1.0.1 fixture exists (tests/e2e/make_save101.py)');
    for (const [name, save] of Object.entries(SAVES)) {
      const { st, ES } = load(env, save);
      assert.deepEqual(await ES.core.store.init(), { mode: 'persistent', reason: 'ok' }, name);
      const s = ES.core.store.status();
      assert.ok(s.saved && !s.readOnly && !s.newerVersion, name + ': saved, writable');
      const lr = ES.core.store.get('learner'), lr1 = recOf(save, 'learner');
      assert.equal(lr.v, SC3('learner'), name + ': learner at the current version');
      for (const f of V1_LEARNER) if (lr1[f] !== undefined) assert.deepEqual(lr[f], lr1[f], name + ': learner.' + f + ' kept');
      for (const f of V2_MAPS) assert.ok(lr[f] && typeof lr[f] === 'object' && !Array.isArray(lr[f]), name + ': learner.' + f + ' is a map');
      const log1 = recOf(save, 'log'), want = daysOf(log1);
      assert.deepEqual(lr.v1days, want, name + ': 1.0 training days per exercise, from the log');
      for (const ex of Object.keys(want)) assert.equal(lr.days[ex].length, Math.min(40, want[ex]), name + ': ' + ex + ' days');
      const log = ES.core.store.get('log');
      assert.equal(log.v, SC3('log'), name + ': log at the current version');
      assert.deepEqual(log.sessions.map((x) => x.id), log1.sessions.map((x) => x.id), name + ': every session kept');
      log.sessions.forEach((x, i) => x.sets.forEach((t, j) => {
        const t1 = log1.sessions[i].sets[j];
        for (const f of Object.keys(t1)) assert.deepEqual(t[f], t1[f], name + ': set field ' + f);
        assert.equal(t.heard, 0, name + ': sets gain heard: 0');
      }));
      const tr = ES.core.store.get('trials'), tr1 = recOf(save, 'trials'), W = ES.engine.features.ROW_V2.length;
      assert.equal(tr.v, SC3('trials'), name + ': trials at the current version');
      if (tr1) {
        assert.equal(tr.rows.length, tr1.rows.length, name + ': every row kept');
        tr.rows.forEach((r, i) => { assert.equal(r.length, W, name + ': v2 row width'); assert.deepEqual(r.slice(0, 7), tr1.rows[i], name + ': the 7 v1 columns'); });
      }
      for (const k of Object.keys(save)) {
        const key = k.replace('earshot.v1.', '');
        if (key === 'profile') { assert.deepEqual(asStored(ES, 'profile'), recOf(save, key), name + ': profile unchanged apart from the 1.2 settings'); continue; }
        if (!['learner', 'log', 'trials'].includes(key)) assert.deepEqual(ES.core.store.get(key), recOf(save, key), name + ': ' + key + ' unchanged');
      }
      for (const [k, v] of Object.entries(save)) assert.equal(st.getItem(k), v, name + ': ' + k + ' is not rewritten on load');
    }
  },
  async 'the first write stores the current version; other records stay as they were'(ES0, assert, env) {
    const { st, ES } = load(env, SAVE_101);
    await ES.core.store.init();
    assert.equal(ES.core.store.update('learner', (r) => { r.n += 1; }), true);
    const env2 = JSON.parse(st.getItem('earshot.v1.learner'));
    assert.equal(env2.rec.v, SC3('learner'));
    assert.ok(env2.rec.days && env2.rec.v1days, 'the v2 maps are saved');
    for (const k of ['log', 'trials', 'game']) if (SAVE_101['earshot.v1.' + k]) assert.equal(st.getItem('earshot.v1.' + k), SAVE_101['earshot.v1.' + k], k + ' untouched');
  },
  async 'a v1 record given to set() is migrated, not only stamped'(ES0, assert, env) {
    const { ES } = load(env, {});
    await ES.core.store.init();
    ES.core.store.set('log', { v: 1, sessions: [{ id: 'a', start: 1796000000000, end: 1796000060000, sets: [{ ex: 'crowd', n: 3, correct: 2 }] }] });
    ES.core.store.set('learner', { v: 1, n: 3, dials: { 'crowd.tmr': { m: 2, s: 3, n: 3, at: 1796000060000 } } });
    const lr = ES.core.store.get('learner');
    assert.equal(lr.v, SC3('learner'));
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
      assert.equal(lr.v, SC3('learner'), name);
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
    assert.ok(r.rows.length > 900 && r.rows.length < 3000, 'oldest dropped (rows the engine cannot slim): ' + r.rows.length);
    assert.equal(r.rows[r.rows.length - 1][0], 1796000002999, 'the newest row stays');
    const small = SC.sanitizeRecord('trials', { v: 2, rows: rows.slice(0, 50).map((x) => x.slice(0, 7)) });
    assert.equal(small.rows.length, 50);
  },
  'RV11-code M1: 3,000 v2 rows fit TRIALS_MAX_CHARS: the newest whole, older ones slimmed (no item strings), none lost'(ES, assert) {
    const SC = ES.core.storeSchema, F = ES.engine.features, C = F.ROW_V2, ix = (c) => C.indexOf(c), rows = [];
    for (let i = 0; i < 3000; i++) {
      const r = C.map(() => null);
      Object.assign(r, { 0: 1796000000000 + i * 1000, 1: 'far', 2: 'dist', 3: 3, 4: i % 2, 5: 0.5, 6: 0 });
      r[ix('cond')] = 'far:dist'; r[ix('stage')] = 'runs'; r[ix('planned')] = 0.81; r[ix('clip')] = 'piper-libritts.p2577.sentence.far-077';
      r[ix('voice')] = 'piper-libritts.p2577'; r[ix('masker')] = 'babble:0.39 rev:0.41 ambience:0.2 tilt:1 synth:rev'; r[ix('bed')] = 'ms-snsd.demand.bed.living-1';
      r[ix('bedOffset')] = 46.69; r[ix('mode')] = 'tap'; r[ix('arm')] = 's80'; r[ix('answered')] = 'tap'; r[ix('options')] = 4; r[ix('rt')] = 1830; r[ix('rt60')] = 0.3; r[ix('drr')] = 0.68;
      rows.push(r);
    }
    const out = SC.sanitizeRecord('trials', { v: 2, rows }).rows;
    assert.equal(out.length, 3000, 'every row kept');
    assert.ok(JSON.stringify(out).length <= SC.TRIALS_MAX_CHARS + 2, 'within the cap: ' + JSON.stringify(out).length);
    const whole = out.filter((r) => r[ix('clip')]), n = whole.length;
    assert.ok(n > 300 && JSON.stringify(whole).length <= SC.TRIALS_FULL_CHARS + 400, 'the newest ' + n + ' rows whole');
    assert.deepEqual(out.slice(-n), rows.slice(-n), 'whole rows are the newest, unchanged');
    const old = out[0];
    assert.deepEqual(old.slice(0, 10), rows[0].slice(0, 10), 'an older row keeps time, exercise, dial, level, answers, condition, stage, planned');
    F.SLIM.forEach((c) => assert.ok(old[ix(c)] === null || old[ix(c)] === undefined, c + ' left out'));
    ['mode', 'arm', 'answered', 'options', 'rt', 'rt60', 'drr'].forEach((c) => assert.equal(old[ix(c)], rows[0][ix(c)], c + ' kept'));
    assert.deepEqual(F.slim(old), old, 'slim is idempotent');
    assert.deepEqual(F.slim([1, 'crowd', 'tmr', -3, 1, 1, 0]), [1, 'crowd', 'tmr', -3, 1, 1, 0], 'a v1 row stays as it is');
    // the noise mix in the masker column: kinds and shares, not the whole JSON
    assert.equal(F.maskerText({ mix: [{ kind: 'babble', share: 0.391, db: -22.08 }, { kind: 'ambience', share: 0.204, id: 'b', offset: 4 }], tilt: 1, synth: 'rev', bed: { id: 'b', offset: 4 } }),
      'babble:0.39 ambience:0.2 tilt:1 synth:rev');
    assert.equal(F.maskerText({ kind: 'talkers' }), 'talkers');
    assert.equal(F.maskerText(null), null);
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
  },
  'RV11-code M1: older sessions keep each exercise\'s newest KEEP_SETS sets whole (the plateau window), the rest as summaries'(ES, assert) {
    const SC = ES.core.storeSchema, arr = [];
    // Echo only every tenth session: its newest sets lie far beyond the newest KEEP_FULL sessions
    for (let i = 0; i < 400; i++) arr.push({ id: 's' + i, start: i, end: i + 1, sets: [{ ex: i % 10 === 0 ? 'echo' : 'crowd', n: 20, correct: 12, focus: 'f', end: { f: 1 }, avg: { f: 1 }, foci: { f: 12 }, idx: 1 }] });
    const out = SC.compactLog(JSON.parse(JSON.stringify(arr)));
    const sets = (ex) => out.map((x) => x.sets[0]).filter((t) => t.ex === ex);
    const echo = sets('echo'), crowd = sets('crowd');
    assert.equal(echo.filter((t) => t.avg).length, Math.min(echo.length, SC.KEEP_SETS), "Echo's newest sets whole");
    assert.ok(echo.slice(-SC.KEEP_SETS).every((t) => t.avg && t.foci), 'the newest ones');
    const recentCrowd = out.slice(-SC.KEEP_FULL).filter((x) => x.sets[0].ex === 'crowd').length;
    assert.equal(crowd.filter((t) => t.avg).length, recentCrowd, 'Crowd: whole only in the newest KEEP_FULL sessions (they hold its newest sets)');
    assert.ok(out[0].c === 1 && out[0].sets[0].fv === 1, 'a summary keeps the focus value');
    // idempotent: compacting again changes nothing; once a set leaves the window it becomes a summary
    assert.equal(JSON.stringify(SC.compactLog(JSON.parse(JSON.stringify(out)))), JSON.stringify(out));
    const more = JSON.parse(JSON.stringify(out));
    for (let i = 400; i < 400 + 10 * SC.KEEP_SETS; i++) more.push({ id: 's' + i, start: i, end: i + 1, sets: [{ ex: i % 10 === 0 ? 'echo' : 'crowd', n: 20, correct: 12, focus: 'f', end: { f: 1 }, avg: { f: 1 }, foci: { f: 12 }, idx: 1 }] });
    const out2 = SC.compactLog(more), echo2 = out2.map((x) => x.sets[0]).filter((t) => t.ex === 'echo');
    assert.equal(echo2.filter((t) => t.avg).length, SC.KEEP_SETS, 'still KEEP_SETS whole: the older ones became summaries');
  },
  'RV11-code M1: confusions keep the CONF_KEEP words written last; bed hearings drop recordings unheard for over two weeks'(ES, assert) {
    const SC = ES.core.storeSchema, conf = {};
    for (let i = 0; i < SC.CONF_KEEP + 50; i++) conf['w' + i] = ['a'];
    const rec = SC.sanitizeRecord('learner', { v: 2, conf });
    assert.equal(Object.keys(rec.conf).length, SC.CONF_KEEP);
    assert.ok(!('w0' in rec.conf) && 'w' + (SC.CONF_KEEP + 49) in rec.conf, 'the oldest go');
    // the engine moves a word it notes again to the end: after a save (merge with the stored record) it stays
    const inc = JSON.parse(JSON.stringify(rec)), old = Object.keys(rec.conf)[0];
    delete inc.conf[old]; inc.conf[old] = ['b']; inc.conf.fresh = ['c'];
    const m = SC.sanitizeRecord('learner', SC.mergeLearner(rec, inc));
    assert.deepEqual(Object.keys(m.conf).slice(-2), [old, 'fresh'], 'written last, kept last');
    assert.equal(Object.keys(m.conf).length, SC.CONF_KEEP);
    const beds = SC.sanitizeRecord('learner', { v: 2, bedx: { a: { w: 100, c: ['1'], at: 1 }, b: { w: 97, c: ['1'], at: 1 }, c: { w: 98, c: ['1'], at: 1 } } }).bedx;
    assert.deepEqual(Object.keys(beds), ['a', 'c'], 'a recording last heard three weeks before the newest is dropped');
  },
  async 'RV11-code L7: a migration that throws keeps the record at its old version, unsaved; the player is told; export carries it; such an import is refused'(ES0, assert, env) {
    const { st, ES } = load(env, SAVE_100), M = ES.engine.migrate, orig = M.learner;
    M.learner = () => { throw new Error('a step that fails'); };
    await ES.core.store.init();
    const s = ES.core.store.status();
    assert.equal(s.saved, false, 'not saved');
    assert.equal(s.lastError, 'migrate', 'the reason the app shows in one line');
    assert.deepEqual(s.migrate, ['learner']);
    const lr = ES.core.store.get('learner'), lr1 = recOf(SAVE_100, 'learner');
    assert.equal(lr.v, 1, 'kept at its old version (never stamped v2)');
    for (const f of V1_LEARNER) if (lr1[f] !== undefined) assert.deepEqual(lr[f], lr1[f], 'learner.' + f + ' kept');
    for (const f of V2_MAPS) assert.ok(lr[f] && typeof lr[f] === 'object', 'learner.' + f + ' present for the app (in memory)');
    assert.equal(ES.core.store.get('log').v, SC3('log'), 'the other records migrate as usual');
    const raw = st.getItem('earshot.v1.learner');
    assert.equal(ES.core.store.set('learner', Object.assign(lr, { n: lr.n + 5 })), false, 'a write of it is refused');
    assert.equal(st.getItem('earshot.v1.learner'), raw, 'the stored original stays as it was');
    assert.equal(ES.core.store.get('learner').n, lr1.n + 5, 'the change lives in memory');
    assert.equal(ES.core.store.get('learner').v, 1);
    assert.equal(ES.core.store.update('profile', (p) => { p.nickname = 'x'; }), true, 'other records still save');
    assert.equal(ES.core.store.status().saved, false, 'and the line stays');
    const ex = ES.core.store.exportAll();
    assert.equal(ex.records.learner.v, 1, 'the export carries it at its old version');
    assert.equal(ex.records.learner.n, lr1.n + 5, 'with what the player did since');
    const res = ES.core.store.importAll(BACKUP_100);
    assert.equal(res.ok, false, 'an import this version cannot migrate is refused whole');
    assert.equal(res.error, 'migrate');
    M.learner = orig;
    // a version whose step works: the untouched original migrates
    const later = env.spawn({ storage: st });
    await later.ES.core.store.init();
    assert.equal(later.ES.core.store.get('learner').v, SC3('learner'));
    assert.deepEqual(later.ES.core.store.get('learner').v1days, daysOf(recOf(SAVE_100, 'log')));
    assert.ok(later.ES.core.store.status().saved);
  }
};
