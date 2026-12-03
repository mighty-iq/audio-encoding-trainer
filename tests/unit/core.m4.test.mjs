// Store rules for the engine's 1.1 follow-ups and M4 (requests 2026-12-03 17:59 and 18:29 UTC; brief m4-ui): the
// learner's bedx, fmt, fa and ep maps keep the newer write per key, rt keeps the longer list, conf the incoming side,
// d0 the earlier day; profile.settings.answerTap ("Answer by tapping") is a switch that defaults to off.
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/engine/migrate.js'];

export const tests = {
  'learner M4 maps merge per key when a tab saves over another'(ES, assert) {
    const SC = ES.core.storeSchema;
    const cur = { v: 2, n: 50, d0: 'Mon Nov 30 2026',
      bedx: { 'bed-cafe': { w: 2900, c: ['1', '', ''], at: 300 }, 'bed-hall': { w: 2900, c: ['3', '', ''], at: 100 } },
      fmt: { crowd: { s: 1, d: 0, k: 2, at: 500 } }, rt: { crowd: [700, 800, 900] }, fa: { crowd: { n: 3, fa: 1, at: 400 } },
      ep: { crowd: { n: 10, masker: 4, at: 100 } }, conf: { boat: ['coat'] } };
    const inc = { v: 2, n: 52, d0: 'Tue Dec 01 2026',
      bedx: { 'bed-cafe': { w: 2900, c: ['2', '', ''], at: 200 }, 'bed-hall': { w: 2900, c: ['4', '', ''], at: 200 }, 'bed-street': { w: 2900, c: ['1'], at: 50 } },
      fmt: { crowd: { s: 0, d: 0, k: 0, at: 100 }, far: { s: 1, at: 50 } }, rt: { crowd: [650] }, fa: { crowd: { n: 4, fa: 2, at: 450 } },
      ep: { crowd: { n: 12, masker: 5, at: 200 } }, conf: { boat: ['goat', 'coat'] } };
    const m = SC.mergeLearner(cur, inc);
    assert.equal(m.bedx['bed-cafe'].c[0], '1', 'bedx: the newer write per bed');
    assert.equal(m.bedx['bed-hall'].c[0], '4');
    assert.ok(m.bedx['bed-street'], 'bedx: a bed only one side has stays');
    assert.equal(m.fmt.crowd.at, 500, 'fmt: the newer write per context');
    assert.ok(m.fmt.far, 'fmt: the other context stays');
    assert.deepEqual(m.rt.crowd, [700, 800, 900], 'rt: the longer list');
    assert.equal(m.fa.crowd.n, 4, 'fa: the newer write');
    assert.equal(m.ep.crowd.n, 12, 'ep: the newer write');
    assert.deepEqual(m.conf.boat, ['goat', 'coat'], 'conf: the incoming side');
    assert.equal(m.d0, 'Mon Nov 30 2026', 'd0: the earlier day');
    assert.equal(SC.mergeLearner({ v: 2, n: 1 }, { v: 2, n: 1, d0: 'Tue Dec 01 2026' }).d0, 'Tue Dec 01 2026', 'd0: one side');
    assert.equal(SC.mergeLearner({ v: 2, n: 1, d0: 'Tue Dec 01 2026' }, { v: 2, n: 1 }).d0, 'Tue Dec 01 2026', 'd0: kept when the save lacks it');
  },
  'learner M4 maps in the three-way merge (both tabs changed them)'(ES, assert) {
    const SC = ES.core.storeSchema;
    const base = { v: 2, rt: { crowd: [700] }, fa: { crowd: { n: 1, fa: 0, at: 10 } }, d0: '' };
    const ours = { v: 2, rt: { crowd: [700, 710] }, fa: { crowd: { n: 2, fa: 0, at: 20 } }, d0: 'Wed Dec 02 2026' };
    const theirs = { v: 2, rt: { crowd: [700, 720, 730] }, fa: { crowd: { n: 2, fa: 1, at: 30 } }, d0: 'Tue Dec 01 2026' };
    const r = SC.mergeRecord('learner', base, ours, theirs, { oursNewer: true });
    assert.deepEqual(r.rt.crowd, [700, 720, 730], 'rt: the longer list');
    assert.equal(r.fa.crowd.at, 30, 'fa: the newer write');
    assert.equal(r.d0, 'Tue Dec 01 2026', 'd0: the earlier day');
  },
  'learner trace (Seek Trace, D8): the newer record per game wins in both merges; compacted log entries keep the board count'(ES, assert) {
    const SC = ES.core.storeSchema;
    const a = { v: 1, at: 500, ceil: 3, n: 9 }, b = { v: 1, at: 400, ceil: 5, n: 8 };
    assert.deepEqual(SC.mergeLearner({ v: 2, n: 1, trace: { seek: a } }, { v: 2, n: 1, trace: { seek: b } }).trace.seek, a, 'two-way: the newer at');
    assert.deepEqual(SC.mergeLearner({ v: 2, n: 1, trace: { seek: b } }, { v: 2, n: 1 }).trace.seek, b, 'kept when the save lacks it');
    const r = SC.mergeRecord('learner', { v: 2, trace: { seek: { v: 1, at: 100 } } }, { v: 2, trace: { seek: b } }, { v: 2, trace: { seek: a } }, { oursNewer: true });
    assert.deepEqual(r.trace.seek, a, 'three-way: the newer at, though ours is newer as a write');
    const sessions = Array.from({ length: SC.KEEP_FULL + 1 }, (_, i) => ({ id: 's' + i, start: i + 1, end: i + 2, activeMs: 1, mode: 'edge',
      sets: [{ ex: 'seek', n: 6, correct: 4, idx: 0, focus: 'snr', end: { snr: 2 }, trace: { b: 4, f: 3, err: 1.2, st: { v: 1, at: 9 } } }] }));
    const c = SC.compactLog(sessions);
    assert.equal(c[0].c, 1, 'the oldest session is compacted');
    assert.deepEqual(c[0].sets[0].trace, { b: 4 }, 'a compacted Seek set keeps how many of its trials were Trace boards');
    assert.equal(c[c.length - 1].sets[0].trace.err, 1.2, 'a recent session keeps the whole entry');
  },
  'profile.settings.answerTap: absent in older profiles (read as off), kept as set, and an old profile reads back unchanged'(ES, assert) {
    const SC = ES.core.storeSchema;
    const def = SC.sanitizeRecord('profile', { v: 1, settings: { theme: 'dark' } });
    assert.equal(def.settings.answerTap, undefined, 'no default is added to a profile that never set it');
    const on = SC.sanitizeRecord('profile', { v: 1, settings: { answerTap: true } });
    assert.equal(on.settings.answerTap, true);
    const m = SC.mergeRecord('profile', { v: 1, settings: {} }, { v: 1, settings: { answerTap: true } }, { v: 1, settings: { theme: 'light' } }, { oursNewer: false });
    assert.equal(m.settings.answerTap, true, 'a switch set in one tab survives the other tab\u2019s save');
    assert.equal(m.settings.theme, 'light');
  },
  'learner items (A3, fix-2): per exercise the larger count, per item the later hearing, in both merges'(ES, assert) {
    const SC = ES.core.storeSchema;
    const a = { n: 10, k: { ab1: 3, cd2: 9 }, at: 500 }, b = { n: 12, k: { ab1: 7, ef3: 12 }, at: 400 };
    const m = SC.mergeLearner({ v: 2, n: 1, items: { far: a } }, { v: 2, n: 1, items: { far: b, echo: { n: 2, k: { x1: 2 }, at: 1 } } });
    assert.deepEqual(m.items.far, { n: 12, k: { ab1: 7, cd2: 9, ef3: 12 }, at: 500 }, 'two-way: counts and hearings by the larger value');
    assert.ok(m.items.echo, 'the other exercise stays');
    assert.deepEqual(SC.mergeLearner({ v: 2, n: 1, items: { far: a } }, { v: 2, n: 1 }).items.far, a, 'kept when the save lacks it');
    const r = SC.mergeRecord('learner', { v: 2, items: { far: { n: 5, k: { ab1: 3 }, at: 1 } } }, { v: 2, items: { far: a } }, { v: 2, items: { far: b } }, { oursNewer: true });
    assert.deepEqual(r.items.far, { n: 12, k: { ab1: 7, cd2: 9, ef3: 12 }, at: 500 }, 'three-way: the same');
  }
};
