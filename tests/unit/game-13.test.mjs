// Game layer 1.3 (CONTRACTS-v1.3 §2.4, K7, K14, K15, K16, K19, K42; plan S1, S3, S4, S5, S9, X6, C-15): the ladders and their
// words, a harder rung carries the easier ones, the next and the nearest rung, what a set held, what an exercise has shown,
// "Hear the difference", the news after a set, the high points, the update card, and records of 1.2.1: no level falls, no
// field is lost, through an update, an import in both directions and two tabs. The rule itself is measured in
// game-rungs.test.mjs. Run: node tests/unit/run.mjs game-13
import fs from 'node:fs';
import path from 'node:path';
import { spawnGame, logTrials } from './game-env.mjs';
import { ROOT } from './game-load.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000, T0 = Date.UTC(2026, 11, 1, 18);
const SAVE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'unit', 'game-save121.json'), 'utf8'));
const copy = (x) => JSON.parse(JSON.stringify(x));
const lad = (ES, ex, dial) => ES.game.milestones.laddersOf(ex).find((l) => l.dial === dial);
const rung = (ex, dial, at, c) => ({ kind: 'rung', ex, dial, rung: ex + '.' + dial + '@' + at, at: c, c });
/** The level as 1.2.1 counted it: one for every counted mark. */
const old = (g) => Object.values(g.marks).filter((m) => m && typeof m.c === 'number' && ['rung', 'venue', 'encore', 'trace'].includes(m.kind)).length;
function store121(env, p, extra) {
  const storage = env.makeStorage(), put = (k, rec) => storage.setItem('earshot.v1.' + k, JSON.stringify({ rev: 1, at: T0, by: 't', rec }));
  put('game', p.game); put('log', p.log);
  Object.keys(extra || {}).forEach((k) => put(k, extra[k]));
  return storage;
}

export const tests = {
  // ---- ladders and words
  'S3, K14: a ladder has a rung at every step the app plays; every rung of 1.2.1 is one of them; none lies past what is played'(ES, assert) {
    const M = ES.game.milestones, all = M.all(), ids = new Set(all.map((r) => r.id)), L = ES.engine.limits;
    assert.equal(all.length, 193, 'rungs with the fixture data (191 with the shipped sounds: no single words for Voices)');
    assert.equal(ids.size, all.length);
    // the rungs of 1.2.1 (its ladders, js/game/milestones.js at 72c75dc) that this build can deliver
    const was = { 'crowd.tmr': [9, 6, 3, 0], 'crowd.similar': [1, 2, 3], 'far.dist': [2, 3, 5, 7, 9], 'far.noise': [15, 9, 6, 3], 'echo.snr': [15, 10, 5, 0, -5], 'conversation.snr': [15, 10, 5], 'seek.snr': [9, 6, 3, 0], 'voices.cast': [1, 2, 3, 4] };
    Object.keys(was).forEach((k) => was[k].forEach((at) => assert.ok(ids.has(k + '@' + at), k + '@' + at)));
    all.forEach((r) => {
      const d = ES.engine.dialDef(r.ex, r.dial), hard = L.hardAny(r.ex, r.dial);
      assert.ok(r.at >= d.min && r.at <= d.max, r.id);
      if (hard !== null) assert.ok(d.dir * (r.at - hard) <= 1e-9, r.id + ' is played');
      if (typeof d.stressFrom === 'number') assert.ok(r.at < d.stressFrom, r.id + ' is no stress step');
      assert.ok(!Object.is(r.at, -0) && !/@-0$/.test(r.id), r.id);
      assert.ok(r.name && r.text && !/undefined|NaN|\bSNR\b|TMR|RT60/.test(r.name + r.text), r.id + ': ' + r.name + ' / ' + r.text);
      assert.ok(/about 7 times in 10\.$/.test(r.text), r.id);
    });
    // easiest first, evenly spaced
    M.ladders().forEach((l) => { const d = ES.engine.dialDef(l.ex, l.dial); l.rungs.forEach((r, i) => { if (i) assert.ok(d.dir * (r.at - l.rungs[i - 1].at) > 0, r.id); }); });
    ES.engine.exercises.forEach((ex) => assert.ok(M.laddersOf(ex).length, ex + ' has ladders'));
  },
  'S3: a harder rung carries the easier ones, each once, since the first time it was shown; marks off the ladder still count'(ES, assert) {
    const MK = ES.game.marks, r = ES.game.migrate.blank(), at = lad(ES, 'far', 'dist').rungs.map((x) => x.at);
    r.marks['r:far.dist@5'] = rung('far', 'dist', 5, 200);
    r.marks['r:far.dist@3'] = rung('far', 'dist', 3, 100);
    const t = MK.tally(r), when = {}; t.forEach((x) => { when[x.id] = x.c; });
    assert.deepEqual(t.map((x) => x.at).sort((a, b) => a - b), at.filter((x) => x <= 5));
    assert.equal(when['r:far.dist@2'], 100, 'carried by the rung at 3 m, first shown then'); assert.equal(when['r:far.dist@4'], 200);
    assert.equal(MK.level(r, T0).level, at.filter((x) => x <= 5).length); assert.equal(MK.levelAt(r, 150), at.filter((x) => x <= 3).length);
    r.marks['r:far.dist@5.5'] = rung('far', 'dist', 5.5, 300); r.marks['r:old.dial@1'] = rung('old', 'dial', 1, 5);
    assert.equal(MK.level(r, T0).level, at.filter((x) => x <= 5).length + 2, 'a rung no ladder of this build has counts for itself');
    // Trace ceilings: 0 dB carries 3 and 6
    const s = ES.game.migrate.blank(); s.marks['t:seek@0'] = { kind: 'trace', ex: 'seek', ceil: 0, c: 9 };
    assert.deepEqual(MK.tally(s).map((x) => x.id).sort(), ['t:seek@0', 't:seek@3', 't:seek@6']);
    // broken entries count for nothing and break nothing
    const b = ES.game.migrate.blank(); b.marks = { a: null, b: 5, c: { kind: 'rung' }, d: { kind: 'rung', c: 'x' }, e: { kind: 'rung', c: 5 }, f: { kind: 'venue', c: 7 } };
    assert.equal(MK.level(b, T0).level, 2);
    assert.ok(MK.confirmed(b).every((m) => typeof m.name === 'string'));
  },
  'S3: a rung asks for 99.5 % certainty in an exercise\u2019s first two weeks and for 99.9 % after them; what was shown stays'(ES, assert) {
    const MK = ES.game.marks, r = ES.game.migrate.blank(), z = 2.8;                       // a reading 2.8 SDs past the rung at 15 dB
    r.gbuf.far = [[1, 'far', { noise: 0 }, 'noise', [], {}, 0.25, 1, 2]]; r.west.far = { at: 2, d: { 'far.noise': { m: 15 - z, s: 1, n: 60 } } };
    r.start.far = { at: T0, last: T0 };
    const late = copy(r), got = MK.check(r, 'far', 'far', T0 + 13 * DAY).map((m) => m.id);
    assert.ok(got.includes('r:far.noise@15')); assert.equal(MK.level(r, T0 + 60 * DAY).level, got.length);
    assert.ok(!MK.check(late, 'far', 'far', T0 + 14 * DAY).map((m) => m.id).includes('r:far.noise@15'));
    late.west.far.d['far.noise'].m = 15 - 3.1; assert.ok(MK.check(late, 'far', 'far', T0 + 15 * DAY).map((m) => m.id).includes('r:far.noise@15'));
    assert.deepEqual([MK.boundPct(MK.P.zw), MK.boundPct(MK.P.zLate)], [99.5, 99.9]); assert.ok(/99\.5 % certainty, or 99\.9 % once .* 2 weeks/.test(MK.ruleText()), MK.ruleText());
  },
  'S7: ladders name each rung with the time it was shown, where the reading stands, and the next one; the bar runs from the rung before'(ES, assert) {
    const MK = ES.game.marks, r = ES.game.migrate.blank(), l0 = lad(ES, 'far', 'noise');
    assert.equal(MK.next('far', { rec: r }), null, 'an exercise not trained has no next rung');
    r.start.far = { at: 1, last: 1 };
    const n0 = MK.next('far', { rec: r });
    assert.equal(n0.id, lad(ES, 'far', 'dist').rungs[0].id, 'trained, nothing read yet: the first rung of the main dial'); assert.equal(n0.frac, 0);
    r.gbuf.far = [[1, 'far', { noise: 0 }, 'noise', [], {}, 0.25, 1, 2]];
    r.west.far = { at: 2, d: { 'far.noise': { m: 16.5 - MK.P.zLate, s: 1, n: 60 } } };
    r.marks['r:far.noise@18'] = rung('far', 'noise', 18, 7);
    const l = MK.ladders('far', r).find((x) => x.dial === 'noise');
    assert.equal(l.now, 16.5); assert.equal(l.n, 60); assert.equal(l.next.at, 15);
    assert.deepEqual(l.rungs.filter((x) => x.shown).map((x) => x.at), l0.rungs.map((x) => x.at).filter((x) => x >= 18)); assert.ok(l.rungs.filter((x) => x.shown).every((x) => x.shown === 7));
    const aim0 = ES.engine.planner.aim; ES.engine.planner.aim = null;
    let n; try { n = MK.next('far', { rec: r }); } finally { ES.engine.planner.aim = aim0; }
    assert.equal(n.id, 'far.noise@15'); assert.equal(n.frac, 0.5, 'half way from 18 dB to 15 dB'); assert.equal(n.words, 'Speech only 15 dB above the noise');
    assert.deepEqual([n.aim.ok, n.aim.why, n.aim.set], [false, 'engine', null], 'without the planner\u2019s Aim the rung says why');
    assert.ok(MK.whyText('engine') && MK.whyText('hard').includes('55 %') && MK.whyText(null) === '');
  },
  'S4: the nearest rungs come from the exercises that are on; the planner says whether a rung can be aimed at'(ES, assert) {
    const MK = ES.game.marks, r = ES.game.migrate.blank(), E = ES.engine, K = ES.game.core, rec0 = K.rec, P0 = E.planner.aim, X0 = E.mix;
    [['far', 'noise', 16.5], ['crowd', 'tmr', 6.3], ['echo', 'snr', 11]].forEach(([ex, dial, careful]) => {
      r.start[ex] = { at: 1, last: 1 }; r.gbuf[ex] = [[1, ex, { [dial]: -9 }, dial, [], {}, 0.25, 1, 2]];
      r.west[ex] = { at: 2, d: { [ex + '.' + dial]: { m: careful - MK.P.zLate, s: 1, n: 60 } } };
    });
    r.marks['r:far.noise@18'] = rung('far', 'noise', 18, 7); r.marks['r:crowd.tmr@7.5'] = rung('crowd', 'tmr', 7.5, 7); r.marks['r:echo.snr@15'] = rung('echo', 'snr', 15, 7);
    const asked = [];
    try {
      K.rec = () => r;
      E.planner.aim = (o) => { asked.push([o.exId, o.dial, o.at]); return o.exId === 'far' ? { ok: false, why: 'today', set: null } : { ok: true, why: null, set: { exId: o.exId, kind: 'aim' } }; };
      const near = MK.nearest(3);
      assert.deepEqual(near.map((n) => n.id), ['crowd.tmr@6', 'echo.snr@10', 'far.noise@15'], JSON.stringify(near.map((n) => [n.id, n.frac])));
      assert.deepEqual(near.map((n) => n.aim.ok), [true, true, false]); assert.equal(near[2].aim.why, 'today');
      assert.deepEqual(asked[0].slice(0, 2), ['crowd', 'tmr'].slice(0, 2)); assert.ok(MK.aimAt('crowd', 'tmr', 6).set);
      assert.equal(MK.aimAt('seek', 'snr', 3).why, 'seek', 'no Aim for Seek (K8)');
      E.mix = { of: () => ({}), on: (m, avail) => avail.filter((x) => x !== 'crowd') };
      assert.deepEqual(MK.nearest(1).map((n) => n.ex), ['echo'], 'an exercise that is off is not offered');
    } finally { K.rec = rec0; if (P0) E.planner.aim = P0; else delete E.planner.aim; if (X0) E.mix = X0; else delete E.mix; }
  },

  'S4: after an aimed set the result says how far the rung is, from the same reading as every rung'(ES, assert) {
    const MK = ES.game.marks, r = ES.game.migrate.blank(), W = (careful) => { r.west.far = { at: 2, d: { 'far.noise': { m: careful - MK.P.zLate, s: 1, n: 60 } } }; };
    r.start.far = { at: 1, last: 1 }; r.gbuf.far = [[1, 'far', { noise: 0 }, 'noise', [], {}, 0.25, 1, 2]]; r.marks['r:far.noise@18'] = rung('far', 'noise', 18, 7);
    W(13.5);
    assert.deepEqual(MK.toRung('far', 'noise', 9, r), { shown: false, steps: 3, frac: 0.5, text: 'Not shown yet. Your recent answers are about 50 % of the way there from your last rung, which is 3 rungs back.' });
    W(20); assert.ok(/still at the start of the way from your last rung/.test(MK.toRung('far', 'noise', 15, r).text));
    assert.equal(MK.toRung('far', 'noise', 21, r).shown, true); assert.equal(MK.toRung('far', 'noise', 8.5, r), null, 'no rung');
    const K = ES.game.core, rec0 = K.rec; K.rec = () => r;
    try { assert.ok(/^Not shown yet/.test(ES.game.held('far', [{ focus: 'noise', level: 9, correct: true, prop: 1 }], { ex: 'far', aim: { dial: 'noise', at: 9 } }).after)); } finally { K.rec = rec0; }
  },

  // ---- S1: what a set held
  'S1: held is the hardest step with three answers of which two in three were right; warm-ups and easy ones do not count'(ES, assert) {
    const H = ES.game.held, x = (level, ok, o) => Object.assign({ focus: 'dist', level, correct: ok === 1, prop: ok, slots: 2, dials: { dist: level, rt60: 2, noise: 15 } }, o || {});
    const e = { ex: 'far', focus: 'dist', pushed: [['dist', 9]], push: 'difficulty' };
    const rs = [x(1, 1, { easy: true }), x(4, 1), x(4, 1), x(5, 1), x(5, 0.5), x(5, 1), x(6, 1), x(6, 0), x(6, 0.5), x(2, 1, { easy: true }), x(7, 1), x(7, 1)];
    const h = H('far', rs, e);
    assert.equal(h.kind, 'held'); assert.equal(h.dial, 'dist'); assert.equal(h.level, 5, 'two of three right at 5; one of three at 6; only two answers at 7');
    assert.equal(h.text, ES.game.words.level('far', 'dist', 5)); assert.ok(h.line.startsWith('Held in this set: ') && h.line.includes(h.text), h.line);
    assert.equal(h.steps.length, 12); assert.deepEqual(h.steps.slice(3, 6).map((s) => s.r), ['right', 'part', 'right'], 'partly right is no hit for held (K42)');
    assert.deepEqual(h.steps.filter((s) => s.easy).map((s) => s.i), [0, 9]);
    assert.equal(h.n, 10); assert.equal(h.right, 7);
    // a level between two rungs counts for the easier one (Crowd plays half decibels)
    const c = (level, ok) => ({ focus: 'tmr', level, correct: !!ok, prop: ok ? 1 : 0, dials: { tmr: level, talkers: 0 } });
    const hc = H('crowd', [c(3, 1), c(2.5, 1), c(2, 1), c(1.5, 0), c(1, 0)], { ex: 'crowd', focus: 'tmr' });
    assert.equal(hc.level, 3); assert.equal(hc.text, 'a voice only 3 dB louder or quieter than the other');
  },
  'S1: a set without such a step says where it ended; more variety, an aim and a second dial are named; fixed sets have no held line'(ES, assert) {
    const H = ES.game.held, x = (level, ok, o) => Object.assign({ focus: 'snr', level, correct: !!ok, prop: ok ? 1 : 0, dials: { snr: level, details: 0 } }, o || {});
    const f = H('echo', [x(12, 1), x(10, 0), x(8, 0), x(9, 1)], { ex: 'echo', focus: 'snr' });
    assert.equal(f.kind, 'found'); assert.equal(f.level, 9); assert.ok(f.line.startsWith('Where this set ended: speech only 9 dB above the noise'), f.line);
    const w = H('echo', [x(10, 1), x(10, 1), x(10, 1)], { ex: 'echo', focus: 'snr', push: 'variety' });
    assert.equal(w.kind, 'wide'); assert.ok(/^More variety in this set\. Held: /.test(w.line), w.line);
    const a = H('echo', [x(15, 1, { easy: true }), x(5, 1), x(5, 0), x(5, 1)], { ex: 'echo', focus: 'snr', aim: { dial: 'snr', at: 5 } });
    assert.equal(a.kind, 'aim'); assert.equal(a.level, 5); assert.equal(a.line, 'Aimed at: speech only 5 dB above the noise. 2 of 3 right.');
    // a dial that stands still while another moves: the staircase is the one that moves, the other is named (P2, held steps)
    const c = (tmr, ok) => ({ focus: 'similar', level: 2, correct: !!ok, prop: ok ? 1 : 0, dials: { tmr, talkers: 0, similar: 2 } });
    const s = H('crowd', [c(6, 1), c(3, 1), c(3, 1), c(3, 1), c(0, 0)], { ex: 'crowd', focus: 'similar', pushed: [['similar', 5], ['tmr', 4]] });
    assert.equal(s.dial, 'tmr'); assert.equal(s.second, 'similar'); assert.equal(s.level, 3); assert.ok(/a voice of the same sex and similar pitch/.test(s.line), s.line);
    // answers a memory or a surprise could explain are drawn and prove nothing
    const m = H('echo', [x(10, 1, { memoryPossible: true }), x(10, 1, { ev: 1 }), x(10, 1), x(10, 1)], { ex: 'echo', focus: 'snr' });
    assert.equal(m.steps.length, 4); assert.equal(m.kind, 'found');
    // Seek's boards: the voice on the path
    const b = (lv, ok) => ({ focus: 'ceil', level: lv, correct: !!ok, prop: ok ? 1 : 0 });
    assert.equal(H('seek', [b(3, 1), b(0, 1), b(0, 1), b(0, 1), b(-2, 0)], { ex: 'seek' }).text, 'the voice as loud as the crowd, 0 dB');
    ['weekly', 'daily', 'yardstick', 'wild', 'pressure'].forEach((k) => assert.equal(H('echo', [x(10, 1)], { ex: 'echo', kind: k }), null, k));
    assert.equal(H('echo', [], { ex: 'echo' }), null); assert.equal(H('echo', [x(10, 1, { aside: true })], { ex: 'echo' }), null);
    // results of a shell that does not name the setting yet: the focus dial's own level
    assert.equal(H('far', [1, 1, 1].map((ok) => ({ focus: 'dist', level: 3, correct: true, prop: 1 })), { ex: 'far' }).level, 3);
  },
  async 'S1: the set\u2019s entry keeps what it held, and the next set on the same dial says what was held last time'(ES0, assert, env) {
    const ES = await spawnGame(env), x = (level, ok) => ({ focus: 'dist', level, correct: !!ok, prop: ok ? 1 : 0, dials: { dist: level } });
    const run = (rs, i, t) => { const e = { ex: 'far', n: rs.length, correct: 2, ctxKey: 'far', focus: 'dist', foci: { dist: rs.length } }; const n = ES.game.record.settle({ set: e, index: i, results: rs }, { plan: {}, now: t });
      ES.core.store.update('log', (r) => { r.sessions = (r.sessions || []).concat([{ id: 's' + i, start: t, end: t + 1, sets: [e] }]); }); return { e, n }; };
    const a = run([x(3, 1), x(3, 1), x(3, 1)], 0, T0);
    assert.deepEqual(a.e.held, { d: 'dist', x: 3, k: 'held' }); assert.equal(a.n.held.last, null);
    const b = run([x(4, 1), x(4, 1), x(4, 1)], 1, T0 + DAY);
    assert.equal(b.e.held.l, 3); const h = ES.game.held('far', [x(4, 1), x(4, 1), x(4, 1)], b.e);
    assert.deepEqual([h.last.level, h.last.text], [3, ES.game.words.level('far', 'dist', 3)]);
    assert.ok(ES.core.store.get('log').sessions[1].sets[0].held, 'the log keeps it');
  },

  // ---- S2, S5
  'S2: an exercise\u2019s rungs in one everyday line, from its main dial, else the first dial that has one'(ES, assert) {
    const G = ES.game, K = G.core, rec0 = K.rec, r = G.migrate.blank();
    try {
      K.rec = () => r;
      assert.equal(G.shown('far'), null);
      r.marks['r:far.noise@9'] = rung('far', 'noise', 9, 5);
      assert.equal(G.shown('far'), 'with speech only 9 dB above the noise');
      r.marks['r:far.dist@5'] = rung('far', 'dist', 5, 6);
      assert.equal(G.shown('far'), 'at least ' + K.levelText('far', 'dist', 5) + ' away');
      r.marks['t:seek@-3'] = { kind: 'trace', ex: 'seek', ceil: -3, c: 5 };
      assert.equal(G.shown('seek'), 'with the voice 3 dB below the crowd');
    } finally { K.rec = rec0; }
  },
  'S5: "Hear the difference" has two settings only when the newest rung lies beyond the range of the first reading'(ES, assert) {
    const G = ES.game, r = G.migrate.blank(), C = (ex) => G.contrast(ex, { rec: r });
    r.first['far.dist'] = { m: 2.4, s: 0.6, n: 40, at: 1 };
    r.marks['r:far.dist@3'] = rung('far', 'dist', 3, 5);
    assert.equal(C('far'), null, 'the newest rung lies inside the first range');
    r.marks['r:far.dist@5'] = rung('far', 'dist', 5, 9);
    const c = C('far');
    assert.deepEqual([c.dial, c.first.dials, c.now.dials], ['dist', { dist: 2 }, { dist: 5 }]);
    assert.equal(c.first.text, G.words.level('far', 'dist', 2)); assert.equal(c.now.text, G.words.level('far', 'dist', 5));
    // the dial that moved most
    r.first['far.noise'] = { m: 20, s: 1, n: 40, at: 1 }; r.marks['r:far.noise@0'] = rung('far', 'noise', 0, 9);
    const d = (id) => ES.engine.dialDef('far', id), big = Math.abs(d('noise').slope * 20) > Math.abs(d('dist').slope * 2.6) ? 'noise' : 'dist';
    assert.equal(C('far').dial, big);
    ['echo', 'voices', 'seek'].forEach((ex) => { r.first[ex + '.snr'] = { m: 15, s: 0.5, n: 40, at: 1 }; r.marks['r:' + ex + '.snr@0'] = rung(ex, 'snr', 0, 9); assert.equal(C(ex), null, ex + ' (K16)'); });
  },
  async 'S5: the first firm reading of a dial is kept and never replaced'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, r = ES.game.migrate.blank(), W = (m, n) => { r.west.far = { at: 1, d: { 'far.dist': { m, s: 0.7, n } } }; };
    W(3, MK.P.firstN - 1); MK.noteFirst(r, 'far', 10); assert.deepEqual(r.first, {}, 'too few answers for a firm one');
    W(3, MK.P.firstN); MK.noteFirst(r, 'far', 20); W(6, 150); MK.noteFirst(r, 'far', 30);
    assert.deepEqual(r.first, { 'far.dist': { m: 3, s: 0.7, n: MK.P.firstN, at: 20 } });
  },

  // ---- news, high points, the update card
  'K15: the news is ready to show: at most three lines, the most telling first, a fixed set\u2019s own result before them; no links while a session runs'(ES, assert) {
    const N = ES.game.news, D = (id) => ES.game.marks.describe('r:' + id, { kind: 'rung', ex: id.split('.')[0], dial: id.split(/[.@]/)[1], rung: id, c: 1 });
    const raw = { marks: [D('far.dist@2'), D('far.dist@4'), { id: 'v:lecture', kind: 'venue', venue: 'lecture', ex: 'far', name: 'Lecture hall · mastered', text: 'You reached the hardest level the lecture hall plays.' }], level: { from: 3, to: 6 },
      opened: [{ id: 'park', name: 'Park', text: 'Park is open: 0.2 s of echo. Your earshot there: 3 m.' }], lines: [{ kind: 'cast', text: 'New voice: Ada (rings the bells).' }, { kind: 'season', text: 'Season 1 starts.' }], milestones: [], firsts: [], venueBest: [], returns: [], comp: null };
    const all = N.lines(raw, false);
    assert.deepEqual(all.map((x) => x.kind), ['rung', 'mastery', 'open', 'cast', 'season']);
    assert.equal(all[0].text, '2 new rungs, up to: ' + ES.game.words.level('far', 'dist', 4) + '. Level 3 → 6.');
    assert.deepEqual(all[2].go, { name: 'venue', params: { id: 'park' }, label: 'See Park' });
    assert.ok(N.lines(raw, true).every((x) => !x.go), 'a link would strand a running session');
    ES.game.record._news['s1:0'] = raw; ES.game.record._news['s1:1'] = Object.assign({}, raw, { marks: [D('far.dist@5')], level: { from: 6, to: 7 }, opened: [], sure: { ex: 'far', n: 20 } });
    try {
      assert.equal(N(0, 's1').lines.length, 3); assert.deepEqual(N(1, 's1').sure, { ex: 'far', n: 20 }); assert.deepEqual(N(9, 's1'), { lines: [], sure: null });
      const s = N.session('s1');
      assert.deepEqual(s.rungs.map((x) => x.id), ['r:far.dist@5', 'v:lecture'], 'a session names the hardest of each dial'); assert.deepEqual(s.level, { from: 3, to: 7 }); assert.equal(s.count, 4); assert.deepEqual(s.opened, [{ id: 'park', name: 'Park' }]);
    } finally { delete ES.game.record._news['s1:0']; delete ES.game.record._news['s1:1']; }
    const weekly = N.lines(Object.assign({}, raw, { weekly: { week: '2026-W50', stop: 1, marks: '1101', practice: false, complete: false } }), false);
    assert.equal(weekly[0].kind, 'weekly'); assert.ok(/stop 2 of 4: ✓✓✕✓\.$/.test(weekly[0].text), weekly[0].text);
    all.concat(weekly).forEach((x) => assert.ok(!/\b(sitting|trial|block|dial|SNR|overnight|measur|bound|threshold)/i.test(x.text), x.text));
  },
  async 'K19: high points: a named rung, a level past a ten, a line complete, the first Wild Night card; one invitation a day'(ES0, assert, env) {
    const ES = await spawnGame(env), N = ES.game.news, base = { marks: [], milestones: [], level: null, wild: null };
    assert.equal(N.high(Object.assign({}, base, { level: { from: 11, to: 14 } })), null);
    assert.deepEqual(N.high(Object.assign({}, base, { level: { from: 18, to: 21 } })), { title: 'Earshot level 20', text: 'You have shown 21 rungs so far.' });
    assert.ok(/^Line complete/.test(N.high(Object.assign({}, base, { milestones: [{ kind: 'line', name: 'Line complete: Far & echoey', text: 'Every venue on the Far & echoey line is open.' }] })).title));
    assert.equal(N.high(Object.assign({}, base, { milestones: [{ kind: 'cast', name: 'You know 5 voices', text: '' }] })), null);
    const noon = new Date(2026, 11, 3, 12).getTime();
    assert.equal(N.invite.due(noon), true); N.invite.note(noon);
    assert.equal(N.invite.due(noon + 6 * 3600e3), false, 'one a day'); assert.equal(N.invite.due(noon + DAY), true);
  },
  async 'S9: the card for players from before 1.3: what the level read and what it reads now, once'(ES0, assert, env) {
    const p = SAVE.players[1], ES = await spawnGame(env, { storage: store121(env, p) }), u = ES.game.update13();
    assert.equal(u.was, p.level); assert.equal(u.now, ES.game.marks.level().level); assert.ok(u.now > u.was); assert.equal(u.sessions, p.log.sessions.length);
    ES.core.store.update('profile', (r) => { r.cards = r.cards || {}; r.cards[u.card] = T0; });
    assert.equal(ES.game.update13(), null, 'seen once');
    const fresh = await spawnGame(env); assert.equal(fresh.game.update13(), null, 'a new player gets no such card');
    const few = copy(p); few.game.marks = {}; few.game.west = {}; few.game.gbuf = {}; few.log.sessions = few.log.sessions.slice(0, 5);
    assert.equal((await spawnGame(env, { storage: store121(env, few) })).game.update13(), null, 'five sessions and no level: none');
    few.log.sessions = p.log.sessions.slice(0, 6);
    assert.deepEqual((await spawnGame(env, { storage: store121(env, few) })).game.update13(), { was: 0, now: 0, sessions: 6, card: 'update13' });
  },
  'X6: "Train 4 different exercises" is offered only while four are on; picked before, it says what it needs'(ES, assert) {
    const S = ES.game.season, E = ES.engine, X0 = E.mix, r = ES.game.migrate.blank(), log = { sessions: [] };
    r.season = { i: 1, start: T0, at: T0, goal: null, opts: S.goalOptions() };
    const ids = () => S.current(r, T0 + DAY).opts.map((o) => o.id);
    try {
      assert.deepEqual(ids(), ['days', 'exercises', 'firsts']);
      E.mix = { of: () => ({}), on: (m, avail) => avail.slice(0, 3) };
      assert.deepEqual(ids(), ['days', 'firsts']); assert.equal(S.pick(r, 'exercises', T0), false);
      r.season.goal = S.goalOptions()[1];
      assert.deepEqual(ids(), ['days', 'exercises', 'firsts'], 'a goal picked stays');
      assert.ok(/3 exercises on, and this goal needs 4/.test(S.goalProgress(r, r.season, T0 + DAY, log).note));
      E.mix = { of: () => ({}), on: (m, avail) => avail };
      assert.equal(S.goalProgress(r, r.season, T0 + DAY, log).note, undefined);
    } finally { if (X0) E.mix = X0; else delete E.mix; }
  },

  'S8: a venue says its whole rule and what is left of it; a player who has shown every part of its setting can open it'(ES, assert) {
    const V = ES.game.venues, K = ES.game.core, r = ES.game.migrate.blank(), lr = ES.engine.learner.create();
    ['cafe', 'restaurant', 'bar'].forEach((id) => { r.venues[id] = { open: 1 }; });
    const set = (id, m, s) => { lr.state.dials['crowd.' + id] = { m, s, n: 60, at: Date.now() }; };
    K.setLearner(lr); K.setTested((ex, id) => ({ tmr: 0, talkers: 2, similar: 3 })[id]);
    try {
      set('tmr', -3, 1); set('talkers', 2, 0.35); set('similar', 3, 0.35);             // the hardest steps played, the bar at its top, three others still "below"
      const party = () => V.state({ rec: r }).find((s) => s.id === 'party'), p = party();
      assert.equal(V.earshot('bar').status, 'beyond'); assert.equal(p.earshot.status, 'below'); assert.ok(!p.open && p.next);
      assert.deepEqual(p.has, { from: true, own: false });
      const n = V.next({ rec: r }).text;
      assert.ok(/^Your earshot at the bar is there\. What is left: about 7 in 10 right at the house party’s easiest level: 3 other voices · same sex\.$/.test(n), n);
      assert.ok(/reaches \+3 dB or better and the house party itself is within reach: .*3 other voices · same sex.*shown as a rung/.test(p.rule), p.rule);
      r.marks['r:crowd.talkers@2'] = rung('crowd', 'talkers', 2, 5); assert.ok(!party().open, 'one part of two');
      r.marks['r:crowd.similar@1'] = rung('crowd', 'similar', 1, 5); assert.ok(party().open && party().newly, 'each part shown');
      set('tmr', 9, 1); assert.ok(!party().open, 'the bar’s own number is still asked for');
    } finally { K.setTested(null); K.setLearner(null); }
  },

  // ---- records from before (check 13)
  async 'check 13: records of 1.2.1 come to 1.3 with every field and no lower level; the rungs the window shows count at once'(ES0, assert, env) {
    for (const p of SAVE.players) {
      const who = p.kind + ' d' + p.day, ES = await spawnGame(env, { storage: store121(env, p) }), g = ES.core.store.get('game'), MK = ES.game.marks;
      assert.equal(ES.core.store.status().lastError || null, null, who);
      assert.equal(old(p.game), p.level, who + ': the fixture is what 1.2.1 showed');
      const lv = MK.level(g).level;
      assert.ok(lv >= p.level, who + ': ' + p.level + ' → ' + lv);
      Object.keys(p.game).forEach((k) => {
        if (k === 'v') return;
        if (k === 'marks') Object.keys(p.game.marks).forEach((id) => assert.deepEqual(g.marks[id] && g.marks[id].c, p.game.marks[id].c === undefined ? g.marks[id].c : p.game.marks[id].c, who + ' ' + id));
        else assert.deepEqual(g[k], p.game[k], who + ': ' + k);
      });
      Object.keys(p.game.base).forEach((k) => assert.equal(g.first[k].m, p.game.base[k].m, who + ': the first reading is the dial start'));
      assert.equal(ES.game.update13().was, p.level);
      // the first set after the update finds nothing left over to hand out from the same window
      const r = copy(g); MK.families().forEach((ex) => assert.deepEqual(MK.check(r, ex, ex, T0).map((m) => m.id), [], who + ' ' + ex));
    }
  },
  async 'check 13: the saves that 1.0.1, 1.1.0, 1.2.0 and 1.2.1 wrote themselves: every game field kept, from storage and from their backups'(ES0, assert, env) {
    for (const v of ['101', '110', '120', '121']) {
      const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'unit', 'core-save' + v + '.json'), 'utf8')), storage = env.makeStorage();
      Object.keys(S.storage).forEach((k) => storage.setItem(k, S.storage[k]));
      const was = JSON.parse(S.storage['earshot.v1.game']).rec, A = await spawnGame(env, { storage }), g = A.core.store.get('game');
      assert.equal(A.core.store.status().lastError || null, null, v); assert.equal(g.v, A.game.migrate.V);
      const kept = (x, y, at) => { if (x && typeof x === 'object' && !Array.isArray(x)) Object.keys(x).forEach((k) => kept(x[k], (y || {})[k], at + '.' + k)); else if (at !== '.v') assert.deepEqual(y, x, v + at); };
      kept(was, g, '');
      assert.ok(A.game.marks.level(g).level >= old(Object.assign({ marks: {} }, was)), v);
      // its backup into a fresh device and into a player of 1.3, and that player's into it
      const B = await spawnGame(env, { storage: store121(env, SAVE.players[1]) }), before = B.game.marks.level().level, C = await spawnGame(env);
      assert.equal(C.core.store.importAll(JSON.stringify(S.backup)).ok, true, v); kept(S.backup.records.game, C.core.store.get('game'), '');
      assert.equal(B.core.store.importAll(JSON.stringify(S.backup)).ok, true, v); assert.ok(B.game.marks.level().level >= before, v + ' into 1.3');
      assert.equal(A.core.store.importAll(B.core.store.exportAll()).ok, true, v); assert.ok(A.game.marks.level().level >= before, '1.3 into ' + v);
    }
  },
  async 'check 13: untidy records: broken marks, windows and starts neither stop the update nor cost a level'(ES0, assert, env) {
    const p = copy(SAVE.players[1]), g = p.game;
    g.marks.bad1 = null; g.marks.bad2 = 'x'; g.marks['r:nowhere@3'] = { kind: 'rung', c: 5 }; g.marks['r:crowd.tmr@-3'] = { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@-3', c: 6 };
    g.west.far = { at: 'x', d: null }; g.west.echo = null; g.gbuf.crowd = [null, 5, [1]]; g.gbuf.voices = 'x'; g.start.crowd = 7; g.base['far.dist'] = { m: 'a' }; g.tb = [null]; g.season = { i: 1 };
    const ES = await spawnGame(env, { storage: store121(env, p) }), r = ES.core.store.get('game');
    assert.equal(ES.core.store.status().lastError || null, null); assert.equal(r.v, ES.game.migrate.V);
    assert.ok(ES.game.marks.level(r).level >= old(copy(SAVE.players[1]).game) + 2, 'the two odd rungs count too');
    ES.game.marks.families().forEach((ex) => { ES.game.marks.ladders(ex); ES.game.marks.next(ex); ES.game.shown(ex); ES.game.contrast(ex); });
    assert.ok(Array.isArray(ES.game.marks.nearest(3)));
    ES.game.record.settle({ set: { ex: 'crowd', n: 4, correct: 3, ctxKey: 'crowd', focus: 'tmr' }, index: 0, results: [{ focus: 'tmr', level: 3, correct: true, prop: 1 }] }, { plan: {} });
    assert.ok(ES.game.marks.level().level >= old(SAVE.players[1].game) + 2);
  },
  async 'check 13: an older backup meets a newer record, both ways, twice, and in two tabs: no counted rung is lost'(ES0, assert, env) {
    const early = SAVE.players[0], late = SAVE.players[1];
    const at = async (p) => spawnGame(env, { storage: store121(env, p) }), ids = (ES) => new Set(ES.game.marks.tally(ES.core.store.get('game')).map((x) => x.id));
    const A = await at(early), B = await at(late), both = new Set([...ids(A), ...ids(B)]), a0 = A.core.store.exportAll(), b0 = B.core.store.exportAll();
    for (const [S, other, name] of [[A, b0, 'newer into older'], [B, a0, 'older into newer']]) {
      const before = ids(S), lv = S.game.marks.level().level;
      for (let k = 0; k < 2; k++) {
        assert.equal(S.core.store.importAll(other).ok, true);
        const now = ids(S);
        both.forEach((id) => assert.ok(now.has(id), name + ' ' + k + ': ' + id)); before.forEach((id) => assert.ok(now.has(id)));
        assert.ok(S.game.marks.level().level >= lv, name);
        const u = S.core.store.get('game').up13; assert.equal(u.was, late.level, name + ': the card says the higher level');
      }
    }
    assert.deepEqual([...ids(A)].sort(), [...ids(B)].sort(), 'one record, whichever way');
    // a backup file of 1.2.1 itself, into a player of 1.3
    const raw = JSON.parse(typeof a0 === 'string' ? a0 : JSON.stringify(a0)), C = await spawnGame(env);
    raw.records.game = early.game; raw.records.log = early.log;
    assert.equal(C.core.store.importAll(JSON.stringify(raw)).ok, true);
    assert.ok(C.game.marks.level().level >= early.level); assert.equal(C.game.update13().was, early.level);
    // two tabs: each counts another rung from the same record
    const SC = ES0.core.storeSchema, g = copy(A.core.store.get('game')), x = copy(g), y = copy(g);
    x.marks['r:echo.snr@0'] = rung('echo', 'snr', 0, 50); y.marks['r:echo.snr@5'] = rung('echo', 'snr', 5, 40); x.first['echo.snr'] = { m: 9, s: 2, n: 30, at: 50 }; y.first['echo.snr'] = { m: 11, s: 2, n: 30, at: 40 }; x.inv = 5; y.inv = 9;
    const m = SC.mergeRecord('game', g, x, y, { oursNewer: true });
    assert.ok(m.marks['r:echo.snr@0'].c === 50 && m.marks['r:echo.snr@5'].c === 40); assert.equal(m.first['echo.snr'].at, 40, 'the earlier first reading'); assert.equal(m.inv, 9);
    assert.equal(ES0.game.marks.tally(m).filter((z) => z.id === 'r:echo.snr@5')[0].c, 40);
  }
};
