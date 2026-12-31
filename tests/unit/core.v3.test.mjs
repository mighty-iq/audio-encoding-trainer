// Store v3 (Earshot 1.2; CONTRACTS-v1.2 §0 and §2.4; brief docs/dev/briefs/v1.2/shell12.md task 1). A save written by
// the 1.1.0 release itself (tests/unit/core-save110.json, made by tests/e2e/make_save110.py) loads without loss and
// gains the surprise and scene-change settings at their defaults (surprises off); its backup imports whole; a 1.2 record
// set round-trips through export and import; the new fields merge between two tabs by their rules (a conflict never
// turns surprises on or up); a 1.1 tab that meets a v3 record goes read-only; B-08's Lab and weekly caps.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/engine/migrate.js', 'js/game/migrate.js'];

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const S110 = JSON.parse(fs.readFileSync(path.join(HERE, 'core-save110.json'), 'utf8'));
const SAVE = S110.storage, BACKUP = S110.backup, P = 'earshot.v1.';
const recOf = (k) => SAVE[P + k] ? JSON.parse(SAVE[P + k]).rec : null;
const KINDS = ['siren', 'horn', 'alarm', 'impact', 'cheer', 'shout', 'callout', 'jump'];
const on = (keys) => Object.fromEntries(keys.map((k) => [k, true]));
function load(env, save) {
  const st = env.makeStorage();
  for (const [k, v] of Object.entries(save)) st.setItem(k, v);
  return { st, ...env.spawn({ storage: st }) };
}
/** A 1.2 player's records: surprises on, a pressure run, a Wild Night, a surprise set in the log. */
function records12(ES) {
  const SC = ES.core.storeSchema, p = SC.defaultRecord('profile');
  Object.assign(p.settings.surprise, { mode: 'soft', at: 1797000000000, myCall: 'Juniper', sampleAt: 1797000000000, briefedAt: 1797000001000,
    unlocked: { crowds: 'Thu Dec 10 2026' }, stops: [1797000500000] });
  p.settings.surprise.kinds.siren = false; p.settings.changes.walk = false;
  return {
    profile: p,
    pressure: { v: 1, goal: { ex: 'crowd', target: 0.7, at: 1797000000000 }, runs: [{ id: 'pr1', at: 1797000600000, day: 'Thu Dec 10 2026', ex: 'crowd', target: 0.7, got: 13, n: 18, pass: true, counted: true }] },
    wild: { v: 1, weeks: { '2026-W50': { at: 1797000700000, n: 24, correct: 17, ev: 9 } } },
    log: { v: 3, sessions: [{ id: 's12', start: 1797000000000, end: 1797000900000, activeMs: 600000, mode: 'edge', answered: 20,
      sets: [{ ex: 'crowd', n: 20, correct: 14, heard: 0, surprise: 'soft', ev: { rung: 2, name: 'sudden', rate: 0.4, n: 6, tags: { during: [3, 6], after: [5, 7], clear: [6, 7] },
        act: { again: true, lean: false }, notice: { own: 1, hit: 1, fa: 0 }, tense: [2, 1] } }] }] }
  };
}

export const tests = {
  'v3 defaults: surprises off for a new player, every kind on, scene changes on; versions as the contract says'(ES, assert) {
    const SC = ES.core.storeSchema, p = SC.defaultRecord('profile');
    assert.equal(p.v, SC.current('profile'));
    assert.deepEqual(p.settings.surprise, { mode: 'off', at: 0, kinds: on(KINDS), myCall: '', sampleAt: 0, briefedAt: 0, unlocked: {}, stops: [] });
    assert.deepEqual(p.settings.changes, on(['swell', 'join', 'walk']));
    assert.deepEqual(SC.V3.SURPRISE_KINDS, KINDS, 'the kinds of CONTRACTS-v1.2 §2.4');
    assert.equal(SC.defaultRecord('pressure').v, 1); assert.deepEqual(SC.defaultRecord('pressure').runs, []);
    assert.equal(SC.defaultRecord('wild').v, 1); assert.deepEqual(SC.defaultRecord('wild').weeks, {});
    assert.ok(ES.core.store.EXPORT_KEYS.includes('pressure') && ES.core.store.EXPORT_KEYS.includes('wild'), 'the new records are exported');
    const bad = SC.sanitizeRecord('profile', { settings: { surprise: { mode: 'loud', kinds: { siren: 'yes' } } } });
    assert.equal(bad.settings.surprise.mode, 'off', 'an unknown mode reads as off');
    assert.equal(bad.settings.surprise.kinds.siren, true);
  },
  async 'a 1.1.0 save loads without loss: every field as 1.1.0 wrote it, the 1.2 settings at their defaults, nothing rewritten'(ES0, assert, env) {
    assert.equal(S110.version, '1.1.0');
    const { st, ES } = load(env, SAVE), SC = ES.core.storeSchema;
    assert.deepEqual(await ES.core.store.init(), { mode: 'persistent', reason: 'ok' });
    const s = ES.core.store.status();
    assert.ok(s.saved && !s.readOnly && !s.newerVersion, 'saved, writable');
    for (const k of Object.keys(SAVE).map((x) => x.slice(P.length))) {
      const got = ES.core.store.get(k), want = recOf(k);
      assert.equal(got.v, SC.current(k), k + ' at the current version');
      for (const f of Object.keys(want).filter((f) => f !== 'v')) {
        if (k === 'profile' && f === 'settings') continue;
        assert.deepEqual(got[f], want[f], k + '.' + f + ' kept');
      }
    }
    const p = ES.core.store.get('profile'), p1 = recOf('profile');
    assert.equal(p1.settings.sessionMin, 15); assert.equal(p.settings.sessionMin, 20, 'its 15 minutes keep their length under the real name (store v4)');
    for (const f of Object.keys(p1.settings).filter((x) => x !== 'sessionMin')) assert.deepEqual(p.settings[f], p1.settings[f], 'settings.' + f + ' kept');
    assert.equal(p.settings.answerTap, true, 'a 1.1 field the schema does not declare passes through');
    assert.equal(p.settings.surprise.mode, 'off', 'surprises off for an existing player');
    assert.deepEqual(p.settings.surprise.kinds, on(KINDS));
    assert.ok(ES.core.store.get('trials').rows.length > 0 && ES.core.store.get('log').sessions[0].sets.length === 3, 'the session and its rows');
    for (const [k, v] of Object.entries(SAVE)) assert.equal(st.getItem(k), v, k + ' is not rewritten on load');
  },
  async 'the first write stores the current versions and keeps every 1.1 field'(ES0, assert, env) {
    const { st, ES } = load(env, SAVE);
    await ES.core.store.init();
    assert.equal(ES.core.store.update('profile', (p) => { p.settings.surprise.mode = 'soft'; p.settings.surprise.at = 5; }), true);
    assert.equal(ES.core.store.update('trials', (r) => { r.rows.push([Date.now(), 'crowd', 'tmr', 1, 1, 1, 0]); }), true);
    const pr = JSON.parse(st.getItem(P + 'profile')).rec, tr = JSON.parse(st.getItem(P + 'trials')).rec;
    assert.equal(pr.v, ES.core.storeSchema.current('profile')); assert.equal(tr.v, ES.core.storeSchema.current('trials'));
    assert.equal(pr.settings.surprise.mode, 'soft');
    assert.equal(pr.nickname, recOf('profile').nickname);
    assert.deepEqual(tr.rows.slice(0, -1), recOf('trials').rows, 'the 1.1 rows as they were (a column they lack reads as null)');
    assert.equal(st.getItem(P + 'game'), SAVE[P + 'game'], 'game untouched');
  },
  async 'a 1.1.0 backup imports whole; a 1.2 record set round-trips through export and import'(ES0, assert, env) {
    const a = env.spawn({ storage: env.makeStorage() }).ES;
    await a.core.store.init();
    const res = a.core.store.importAll(JSON.stringify(BACKUP));
    assert.equal(res.ok, true, JSON.stringify(res));
    for (const k of Object.keys(BACKUP.records)) assert.ok(res.imported.includes(k), k + ' imported');
    assert.equal(a.core.store.get('profile').settings.surprise.mode, 'off');
    assert.equal(a.core.store.get('learner').n, BACKUP.records.learner.n);
    const recs = records12(a);
    for (const [k, r] of Object.entries(recs)) assert.equal(a.core.store.set(k, r), true, k);
    const out = a.core.store.exportAll();
    assert.equal(out.appVersion, a.VERSION);
    for (const k of ['pressure', 'wild']) assert.deepEqual(out.records[k], a.core.store.get(k), k + ' in the export');
    const b = env.spawn({ storage: env.makeStorage() }).ES;
    await b.core.store.init();
    const r2 = b.core.store.importAll(JSON.stringify(out));
    assert.equal(r2.ok, true, JSON.stringify(r2));
    for (const k of a.core.store.EXPORT_KEYS) assert.deepEqual(b.core.store.get(k), a.core.store.get(k), k + ' round-trips');
    assert.deepEqual(b.core.store.get('profile').settings.surprise, recs.profile.settings.surprise);
    assert.deepEqual(b.core.store.get('log').sessions.find((x) => x.id === 's12').sets[0].ev, recs.log.sessions[0].sets[0].ev);
  },
  async 'two tabs: the new fields merge by their rules; the mode the player chose last wins, a tie goes to the milder'(ES0, assert, env) {
    const shared = env.sharedStorage();
    const A = env.spawn({ storage: shared }).ES, B = env.spawn({ storage: shared }).ES;
    await A.core.store.init(); await B.core.store.init();
    const staleP = B.core.store.get('profile'), staleR = B.core.store.get('pressure'), staleW = B.core.store.get('wild');
    A.core.store.update('profile', (p) => { Object.assign(p.settings.surprise, { mode: 'full', at: 200, myCall: 'Juniper' }); p.settings.surprise.unlocked.crowds = 'Fri Dec 11 2026'; p.settings.surprise.stops = [30]; });
    A.core.store.update('pressure', (r) => { r.runs.push({ id: 'a1', at: 100, day: 'Thu Dec 10 2026', ex: 'crowd', n: 18, got: 12 }); });
    A.core.store.update('wild', (r) => { r.weeks['2026-W50'] = { at: 300, n: 10, correct: 6 }; });
    Object.assign(staleP.settings.surprise, { mode: 'soft', at: 150 });
    staleP.settings.surprise.kinds.horn = false; staleP.settings.surprise.unlocked.crowds = 'Thu Dec 10 2026'; staleP.settings.surprise.stops = [20, 30];
    staleP.settings.changes.walk = false;
    staleR.runs.push({ id: 'b1', at: 110, day: 'Thu Dec 10 2026', ex: 'far', n: 16, got: 9 });
    staleW.weeks['2026-W50'] = { at: 250, n: 14, correct: 9 };
    assert.equal(B.core.store.set('profile', staleP), true);
    assert.equal(B.core.store.set('pressure', staleR), true);
    assert.equal(B.core.store.set('wild', staleW), true);
    const sp = JSON.parse(shared.map.get(P + 'profile')).rec.settings;
    assert.equal(sp.surprise.mode, 'full', 'full chosen at 200 in one tab, soft at 150 in the other: the later choice');
    assert.equal(sp.surprise.at, 200);
    assert.equal(sp.surprise.myCall, 'Juniper', 'a field only one tab changed keeps that change');
    assert.equal(sp.surprise.kinds.horn, false, 'a kind switched off in either tab stays off');
    assert.equal(sp.surprise.kinds.siren, true);
    assert.equal(sp.surprise.unlocked.crowds, 'Thu Dec 10 2026', 'the earlier day a family opened');
    assert.deepEqual(sp.surprise.stops, [20, 30], 'stop times joined');
    assert.equal(sp.changes.walk, false);
    assert.deepEqual(JSON.parse(shared.map.get(P + 'pressure')).rec.runs.map((x) => x.id), ['a1', 'b1'], 'pressure runs joined by id, by time');
    assert.equal(JSON.parse(shared.map.get(P + 'wild')).rec.weeks['2026-W50'].n, 14, 'the fuller Wild Night of a week');
    shared.flush();
    assert.equal(A.core.store.peek('profile').settings.surprise.kinds.horn, false, 'the other tab is told');
    const SC = A.core.storeSchema, F = SC.descOf('profile').fields.settings.fields.surprise;
    assert.equal(SC.merge3(F, undefined, { mode: 'off', at: 7 }, { mode: 'full', at: 7 }, {}).mode, 'off', 'a tie: off over full');
    assert.equal(SC.merge3(F, undefined, { mode: 'soft', at: 7 }, { mode: 'full', at: 7 }, {}).mode, 'soft', 'a tie: soft over full');
    assert.equal(SC.merge3(F, undefined, { mode: 'full', at: 9 }, { mode: 'off', at: 12 }, {}).mode, 'off', 'switched off later: off');
    assert.equal(SC.merge3(F, { mode: 'off' }, { mode: 'off' }, { mode: 'full', at: 3 }, {}).mode, 'full', 'one tab opted in: kept');
    assert.equal(SC.merge3(F, undefined, { mode: 'off', at: 0 }, { mode: 'soft', at: 5 }, {}).mode, 'soft', 'a backup restores its choice onto a fresh device');
  },
  async 'a 1.1 tab (the 1.1.0 store from the release commit) that meets v3 records goes read-only and writes nothing'(ES0, assert, env) {
    const dir = path.join(ROOT, 'tests', 'out', 'rel110core');
    const files = ['ns.js', 'util.js', 'rng.js', 'store-schema.js', 'store-merge.js', 'store.js'];
    fs.mkdirSync(path.join(dir, 'js', 'core'), { recursive: true });
    for (const f of files) fs.writeFileSync(path.join(dir, 'js', 'core', f), execFileSync('git', ['show', '94a6df8:js/core/' + f], { cwd: ROOT }));
    const st = env.makeStorage();
    const now = env.spawn({ storage: st }).ES;
    await now.core.store.init();
    now.core.store.update('profile', (p) => { p.settings.surprise.mode = 'soft'; });
    const raw = st.getItem(P + 'profile');
    const old = env.spawn({ storage: st, scripts: files.map((f) => 'tests/out/rel110core/js/core/' + f) }).ES;
    assert.equal(old.VERSION, '1.1.0');
    await old.core.store.init();
    assert.equal(old.core.store.status().readOnly, true, 'read-only');
    assert.equal(old.core.store.status().newerVersion, true);
    old.core.store.update('profile', (p) => { p.settings.theme = 'dark'; });
    assert.equal(st.getItem(P + 'profile'), raw, 'the 1.2 profile is not written over');
  },
  'B-08: older Lab runs are slimmed to their item codes, baselines and every estimate kept; weekly entries and Wild Nights capped'(ES, assert) {
    const SC = ES.core.storeSchema, V3 = SC.V3, runs = [];
    for (let i = 0; i < 700; i++) {
      runs.push({ id: 'run-' + i, probe: ['matrix', 'digits', 'twovoices', 'rooms'][i % 4], at: 1790000000000 + i * 3600000, practice: false,
        kind: i < 4 ? 'baseline' : 'weekly', unit: 'dB', form: 'B', est: { m: -6 + i / 100, s: 0.9 }, n: 20,
        trials: Array.from({ length: 20 }, (_, k) => [k, -6 + (k % 5), 4, 5, 0, 1830 + k, 3200 + k, 1000 + i * 20 + k, 1, null]) });
    }
    const out = SC.sanitizeRecord('lab', { v: 1, runs }).runs, size = JSON.stringify(out).length;
    assert.ok(size <= V3.LAB_MAX_CHARS, 'within the Lab share: ' + size);
    assert.ok(out.length >= 650, 'runs kept: ' + out.length);
    assert.deepEqual(out.slice(0, 4).map((r) => r.trials.length), [20, 20, 20, 20], 'baselines whole');
    const last = out[out.length - 1], slim = out.find((r) => r.slim);
    assert.equal(last.trials.length, 20, 'the newest runs whole');
    assert.ok(slim && slim.trials.length === 0 && slim.codes.length === 20 && slim.est && typeof slim.est.m === 'number', 'a slimmed run keeps its codes and estimate');
    assert.deepEqual(SC.sanitizeRecord('lab', { v: 1, runs: out }).runs, out, 'idempotent');
    const weekly = {};
    for (let w = 0; w < 150; w++) weekly[(2026 + Math.floor(w / 52)) + '-W' + String(1 + (w % 52)).padStart(2, '0')] = { v: 1, done: 4, at: w };
    const g = SC.sanitizeRecord('game', { v: 1, weekly }).weekly, ks = Object.keys(g).sort();
    assert.equal(ks.length, V3.WEEKLY_KEEP);
    assert.equal(ks[ks.length - 1], '2028-W46', 'the newest weeks stay');
    const weeks = {};
    for (let w = 0; w < 200; w++) weeks['w' + w] = { at: w, n: 20 };
    assert.equal(Object.keys(SC.sanitizeRecord('wild', { v: 1, weeks }).weeks).length, V3.WILD_WEEKS);
    assert.ok(!('w0' in SC.sanitizeRecord('wild', { v: 1, weeks }).weeks), 'the oldest Wild Nights go first');
  },
  'log v3: a compacted older session keeps the 1.2 set fields'(ES, assert) {
    const SC = ES.core.storeSchema, set = records12(ES).log.sessions[0].sets[0], sessions = [];
    for (let i = 0; i < SC.KEEP_FULL + 20; i++) sessions.push({ id: 's' + i, start: i * 1000, end: i * 1000 + 500, mode: 'edge', sets: [Object.assign({ end: { tmr: 1 }, foci: [] }, set, { ex: i % 2 ? 'crowd' : 'far' })] });
    const out = SC.sanitizeRecord('log', { v: 3, sessions }).sessions, old = out[0];
    assert.equal(old.c, 1, 'compacted');
    for (const k of ['ev', 'surprise']) assert.deepEqual(old.sets[0][k], set[k], k + ' kept');
    assert.equal(old.sets[0].end, undefined, 'the rest summarised as before');
  }
};
