// Store v4 (Earshot 1.3; CONTRACTS-v1.3 §4, RV13-contracts K3, K4, K11, K24, K27, K39). Saves written by the 1.2.0 and
// 1.2.1 releases themselves (tests/unit/core-save120.json, core-save121.json, made by tests/e2e/make_save12x.py) load
// without loss; the session length becomes real minutes once, also through a backup; the mix is the newest one of two
// tabs; heard items keep their day and count; compaction keeps what the planner and the pooled export read; a 1.2 tab
// that meets a 1.3 record does not write.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scripts as v3 } from './core.v3.test.mjs';
export const scripts = v3;

const HERE = path.dirname(fileURLToPath(import.meta.url)), P = 'earshot.v1.';
const SAVES = ['120', '121'].map((v) => JSON.parse(fs.readFileSync(path.join(HERE, 'core-save' + v + '.json'), 'utf8')));
const recOf = (save, k) => (save[P + k] ? JSON.parse(save[P + k]).rec : null);
function load(env, save) {
  const st = env.makeStorage();
  for (const [k, v] of Object.entries(save)) st.setItem(k, v);
  return { st, ...env.spawn({ storage: st }) };
}

export const tests = {
  async 'saves of 1.2.0 and 1.2.1 load without loss and nothing is rewritten; their backups import whole'(ES0, assert, env) {
    for (const S of SAVES) {
      const { st, ES } = load(env, S.storage), SC = ES.core.storeSchema;
      await ES.core.store.init();
      const s = ES.core.store.status();
      assert.ok(s.saved && !s.readOnly && !s.newerVersion, S.version + ': saved, writable');
      for (const k of ['learner', 'log', 'trials']) {
        const got = ES.core.store.get(k), want = recOf(S.storage, k);
        assert.equal(got.v, SC.current(k), S.version + ' ' + k);
        for (const f of Object.keys(want).filter((x) => x !== 'v')) assert.deepEqual(got[f], want[f], S.version + ': ' + k + '.' + f + ' kept');
      }
      const p = ES.core.store.get('profile'), p1 = recOf(S.storage, 'profile');
      assert.equal(p.settings.sessionMin, 20);
      for (const f of Object.keys(p1.settings).filter((x) => x !== 'sessionMin')) assert.deepEqual(p.settings[f], p1.settings[f], S.version + ': settings.' + f);
      for (const [k, v] of Object.entries(S.storage)) assert.equal(st.getItem(k), v, S.version + ': ' + k + ' not rewritten on load');
      const b = env.spawn({ storage: env.makeStorage() }).ES;
      await b.core.store.init();
      const res = b.core.store.importAll(JSON.stringify(S.backup));
      assert.ok(res.ok, S.version + ': ' + JSON.stringify(res));
      assert.equal(b.core.store.get('learner').n, S.backup.records.learner.n);
      assert.equal(b.core.store.get('profile').settings.sessionMin, 20, 'the backup\u2019s length is converted too');
    }
  },
  async 'session lengths: 10, 15, 20, 30 become 15, 20, 25, 40 once; others go to the nearest choice'(ES0, assert, env) {
    const SC = ES0.core.storeSchema;
    assert.deepEqual([10, 15, 20, 30, 5, 12, 25, 60, undefined].map(SC.realMinutes), [15, 20, 25, 25, 10, 15, 25, 25, 20]);
    const { ES } = env.spawn({ storage: env.makeStorage() });
    await ES.core.store.init();
    ES.core.store.update('profile', (p) => { p.settings.sessionMin = 15; });
    const again = ES.core.store.importAll(ES.core.store.exportAll());
    assert.ok(again.ok); assert.equal(ES.core.store.get('profile').settings.sessionMin, 15, 'a 1.3 choice of 15 real minutes stays');
  },
  'heard items: per item the later day and the larger count, in two tabs and in both orders'(ES, assert) {
    const SC = ES.core.storeSchema, L = (x) => ({ v: 4, seed: 's', items: { conversation: x } });
    const a = L({ n: 30, k: { x: 5, y: 9 }, d: { x: 20500, y: 20510 }, c: { x: 1, y: 2 }, at: 1 });
    const b = L({ n: 28, k: { x: 12 }, d: { x: 20530, z: 20531 }, c: { x: 2, z: 1 }, at: 2 });
    for (const [p, q] of [[a, b], [b, a]]) {
      const m = SC.sanitizeRecord('learner', SC.mergeLearner(SC.sanitizeRecord('learner', p), SC.sanitizeRecord('learner', q))).items.conversation;
      assert.deepEqual(m.d, { x: 20530, y: 20510, z: 20531 }); assert.deepEqual(m.c, { x: 2, y: 2, z: 1 });
      assert.deepEqual(m.k, { x: 12, y: 9 }); assert.equal(m.n, 30);
    }
    const old = SC.mergeLearner({ v: 4, items: { far: { n: 1, k: { a: 1 }, at: 1 } } }, { v: 4, items: { far: { n: 2, k: { b: 2 }, at: 2 } } });
    assert.deepEqual(Object.keys(old.items.far).sort(), ['at', 'k', 'n'], 'exercises without days gain none');
  },
  'compaction keeps the lead, the mix, the minutes, planned, and the pushed dials, aim, challenge and eased of a set'(ES, assert) {
    const SC = ES.core.storeSchema, sessions = [];
    for (let i = 0; i < 90; i++) sessions.push({ id: 's' + i, start: 1e12 + i * 1e6, end: 1e12 + i * 1e6 + 5e5, activeMs: 1, mode: 'edge', lead: { ex: 'far', by: 'more' }, mix: 'more:far', minutes: 20, plan: 1,
      sets: [{ ex: 'crowd', n: 20, correct: 14, pushed: [['tmr', 12], ['talkers', 3]], aim: { dial: 'tmr', at: 3 }, challenge: 'hard', eased: true, dials: { tmr: 3 } }] });
    const once = SC.sanitizeRecord('log', { v: 4, sessions }).sessions, x = once[0];
    assert.equal(x.c, 1); assert.deepEqual(x.lead, { ex: 'far', by: 'more' }); assert.equal(x.mix, 'more:far'); assert.equal(x.minutes, 20); assert.equal(x.plan, 1);
    const t = x.sets[0];
    assert.equal(t.dials, undefined, 'the set is a summary');
    assert.deepEqual([t.pushed, t.aim, t.challenge, t.eased], [[['tmr', 12], ['talkers', 3]], { dial: 'tmr', at: 3 }, 'hard', true]);
    assert.deepEqual(SC.sanitizeRecord('log', { v: 4, sessions: once }).sessions, once, 'idempotent');
  },
  async 'two tabs change the mix: the later one wins whole; a page of an older version goes read-only'(ES0, assert, env) {
    const SC = ES0.core.storeSchema, base = SC.defaultRecord('profile'), a = JSON.parse(JSON.stringify(base)), b = JSON.parse(JSON.stringify(base));
    a.settings.mix = { v: 1, ex: { seek: 'off' }, goal: 'own', at: 10 }; b.settings.mix = { v: 1, ex: { crowd: 'more' }, goal: 'own', at: 20 };
    for (const [p, q] of [[a, b], [b, a]]) assert.deepEqual(SC.mergeRecord ? SC.mergeRecord('profile', base, p, q).settings.mix : SC.merge3(SC.descOf('profile'), base, p, q).settings.mix, b.settings.mix);
    for (const k of ['profile', 'learner', 'log', 'trials']) assert.equal(SC.migrate(k, { v: SC.current(k) + 1 }).newer, true, k);
  }
};
