// ES.VERSION and save compatibility: a save that the 1.0.0 store wrote (fixture in core-saves.mjs, made by running the
// 1.0.0 core from the release commit for a simulated player) loads without loss; 1.0.0 backups import. Records whose
// schema 1.1 raised (learner, log, trials: store v2) are checked field by field in core.v2.test.mjs.
import { SAVE_100, BACKUP_100 } from './core-saves.mjs';
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/engine/migrate.js'];
const V2 = ['learner', 'log', 'trials'];

/** A 1.0 profile as store v4 reads it: the current version, the 1.2 surprise and scene-change settings and the 1.3 mix at their
    defaults, and the session length in real minutes. */
function plus12(ES, p) {
  const SC = ES.core.storeSchema, F = SC.descOf('profile').fields.settings.fields, o = JSON.parse(JSON.stringify(p));
  o.v = SC.current('profile');
  o.settings.surprise = SC.defaults(F.surprise); o.settings.changes = SC.defaults(F.changes);
  o.settings.mix = null; o.settings.sessionMin = SC.realMinutes(o.settings.sessionMin);
  return o;
}
const KEYS = Object.keys(SAVE_100).map((k) => k.replace('earshot.v1.', ''));
const recOf = (k) => JSON.parse(SAVE_100['earshot.v1.' + k]).rec;
function load(env) {
  const st = env.makeStorage();
  for (const [k, v] of Object.entries(SAVE_100)) st.setItem(k, v);
  return { st, ...env.spawn({ storage: st }) };
}

export const tests = {
  // 1.1 test builds say '1.1.0-dev' (lead, 2026-12-03), so their playtest reports are told apart from 1.0.1; the
  // release sets 1.1.0. Saves written by 1.0.0 and 1.0.1 still load (below and core.v2.test.mjs).
  'the app version is 1.2.1'(ES, assert) {
    assert.match(ES.VERSION, /^1\.2\.1(-dev)?$/);
  },
  'the 1.0.0 fixture: the profile takes one step (real minutes), the game none; learner, log and trials step up to the current store'(ES, assert) {
    for (const k of KEYS) {
      const m = ES.core.storeSchema.migrate(k, recOf(k));
      assert.equal(m.newer, false, k + ' is not from a newer version');
      if (V2.includes(k)) assert.equal(m.rec.v, ES.core.storeSchema.current(k), k + ' migrates to the current version (store v3 since 1.2)');
      else if (k === 'profile') { const want = recOf(k); want.settings.sessionMin = 20; assert.deepEqual(m.rec, want, 'the profile changes its session length only (15 is 20 real minutes, store v4)'); }
      else assert.deepEqual(m.rec, recOf(k), k + ' needs no migration');
    }
  },
  async 'a save written by 1.0.0 loads without loss, and nothing is rewritten on load'(ES0, assert, env) {
    const { st, ES } = load(env);
    const r = await ES.core.store.init();
    assert.deepEqual(r, { mode: 'persistent', reason: 'ok' });
    const s = ES.core.store.status();
    assert.equal(s.saved, true);
    assert.ok(!s.readOnly && !s.newerVersion, 'not read-only, not newer');
    for (const k of KEYS) {
      const got = ES.core.store.get(k), want = recOf(k);
      if (k === 'profile') { assert.deepEqual(plus12(ES, want), got, 'profile reads back as 1.0.0 wrote it, plus the 1.2 settings at their defaults'); continue; }
      if (!V2.includes(k)) { assert.deepEqual(got, want, k + ' reads back as 1.0.0 wrote it'); continue; }
      for (const f of Object.keys(want).filter((f) => f !== 'v' && f !== 'sessions')) assert.deepEqual(got[f], want[f], k + '.' + f + ' kept');
    }
    for (const [k, v] of Object.entries(SAVE_100)) assert.equal(st.getItem(k), v, k + ' is not rewritten on load');
  },
  async 'after loading, a change touches only its own field and record'(ES0, assert, env) {
    const { st, ES } = load(env);
    await ES.core.store.init();
    assert.equal(ES.core.store.update('profile', (p) => { p.settings.theme = 'light'; }), true);
    const want = plus12(ES, recOf('profile'));
    want.settings.theme = 'light';
    assert.deepEqual(JSON.parse(st.getItem('earshot.v1.profile')).rec, want);
    for (const k of KEYS.filter((x) => x !== 'profile')) assert.equal(st.getItem('earshot.v1.' + k), SAVE_100['earshot.v1.' + k], k + ' untouched');
  },
  async 'a 1.0.0 backup imports whole; an export from this build says its version'(ES0, assert, env) {
    const { ES } = env.spawn({ storage: env.makeStorage() });
    await ES.core.store.init();
    const res = ES.core.store.importAll(JSON.stringify(BACKUP_100));
    assert.equal(res.ok, true, JSON.stringify(res));
    for (const k of KEYS) assert.ok(res.imported.includes(k), k + ' imported');
    assert.equal(ES.core.store.get('log').sessions[0].id, 's-sim-1');
    assert.equal(ES.core.store.get('learner').dials['crowd.tmr'].m, -3.5);
    assert.equal(ES.core.store.get('profile').nickname, 'sim-player');
    const out = ES.core.store.exportAll();
    assert.equal(out.format, 'earshot-backup');
    assert.equal(out.fv, 1);
    assert.equal(out.appVersion, ES.VERSION);
  }
};
